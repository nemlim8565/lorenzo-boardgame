import { randomUUID } from 'crypto';
import { Client, LobbyClient } from 'boardgame.io/client';
import { SocketIO } from 'boardgame.io/multiplayer';
import type { StorageAPI } from 'boardgame.io';
import {
  decideNextBotMove,
  decideSafeFallbackMove,
  isBotsTurnToAct,
  MAX_LEADER_ACTIONS_PER_TURN,
} from '../ai/botAgent';
import { inferArchetypeFromPlayerState } from '../ai/evaluator';
import { ALL_BOT_ARCHETYPES, BOT_NAMES } from '../ai/weights';
import { getHostPlayerId } from '../engine/reducers';
import type {
  BotArchetype,
  BotConfig,
  BotDifficulty,
  GameState,
} from '../engine/types';
import { LORENZO_GAME_NAME, LorenzoGame } from '../game/lorenzoGame';

const DEFAULT_THINK_DELAY_MS = 10000;
const FAST_SECONDARY_DELAY_MS = 1000; // 次要決策與連鎖結算快速延遲（±150ms 抖動，約 0.85~1.15 秒）
const WATCHDOG_TIMEOUT_MS = 2500;
const GAME_OVER_CLEANUP_DELAY_MS = 3000;
const DEFAULT_IDLE_TTL_MS = 60 * 60 * 1000; // 60 分鐘
const DEFAULT_DISCONNECT_GRACE_MS = 3 * 60 * 1000; // 3 分鐘（180 秒）斷線寬限期

export interface AddBotOptions {
  seatId?: string;
  difficulty?: BotDifficulty;
  archetype?: BotArchetype | 'random';
  thinkDelayMs?: number;
}

export interface UpdateBotOptions {
  difficulty?: BotDifficulty;
  archetype?: BotArchetype | 'random';
  thinkDelayMs?: number;
}

export interface BotInfo {
  playerID: string;
  name: string;
  config: BotConfig;
}

export class BotApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function isValidDifficulty(val: unknown): val is BotDifficulty {
  return (
    val === 'easy' ||
    val === 'standard' ||
    val === 'hard' ||
    val === 'grandmaster'
  );
}

function isValidArchetype(val: unknown): val is BotArchetype {
  return (
    val === 'balanced' ||
    val === 'territory' ||
    val === 'building' ||
    val === 'character_venture' ||
    val === 'faith'
  );
}

