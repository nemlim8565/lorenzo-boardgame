import { afterEach, describe, expect, it } from 'vitest';
import { Client, LobbyClient } from 'boardgame.io/client';
import { SocketIO } from 'boardgame.io/multiplayer';
import { decideNextBotMove, isBotsTurnToAct } from '../ai/botAgent';
import { LORENZO_GAME_NAME, LorenzoGame } from '../game/lorenzoGame';
import type { GameState } from '../engine/types';
import { createLorenzoServer } from './index';

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor<T>(
  fn: () => T | Promise<T>,
  predicate: (v: T) => boolean,
  timeoutMs = 8000
): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (predicate(val)) return val;
    await sleep(60);
  }
  throw new Error('waitFor timed out');
}

describe('Phase 4C：ServerBotManager 與 /bot-api 端對端整合測試', () => {
  let cleanupFns: (() => void)[] = [];

  afterEach(() => {
    for (const fn of cleanupFns.reverse()) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    cleanupFns = [];
  });

  it(
    '驗證權限檢查、加入電腦鎖座、移除釋放給真人、更新設定與一鍵補滿開局互動',
    async () => {
      const port = 18100 + Math.floor(Math.random() * 500);
      const serverUrl = `http://127.0.0.1:${port}`;
      const { server, botManager } = createLorenzoServer(port);
      const running = await server.run(port);
      cleanupFns.push(() => {
        botManager.destroyAll();
        server.kill(running);
      });

      const lobby = new LobbyClient({ server: serverUrl });

      // 1. 房主建立 3 人房並入座 Seat 0
      const { matchID } = await lobby.createMatch(LORENZO_GAME_NAME, {
        numPlayers: 3,
        setupData: { useAdvancedRules: false, startInLobby: true },
      });
      const hostJoin = await lobby.joinMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '0',
        playerName: '房主羅倫佐',
      });
      const hostCreds = hostJoin.playerCredentials;

      const hostClient = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '0',
        credentials: hostCreds,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      hostClient.start();
      cleanupFns.push(() => hostClient.stop());

      await waitFor(
        () => hostClient.getState()?.G,
        (g) => Boolean(g && g.phase === 'LOBBY')
      );
      hostClient.moves.syncPlayerName('房主羅倫佐');

      // 2. 無憑證或錯誤憑證呼叫 Bot API 必須被拒絕
      const unauthRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ difficulty: 'standard' }),
        }
      );
      expect(unauthRes.status).toBe(401);

      const wrongCredRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': 'wrong-token',
          },
          body: JSON.stringify({ difficulty: 'standard' }),
        }
      );
      expect(wrongCredRes.status).toBe(403);

      // 3. 房主於席位 1 加入電腦
      const addRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': hostCreds,
          },
          body: JSON.stringify({
            seatId: '1',
            difficulty: 'standard',
            archetype: 'territory',
            thinkDelayMs: 40,
          }),
        }
      );
      expect(addRes.status).toBe(200);
      const addedBot = (await addRes.json()) as {
        playerID: string;
        name: string;
      };
      expect(addedBot.playerID).toBe('1');
      expect(botManager.getActiveBotCount(matchID)).toBe(1);

      // 4. 驗證 Lobby API 席位 1 已被鎖定，真人查空席只會看到席位 2
      const matchAfterAdd = await lobby.getMatch(LORENZO_GAME_NAME, matchID);
      const openSeatsAfterAdd = matchAfterAdd.players.filter((p) => !p.name);
      expect(openSeatsAfterAdd.map((p) => String(p.id))).toEqual(['2']);

      // 驗證 GameState 同步標記 isBot 且加入 joinedPlayerIds
      await waitFor(
        () => hostClient.getState()?.G,
        (g) =>
          Boolean(
            g?.players['1']?.isBot &&
              g?.joinedPlayerIds?.includes('1') &&
              g?.players['1']?.botConfig?.archetype === 'territory'
          )
      );

      // 5. 更新席位 1 電腦設定為 hard + faith
      const patchRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots/1`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': hostCreds,
          },
          body: JSON.stringify({
            difficulty: 'hard',
            archetype: 'faith',
            thinkDelayMs: 30,
          }),
        }
      );
      expect(patchRes.status).toBe(200);
      await waitFor(
        () => hostClient.getState()?.G,
        (g) =>
          g?.players['1']?.botConfig?.difficulty === 'hard' &&
          g?.players['1']?.botConfig?.archetype === 'faith'
      );

      // 6. 移除席位 1 電腦 -> 釋放席位給真人加入
      const delRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots/1`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': hostCreds,
          },
        }
      );
      expect(delRes.status).toBe(200);
      expect(botManager.getActiveBotCount(matchID)).toBe(0);

      const matchAfterDel = await lobby.getMatch(LORENZO_GAME_NAME, matchID);
      const seat1 = matchAfterDel.players.find((p) => String(p.id) === '1');
      expect(seat1?.name).toBeUndefined();

      // 真人無縫入座剛釋放的席位 1
      const human2 = await lobby.joinMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '1',
        playerName: '朋友玩家',
      });
      const human2Client = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '1',
        credentials: human2.playerCredentials,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      human2Client.start();
      cleanupFns.push(() => human2Client.stop());
      await waitFor(
        () => human2Client.getState()?.G,
        (g) => Boolean(g && g.phase === 'LOBBY')
      );
      human2Client.moves.syncPlayerName('朋友玩家');
      await waitFor(
        () => hostClient.getState()?.G,
        (g) => Boolean(g?.joinedPlayerIds?.includes('1') && !g?.players['1']?.isBot)
      );

      // 7. 房主一鍵補滿剩餘空席（僅剩席位 2）
      const fillRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots/fill`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': hostCreds,
          },
          body: JSON.stringify({
            difficulty: 'standard',
            thinkDelayMs: 30,
          }),
        }
      );
      expect(fillRes.status).toBe(200);
      const fillBody = (await fillRes.json()) as {
        added: { playerID: string }[];
      };
      expect(fillBody.added.map((b) => b.playerID)).toEqual(['2']);
      expect(botManager.getActiveBotCount(matchID)).toBe(1);

      await waitFor(
        () => hostClient.getState()?.G,
        (g) => (g?.joinedPlayerIds?.length ?? 0) === 3
      );

      // 8. 房主開始遊戲，並驗證開局後無法再異動電腦
      hostClient.moves.startMatch();
      const startedState = await waitFor(
        () => hostClient.getState()?.G,
        (g) => Boolean(g && g.phase === 'ACTION')
      );
      expect(startedState?.phase).toBe('ACTION');

      const postStartDel = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots/2`,
        {
          method: 'DELETE',
          headers: { 'x-host-credentials': hostCreds },
        }
      );
      expect(postStartDel.status).toBe(409);

      // 9. 若目前先輪到電腦或輪完真人後輪到電腦，確認電腦確實會透過 SocketIO 自動落子
      const ensureHumanPlaysIfTurn = async () => {
        const curG = hostClient.getState()?.G;
        if (!curG || curG.phase !== 'ACTION') return;
        const activeId =
          curG.pendingActions.length > 0
            ? curG.pendingActions[0].playerId
            : curG.turnOrder[curG.currentPlayerIndex];
        if (activeId === '0' || activeId === '1') {
          const client = activeId === '0' ? hostClient : human2Client;
          if (curG.pendingActions.length > 0) {
            client.moves.chooseCouncilPrivilege(['coins']);
          } else {
            const w = curG.players[activeId].availableWorkers[0];
            client.moves.placeWorker({
              workerColor: w,
              target: { type: 'council' },
              servantsSpent: 0,
            });
          }
        }
      };

      // 最多推進幾步直到電腦（Seat 2）至少放置過 1 枚家族成員
      await waitFor(
        async () => {
          await ensureHumanPlaysIfTurn();
          return hostClient.getState()?.G;
        },
        (g) => Boolean(g && g.players['2'].availableWorkers.length < 4),
        10000
      );

      const gAfterBotMove = hostClient.getState()!.G;
      expect(gAfterBotMove.players['2'].availableWorkers.length).toBeLessThan(4);
    },
    20000
  );

  it(
    '1 人＋3 電腦進階版完整 6 輪實戰（含獎勵板塊、領袖輪抽與 GAME_OVER 自動回收 BotSession）',
    async () => {
      const port = 18600 + Math.floor(Math.random() * 400);
      const serverUrl = `http://127.0.0.1:${port}`;
      const { server, botManager } = createLorenzoServer(port);
      const running = await server.run(port);
      cleanupFns.push(() => {
        botManager.destroyAll();
        server.kill(running);
      });

      const lobby = new LobbyClient({ server: serverUrl });
      const { matchID } = await lobby.createMatch(LORENZO_GAME_NAME, {
        numPlayers: 4,
        setupData: { useAdvancedRules: true, startInLobby: true },
      });
      const hostJoin = await lobby.joinMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '0',
        playerName: '真人房主',
      });
      const hostCreds = hostJoin.playerCredentials;

      const hostClient = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '0',
        credentials: hostCreds,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      hostClient.start();
      cleanupFns.push(() => hostClient.stop());

      await waitFor(
        () => hostClient.getState()?.G,
        (g) => Boolean(g && g.phase === 'LOBBY')
      );
      hostClient.moves.syncPlayerName('真人房主');

      // 一鍵補滿 3 位電腦（超快思考節奏 20ms 供端對端完整 6 輪驗證）
      const fillRes = await fetch(
        `${serverUrl}/bot-api/matches/${matchID}/bots/fill`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': hostCreds,
          },
          body: JSON.stringify({
            difficulty: 'standard',
            archetype: 'random',
            thinkDelayMs: 20,
          }),
        }
      );
      expect(fillRes.status).toBe(200);
      expect(botManager.getActiveBotCount(matchID)).toBe(3);

      await waitFor(
        () => hostClient.getState()?.G,
        (g) => (g?.joinedPlayerIds?.length ?? 0) === 4
      );

      hostClient.moves.startMatch();

      // 真人側（Seat 0）以純函式代理代打完 6 輪，與 Server 端 3 隻 SocketIO Bot 完整打到 GAME_OVER
      let lastActedStateId = -1;
      const startTs = Date.now();
      while (Date.now() - startTs < 25000) {
        const snap = hostClient.getState();
        if (snap?.G?.phase === 'GAME_OVER') {
          break;
        }
        if (
          snap?.G &&
          snap._stateID !== lastActedStateId &&
          isBotsTurnToAct(snap.G, '0')
        ) {
          const cmd = decideNextBotMove(
            snap.G,
            '0',
            { difficulty: 'easy', archetype: 'balanced' },
            Math.random
          );
          if (cmd) {
            lastActedStateId = snap._stateID;
            const moveFn = (
              hostClient.moves as Record<string, (...a: unknown[]) => void>
            )[cmd.move];
            moveFn(...cmd.args);
          }
        }
        await sleep(25);
      }

      const finalG = hostClient.getState()?.G;
      expect(finalG?.phase).toBe('GAME_OVER');
      expect(finalG?.finalScores).toHaveLength(4);
      // 驗證每位玩家（含 3 位電腦）皆完成了進階開局（持有 4 張領袖紀錄）
      for (const pid of ['0', '1', '2', '3']) {
        expect(finalG!.players[pid].leaders.length).toBe(4);
      }

      // 驗證 GAME_OVER 後約 3 秒自動釋放所有 BotSession（防記憶體洩漏）
      await waitFor(
        () => botManager.getActiveBotCount(matchID),
        (cnt) => cnt === 0,
        6000
      );
      expect(botManager.getActiveBotCount(matchID)).toBe(0);
    },
    35000
  );

  it(
    'Milestone 5 P0：驗證大廳動態房主移交、開局防頂號、主動離開 AI 接管、原玩家重連取回與斷線寬限期接管',
    async () => {
      const port = 19100 + Math.floor(Math.random() * 400);
      const serverUrl = `http://127.0.0.1:${port}`;
      const { server, botManager } = createLorenzoServer(port, {
        disconnectGraceMs: 250, // 測試縮短 3 分鐘寬限期為 250ms
      });
      const running = await server.run(port);
      cleanupFns.push(() => {
        botManager.destroyAll();
        server.kill(running);
      });

      const lobby = new LobbyClient({ server: serverUrl });

      // 1. 建立 2 人房：原房主（0）與真人（1）入座
      const { matchID } = await lobby.createMatch(LORENZO_GAME_NAME, {
        numPlayers: 2,
        setupData: { useAdvancedRules: false, startInLobby: true },
      });
      const p0Join = await lobby.joinMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '0',
        playerName: '原房主',
      });
      const p1Join = await lobby.joinMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '1',
        playerName: '玩家二',
      });

      const p0Client = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '0',
        credentials: p0Join.playerCredentials,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      const p1Client = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '1',
        credentials: p1Join.playerCredentials,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      p0Client.start();
      p1Client.start();
      cleanupFns.push(() => {
        p0Client.stop();
        p1Client.stop();
      });

      await waitFor(
        () => p1Client.getState()?.G,
        (g) => Boolean(g && g.phase === 'LOBBY')
      );
      p0Client.moves.syncPlayerName('原房主');
      p1Client.moves.syncPlayerName('玩家二');
      await waitFor(
        () => p1Client.getState()?.G,
        (g) => (g?.joinedPlayerIds?.length ?? 0) === 2
      );

      // 2. 原房主於 LOBBY 主動離開 -> 房主權限自動移交給玩家二（Seat 1）
      p0Client.moves.leaveLobbySeat();
      await waitFor(
        () => p1Client.getState()?.G,
        (g) =>
          g?.hostPlayerId === '1' &&
          !(g?.joinedPlayerIds?.includes('0') ?? false)
      );
      p0Client.stop();
      await lobby.leaveMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '0',
        credentials: p0Join.playerCredentials,
      });

      // 原房主重新加入空出的席位 0
      const p0Rejoin = await lobby.joinMatch(LORENZO_GAME_NAME, matchID, {
        playerID: '0',
        playerName: '原房主重回',
      });
      const p0Client2 = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '0',
        credentials: p0Rejoin.playerCredentials,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      p0Client2.start();
      cleanupFns.push(() => p0Client2.stop());
      await waitFor(
        () => p0Client2.getState()?.G,
        (g) => Boolean(g && g.phase === 'LOBBY')
      );
      p0Client2.moves.syncPlayerName('原房主重回');
      await waitFor(
        () => p1Client.getState()?.G,
        (g) => (g?.joinedPlayerIds?.length ?? 0) === 2
      );

      // 3. 由新房主（Seat 1）開始遊戲
      p1Client.moves.startMatch();
      await waitFor(
        () => p1Client.getState()?.G,
        (g) => g?.phase === 'ACTION'
      );

      // 4. 防頂號檢查：/api/matches/:matchID/status 回報 phase = ACTION
      const statusRes = await fetch(
        `${serverUrl}/api/matches/${matchID}/status`
      );
      expect(statusRes.status).toBe(200);
      const statusBody = (await statusRes.json()) as {
        ok: boolean;
        phase: string;
        hostPlayerId: string;
      };
      expect(statusBody.phase).toBe('ACTION');
      expect(statusBody.hostPlayerId).toBe('1');

      // 5. 玩家 0 主動點擊離開（POST /abandon）-> 席位不釋放且 AI 立即接管
      p0Client2.stop();
      const abandonRes = await fetch(
        `${serverUrl}/api/matches/${matchID}/abandon`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerID: '0',
            credentials: p0Rejoin.playerCredentials,
          }),
        }
      );
      expect(abandonRes.status).toBe(200);

      // 席位 0 在 Lobby API 中依然被鎖定（防頂號！）
      const matchAfterAbandon = await lobby.getMatch(LORENZO_GAME_NAME, matchID);
      const seat0Meta = matchAfterAbandon.players.find((p) => String(p.id) === '0');
      expect(seat0Meta?.name).toBe('原房主重回');

      // GameState 標記 isBot + botTakenOver
      await waitFor(
        () => p1Client.getState()?.G,
        (g) => Boolean(g?.players['0']?.isBot && g?.players['0']?.botTakenOver)
      );
      expect(botManager.isSeatTakenOver(matchID, '0')).toBe(true);

      // 6. 原玩家 0 憑原 credentials 重連 -> 自動通過雙憑證驗證並取回控制權
      const p0ReclaimClient = Client<GameState>({
        game: LorenzoGame,
        matchID,
        playerID: '0',
        credentials: p0Rejoin.playerCredentials,
        multiplayer: SocketIO({ server: serverUrl }),
        debug: false,
      });
      p0ReclaimClient.start();
      cleanupFns.push(() => p0ReclaimClient.stop());

      await waitFor(
        () => p1Client.getState()?.G,
        (g) =>
          Boolean(
            g && !g.players['0']?.isBot && !g.players['0']?.botTakenOver
          )
      );
      expect(botManager.isSeatTakenOver(matchID, '0')).toBe(false);

      // 7. 模擬意外斷線（不呼叫 /abandon）-> 超過寬限期（250ms）後自動由 AI 接管
      p0ReclaimClient.stop();
      await waitFor(
        () => p1Client.getState()?.G,
        (g) => Boolean(g?.players['0']?.isBot && g?.players['0']?.botTakenOver),
        5000
      );
      expect(botManager.isSeatTakenOver(matchID, '0')).toBe(true);
    },
    25000
  );
});
