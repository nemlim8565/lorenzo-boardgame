import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import type { GameState } from '../engine/types';
import { LorenzoGame } from './lorenzoGame';

describe('LorenzoGame boardgame.io 整合測試（含 Immer Proxy 與連鎖動作）', () => {
  it('透過 boardgame.io Client 執行 syncPlayerName、placeWorker 與 chooseCouncilPrivilege 不應拋錯', () => {
    const client = Client({
      game: LorenzoGame,
      numPlayers: 2,
      playerID: '0',
    });
    client.start();

    const initial = client.getState();
    expect(initial).not.toBeNull();
    expect(initial!.G.phase).toBe('ACTION');
    expect(initial!.G.excommunicationTiles).toHaveLength(3);

    client.moves.syncPlayerName('羅倫佐');
    expect(client.getState()!.G.players['0'].name).toBe('羅倫佐');

    client.moves.placeWorker({
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    const afterCouncil = client.getState()!.G;
    expect(afterCouncil.pendingActions).toHaveLength(1);
    expect(afterCouncil.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');

    client.moves.chooseCouncilPrivilege(['faith']);
    const afterChoice = client.getState()!.G;
    expect(afterChoice.pendingActions).toHaveLength(0);
    expect(afterChoice.players['0'].resources.faith).toBe(1);
    expect(afterChoice.turnMainActionDone).toBe(true);
    expect(afterChoice.currentPlayerIndex).toBe(0);

    client.moves.endTurnAfterMainAction();
    const afterEndTurn = client.getState()!.G;
    expect(afterEndTurn.turnMainActionDone).toBe(false);
    expect(afterEndTurn.currentPlayerIndex).toBe(1);

    client.stop();
  });

  it('觀戰者（playerID 為 null）透過 playerView 應遮罩所有玩家的未打出領袖與輪抽卡包，並保留已打出領袖', () => {
    const rawState = LorenzoGame.setup!(
      {
        ctx: { numPlayers: 2 } as never,
        random: { Number: () => 0.42 } as never,
      } as never,
      { useAdvancedRules: true, startInLobby: false }
    );

    // 確認進階模式開局有輪抽卡包
    expect(rawState.setupDraft).toBeDefined();

    // 模擬玩家 0 有 1 張已打出領袖與 1 張手牌領袖
    rawState.players['0'].leaders = [
      { leaderId: 'ldr_pico_della_mirandola', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_lucrezia_borgia', status: 'in_hand', usedThisRound: false },
    ];
    rawState.players['1'].leaders = [
      { leaderId: 'ldr_filippo_brunelleschi', status: 'in_hand', usedThisRound: false },
    ];

    const spectatorView = LorenzoGame.playerView!({
      G: rawState,
      ctx: { numPlayers: 2 } as never,
      playerID: null,
    }) as GameState;

    // 已打出的領袖對觀戰者可見；未打出的領袖手牌全部遮罩
    expect(spectatorView.players['0'].leaders[0].leaderId).toBe(
      'ldr_pico_della_mirandola'
    );
    expect(spectatorView.players['0'].leaders[1].leaderId).toBe('__hidden__');
    expect(spectatorView.players['1'].leaders[0].leaderId).toBe('__hidden__');

    // 所有玩家的輪抽卡包皆遮罩
    for (const pack of Object.values(spectatorView.setupDraft!.leaderPacks)) {
      expect(pack.every((id) => id === '__hidden__')).toBe(true);
    }
  });
});