function resolveArchetype(
  input: BotArchetype | 'random' | undefined,
  usedArchetypes: Set<BotArchetype>
): BotArchetype {
  if (isValidArchetype(input)) return input;
  const unused = ALL_BOT_ARCHETYPES.filter((a) => !usedArchetypes.has(a));
  const pool = unused.length > 0 ? unused : ALL_BOT_ARCHETYPES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickBotName(usedNames: Set<string>, seatId: string): string {
  for (const candidate of BOT_NAMES) {
    if (!usedNames.has(candidate)) {
      return candidate;
    }
  }
  return `自動機·席位${Number(seatId) + 1}`;
}

class BotSession {
  readonly matchID: string;
  readonly playerID: string;
  readonly credentials: string;
  readonly name: string;
  readonly isTakeover: boolean;
  config: BotConfig;
  lastActivityAt: number = Date.now();

  private readonly client: ReturnType<typeof Client<GameState>>;
  private readonly onGameOver: () => void;
  private unsubscribe: (() => void) | null = null;
  private thinkTimer: NodeJS.Timeout | null = null;
  private watchdogTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private lastHandledStateID: number | null = null;
  private lastTurnSignature = '';
  private leaderActionsUsedThisTurn = 0;
  private consecutiveFailures = 0;
  private registerSent = false;
  private claimSent = false;
  private unregistering = false;

  constructor(params: {
    serverUrl: string;
    matchID: string;
    playerID: string;
    credentials: string;
    name: string;
    config: BotConfig;
    isTakeover?: boolean;
    onGameOver: () => void;
  }) {
    this.matchID = params.matchID;
    this.playerID = params.playerID;
    this.credentials = params.credentials;
    this.name = params.name;
    this.isTakeover = Boolean(params.isTakeover);
    this.config = { ...params.config };
    this.onGameOver = params.onGameOver;

    this.client = Client({
      game: LorenzoGame,
      matchID: this.matchID,
      playerID: this.playerID,
      credentials: this.credentials,
      multiplayer: SocketIO({ server: params.serverUrl }),
      debug: false,
    });
  }

  async start(): Promise<void> {
    this.stopped = false;
    this.client.start();

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Bot ${this.playerID} 連線至房間 ${this.matchID} 逾時`));
      }, 6000);

      let resolved = false;
      this.unsubscribe = this.client.subscribe((state) => {
        if (this.stopped) return;
        if (!resolved && state && state.G) {
          resolved = true;
          clearTimeout(timeout);
          if (this.isTakeover) {
            this.claimTakeoverIfNeeded(state.G);
          } else {
            this.syncLobbyProfileIfNeeded(state.G);
          }
          resolve();
        }
        if (state && state.G) {
          this.handleStateUpdate(state.G, state._stateID);
        }
      });

      const immediate = this.client.getState();
      if (immediate && immediate.G && !resolved) {
        resolved = true;
        clearTimeout(timeout);
        if (this.isTakeover) {
          this.claimTakeoverIfNeeded(immediate.G);
        } else {
          this.syncLobbyProfileIfNeeded(immediate.G);
        }
        resolve();
      }
    });

    if (this.isTakeover) {
      await this.waitUntilCondition(
        (G) =>
          G.phase === 'GAME_OVER' || Boolean(G.players[this.playerID]?.isBot),
        2000
      );
    } else {
      // 確認 LOBBY 狀態已寫入 isBot 與 joinedPlayerIds
      await this.waitUntilCondition(
        (G) =>
          G.phase !== 'LOBBY' ||
          (Boolean(G.players[this.playerID]?.isBot) &&
            Boolean(G.joinedPlayerIds?.includes(this.playerID))),
        2000
      );
    }
  }

  async releaseAndStop(): Promise<void> {
    this.unregistering = true;
    this.clearTimers();
    const state = this.client.getState();
    if (
      state?.G &&
      state.G.phase !== 'GAME_OVER' &&
      (state.G.players[this.playerID]?.botTakenOver ||
        state.G.players[this.playerID]?.isBot)
    ) {
      this.client.moves.releaseBotControl();
      await this.waitUntilCondition(
        (G) =>
          G.phase === 'GAME_OVER' ||
          (!G.players[this.playerID]?.isBot &&
            !G.players[this.playerID]?.botTakenOver),
        1500
      );
    }
    this.stop();
  }

  updateConfig(next: BotConfig): void {
    this.config = { ...next };
    this.lastActivityAt = Date.now();
    const state = this.client.getState();
    if (state?.G?.phase === 'LOBBY') {
      this.client.moves.registerBotProfile(this.name, this.config);
    }
  }

  async unregisterAndStop(): Promise<void> {
    this.unregistering = true;
    const state = this.client.getState();
    if (state?.G?.phase === 'LOBBY' && state.G.players[this.playerID]?.isBot) {
      this.client.moves.unregisterBotSeat(this.playerID);
      await this.waitUntilCondition(
        (G) =>
          !G.players[this.playerID]?.isBot &&
          !(G.joinedPlayerIds?.includes(this.playerID) ?? false),
        1500
      );
    }
    this.stop();
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.clearTimers();
    if (this.unsubscribe) {
      try {
        this.unsubscribe();
      } catch {
        // ignore unsubscribe error
      }
      this.unsubscribe = null;
    }
    try {
      this.client.stop();
    } catch {
      // ignore stop error
    }
  }

  private clearTimers(): void {
    if (this.thinkTimer) {
      clearTimeout(this.thinkTimer);
      this.thinkTimer = null;
    }
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private claimTakeoverIfNeeded(G: GameState): void {
    if (G.phase === 'GAME_OVER' || this.unregistering || this.stopped) return;
    if (this.claimSent) return;
    const me = G.players[this.playerID];
    if (!me?.isBot || !me?.botTakenOver) {
      this.claimSent = true;
      setTimeout(() => {
        if (!this.stopped && !this.unregistering) {
          this.client.moves.claimBotControl(this.config);
        }
      }, 0);
    }
  }

  private syncLobbyProfileIfNeeded(G: GameState): void {
    if (G.phase !== 'LOBBY' || this.unregistering || this.stopped) return;
    if (this.registerSent) return;
    const me = G.players[this.playerID];
    const joined = G.joinedPlayerIds?.includes(this.playerID) ?? false;
    if (!me?.isBot || !joined) {
      this.registerSent = true;
      setTimeout(() => {
        if (!this.stopped && !this.unregistering) {
          this.client.moves.registerBotProfile(this.name, this.config);
        }
      }, 0);
    }
  }

  private waitUntilCondition(
    predicate: (G: GameState) => boolean,
    timeoutMs: number
  ): Promise<void> {
    return new Promise((resolve) => {
      const current = this.client.getState();
      if (current?.G && predicate(current.G)) {
        resolve();
        return;
      }
      const start = Date.now();
      const poll = setInterval(() => {
        if (this.stopped || Date.now() - start >= timeoutMs) {
          clearInterval(poll);
          resolve();
          return;
        }
        const st = this.client.getState();
        if (st?.G && predicate(st.G)) {
          clearInterval(poll);
          resolve();
        }
      }, 40);
    });
  }

  private handleStateUpdate(G: GameState, stateID: number): void {
    if (this.stopped) return;
    this.lastActivityAt = Date.now();

    if (G.phase === 'GAME_OVER') {
      this.clearTimers();
      this.onGameOver();
      return;
    }

    if (G.phase === 'LOBBY') {
      this.syncLobbyProfileIfNeeded(G);
      return;
    }

    // 狀態已推進：取消舊的 Watchdog 並重置失敗計數
    if (this.lastHandledStateID !== null && stateID !== this.lastHandledStateID) {
      if (this.watchdogTimer) {
        clearTimeout(this.watchdogTimer);
        this.watchdogTimer = null;
      }
      this.consecutiveFailures = 0;
    }

    if (!isBotsTurnToAct(G, this.playerID)) {
      this.clearTimers();
      return;
    }

    if (this.lastHandledStateID === stateID && this.thinkTimer) {
      return;
    }

    const turnSig = `${G.round}:${G.currentPlayerIndex}:${G.turnMainActionDone}:${G.phase}`;
    if (turnSig !== this.lastTurnSignature) {
      this.lastTurnSignature = turnSig;
      this.leaderActionsUsedThisTurn = 0;
    }

    this.lastHandledStateID = stateID;
    this.scheduleMove(G, stateID);
  }

  private isPrimaryPlacementMove(move: string): boolean {
    return move === 'placeWorker';
  }

  private scheduleMove(G: GameState, expectedStateID: number): void {
    if (this.thinkTimer) {
      clearTimeout(this.thinkTimer);
      this.thinkTimer = null;
    }

    // 先以純函式預判本步 Move 類型（< 3ms），精準區分「主要落子」與「次要決策／連鎖結算」
    const useFallback = this.consecutiveFailures >= 2;
    const plannedCmd = useFallback
      ? decideSafeFallbackMove(G, this.playerID)
      : decideNextBotMove(G, this.playerID, this.config, Math.random, {
          leaderActionsUsedThisTurn: Math.min(
            this.leaderActionsUsedThisTurn,
            MAX_LEADER_ACTIONS_PER_TURN
          ),
        });

    if (!plannedCmd) return;

    const configuredDelay = this.config.thinkDelayMs ?? DEFAULT_THINK_DELAY_MS;
    // 僅「放置家族成員（placeWorker）」套用完整思考時間（預設 10 秒）；
    // 其餘所有次要決策與連鎖結算（輪抽、議會特權、免費高塔/收成/生產、領袖打/啟/棄、教廷表決、結束回合、跳過）一律快速通過（~1 秒）
    const baseDelay = this.isPrimaryPlacementMove(plannedCmd.move)
      ? configuredDelay
      : Math.min(configuredDelay, FAST_SECONDARY_DELAY_MS);
    // 隨機微抖動（±150ms，避免同步輪抽多 Bot 同時搶寫）
    const maxJitter = Math.min(150, Math.floor(baseDelay * 0.25));
    const jitter =
      maxJitter > 0 ? Math.floor((Math.random() * 2 - 1) * maxJitter) : 0;
    const delayMs = Math.max(15, baseDelay + jitter);

    this.thinkTimer = setTimeout(() => {
      this.thinkTimer = null;
      this.executeDecision(expectedStateID, plannedCmd);
    }, delayMs);
  }

  private executeDecision(
    expectedStateID: number,
    precomputedCmd?: ReturnType<typeof decideNextBotMove>
  ): void {
    if (this.stopped) return;
    const snapshot = this.client.getState();
    if (!snapshot || !snapshot.G) return;
    const G = snapshot.G;
    if (!isBotsTurnToAct(G, this.playerID)) return;

    const useFallback = this.consecutiveFailures >= 2;
    const cmd =
      precomputedCmd && snapshot._stateID === expectedStateID && !useFallback
        ? precomputedCmd
        : useFallback
        ? decideSafeFallbackMove(G, this.playerID)
        : decideNextBotMove(G, this.playerID, this.config, Math.random, {
            leaderActionsUsedThisTurn: Math.min(
              this.leaderActionsUsedThisTurn,
              MAX_LEADER_ACTIONS_PER_TURN
            ),
          });

    if (!cmd) return;

    if (
      cmd.move === 'playLeader' ||
      cmd.move === 'activateLeader' ||
      cmd.move === 'discardLeader'
    ) {
      this.leaderActionsUsedThisTurn++;
    }

    const moveFn = (
      this.client.moves as Record<string, (...args: unknown[]) => void>
    )[cmd.move];

    if (typeof moveFn !== 'function') {
      console.error(
        `[ServerBotManager] 找不到 move 函式：${cmd.move} (match=${this.matchID}, bot=${this.playerID})`
      );
      return;
    }

    try {
      moveFn(...cmd.args);
    } catch (err) {
      console.error(
        `[ServerBotManager] 執行 move ${cmd.move} 失敗 (match=${this.matchID}, bot=${this.playerID}):`,
        err
      );
    }

    // Watchdog：若 2 秒內 _stateID 未推進且仍輪到本 Bot，重試並於第 2 次失敗降級
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
    }
    this.watchdogTimer = setTimeout(() => {
      this.watchdogTimer = null;
      if (this.stopped) return;
      const latest = this.client.getState();
      if (!latest || !latest.G) return;
      if (
        latest._stateID === expectedStateID &&
        isBotsTurnToAct(latest.G, this.playerID)
      ) {
        this.consecutiveFailures++;
        console.warn(
          `[ServerBotManager] Watchdog 偵測狀態未推進 (match=${this.matchID}, bot=${this.playerID}, failures=${this.consecutiveFailures})`
        );
        this.executeDecision(latest._stateID);
      }
    }, WATCHDOG_TIMEOUT_MS);
  }
}

export class ServerBotManager {
  private readonly serverUrl: string;
  private readonly db: StorageAPI.Async | StorageAPI.Sync;
  private readonly lobbyClient: LobbyClient;
  private readonly idleTtlMs: number;
  private readonly disconnectGraceMs: number;
  private readonly matches = new Map<string, Map<string, BotSession>>();
  private readonly cleanupTimers = new Map<string, NodeJS.Timeout>();
  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();
  private readonly roomThinkDelayMs = new Map<string, number>();
  private readonly sweepInterval: NodeJS.Timeout;

  constructor(options: {
    serverUrl: string;
    db: StorageAPI.Async | StorageAPI.Sync;
    idleTtlMs?: number;
    disconnectGraceMs?: number;
  }) {
    this.serverUrl = options.serverUrl;
    this.db = options.db;
    this.idleTtlMs = options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS;
    this.disconnectGraceMs =
      options.disconnectGraceMs ?? DEFAULT_DISCONNECT_GRACE_MS;
    this.lobbyClient = new LobbyClient({ server: this.serverUrl });

    this.sweepInterval = setInterval(() => {
      this.sweepIdleMatches();
    }, 5 * 60 * 1000);
    if (typeof this.sweepInterval.unref === 'function') {
      this.sweepInterval.unref();
    }
  }

  getActiveBotCount(matchID?: string): number {
    if (matchID) {
      return this.matches.get(matchID)?.size ?? 0;
    }
    let total = 0;
    for (const m of this.matches.values()) {
      total += m.size;
    }
    return total;
  }

  getBotPlayerIds(matchID: string): Set<string> {
    const bots = this.matches.get(matchID);
    return bots ? new Set(bots.keys()) : new Set();
  }

  isBotCredentials(
    matchID: string,
    playerID: string,
    credentials?: string
  ): boolean {
    if (!credentials) return false;
    const session = this.matches.get(matchID)?.get(playerID);
    return Boolean(session && session.credentials === credentials);
  }

  isSeatTakenOver(matchID: string, playerID: string): boolean {
    return Boolean(this.matches.get(matchID)?.get(playerID)?.isTakeover);
  }

  private async verifyHostInLobby(
    matchID: string,
    hostCredentials?: string
  ): Promise<GameState> {
    if (!hostCredentials) {
      throw new BotApiError(401, '缺少房主認證資訊（hostCredentials）');
    }

    const fetched = await Promise.resolve(
      this.db.fetch(matchID, { metadata: true, state: true })
    );
    const metadata = fetched?.metadata;
    const state = fetched?.state;

    if (!metadata || !state) {
      throw new BotApiError(404, '找不到指定的遊戲房間');
    }

    const G = state.G as GameState | undefined;
    if (!G || G.phase !== 'LOBBY') {
      throw new BotApiError(409, '僅可在等待大廳（LOBBY）階段調整電腦席位');
    }

    const hostId = getHostPlayerId(G);
    const hostMeta = metadata.players?.[Number(hostId)];
    if (!hostMeta || !hostMeta.credentials || hostMeta.credentials !== hostCredentials) {
      throw new BotApiError(403, '僅房主可管理此房間的電腦玩家');
    }

    return G;
  }

  async addBot(
    matchID: string,
    hostCredentials: string | undefined,
    options: AddBotOptions = {}
  ): Promise<BotInfo> {
    const G = await this.verifyHostInLobby(matchID, hostCredentials);

    const match = await this.lobbyClient.getMatch(LORENZO_GAME_NAME, matchID);
    let targetSeat =
      options.seatId !== undefined
        ? match.players.find((p) => String(p.id) === String(options.seatId))
        : match.players.find((p) => !p.name);

    if (!targetSeat) {
      throw new BotApiError(409, '目前沒有可用的空席可加入電腦');
    }
    if (targetSeat.name) {
      throw new BotApiError(409, `席位 ${targetSeat.id} 已被佔用`);
    }

    const seatId = String(targetSeat.id);
    const currentHostId = getHostPlayerId(G);
    if (seatId === currentHostId) {
      throw new BotApiError(400, `無法將房主席位（${currentHostId}）設為電腦`);
    }

    const matchBots = this.getOrCreateMatchMap(matchID);
    const usedNames = new Set<string>(
      Object.values(G.players).map((p) => p.name)
    );
    for (const b of matchBots.values()) usedNames.add(b.name);

    const usedArchetypes = new Set<BotArchetype>();
    for (const b of matchBots.values()) {
      usedArchetypes.add(b.config.archetype);
    }

    const botName = pickBotName(usedNames, seatId);
    const difficulty: BotDifficulty = isValidDifficulty(options.difficulty)
      ? options.difficulty
      : 'standard';
    const archetype: BotArchetype = resolveArchetype(
      options.archetype,
      usedArchetypes
    );
    const thinkDelayMs =
      typeof options.thinkDelayMs === 'number' && options.thinkDelayMs >= 0
        ? options.thinkDelayMs
        : this.roomThinkDelayMs.get(matchID) ?? DEFAULT_THINK_DELAY_MS;
    this.roomThinkDelayMs.set(matchID, thinkDelayMs);

    const config: BotConfig = { difficulty, archetype, thinkDelayMs };

    const { playerCredentials } = await this.lobbyClient.joinMatch(
      LORENZO_GAME_NAME,
      matchID,
      {
        playerID: seatId,
        playerName: botName,
      }
    );

    const session = new BotSession({
      serverUrl: this.serverUrl,
      matchID,
      playerID: seatId,
      credentials: playerCredentials,
      name: botName,
      config,
      onGameOver: () => this.scheduleMatchCleanup(matchID),
    });

    try {
      await session.start();
    } catch (err) {
      session.stop();
      // 若連線啟動失敗，釋放 Lobby 佔位避免幽靈席位
      await this.lobbyClient
        .leaveMatch(LORENZO_GAME_NAME, matchID, {
          playerID: seatId,
          credentials: playerCredentials,
        })
        .catch(() => {});
      throw err;
    }

    matchBots.set(seatId, session);
    return { playerID: seatId, name: botName, config };
  }

  async updateBot(
    matchID: string,
    playerID: string,
    hostCredentials: string | undefined,
    patch: UpdateBotOptions
  ): Promise<BotInfo> {
    await this.verifyHostInLobby(matchID, hostCredentials);

    const matchBots = this.matches.get(matchID);
    const session = matchBots?.get(playerID);
    if (!session) {
      throw new BotApiError(404, `找不到席位 ${playerID} 的電腦玩家`);
    }

    const usedArchetypes = new Set<BotArchetype>();
    if (matchBots) {
      for (const [id, b] of matchBots.entries()) {
        if (id !== playerID) usedArchetypes.add(b.config.archetype);
      }
    }

    const nextConfig: BotConfig = {
      difficulty: isValidDifficulty(patch.difficulty)
        ? patch.difficulty
        : session.config.difficulty,
      archetype:
        patch.archetype === 'random'
          ? resolveArchetype('random', usedArchetypes)
          : isValidArchetype(patch.archetype)
          ? patch.archetype
          : session.config.archetype,
      thinkDelayMs:
        typeof patch.thinkDelayMs === 'number' && patch.thinkDelayMs >= 0
          ? patch.thinkDelayMs
          : session.config.thinkDelayMs,
    };

    session.updateConfig(nextConfig);
    if (typeof nextConfig.thinkDelayMs === 'number') {
      this.roomThinkDelayMs.set(matchID, nextConfig.thinkDelayMs);
    }
    return {
      playerID,
      name: session.name,
      config: nextConfig,
    };
  }

  async removeBot(
    matchID: string,
    playerID: string,
    hostCredentials: string | undefined
  ): Promise<{ removed: true; playerID: string }> {
    await this.verifyHostInLobby(matchID, hostCredentials);

    const matchBots = this.matches.get(matchID);
    const session = matchBots?.get(playerID);
    if (!session) {
      throw new BotApiError(404, `找不到席位 ${playerID} 的電腦玩家`);
    }

    await session.unregisterAndStop();
    await this.lobbyClient.leaveMatch(LORENZO_GAME_NAME, matchID, {
      playerID,
      credentials: session.credentials,
    });

    matchBots?.delete(playerID);
    if (matchBots && matchBots.size === 0) {
      this.matches.delete(matchID);
    }

    return { removed: true, playerID };
  }

  async fillEmptySeats(
    matchID: string,
    hostCredentials: string | undefined,
    options: Omit<AddBotOptions, 'seatId'> = {}
  ): Promise<{ added: BotInfo[] }> {
    await this.verifyHostInLobby(matchID, hostCredentials);
    const match = await this.lobbyClient.getMatch(LORENZO_GAME_NAME, matchID);
    const currentHostId = getHostPlayerId(
      (await Promise.resolve(this.db.fetch(matchID, { state: true })))?.state
        ?.G as GameState
    );
    const openSeats = match.players.filter(
      (p) => !p.name && String(p.id) !== currentHostId
    );

    const added: BotInfo[] = [];
    for (const seat of openSeats) {
      const info = await this.addBot(matchID, hostCredentials, {
        ...options,
        seatId: String(seat.id),
      });
      added.push(info);
    }
    return { added };
  }

  /**
   * 玩家斷線時啟動寬限計時器（預設 3 分鐘），期滿未重連自動由 AI 接管
   */
  async scheduleDisconnectTakeover(
    matchID: string,
    playerID: string
  ): Promise<void> {
    const key = `${matchID}:${playerID}`;
    if (this.disconnectTimers.has(key)) return;
    if (this.matches.get(matchID)?.has(playerID)) return;

    const fetched = await Promise.resolve(
      this.db.fetch(matchID, { state: true })
    );
    const G = fetched?.state?.G as GameState | undefined;
    if (!G || G.phase === 'LOBBY' || G.phase === 'GAME_OVER') return;
    const player = G.players[playerID];
    if (!player || player.isBot) return;

    const timer = setTimeout(() => {
      this.disconnectTimers.delete(key);
      void this.takeoverSeat(matchID, playerID).catch((err) => {
        console.error(
          `[ServerBotManager] 斷線自動接管失敗 (match=${matchID}, player=${playerID}):`,
          err
        );
      });
    }, this.disconnectGraceMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.disconnectTimers.set(key, timer);
  }

  cancelDisconnectTakeover(matchID: string, playerID: string): void {
    const key = `${matchID}:${playerID}`;
    const timer = this.disconnectTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(key);
    }
  }

  /**
   * 立即以 AI 接管指定真人席位（不釋放 Lobby 席位，保留原玩家憑證以便重連取回）
   */
  async takeoverSeat(matchID: string, playerID: string): Promise<BotInfo | null> {
    this.cancelDisconnectTakeover(matchID, playerID);

    const existing = this.matches.get(matchID)?.get(playerID);
    if (existing) {
      return {
        playerID,
        name: existing.name,
        config: existing.config,
      };
    }

    const fetched = await Promise.resolve(
      this.db.fetch(matchID, { state: true, metadata: true })
    );
    const G = fetched?.state?.G as GameState | undefined;
    const metadata = fetched?.metadata;
    if (!G || !metadata || G.phase === 'LOBBY' || G.phase === 'GAME_OVER') {
      return null;
    }

    const player = G.players[playerID];
    const seatIdx = Number(playerID);
    const seatMeta = metadata.players?.[seatIdx];
    if (!player || !seatMeta) {
      return null;
    }

    // 保留原玩家憑證並簽發獨立 Bot 憑證（雙憑證並存，支援原玩家隨時重連取回）
    const existingData =
      seatMeta.data && typeof seatMeta.data === 'object'
        ? (seatMeta.data as Record<string, unknown>)
        : {};
    const humanCredentials =
      typeof existingData.humanCredentials === 'string'
        ? existingData.humanCredentials
        : seatMeta.credentials;
    const botCredentials = `bot_${randomUUID()}`;
    seatMeta.data = {
      ...existingData,
      humanCredentials,
      botCredentials,
      takenOverAt: Date.now(),
    };
    await Promise.resolve(this.db.setMetadata(matchID, metadata));

    const archetype = inferArchetypeFromPlayerState(player);
    const thinkDelayMs =
      this.roomThinkDelayMs.get(matchID) ?? DEFAULT_THINK_DELAY_MS;
    const config: BotConfig = {
      difficulty: 'standard',
      archetype,
      thinkDelayMs,
    };

    const session = new BotSession({
      serverUrl: this.serverUrl,
      matchID,
      playerID,
      credentials: botCredentials,
      name: player.name,
      config,
      isTakeover: true,
      onGameOver: () => this.scheduleMatchCleanup(matchID),
    });

    const matchBots = this.getOrCreateMatchMap(matchID);
    matchBots.set(playerID, session);

    try {
      await session.start();
    } catch (err) {
      matchBots.delete(playerID);
      session.stop();
      throw err;
    }

    return {
      playerID,
      name: player.name,
      config,
    };
  }

  /**
   * 原玩家重連時停止接管 AI 並歸還控制權
   */
  async reclaimSeat(matchID: string, playerID: string): Promise<boolean> {
    this.cancelDisconnectTakeover(matchID, playerID);
    const matchBots = this.matches.get(matchID);
    const session = matchBots?.get(playerID);
    if (!session || !session.isTakeover) {
      return false;
    }

    matchBots?.delete(playerID);
    if (matchBots && matchBots.size === 0) {
      this.matches.delete(matchID);
    }

    try {
      await session.releaseAndStop();
    } catch {
      session.stop();
    }

    const fetched = await Promise.resolve(
      this.db.fetch(matchID, { metadata: true })
    );
    const metadata = fetched?.metadata;
    const seatMeta = metadata?.players?.[Number(playerID)];
    if (metadata && seatMeta && seatMeta.data && typeof seatMeta.data === 'object') {
      const nextData = { ...(seatMeta.data as Record<string, unknown>) };
      delete nextData.botCredentials;
      delete nextData.takenOverAt;
      seatMeta.data = nextData;
      await Promise.resolve(this.db.setMetadata(matchID, metadata));
    }

    return true;
  }

  scheduleMatchCleanup(
    matchID: string,
    delayMs = GAME_OVER_CLEANUP_DELAY_MS
  ): void {
    if (this.cleanupTimers.has(matchID)) return;
    const timer = setTimeout(() => {
      this.cleanupTimers.delete(matchID);
      this.destroyMatchBots(matchID);
    }, delayMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.cleanupTimers.set(matchID, timer);
  }

  destroyMatchBots(matchID: string): void {
    const timer = this.cleanupTimers.get(matchID);
    if (timer) {
      clearTimeout(timer);
      this.cleanupTimers.delete(matchID);
    }
    const prefix = `${matchID}:`;
    for (const [key, t] of this.disconnectTimers.entries()) {
      if (key.startsWith(prefix)) {
        clearTimeout(t);
        this.disconnectTimers.delete(key);
      }
    }
    this.roomThinkDelayMs.delete(matchID);
    const matchBots = this.matches.get(matchID);
    if (!matchBots) return;
    for (const session of matchBots.values()) {
      session.stop();
    }
    matchBots.clear();
    this.matches.delete(matchID);
  }

  destroyAll(): void {
    clearInterval(this.sweepInterval);
    for (const matchID of Array.from(this.matches.keys())) {
      this.destroyMatchBots(matchID);
    }
    for (const timer of this.cleanupTimers.values()) {
      clearTimeout(timer);
    }
    this.cleanupTimers.clear();
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
  }

  private getOrCreateMatchMap(matchID: string): Map<string, BotSession> {
    let map = this.matches.get(matchID);
    if (!map) {
      map = new Map<string, BotSession>();
      this.matches.set(matchID, map);
    }
    return map;
  }

  private sweepIdleMatches(): void {
    const now = Date.now();
    for (const [matchID, matchBots] of this.matches.entries()) {
      let latestActivity = 0;
      for (const session of matchBots.values()) {
        if (session.lastActivityAt > latestActivity) {
          latestActivity = session.lastActivityAt;
        }
      }
      if (now - latestActivity > this.idleTtlMs) {
        console.log(
          `[ServerBotManager] 回收閒置逾時房間之電腦連線：match=${matchID}`
        );
        this.destroyMatchBots(matchID);
      }
    }
  }
}
