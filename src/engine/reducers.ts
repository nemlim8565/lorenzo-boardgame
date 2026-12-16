import { getCardById, getCardsByColorAndPeriod } from './cards';
import { getExcommunicationsByPeriod } from './excommunications';
import {
  ALL_LEADERS,
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
} from './leaders';
import {
  COUNCIL_PRIVILEGE_OPTIONS,
  DEFAULT_PERSONAL_BONUS_TILE,
} from './mockCards';
import {
  applyResourceGainPenalties,
  calculateActionValue,
  getPlayerExcommunicationTiles,
  getVaticanSupportBonusVp,
  hasDoubleCardImmediateResources,
  hasNoTowerFloorBonus,
  hasPlayableOrActivatableLeader,
  hasSkipFirstTurnPenalty,
} from './modifiers';
import {
  ADVANCED_PERSONAL_BONUS_TILES,
  getPersonalBonusTileById,
} from './personalBonusTiles';
import type {
  ActionDraft,
  BotConfig,
  CardColor,
  CardEffect,
  ColoredDie,
  CostDiscount,
  CouncilPrivilegeOptionId,
  DieColor,
  FloorNumber,
  GameState,
  PendingAction,
  Period,
  PlayerColor,
  PlayerScoreBreakdown,
  PlayerState,
  ResourceBundle,
  ResourceType,
  RngFn,
  RoomSettings,
  RoundNumber,
  TowerFloor,
} from './types';
import {
  type BonusTowerSelection,
  canEnterCouncilPalace,
  validateAction,
  validateBonusTowerAction,
} from './validators';

export const CARD_COLORS: CardColor[] = [
  'territory',
  'character',
  'building',
  'venture',
];

export const ALL_WORKERS: DieColor[] = ['black', 'white', 'orange', 'neutral'];
export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];
export const INITIAL_COINS_BY_ORDER = [5, 6, 7, 8] as const;

export const TERRITORY_ENDGAME_VP = [0, 0, 0, 1, 4, 10, 20] as const;
export const CHARACTER_ENDGAME_VP = [0, 1, 3, 6, 10, 15, 21] as const;

export const VATICAN_FAITH_REQUIREMENT: Record<Period, number> = {
  1: 3,
  2: 4,
  3: 5,
};

// 官方《輝煌的羅倫佐》信仰軌對照表（0~15+ FP）
export const FAITH_TRACK_VP = [
  0, 1, 2, 3, 4, 5, 7, 9, 11, 13, 15, 17, 19, 22, 25, 30,
] as const;

export const TOWER_FLOOR_BONUSES: Record<
  CardColor,
  Partial<Record<FloorNumber, ResourceBundle>>
> = {
  territory: { 3: { wood: 1 }, 4: { wood: 2 } },
  character: { 3: { stone: 1 }, 4: { stone: 2 } },
  building: { 3: { military: 1 }, 4: { military: 2 } },
  venture: { 3: { coin: 1 }, 4: { coin: 2 } },
};

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  useAdvancedRules: false,
  timerMode: 'NONE',
  baseTurnSeconds: 90,
  initialTimeBankSeconds: 600,
  periodTimeBankBonusSeconds: 180,
  extendSeconds: 60,
  maxExtendsPerTurn: 2,
  showLiveEstimatedScore: false,
};

export interface ActionExecutionResult {
  ok: boolean;
  state: GameState;
  error?: string;
  reasons?: string[];
}

export interface CreateInitialStateOptions {
  matchId?: string;
  playerIds: string[];
  playerNames?: Record<string, string>;
  settings?: Partial<RoomSettings>;
  excommunicationTiles?: [string, string, string];
  startInLobby?: boolean;
  randomizeTurnOrder?: boolean;
  rng?: RngFn;
}

function cloneState(state: GameState): GameState {
  // 使用 JSON 深拷貝而非 structuredClone，確保傳入 boardgame.io Immer Proxy 時不會拋出 DataCloneError
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function shuffle<T>(items: T[], rng: RngFn): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function rollDie(rng: RngFn): number {
  return Math.floor(rng() * 6) + 1;
}

export function getFaithTrackVp(faith: number): number {
  if (faith <= 0) return 0;
  if (faith >= FAITH_TRACK_VP.length) {
    return FAITH_TRACK_VP[FAITH_TRACK_VP.length - 1];
  }
  return FAITH_TRACK_VP[faith];
}

function addResourcesRaw(
  target: Record<ResourceType, number>,
  bundle: ResourceBundle
): void {
  for (const [key, amount] of Object.entries(bundle)) {
    const res = key as ResourceType;
    if (!amount) continue;
    target[res] = Math.max(0, target[res] + amount);
  }
}

function grantResourcesWithPenalties(
  state: GameState,
  player: PlayerState,
  bundle: ResourceBundle
): ResourceBundle {
  const adjusted = applyResourceGainPenalties(state, player.id, bundle);
  addResourcesRaw(player.resources, adjusted);
  return adjusted;
}

function addToBundle(target: ResourceBundle, bundle: ResourceBundle): void {
  for (const [key, amount] of Object.entries(bundle)) {
    const res = key as ResourceType;
    if (!amount) continue;
    target[res] = (target[res] ?? 0) + amount;
  }
}

function scaleBundle(bundle: ResourceBundle, factor: number): ResourceBundle {
  if (factor <= 0) return {};
  const scaled: ResourceBundle = {};
  for (const [k, v] of Object.entries(bundle)) {
    if (v && v > 0) {
      scaled[k as ResourceType] = v * factor;
    }
  }
  return scaled;
}

function canAfford(
  resources: Record<ResourceType, number>,
  cost: ResourceBundle
): boolean {
  for (const [key, amount] of Object.entries(cost)) {
    const res = key as ResourceType;
    if (!amount) continue;
    if (resources[res] < amount) return false;
  }
  return true;
}

function payResources(
  resources: Record<ResourceType, number>,
  cost: ResourceBundle
): void {
  for (const [key, amount] of Object.entries(cost)) {
    const res = key as ResourceType;
    if (!amount) continue;
    resources[res] = Math.max(0, resources[res] - amount);
  }
}

function pushLog(state: GameState, message: string, playerId?: string): void {
  state.actionLog.push({
    id: `log_${state.actionLog.length + 1}`,
    round: state.round,
    playerId,
    message,
  });
}

function makePendingId(state: GameState, prefix: string, seq: number): string {
  return `pa_${prefix}_r${state.round}_l${state.actionLog.length}_${seq}_${state.pendingActions.length}`;
}

function createEmptyTowers(): Record<CardColor, TowerFloor[]> {
  const requiredValues: [1, 3, 5, 7] = [1, 3, 5, 7];
  const floors: FloorNumber[] = [1, 2, 3, 4];
  const towers = {} as Record<CardColor, TowerFloor[]>;

  for (const color of CARD_COLORS) {
    towers[color] = floors.map((floor, idx) => ({
      floor,
      requiredValue: requiredValues[idx],
      cardId: null,
      worker: null,
      floorBonus: TOWER_FLOOR_BONUSES[color][floor],
    }));
  }
  return towers;
}

function buildPeriodDecks(
  rng: RngFn
): Record<CardColor, Record<Period, string[]>> {
  // 完整 96 張發展卡：每色每時期 8 張洗牌（2 輪各翻 4 張，絕不重複）
  const decks = {} as Record<CardColor, Record<Period, string[]>>;
  for (const color of CARD_COLORS) {
    decks[color] = {
      1: shuffle(
        getCardsByColorAndPeriod(color, 1).map((c) => c.id),
        rng
      ),
      2: shuffle(
        getCardsByColorAndPeriod(color, 2).map((c) => c.id),
        rng
      ),
      3: shuffle(
        getCardsByColorAndPeriod(color, 3).map((c) => c.id),
        rng
      ),
    };
  }
  return decks;
}

function drawExcommunicationTiles(rng: RngFn): [string, string, string] {
  const pick = (period: Period): string => {
    const pool = getExcommunicationsByPeriod(period);
    return pool[Math.floor(rng() * pool.length)].id;
  };
  return [pick(1), pick(2), pick(3)];
}

function randomizeInitialTurnOrder(state: GameState, rng: RngFn): void {
  state.turnOrder = shuffle(state.turnOrder, rng);
  state.turnOrder.forEach((pid, idx) => {
    state.players[pid].resources.coin = INITIAL_COINS_BY_ORDER[idx];
  });
  const orderSummary = state.turnOrder
    .map(
      (pid, idx) =>
        `${idx + 1}. ${state.players[pid].name}（${INITIAL_COINS_BY_ORDER[idx]}金）`
    )
    .join(' → ');
  pushLog(state, `隨機抽籤決定初始行動順位：${orderSummary}`);
}

function initializeAdvancedSetupDraft(state: GameState, rng: RngFn): GameState {
  const playerIds = state.turnOrder;
  const shuffledLeaders = shuffle(
    ALL_LEADERS.map((l) => l.id),
    rng
  );
  const leaderPacks: Record<string, string[]> = {};
  const leaderPendingPicks: Record<string, string | null> = {};
  playerIds.forEach((pid, idx) => {
    leaderPacks[pid] = shuffledLeaders.slice(idx * 4, idx * 4 + 4);
    leaderPendingPicks[pid] = null;
  });

  state.phase = 'SETUP_DRAFT';
  state.setupDraft = {
    stage: 'BONUS_TILE',
    bonusTileOrder: [...playerIds].reverse(),
    bonusTileTurnIndex: 0,
    availableBonusTileIds: ADVANCED_PERSONAL_BONUS_TILES.map((t) => t.id),
    leaderDraftRound: 1,
    leaderPacks,
    leaderPendingPicks,
  };
  pushLog(
    state,
    '進入進階模式開局準備：依反向順位挑選個人獎勵板塊，接著進行領袖卡私密輪抽'
  );
  return state;
}
function createEmptyBoardSpaces(): GameState['boardSpaces'] {
  return {
    harvestSingle: null,
    harvestSingleExtra: [],
    harvestMulti: [],
    productionSingle: null,
    productionSingleExtra: [],
    productionMulti: [],
    councilPalace: [],
    market: [null, null, null, null],
    marketExtra: [[], [], [], []],
  };
}

const BASIC_MATERIAL_KEYS: ResourceType[] = ['wood', 'stone', 'coin', 'servant'];

function applyDoubleBasicResourcesIfSantaRita(
  state: GameState,
  playerId: string,
  bundle: ResourceBundle,
  isCardImmediate: boolean
): ResourceBundle {
  if (!isCardImmediate || !hasDoubleCardImmediateResources(state, playerId)) {
    return bundle;
  }
  const doubled: ResourceBundle = { ...bundle };
  for (const res of BASIC_MATERIAL_KEYS) {
    const val = doubled[res];
    if (val && val > 0) {
      doubled[res] = val * 2;
    }
  }
  return doubled;
}

// 通用資料驅動效果解析器（EffectResolver）：禁止依單卡 ID 硬編碼 if/else
function resolveImmediateEffects(
  state: GameState,
  player: PlayerState,
  effects: CardEffect[],
  sourceName: string,
  isCardImmediate = false
): void {
  const newlyQueued: PendingAction[] = [];

  // 階段一：優先完整結算並發放所有「立即入帳」資源與點數，確保玩家資源池先更新
  effects.forEach((effect) => {
    switch (effect.kind) {
      case 'gain_resources': {
        // 依原版 FAQ：聖麗塔翻倍與第 1 時期減產絕罰同時存在時，先套用減產（每次獲得各少 1），再將基礎資源（木/石/金/僕）翻倍
        const penalized = applyResourceGainPenalties(
          state,
          player.id,
          effect.resources
        );
        const effectiveBundle = applyDoubleBasicResourcesIfSantaRita(
          state,
          player.id,
          penalized,
          isCardImmediate
        );
        addResourcesRaw(player.resources, effectiveBundle);
        break;
      }
      case 'gain_per_card': {
        const count = player.cards[effect.targetColor].length;
        if (count > 0) {
          grantResourcesWithPenalties(
            state,
            player,
            scaleBundle(effect.gain, count)
          );
        }
        break;
      }
      case 'gain_per_resource': {
        const units = Math.floor(
          player.resources[effect.sourceResource] / effect.step
        );
        if (units > 0) {
          grantResourcesWithPenalties(
            state,
            player,
            scaleBundle(effect.gain, units)
          );
        }
        break;
      }
      default:
        break;
    }
  });

  // 階段二：再收集互動型連鎖項目，並強制排序使「議會特權（拿資源）」優先於「免費高塔／收成／生產」
  effects.forEach((effect, idx) => {
    switch (effect.kind) {
      case 'council_privilege': {
        newlyQueued.push({
          id: makePendingId(state, 'priv', idx),
          playerId: player.id,
          type: 'COUNCIL_PRIVILEGE',
          payload: {
            count: effect.count,
            mustBeDifferent: effect.mustBeDifferent,
            sourceName,
          },
        });
        break;
      }
      case 'bonus_tower_action': {
        newlyQueued.push({
          id: makePendingId(state, 'btower', idx),
          playerId: player.id,
          type: 'BONUS_TOWER_ACTION',
          payload: {
            allowedColors: effect.allowedColors,
            baseValue: effect.baseValue,
            discount: effect.discount,
            sourceName,
          },
        });
        break;
      }
      case 'bonus_harvest': {
        newlyQueued.push({
          id: makePendingId(state, 'bharvest', idx),
          playerId: player.id,
          type: 'BONUS_HARVEST',
          payload: {
            baseValue: effect.baseValue,
            sourceName,
          },
        });
        break;
      }
      case 'bonus_production': {
        newlyQueued.push({
          id: makePendingId(state, 'bprod', idx),
          playerId: player.id,
          type: 'BONUS_PRODUCTION',
          payload: {
            baseValue: effect.baseValue,
            sourceName,
          },
        });
        break;
      }
      default:
        break;
    }
  });

  // 議會特權（拿取資源）永遠排在免費高塔／收成／生產之前，讓玩家先領完資源再執行免費行動
  const pendingPriority = (pa: PendingAction): number =>
    pa.type === 'COUNCIL_PRIVILEGE' ? 0 : 1;
  newlyQueued.sort((a, b) => pendingPriority(a) - pendingPriority(b));

  // 推入連鎖動作堆疊頂端（子連鎖優先於外層未處理項目）
  if (newlyQueued.length > 0) {
    state.pendingActions.unshift(...newlyQueued);
  }
}

function executeHarvestEffects(
  state: GameState,
  player: PlayerState,
  finalValue: number
): string[] {
  const tile = getPersonalBonusTileById(player.personalBonusTileId);
  grantResourcesWithPenalties(state, player, tile.harvestGain);

  const triggeredNames: string[] = [];
  for (const cardId of player.cards.territory) {
    const card = getCardById(cardId);
    if (
      card &&
      card.activationValue !== undefined &&
      finalValue >= card.activationValue
    ) {
      triggeredNames.push(card.name);
      resolveImmediateEffects(state, player, card.permanentEffects, card.name);
    }
  }
  return triggeredNames;
}

function executeProductionEffects(
  state: GameState,
  player: PlayerState,
  finalValue: number,
  productionChoices?: Record<string, number | null>
): string[] {
  // 嚴格執行「生產暫存區（Production Buffer）」：
  // 建築 A 產出的資源先寫入暫存區，不可支付同一輪建築 B 的轉換費用，全部確認後才併入玩家資源庫
  const productionBuffer: ResourceBundle = {};
  const tile = getPersonalBonusTileById(player.personalBonusTileId);
  const personalGain = applyResourceGainPenalties(
    state,
    player.id,
    tile.productionGain
  );
  addToBundle(productionBuffer, personalGain);

  const triggeredNames: string[] = [];
  const newlyQueued: PendingAction[] = [];

  player.cards.building.forEach((cardId, cardIdx) => {
    const card = getCardById(cardId);
    if (
      !card ||
      card.activationValue === undefined ||
      finalValue < card.activationValue
    ) {
      return;
    }

    const choiceKey =
      productionChoices && `${cardId}#${cardIdx}` in productionChoices
        ? `${cardId}#${cardIdx}`
        : cardId;
    const explicitChoice =
      productionChoices && choiceKey in productionChoices
        ? productionChoices[choiceKey]
        : undefined;

    for (const effect of card.permanentEffects) {
      if (effect.kind === 'gain_resources') {
        const adjusted = applyResourceGainPenalties(
          state,
          player.id,
          effect.resources
        );
        addToBundle(productionBuffer, adjusted);
        triggeredNames.push(card.name);
      } else if (effect.kind === 'gain_per_card') {
        const count = player.cards[effect.targetColor].length;
        if (count > 0) {
          const adjusted = applyResourceGainPenalties(
            state,
            player.id,
            scaleBundle(effect.gain, count)
          );
          addToBundle(productionBuffer, adjusted);
          triggeredNames.push(card.name);
        }
      } else if (effect.kind === 'council_privilege') {
        newlyQueued.push({
          id: makePendingId(state, 'prodpriv_direct', cardIdx),
          playerId: player.id,
          type: 'COUNCIL_PRIVILEGE',
          payload: {
            count: effect.count,
            mustBeDifferent: effect.mustBeDifferent,
            sourceName: card.name,
          },
        });
        triggeredNames.push(card.name);
      } else if (effect.kind === 'convert') {
        if (explicitChoice === null) {
          // 玩家明確選擇本次不發動此建築轉換
          continue;
        }
        const chosenOption =
          explicitChoice !== undefined
            ? effect.options[explicitChoice]
            : effect.options.find((opt) =>
                canAfford(player.resources, opt.cost)
              );

        if (chosenOption && canAfford(player.resources, chosenOption.cost)) {
          payResources(player.resources, chosenOption.cost);
          const adjustedGain = applyResourceGainPenalties(
            state,
            player.id,
            chosenOption.gain
          );
          addToBundle(productionBuffer, adjustedGain);
          if (chosenOption.privilegeCount && chosenOption.privilegeCount > 0) {
            newlyQueued.push({
              id: makePendingId(state, 'prodpriv', cardIdx),
              playerId: player.id,
              type: 'COUNCIL_PRIVILEGE',
              payload: {
                count: chosenOption.privilegeCount,
                mustBeDifferent: true,
                sourceName: card.name,
              },
            });
          }
          triggeredNames.push(`${card.name}(${chosenOption.label})`);
        }
      }
    }
  });

  // 全部建築確認完畢後才統一合併暫存區進入玩家資源庫
  addResourcesRaw(player.resources, productionBuffer);

  if (newlyQueued.length > 0) {
    state.pendingActions.unshift(...newlyQueued);
  }

  return triggeredNames;
}

export function createInitialState(
  options: CreateInitialStateOptions
): GameState {
  const {
    matchId = 'local-match',
    playerIds,
    playerNames = {},
    settings: partialSettings = {},
    excommunicationTiles,
    startInLobby = false,
    randomizeTurnOrder = false,
    rng = Math.random,
  } = options;

  if (playerIds.length < 2 || playerIds.length > 4) {
    throw new Error('玩家人數必須為 2 至 4 人');
  }

  const settings: RoomSettings = {
    ...DEFAULT_ROOM_SETTINGS,
    ...partialSettings,
  };

  const players: Record<string, PlayerState> = {};
  playerIds.forEach((id, index) => {
    players[id] = {
      id,
      name: playerNames[id] ?? `玩家 ${index + 1}`,
      color: PLAYER_COLORS[index],
      resources: {
        wood: 2,
        stone: 2,
        servant: 3,
        coin: INITIAL_COINS_BY_ORDER[index],
        vp: 0,
        military: 0,
        faith: 0,
      },
      availableWorkers: [...ALL_WORKERS],
      cards: {
        territory: [],
        character: [],
        building: [],
        venture: [],
      },
      excommunicatedPeriods: [],
      personalBonusTileId: DEFAULT_PERSONAL_BONUS_TILE.id,
      leaders: [],
      timeBankRemaining: settings.initialTimeBankSeconds,
      skippedFirstTurnThisRound: false,
    };
  });

  const baseState: GameState = {
    matchId,
    settings,
    period: 1,
    round: 1,
    phase: startInLobby ? 'LOBBY' : 'ROUND_START',
    turnOrder: [...playerIds],
    currentPlayerIndex: 0,
    dice: { black: 1, white: 1, orange: 1 },
    towers: createEmptyTowers(),
    boardSpaces: createEmptyBoardSpaces(),
    excommunicationTiles: excommunicationTiles ?? drawExcommunicationTiles(rng),
    pendingActions: [],
    players,
    actionLog: [],
    decks: buildPeriodDecks(rng),
    vaticanResolvedPlayers: [],
    joinedPlayerIds: startInLobby ? [playerIds[0]] : [...playerIds],
    hostPlayerId: playerIds[0],
    turnMainActionDone: false,
  };

  if (startInLobby) {
    return baseState;
  }

  if (randomizeTurnOrder) {
    randomizeInitialTurnOrder(baseState, rng);
  }

  if (settings.useAdvancedRules) {
    return initializeAdvancedSetupDraft(baseState, rng);
  }

  return startRound(baseState, rng);
}

function resolveSkipFirstTurnIfNeeded(state: GameState): void {
  const totalPlayers = state.turnOrder.length;
  for (let tries = 0; tries < totalPlayers; tries++) {
    const pid = state.turnOrder[state.currentPlayerIndex];
    const player = state.players[pid];
    const othersHaveWorkers = state.turnOrder.some(
      (otherId) =>
        otherId !== pid && state.players[otherId].availableWorkers.length > 0
    );

    if (
      hasSkipFirstTurnPenalty(state, pid) &&
      !player.skippedFirstTurnThisRound &&
      player.availableWorkers.length === 4 &&
      othersHaveWorkers
    ) {
      player.skippedFirstTurnThisRound = true;
      pushLog(
        state,
        `${player.name} 受「遲緩受罰」影響，跳過本輪首次行動（將於本輪末補行）`,
        pid
      );
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % totalPlayers;
    } else {
      break;
    }
  }
}

export function startRound(
  inputState: GameState,
  rng: RngFn = Math.random
): GameState {
  const state = cloneState(inputState);
  state.phase = 'ROUND_START';
  state.period = Math.ceil(state.round / 2) as Period;
  state.vaticanResolvedPlayers = [];

  // 1. 依當前時期從 96 張牌庫中各翻 4 張填入四座高塔（1 樓至 4 樓）
  for (const color of CARD_COLORS) {
    const periodQueue = state.decks[color][state.period];
    for (let floorIdx = 0; floorIdx < 4; floorIdx++) {
      const nextCardId = periodQueue.shift() ?? null;
      state.towers[color][floorIdx].cardId = nextCardId;
      state.towers[color][floorIdx].worker = null;
      state.towers[color][floorIdx].extraWorkers = [];
    }
  }

  // 2. 擲三顆公用骰子
  state.dice = {
    black: rollDie(rng),
    white: rollDie(rng),
    orange: rollDie(rng),
  };

  // 3. 歸還所有玩家 4 枚家族成員並重置每輪狀態
  for (const playerId of state.turnOrder) {
    const player = state.players[playerId];
    player.availableWorkers = [...ALL_WORKERS];
    player.skippedFirstTurnThisRound = false;
    for (const leader of player.leaders) {
      leader.usedThisRound = false;
      leader.boostedDieColor = undefined;
    }
    if (
      (state.round === 3 || state.round === 5) &&
      state.settings.timerMode === 'TURN_BANK'
    ) {
      player.timeBankRemaining += state.settings.periodTimeBankBonusSeconds;
    }
  }

  state.turnMainActionDone = false;
  state.lastPlacement = undefined;
  state.currentPlayerIndex = 0;
  state.phase = 'ACTION';

  pushLog(
    state,
    `第 ${state.round} 輪（時期 ${state.period}）開始！骰子：黑 ${state.dice.black}、白 ${state.dice.white}、橘 ${state.dice.orange}`
  );

  // 若順位首家受第 2 時期「遲緩受罰 (ex_2_7)」影響，立即跳過其首次行動
  resolveSkipFirstTurnIfNeeded(state);

  return state;
}

export function calculateFinalScores(state: GameState): PlayerScoreBreakdown[] {
  const playerIds = state.turnOrder;
  const militaryValues = playerIds.map(
    (id) => state.players[id].resources.military
  );
  const uniqueDesc = Array.from(new Set(militaryValues)).sort((a, b) => b - a);
  const firstMil = uniqueDesc[0];
  const firstPlaceIds = playerIds.filter(
    (id) => state.players[id].resources.military === firstMil
  );

  const secondPlaceIds =
    firstPlaceIds.length === 1 && uniqueDesc.length >= 2
      ? playerIds.filter(
          (id) => state.players[id].resources.military === uniqueDesc[1]
        )
      : [];

  const scores: PlayerScoreBreakdown[] = playerIds.map(
    (playerId, turnOrderIndex) => {
      const player = state.players[playerId];
      const excommTiles = getPlayerExcommunicationTiles(state, playerId);

      const inGameVp = player.resources.vp;
      const period3FaithVp = player.period3FaithVp ?? 0;
      const baseInGameVp = inGameVp - period3FaithVp;
      let territoryVp =
        TERRITORY_ENDGAME_VP[Math.min(6, player.cards.territory.length)];
      let characterVp =
        CHARACTER_ENDGAME_VP[Math.min(6, player.cards.character.length)];
      let ventureVp = player.cards.venture.reduce((sum, cardId) => {
        const card = getCardById(cardId);
        return sum + (card?.endGameVp ?? 0);
      }, 0);

      let militaryVp = 0;
      if (firstPlaceIds.includes(playerId)) {
        militaryVp = 5;
      } else if (secondPlaceIds.includes(playerId)) {
        militaryVp = 2;
      }

      const totalBasicResources =
        player.resources.wood +
        player.resources.stone +
        player.resources.servant +
        player.resources.coin;
      const resourceVp = Math.floor(totalBasicResources / 5);

      let excommunicationPenaltyVp = 0;
      const excommunicatedCategories: NonNullable<
        PlayerScoreBreakdown['excommunicatedCategories']
      > = {};

      // 資料驅動套用第 3 時期教會懲罰板塊（7 種終局計分懲罰）
      for (const tile of excommTiles) {
        const eff = tile.effect;
        if (eff.kind === 'no_endgame_vp_for_color') {
          if (eff.color === 'territory') {
            if (territoryVp > 0) excommunicatedCategories.territory = territoryVp;
            territoryVp = 0;
          }
          if (eff.color === 'character') {
            if (characterVp > 0) excommunicatedCategories.character = characterVp;
            characterVp = 0;
          }
          if (eff.color === 'venture') {
            if (ventureVp > 0) excommunicatedCategories.venture = ventureVp;
            ventureVp = 0;
          }
        } else if (eff.kind === 'endgame_vp_loss_per_vp') {
          excommunicationPenaltyVp -= Math.floor(inGameVp / eff.step);
        } else if (eff.kind === 'endgame_vp_loss_per_military') {
          excommunicationPenaltyVp -= Math.floor(
            player.resources.military / eff.step
          );
        } else if (eff.kind === 'endgame_vp_loss_per_building_wood_stone') {
          let woodStoneSum = 0;
          for (const cid of player.cards.building) {
            const card = getCardById(cid);
            if (!card?.cost) continue;
            woodStoneSum += (card.cost.wood ?? 0) + (card.cost.stone ?? 0);
          }
          excommunicationPenaltyVp -= woodStoneSum;
        } else if (eff.kind === 'endgame_vp_loss_per_resource') {
          excommunicationPenaltyVp -= totalBasicResources;
        }
      }

      const totalVp =
        inGameVp +
        territoryVp +
        characterVp +
        ventureVp +
        militaryVp +
        resourceVp +
        excommunicationPenaltyVp;

      const hasExcommCategories = Object.keys(excommunicatedCategories).length > 0;

      return {
        playerId,
        playerName: player.name,
        rank: 0,
        turnOrderIndex,
        inGameVp,
        baseInGameVp,
        period3FaithVp,
        territoryVp,
        characterVp,
        ventureVp,
        militaryVp,
        resourceVp,
        excommunicationPenaltyVp,
        ...(hasExcommCategories ? { excommunicatedCategories } : {}),
        totalVp,
      };
    }
  );

  scores.sort((a, b) => {
    if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
    return a.turnOrderIndex - b.turnOrderIndex;
  });

  scores.forEach((entry, idx) => {
    entry.rank = idx + 1;
  });

  return scores;
}

export function reorderTurnOrder(
  currentOrder: string[],
  councilPalace: { playerId: string }[]
): string[] {
  const nextOrder: string[] = [];
  for (const placed of councilPalace) {
    if (!nextOrder.includes(placed.playerId)) {
      nextOrder.push(placed.playerId);
    }
  }
  for (const playerId of currentOrder) {
    if (!nextOrder.includes(playerId)) {
      nextOrder.push(playerId);
    }
  }
  return nextOrder;
}

function endRound(state: GameState, rng: RngFn): GameState {
  state.phase = 'ROUND_END';

  for (const color of CARD_COLORS) {
    for (const floor of state.towers[color]) {
      floor.cardId = null;
      floor.worker = null;
    }
  }

  state.turnOrder = reorderTurnOrder(
    state.turnOrder,
    state.boardSpaces.councilPalace
  );

  state.boardSpaces = createEmptyBoardSpaces();

  pushLog(
    state,
    `第 ${state.round} 輪結束，新順位：${state.turnOrder
      .map((id) => state.players[id].name)
      .join(' → ')}`
  );

  if (state.round === 6) {
    state.phase = 'GAME_OVER';
    const scores = calculateFinalScores(state);
    state.finalScores = scores;
    state.winnerId = scores[0]?.playerId;
    pushLog(
      state,
      `遊戲結束！獲勝者為 ${scores[0]?.playerName ?? ''}（${scores[0]?.totalVp ?? 0} VP）`
    );
    return state;
  }

  state.round = (state.round + 1) as RoundNumber;
  state.period = Math.ceil(state.round / 2) as Period;
  return startRound(state, rng);
}

function beginVaticanReport(state: GameState, rng: RngFn): GameState {
  state.phase = 'VATICAN_REPORT';
  state.vaticanResolvedPlayers = [];
  const requiredFaith = VATICAN_FAITH_REQUIREMENT[state.period];

  pushLog(
    state,
    `進入第 ${state.period} 時期教會報告（信仰門檻：${requiredFaith} FP）`
  );

  for (const playerId of state.turnOrder) {
    const player = state.players[playerId];
    if (player.resources.faith < requiredFaith) {
      if (!player.excommunicatedPeriods.includes(state.period)) {
        player.excommunicatedPeriods.push(state.period);
      }
      state.vaticanResolvedPlayers.push(playerId);
      if (state.period === 3) {
        // 官方規則（Page 10）：第 6 輪結束時信仰不足者受完絕罰後，仍可將現有信仰換成對應勝利點數並歸零（不含支持教會領袖額外分）
        const spentFaith = player.resources.faith;
        const vpGain = getFaithTrackVp(spentFaith);
        player.resources.vp += vpGain;
        player.resources.faith = 0;
        player.period3FaithVp = vpGain;
        pushLog(
          state,
          `${player.name} 信仰點數不足（${spentFaith}/${requiredFaith}），承受第 3 時期教會絕罰後結算剩餘信仰，獲得 ${vpGain} 點勝利點數`,
          playerId
        );
      } else {
        pushLog(
          state,
          `${player.name} 信仰點數不足（${player.resources.faith}/${requiredFaith}），強制承受第 ${state.period} 時期教會懲罰`,
          playerId
        );
      }
    } else {
      state.pendingActions.push({
        id: `vatican_p${state.period}_${playerId}`,
        playerId,
        type: 'VATICAN_DECISION',
        payload: {
          period: state.period,
          requiredFaith,
          currentFaith: player.resources.faith,
          vpReward:
            getFaithTrackVp(player.resources.faith) +
            getVaticanSupportBonusVp(state, playerId),
        },
      });
    }
  }

  if (state.pendingActions.length === 0) {
    return endRound(state, rng);
  }

  const nextDecisionPlayerId = state.pendingActions[0].playerId;
  state.currentPlayerIndex = state.turnOrder.indexOf(nextDecisionPlayerId);
  return state;
}

function finishTurnIfReady(
  state: GameState,
  playerId: string,
  rng: RngFn
): GameState {
  if (state.pendingActions.length > 0 || state.phase !== 'ACTION') {
    return state;
  }
  // 所有連鎖已清空，清除本回合放棋反悔快照
  state.turnUndoSnapshot = null;
  // 若玩家僅執行了主行動前的領袖動作，保留回合繼續放置家族成員
  if (!state.turnMainActionDone) {
    return state;
  }
  // 方案 A：若剛放完棋子後仍有可打出／可啟動的領袖，暫停讓玩家決定或點擊結束回合
  if (hasPlayableOrActivatableLeader(state, playerId)) {
    return state;
  }
  state.turnMainActionDone = false;
  return advanceTurnOrPhase(state, rng);
}

function advanceTurnOrPhase(state: GameState, rng: RngFn): GameState {
  state.turnMainActionDone = false;
  state.turnUndoSnapshot = null;
  const totalPlayers = state.turnOrder.length;
  const anyWorkersLeft = state.turnOrder.some(
    (id) => state.players[id].availableWorkers.length > 0
  );

  if (anyWorkersLeft) {
    for (let offset = 1; offset <= totalPlayers; offset++) {
      const candidateIdx = (state.currentPlayerIndex + offset) % totalPlayers;
      const candidateId = state.turnOrder[candidateIdx];
      const candidate = state.players[candidateId];
      if (candidate.availableWorkers.length === 0) continue;

      const othersHaveWorkers = state.turnOrder.some(
        (otherId) =>
          otherId !== candidateId &&
          state.players[otherId].availableWorkers.length > 0
      );

      // 若該玩家受「遲緩受罰」且本輪尚未跳過第 1 次行動，略過一次交棒給下一位
      if (
        hasSkipFirstTurnPenalty(state, candidateId) &&
        !candidate.skippedFirstTurnThisRound &&
        candidate.availableWorkers.length === 4 &&
        othersHaveWorkers
      ) {
        candidate.skippedFirstTurnThisRound = true;
        pushLog(
          state,
          `${candidate.name} 受「遲緩受罰」影響，跳過本輪首次行動（將於本輪末補行）`,
          candidateId
        );
        continue;
      }

      state.currentPlayerIndex = candidateIdx;
      return state;
    }

    // 若所有人都被跳過一輪後仍剩工人（例如所有人都受遲緩受罰），選第一位仍有工人的玩家
    const fallbackIdx = state.turnOrder.findIndex(
      (id) => state.players[id].availableWorkers.length > 0
    );
    if (fallbackIdx !== -1) {
      state.currentPlayerIndex = fallbackIdx;
      return state;
    }
  }

  if (state.round === 2 || state.round === 4 || state.round === 6) {
    return beginVaticanReport(state, rng);
  }

  return endRound(state, rng);
}

export function placeWorker(
  inputState: GameState,
  playerId: string,
  draft: ActionDraft,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const validation = validateAction(inputState, playerId, draft);
  if (!validation.isValid) {
    return {
      ok: false,
      state: inputState,
      error: validation.reasons.join('；'),
      reasons: validation.reasons,
    };
  }

  // 保存放棋前的完整乾淨狀態快照（供連鎖階段反悔 Undo 完整回溯）
  const prePlaceSnapshot = cloneState(inputState);
  delete prePlaceSnapshot.turnUndoSnapshot;
  delete prePlaceSnapshot.canUndoMainAction;

  const state = cloneState(inputState);
  state.turnUndoSnapshot = null;
  const player = state.players[playerId];
  const { finalValue } = validation.actionValueBreakdown;

  if (draft.servantsSpent > 0) {
    player.resources.servant -= draft.servantsSpent;
  }
  player.availableWorkers = player.availableWorkers.filter(
    (w) => w !== draft.workerColor
  );

  const placedWorker = {
    playerId,
    workerColor: draft.workerColor,
    actionValue: finalValue,
  };

  const { target } = draft;

  switch (target.type) {
    case 'tower': {
      const floorObj = state.towers[target.color][target.floor - 1];
      const cardId = floorObj.cardId!;
      const card = getCardById(cardId)!;

      if (floorObj.worker === null) {
        floorObj.worker = placedWorker;
      } else {
        floorObj.extraWorkers = [...(floorObj.extraWorkers ?? []), placedWorker];
      }
      floorObj.cardId = null;

      // 官方規則（Page 7）：先支付 3 金塔稅 → 領取 3/4 樓格獎（若有）→ 再支付發展卡費用
      if (validation.towerTax > 0) {
        player.resources.coin = Math.max(
          0,
          player.resources.coin - validation.towerTax
        );
      }

      // 領取 3/4 樓圖板格獎勵（若擁有苦行傳教士 c1_7 則無法領取）
      if (floorObj.floorBonus && !hasNoTowerFloorBonus(state, playerId)) {
        grantResourcesWithPenalties(state, player, floorObj.floorBonus);
      }

      const cardOnlyCost: ResourceBundle = { ...validation.totalCost };
      if (validation.towerTax > 0 && cardOnlyCost.coin !== undefined) {
        cardOnlyCost.coin = Math.max(0, cardOnlyCost.coin - validation.towerTax);
      }
      payResources(player.resources, cardOnlyCost);

      player.cards[target.color].push(cardId);
      resolveImmediateEffects(
        state,
        player,
        card.immediateEffects,
        card.name,
        true
      );

      const taxInfo =
        validation.towerTax > 0 ? `（含 ${validation.towerTax} 元塔稅）` : '';
      pushLog(
        state,
        `${player.name} 派遣 ${draft.workerColor} 成員（點數 ${finalValue}）拿取「${card.name}」${taxInfo}`,
        playerId
      );
      break;
    }

    case 'harvest': {
      if (target.isMulti) {
        state.boardSpaces.harvestMulti.push(placedWorker);
      } else if (state.boardSpaces.harvestSingle === null) {
        state.boardSpaces.harvestSingle = placedWorker;
      } else {
        state.boardSpaces.harvestSingleExtra = [
          ...(state.boardSpaces.harvestSingleExtra ?? []),
          placedWorker,
        ];
      }

      const triggeredNames = executeHarvestEffects(state, player, finalValue);
      pushLog(
        state,
        `${player.name} 執行收成（點數 ${finalValue}）${
          triggeredNames.length > 0 ? `，觸發：${triggeredNames.join('、')}` : ''
        }`,
        playerId
      );
      break;
    }

    case 'production': {
      if (target.isMulti) {
        state.boardSpaces.productionMulti.push(placedWorker);
      } else if (state.boardSpaces.productionSingle === null) {
        state.boardSpaces.productionSingle = placedWorker;
      } else {
        state.boardSpaces.productionSingleExtra = [
          ...(state.boardSpaces.productionSingleExtra ?? []),
          placedWorker,
        ];
      }

      const triggeredNames = executeProductionEffects(
        state,
        player,
        finalValue,
        draft.productionChoices
      );
      pushLog(
        state,
        `${player.name} 執行生產（點數 ${finalValue}）${
          triggeredNames.length > 0 ? `，觸發：${triggeredNames.join('、')}` : ''
        }`,
        playerId
      );
      break;
    }

    case 'market': {
      if (state.boardSpaces.market[target.slotIndex] === null) {
        state.boardSpaces.market[target.slotIndex] = placedWorker;
      } else {
        if (!state.boardSpaces.marketExtra) {
          state.boardSpaces.marketExtra = [[], [], [], []];
        }
        state.boardSpaces.marketExtra[target.slotIndex] = [
          ...(state.boardSpaces.marketExtra[target.slotIndex] ?? []),
          placedWorker,
        ];
      }
      if (target.slotIndex === 0) {
        grantResourcesWithPenalties(state, player, { coin: 5 });
        pushLog(state, `${player.name} 進入市場格 1，獲得金錢`, playerId);
      } else if (target.slotIndex === 1) {
        grantResourcesWithPenalties(state, player, { servant: 5 });
        pushLog(state, `${player.name} 進入市場格 2，獲得僕人`, playerId);
      } else if (target.slotIndex === 2) {
        grantResourcesWithPenalties(state, player, { military: 3, coin: 2 });
        pushLog(
          state,
          `${player.name} 進入市場格 3，獲得軍事點數與金錢`,
          playerId
        );
      } else if (target.slotIndex === 3) {
        state.pendingActions.unshift({
          id: makePendingId(state, 'market4', 0),
          playerId,
          type: 'COUNCIL_PRIVILEGE',
          payload: { count: 2, mustBeDifferent: true, sourceName: '市場格 4' },
        });
        pushLog(
          state,
          `${player.name} 進入市場格 4，獲得 2 個不同種類的議會特權`,
          playerId
        );
      }
      break;
    }

    case 'council': {
      state.boardSpaces.councilPalace.push(placedWorker);
      grantResourcesWithPenalties(state, player, { coin: 1 });
      state.pendingActions.unshift({
        id: makePendingId(state, 'council', 0),
        playerId,
        type: 'COUNCIL_PRIVILEGE',
        payload: { count: 1, mustBeDifferent: true, sourceName: '議會宮殿' },
      });
      pushLog(
        state,
        `${player.name} 進入議會宮殿，獲得金錢與 1 個議會特權`,
        playerId
      );
      break;
    }
  }

  const lastLog = state.actionLog[state.actionLog.length - 1];
  state.lastPlacement = {
    playerId,
    target,
    logId: lastLog?.id ?? `place_${state.actionLog.length}`,
  };

  state.turnMainActionDone = true;

  if (state.pendingActions.length === 0) {
    state.turnUndoSnapshot = null;
    return {
      ok: true,
      state: finishTurnIfReady(state, playerId, rng),
    };
  }

  state.turnUndoSnapshot = {
    playerId,
    snapshot: prePlaceSnapshot,
  };
  return { ok: true, state };
}

/**
 * 反悔／狀態回溯（Undo）：於本回合連鎖行動期間，將遊戲狀態完整回溯至放置家族成員之前
 * （收回發展卡回高塔、退還卡費／塔稅／墊點數僕人、扣除已發放立即資源與議會特權、家族成員回到玩家手中）
 */
export function undoMainAction(
  inputState: GameState,
  playerId: string
): ActionExecutionResult {
  const undoEntry = inputState.turnUndoSnapshot;
  if (!undoEntry || undoEntry.playerId !== playerId) {
    return {
      ok: false,
      state: inputState,
      error: '目前沒有可反悔復原的行動',
    };
  }
  const pending = inputState.pendingActions[0];
  if (!pending || pending.playerId !== playerId) {
    return {
      ok: false,
      state: inputState,
      error: '目前並非你的連鎖選擇階段，無法反悔',
    };
  }

  const restored = cloneState(undoEntry.snapshot) as GameState;
  restored.turnUndoSnapshot = null;
  restored.canUndoMainAction = false;
  const player = restored.players[playerId];
  pushLog(
    restored,
    `${player?.name ?? playerId} 反悔並復原了本次放置行動`,
    playerId
  );
  return { ok: true, state: restored };
}

export function chooseCouncilPrivilege(
  inputState: GameState,
  playerId: string,
  choices: CouncilPrivilegeOptionId[],
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending || pending.type !== 'COUNCIL_PRIVILEGE') {
    return {
      ok: false,
      state: inputState,
      error: '目前沒有待處理的議會特權選擇',
    };
  }

  if (pending.playerId !== playerId) {
    return {
      ok: false,
      state: inputState,
      error: '目前議會特權屬於其他玩家',
    };
  }

  const requiredCount = Number(pending.payload.count ?? 1);
  const mustBeDifferent = Boolean(pending.payload.mustBeDifferent ?? true);

  if (choices.length !== requiredCount) {
    return {
      ok: false,
      state: inputState,
      error: `請選擇剛好 ${requiredCount} 個議會特權`,
    };
  }

  for (const choice of choices) {
    if (!COUNCIL_PRIVILEGE_OPTIONS[choice]) {
      return {
        ok: false,
        state: inputState,
        error: `無效的議會特權選項：${choice}`,
      };
    }
  }

  if (mustBeDifferent && new Set(choices).size !== choices.length) {
    return {
      ok: false,
      state: inputState,
      error: '多個議會特權必須選擇不同種類',
    };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  const labels: string[] = [];

  for (const choice of choices) {
    const option = COUNCIL_PRIVILEGE_OPTIONS[choice];
    grantResourcesWithPenalties(state, player, option.reward);
    labels.push(option.label);
  }

  state.pendingActions.shift();
  pushLog(
    state,
    `${player.name} 選擇議會特權：${labels.join('、')}`,
    playerId
  );

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return {
      ok: true,
      state: finishTurnIfReady(state, playerId, rng),
    };
  }

  return { ok: true, state };
}

export function resolveBonusTowerAction(
  inputState: GameState,
  playerId: string,
  selection: BonusTowerSelection,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending || pending.type !== 'BONUS_TOWER_ACTION') {
    return {
      ok: false,
      state: inputState,
      error: '目前沒有待處理的免費高塔行動',
    };
  }
  if (pending.playerId !== playerId) {
    return { ok: false, state: inputState, error: '此連鎖行動屬於其他玩家' };
  }

  const payload = {
    allowedColors: (pending.payload.allowedColors as CardColor[]) ?? [],
    baseValue: Number(pending.payload.baseValue ?? 1),
    discount: pending.payload.discount as CostDiscount | undefined,
  };

  const validation = validateBonusTowerAction(
    inputState,
    playerId,
    payload,
    selection
  );
  if (!validation.isValid) {
    return {
      ok: false,
      state: inputState,
      error: validation.reasons.join('；'),
      reasons: validation.reasons,
    };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];

  // 先彈出目前正在執行的 BONUS_TOWER_ACTION，讓新卡觸發的連鎖能乾淨推上堆疊頂端
  state.pendingActions.shift();

  if (selection.servantsSpent > 0) {
    player.resources.servant -= selection.servantsSpent;
  }

  const floorObj = state.towers[selection.color][selection.floor - 1];
  const cardId = floorObj.cardId!;
  const card = getCardById(cardId)!;
  floorObj.cardId = null;

  // 官方規則（Page 7）：先支付 3 金塔稅 → 領取 3/4 樓格獎（若有）→ 再支付發展卡費用
  if (validation.towerTax > 0) {
    player.resources.coin = Math.max(
      0,
      player.resources.coin - validation.towerTax
    );
  }

  if (floorObj.floorBonus && !hasNoTowerFloorBonus(state, playerId)) {
    grantResourcesWithPenalties(state, player, floorObj.floorBonus);
  }

  const cardOnlyCost: ResourceBundle = { ...validation.totalCost };
  if (validation.towerTax > 0 && cardOnlyCost.coin !== undefined) {
    cardOnlyCost.coin = Math.max(0, cardOnlyCost.coin - validation.towerTax);
  }
  payResources(player.resources, cardOnlyCost);

  player.cards[selection.color].push(cardId);
  resolveImmediateEffects(
    state,
    player,
    card.immediateEffects,
    card.name,
    true
  );

  pushLog(
    state,
    `${player.name} 透過連鎖免費高塔行動（點數 ${validation.actionValueBreakdown.finalValue}）拿取「${card.name}」`,
    playerId
  );

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return { ok: true, state: finishTurnIfReady(state, playerId, rng) };
  }

  return { ok: true, state };
}

export function resolveBonusHarvest(
  inputState: GameState,
  playerId: string,
  selection: { servantsSpent: number },
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending || pending.type !== 'BONUS_HARVEST') {
    return {
      ok: false,
      state: inputState,
      error: '目前沒有待處理的免費收成行動',
    };
  }
  if (pending.playerId !== playerId) {
    return { ok: false, state: inputState, error: '此連鎖行動屬於其他玩家' };
  }

  const playerOrig = inputState.players[playerId];
  const servantsSpent = Math.max(0, Math.floor(selection.servantsSpent));
  if (servantsSpent > playerOrig.resources.servant) {
    return { ok: false, state: inputState, error: '僕人數量不足' };
  }

  const baseValue = Number(pending.payload.baseValue ?? 1);
  const breakdown = calculateActionValue(inputState, playerId, {
    overrideBaseValue: baseValue,
    target: { type: 'harvest', isMulti: false },
    servantsSpent,
  });

  if (breakdown.finalValue < 1) {
    return {
      ok: false,
      state: inputState,
      error: `免費收成最終點數不足（目前 ${breakdown.finalValue}，需求 1）`,
    };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  state.pendingActions.shift();

  if (servantsSpent > 0) {
    player.resources.servant -= servantsSpent;
  }

  const triggeredNames = executeHarvestEffects(
    state,
    player,
    breakdown.finalValue
  );
  pushLog(
    state,
    `${player.name} 執行連鎖免費收成（點數 ${breakdown.finalValue}）${
      triggeredNames.length > 0 ? `，觸發：${triggeredNames.join('、')}` : ''
    }`,
    playerId
  );

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return { ok: true, state: finishTurnIfReady(state, playerId, rng) };
  }

  return { ok: true, state };
}

export function resolveBonusProduction(
  inputState: GameState,
  playerId: string,
  selection: {
    servantsSpent: number;
    productionChoices?: Record<string, number | null>;
  },
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending || pending.type !== 'BONUS_PRODUCTION') {
    return {
      ok: false,
      state: inputState,
      error: '目前沒有待處理的免費生產行動',
    };
  }
  if (pending.playerId !== playerId) {
    return { ok: false, state: inputState, error: '此連鎖行動屬於其他玩家' };
  }

  const playerOrig = inputState.players[playerId];
  const servantsSpent = Math.max(0, Math.floor(selection.servantsSpent));
  if (servantsSpent > playerOrig.resources.servant) {
    return { ok: false, state: inputState, error: '僕人數量不足' };
  }

  const baseValue = Number(pending.payload.baseValue ?? 1);
  const breakdown = calculateActionValue(inputState, playerId, {
    overrideBaseValue: baseValue,
    target: { type: 'production', isMulti: false },
    servantsSpent,
  });

  if (breakdown.finalValue < 1) {
    return {
      ok: false,
      state: inputState,
      error: `免費生產最終點數不足（目前 ${breakdown.finalValue}，需求 1）`,
    };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  state.pendingActions.shift();

  if (servantsSpent > 0) {
    player.resources.servant -= servantsSpent;
  }

  const triggeredNames = executeProductionEffects(
    state,
    player,
    breakdown.finalValue,
    selection.productionChoices
  );
  pushLog(
    state,
    `${player.name} 執行連鎖免費生產（點數 ${breakdown.finalValue}）${
      triggeredNames.length > 0 ? `，觸發：${triggeredNames.join('、')}` : ''
    }`,
    playerId
  );

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return { ok: true, state: finishTurnIfReady(state, playerId, rng) };
  }

  return { ok: true, state };
}

export function declinePendingAction(
  inputState: GameState,
  playerId: string,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending) {
    return { ok: false, state: inputState, error: '目前沒有待處理的連鎖行動' };
  }
  if (pending.playerId !== playerId) {
    return { ok: false, state: inputState, error: '此連鎖行動屬於其他玩家' };
  }
  if (
    pending.type === 'COUNCIL_PRIVILEGE' &&
    typeof pending.payload.discardedLeaderId === 'string'
  ) {
    const state = cloneState(inputState);
    const player = state.players[playerId];
    const discardedLeaderId = pending.payload.discardedLeaderId;
    const leaderInst = player.leaders.find(
      (l) => l.leaderId === discardedLeaderId && l.status === 'discarded'
    );
    if (!leaderInst) {
      return { ok: false, state: inputState, error: '找不到對應的已棄置領袖卡' };
    }
    leaderInst.status = 'in_hand';
    state.pendingActions.shift();
    pushLog(state, `${player.name} 取消棄置領袖卡並收回手牌`, playerId);
    return { ok: true, state };
  }

  if (typeof pending.payload.activatedLeaderId === 'string') {
    const state = cloneState(inputState);
    const player = state.players[playerId];
    const activatedLeaderId = pending.payload.activatedLeaderId;
    const leaderInst = player.leaders.find(
      (l) =>
        l.leaderId === activatedLeaderId &&
        l.status === 'played' &&
        l.usedThisRound
    );
    if (!leaderInst) {
      return { ok: false, state: inputState, error: '找不到對應的已啟動領袖卡' };
    }
    leaderInst.usedThisRound = false;
    state.pendingActions.shift();
    pushLog(
      state,
      `${player.name} 取消啟動領袖「${String(
        pending.payload.sourceName ?? activatedLeaderId
      ).replace(/^領袖：/, '')}」，保留本輪使用次數`,
      playerId
    );
    return { ok: true, state };
  }

  if (
    pending.type !== 'BONUS_TOWER_ACTION' &&
    pending.type !== 'BONUS_HARVEST' &&
    pending.type !== 'BONUS_PRODUCTION'
  ) {
    return { ok: false, state: inputState, error: '此類待辦項目不可放棄' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  state.pendingActions.shift();
  pushLog(
    state,
    `${player.name} 選擇放棄本次連鎖免費行動（${String(
      pending.payload.sourceName ?? pending.type
    )}）`,
    playerId
  );

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return { ok: true, state: finishTurnIfReady(state, playerId, rng) };
  }
  return { ok: true, state };
}

export function resolveVaticanDecision(
  inputState: GameState,
  playerId: string,
  supportChurch: boolean,
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'VATICAN_REPORT') {
    return {
      ok: false,
      state: inputState,
      error: '目前並非教會報告階段',
    };
  }

  const pendingIdx = inputState.pendingActions.findIndex(
    (p) => p.type === 'VATICAN_DECISION' && p.playerId === playerId
  );

  if (pendingIdx === -1) {
    return {
      ok: false,
      state: inputState,
      error: '你目前沒有待決定的教會報告選項',
    };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  const period = state.period;

  if (supportChurch) {
    const baseVp = getFaithTrackVp(player.resources.faith);
    const leaderBonusVp = getVaticanSupportBonusVp(state, playerId);
    const vpGain = baseVp + leaderBonusVp;
    const spentFaith = player.resources.faith;
    player.resources.vp += vpGain;
    player.resources.faith = 0;
    if (period === 3) {
      player.period3FaithVp = vpGain;
    }
    pushLog(
      state,
      `${player.name} 支持教會！消耗 ${spentFaith} 點信仰點數，獲得 ${vpGain} 點勝利點數${
        leaderBonusVp > 0 ? `（含領袖額外 +${leaderBonusVp}）` : ''
      }`,
      playerId
    );
  } else {
    if (!player.excommunicatedPeriods.includes(period)) {
      player.excommunicatedPeriods.push(period);
    }
    if (period === 3) {
      const spentFaith = player.resources.faith;
      const vpGain = getFaithTrackVp(spentFaith);
      player.resources.vp += vpGain;
      player.resources.faith = 0;
      player.period3FaithVp = vpGain;
      pushLog(
        state,
        `${player.name} 拒絕支持教會，承受第 3 時期絕罰後結算剩餘 ${spentFaith} 信仰，獲得 ${vpGain} 點勝利點數`,
        playerId
      );
    } else {
      pushLog(
        state,
        `${player.name} 拒絕支持教會，保留 ${player.resources.faith} 信仰點數並承受第 ${period} 時期懲罰`,
        playerId
      );
    }
  }

  state.pendingActions.splice(pendingIdx, 1);
  if (!state.vaticanResolvedPlayers.includes(playerId)) {
    state.vaticanResolvedPlayers.push(playerId);
  }

  if (state.pendingActions.length === 0) {
    return {
      ok: true,
      state: endRound(state, rng),
    };
  }

  const nextPlayerId = state.pendingActions[0].playerId;
  state.currentPlayerIndex = state.turnOrder.indexOf(nextPlayerId);
  return { ok: true, state };
}

export function passUnplayableTurn(
  inputState: GameState,
  playerId: string,
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.pendingActions.length > 0) {
    return { ok: false, state: inputState, error: '請先完成待處理的選擇' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你的回合' };
  }
  if (inputState.turnMainActionDone) {
    return {
      ok: false,
      state: inputState,
      error: '本回合已執行主行動，請改用結束回合',
    };
  }
  if (canEnterCouncilPalace(inputState, playerId)) {
    return {
      ok: false,
      state: inputState,
      error: '你仍可進入議會宮殿，無法跳過回合',
    };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  // 優先棄置無色中立成員，其次棄置基礎骰點最低的成員
  let discardIdx = player.availableWorkers.indexOf('neutral');
  if (discardIdx < 0 && player.availableWorkers.length > 0) {
    discardIdx = 0;
    let lowestVal = Infinity;
    player.availableWorkers.forEach((w, idx) => {
      const v = w === 'neutral' ? 0 : state.dice[w];
      if (v < lowestVal) {
        lowestVal = v;
        discardIdx = idx;
      }
    });
  }
  const discarded =
    discardIdx >= 0 ? player.availableWorkers.splice(discardIdx, 1)[0] : undefined;
  pushLog(
    state,
    `${player.name} 無法進入議會宮殿（棄置 ${discarded ?? '剩餘'} 成員）並跳過本回合`,
    playerId
  );
  return {
    ok: true,
    state: advanceTurnOrPhase(state, rng),
  };
}

export function getHostPlayerId(state: GameState): string {
  return state.hostPlayerId ?? '0';
}

export function updatePlayerName(
  inputState: GameState,
  playerId: string,
  name: string
): GameState {
  if (!inputState.players[playerId]) {
    return inputState;
  }
  const trimmed = name.trim();
  const alreadyJoined = inputState.joinedPlayerIds?.includes(playerId) ?? false;
  const nameUnchanged = !trimmed || inputState.players[playerId].name === trimmed;
  const currentHostId = getHostPlayerId(inputState);
  const hostMissingInLobby =
    inputState.phase === 'LOBBY' &&
    !(inputState.joinedPlayerIds?.includes(currentHostId) ?? false);
  const needsClearBotFlag =
    inputState.phase === 'LOBBY' &&
    Boolean(inputState.players[playerId].isBot || inputState.players[playerId].botTakenOver);

  if (alreadyJoined && nameUnchanged && !hostMissingInLobby && !needsClearBotFlag) {
    return inputState;
  }
  const state = cloneState(inputState);
  if (trimmed) {
    state.players[playerId].name = trimmed;
  }
  if (state.phase === 'LOBBY') {
    state.players[playerId].isBot = false;
    state.players[playerId].botTakenOver = false;
    delete state.players[playerId].botConfig;
  }
  if (!state.joinedPlayerIds) {
    state.joinedPlayerIds = [];
  }
  if (!state.joinedPlayerIds.includes(playerId)) {
    state.joinedPlayerIds.push(playerId);
  }
  if (hostMissingInLobby) {
    state.hostPlayerId = playerId;
  }
  return state;
}

export function leaveLobbySeat(
  inputState: GameState,
  playerId: string
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return { ok: false, state: inputState, error: '遊戲已開始，無法直接退出席位' };
  }
  if (!inputState.players[playerId]) {
    return { ok: false, state: inputState, error: '找不到指定席位' };
  }
  const state = cloneState(inputState);
  const seatIdx = Math.max(0, state.turnOrder.indexOf(playerId));
  const player = state.players[playerId];
  player.isBot = false;
  player.botTakenOver = false;
  delete player.botConfig;
  player.name = `玩家 ${seatIdx + 1}`;
  state.joinedPlayerIds = (state.joinedPlayerIds ?? []).filter(
    (id) => id !== playerId
  );

  // 若離開者為當前房主，將房主權限移交給下一位已入座的非電腦真人玩家
  if (getHostPlayerId(state) === playerId) {
    const nextHumanHost = state.turnOrder.find(
      (id) =>
        id !== playerId &&
        (state.joinedPlayerIds?.includes(id) ?? false) &&
        !state.players[id]?.isBot
    );
    if (nextHumanHost) {
      state.hostPlayerId = nextHumanHost;
    }
  }

  return { ok: true, state };
}

export function claimBotControl(
  inputState: GameState,
  playerId: string,
  config: BotConfig
): ActionExecutionResult {
  if (inputState.phase === 'GAME_OVER') {
    return { ok: false, state: inputState, error: '對局已結束，無需由 AI 接管' };
  }
  if (!inputState.players[playerId]) {
    return { ok: false, state: inputState, error: '找不到指定的席位' };
  }
  const state = cloneState(inputState);
  const player = state.players[playerId];
  const alreadyTakenOver = Boolean(player.isBot && player.botTakenOver);
  player.isBot = true;
  player.botTakenOver = true;
  player.botConfig = {
    difficulty: config.difficulty,
    archetype: config.archetype,
    thinkDelayMs: config.thinkDelayMs,
  };
  if (!alreadyTakenOver) {
    pushLog(state, `${player.name} 離線或離開房間，已由 AI 電腦自動接管`, playerId);
  }
  return { ok: true, state };
}

export function releaseBotControl(
  inputState: GameState,
  playerId: string
): ActionExecutionResult {
  if (inputState.phase === 'GAME_OVER') {
    return { ok: true, state: inputState };
  }
  const orig = inputState.players[playerId];
  if (!orig) {
    return { ok: false, state: inputState, error: '找不到指定的席位' };
  }
  if (!orig.isBot && !orig.botTakenOver) {
    return { ok: true, state: inputState };
  }
  const state = cloneState(inputState);
  const player = state.players[playerId];
  player.isBot = false;
  player.botTakenOver = false;
  delete player.botConfig;
  pushLog(state, `${player.name} 已重新連線並取回控制權`, playerId);
  return { ok: true, state };
}

export function registerBotProfile(
  inputState: GameState,
  playerId: string,
  name: string,
  config: BotConfig
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return {
      ok: false,
      state: inputState,
      error: '僅可在等待大廳階段設定電腦玩家',
    };
  }
  if (!inputState.players[playerId]) {
    return { ok: false, state: inputState, error: '找不到指定的席位' };
  }
  const state = cloneState(inputState);
  const player = state.players[playerId];
  const trimmed = name.trim();
  if (trimmed) {
    player.name = trimmed;
  }
  player.isBot = true;
  player.botConfig = {
    difficulty: config.difficulty,
    archetype: config.archetype,
    thinkDelayMs: config.thinkDelayMs,
  };
  if (!state.joinedPlayerIds) {
    state.joinedPlayerIds = [];
  }
  if (!state.joinedPlayerIds.includes(playerId)) {
    state.joinedPlayerIds.push(playerId);
  }
  return { ok: true, state };
}

export function unregisterBotSeat(
  inputState: GameState,
  callerPlayerId: string,
  targetPlayerId: string
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return {
      ok: false,
      state: inputState,
      error: '遊戲已開始，無法移除電腦玩家',
    };
  }
  if (
    callerPlayerId !== getHostPlayerId(inputState) &&
    callerPlayerId !== targetPlayerId
  ) {
    return {
      ok: false,
      state: inputState,
      error: '僅房主或該電腦本人可移除席位',
    };
  }
  const target = inputState.players[targetPlayerId];
  if (!target) {
    return { ok: false, state: inputState, error: '找不到指定的席位' };
  }
  if (!target.isBot) {
    return { ok: false, state: inputState, error: '該席位並非電腦玩家' };
  }

  const state = cloneState(inputState);
  const seatIdx = Math.max(0, state.turnOrder.indexOf(targetPlayerId));
  const player = state.players[targetPlayerId];
  player.isBot = false;
  delete player.botConfig;
  player.name = `玩家 ${seatIdx + 1}`;
  if (state.joinedPlayerIds) {
    state.joinedPlayerIds = state.joinedPlayerIds.filter(
      (id) => id !== targetPlayerId
    );
  }
  return { ok: true, state };
}

export function setLobbyAdvancedRules(
  inputState: GameState,
  playerId: string,
  useAdvancedRules: boolean
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return { ok: false, state: inputState, error: '遊戲已開始，無法變更規則模式' };
  }
  if (playerId !== getHostPlayerId(inputState)) {
    return { ok: false, state: inputState, error: '僅房主可調整規則模式' };
  }
  const state = cloneState(inputState);
  state.settings.useAdvancedRules = useAdvancedRules;
  return { ok: true, state };
}

export function kickLobbyPlayer(
  inputState: GameState,
  hostPlayerId: string,
  targetPlayerId: string
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return { ok: false, state: inputState, error: '遊戲已開始，無法踢除玩家' };
  }
  const currentHostId = getHostPlayerId(inputState);
  if (hostPlayerId !== currentHostId) {
    return { ok: false, state: inputState, error: '僅房主可踢除席位' };
  }
  if (targetPlayerId === currentHostId || !inputState.players[targetPlayerId]) {
    return { ok: false, state: inputState, error: '無法踢除房主或無效席位' };
  }
  const state = cloneState(inputState);
  state.joinedPlayerIds = (state.joinedPlayerIds ?? []).filter(
    (id) => id !== targetPlayerId
  );
  const seatIdx = state.turnOrder.indexOf(targetPlayerId);
  state.players[targetPlayerId].name = `玩家 ${seatIdx >= 0 ? seatIdx + 1 : targetPlayerId}`;
  return { ok: true, state };
}

export function startMatchFromLobby(
  inputState: GameState,
  playerId: string,
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return { ok: false, state: inputState, error: '遊戲已經開始' };
  }
  if (playerId !== getHostPlayerId(inputState)) {
    return { ok: false, state: inputState, error: '請等待房主點擊開始遊戲' };
  }
  const joined = inputState.joinedPlayerIds ?? [];
  const allJoined = inputState.turnOrder.every((id) => joined.includes(id));
  if (!allJoined) {
    return {
      ok: false,
      state: inputState,
      error: `尚有玩家尚未加入房間（目前 ${joined.length}/${inputState.turnOrder.length} 人）`,
    };
  }

  const state = cloneState(inputState);
  randomizeInitialTurnOrder(state, rng);
  if (state.settings.useAdvancedRules) {
    return { ok: true, state: initializeAdvancedSetupDraft(state, rng) };
  }
  return { ok: true, state: startRound(state, rng) };
}

// =========================================================================
// Milestone 3：進階個人獎勵板塊挑選 ＋ 領袖卡私密輪抽 ＋ 領袖卡自由行動
// =========================================================================

export function selectPersonalBonusTile(
  inputState: GameState,
  playerId: string,
  tileId: string
): ActionExecutionResult {
  const draft = inputState.setupDraft;
  if (
    inputState.phase !== 'SETUP_DRAFT' ||
    !draft ||
    draft.stage !== 'BONUS_TILE'
  ) {
    return { ok: false, state: inputState, error: '目前並非個人獎勵板塊挑選階段' };
  }

  const expectedPlayerId = draft.bonusTileOrder[draft.bonusTileTurnIndex];
  if (expectedPlayerId !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你挑選個人獎勵板塊' };
  }

  if (!draft.availableBonusTileIds.includes(tileId)) {
    return { ok: false, state: inputState, error: '該個人獎勵板塊已被選走或不存在' };
  }

  const state = cloneState(inputState);
  const nextDraft = state.setupDraft!;
  const player = state.players[playerId];
  const tile = getPersonalBonusTileById(tileId);

  player.personalBonusTileId = tileId;
  nextDraft.availableBonusTileIds = nextDraft.availableBonusTileIds.filter(
    (id) => id !== tileId
  );
  nextDraft.bonusTileTurnIndex += 1;

  pushLog(state, `${player.name} 挑選了「${tile.name}」`, playerId);

  if (nextDraft.bonusTileTurnIndex >= nextDraft.bonusTileOrder.length) {
    nextDraft.stage = 'LEADERS';
    pushLog(state, '全員完成個人獎勵板塊挑選，進入領袖卡私密輪抽（第 1 輪）');
  }

  return { ok: true, state };
}

export function pickDraftLeader(
  inputState: GameState,
  playerId: string,
  leaderId: string,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const draft = inputState.setupDraft;
  if (
    inputState.phase !== 'SETUP_DRAFT' ||
    !draft ||
    draft.stage !== 'LEADERS'
  ) {
    return { ok: false, state: inputState, error: '目前並非領袖卡輪抽階段' };
  }

  const pack = draft.leaderPacks[playerId];
  if (!pack || !pack.includes(leaderId)) {
    return { ok: false, state: inputState, error: '你目前的輪抽卡包中沒有這張領袖卡' };
  }

  const state = cloneState(inputState);
  const nextDraft = state.setupDraft!;
  nextDraft.leaderPendingPicks[playerId] = leaderId;

  // 檢查是否所有玩家皆已完成本輪密選
  const allPicked = state.turnOrder.every(
    (pid) => nextDraft.leaderPendingPicks[pid] !== null
  );
  if (!allPicked) {
    return { ok: true, state };
  }

  const n = state.turnOrder.length;
  const remainingPacks: Record<string, string[]> = {};

  for (const pid of state.turnOrder) {
    const pickedId = nextDraft.leaderPendingPicks[pid]!;
    state.players[pid].leaders.push({
      leaderId: pickedId,
      status: 'in_hand',
      usedThisRound: false,
    });
    remainingPacks[pid] = nextDraft.leaderPacks[pid].filter(
      (id) => id !== pickedId
    );
  }

  // 順時針傳牌給下一位玩家
  const passedPacks: Record<string, string[]> = {};
  state.turnOrder.forEach((pid, idx) => {
    const nextPid = state.turnOrder[(idx + 1) % n];
    passedPacks[nextPid] = remainingPacks[pid];
  });

  if (nextDraft.leaderDraftRound < 3) {
    nextDraft.leaderPacks = passedPacks;
    nextDraft.leaderDraftRound = (nextDraft.leaderDraftRound + 1) as 1 | 2 | 3;
    for (const pid of state.turnOrder) {
      nextDraft.leaderPendingPicks[pid] = null;
    }
    pushLog(
      state,
      `領袖卡輪抽第 ${nextDraft.leaderDraftRound - 1} 輪完成，進入第 ${nextDraft.leaderDraftRound} 輪`
    );
    return { ok: true, state };
  }

  // 第 3 輪結束後，每人自動收下最後傳來的第 4 張領袖卡並正式開局
  for (const pid of state.turnOrder) {
    for (const lastLeaderId of passedPacks[pid] ?? []) {
      state.players[pid].leaders.push({
        leaderId: lastLeaderId,
        status: 'in_hand',
        usedThisRound: false,
      });
    }
  }
  state.setupDraft = undefined;
  pushLog(state, '領袖卡輪抽完成，每位玩家皆持有 4 張私密領袖卡，正式開始第 1 輪');
  return { ok: true, state: startRound(state, rng) };
}

export function playLeader(
  inputState: GameState,
  playerId: string,
  leaderId: string,
  options?: { copiedLeaderId?: string }
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.pendingActions.length > 0) {
    return { ok: false, state: inputState, error: '請先完成待處理的連鎖選擇' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你的回合' };
  }

  const origPlayer = inputState.players[playerId];
  const instIdx = origPlayer.leaders.findIndex(
    (l) => l.leaderId === leaderId && l.status === 'in_hand'
  );
  if (instIdx === -1) {
    return { ok: false, state: inputState, error: '你手中沒有這張可打出的領袖卡' };
  }

  const def = getLeaderById(leaderId);
  if (!def) {
    return { ok: false, state: inputState, error: '找不到領袖卡定義' };
  }

  if (!checkLeaderRequirement(origPlayer, def.requirement)) {
    return {
      ok: false,
      state: inputState,
      error: `尚未達成「${def.name}」的打出條件`,
    };
  }

  let copiedLeaderId: string | undefined;
  if (def.effect.kind === 'perm_copy_played_leader') {
    const targetId = options?.copiedLeaderId;
    if (!targetId) {
      return {
        ok: false,
        state: inputState,
        error: '打出羅倫佐·德·梅迪奇時必須指定要複製的已打出領袖卡',
      };
    }
    const targetExists = Object.values(inputState.players).some(
      (p) =>
        p.id !== playerId &&
        p.leaders.some(
          (l) =>
            l.status === 'played' &&
            l.leaderId === targetId &&
            l.leaderId !== 'ldr_lorenzo_de_medici'
        )
    );
    if (!targetExists) {
      return {
        ok: false,
        state: inputState,
        error: '其他玩家場上找不到指定要複製的已打出領袖卡',
      };
    }
    copiedLeaderId = targetId;
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  const targetInst = player.leaders[instIdx];
  targetInst.status = 'played';
  targetInst.usedThisRound = false;
  if (copiedLeaderId) {
    targetInst.copiedLeaderId = copiedLeaderId;
  }

  const copiedName = copiedLeaderId ? getLeaderById(copiedLeaderId)?.name : undefined;
  pushLog(
    state,
    `${player.name} 打出領袖卡「${def.name}」${
      copiedName ? `，複製「${copiedName}」的能力` : ''
    }`,
    playerId
  );
  return { ok: true, state };
}

export function activateLeader(
  inputState: GameState,
  playerId: string,
  leaderId: string,
  options?: { dieColor?: ColoredDie }
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.pendingActions.length > 0) {
    return { ok: false, state: inputState, error: '請先完成待處理的連鎖選擇' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你的回合' };
  }

  const origPlayer = inputState.players[playerId];
  const instIdx = origPlayer.leaders.findIndex(
    (l) => l.leaderId === leaderId && l.status === 'played'
  );
  if (instIdx === -1) {
    return { ok: false, state: inputState, error: '找不到已打出的該領袖卡' };
  }

  const origInst = origPlayer.leaders[instIdx];
  if (origInst.usedThisRound) {
    return { ok: false, state: inputState, error: '此領袖卡本輪已經啟動過了' };
  }

  const effDef = getEffectiveLeaderDefinition(origInst);
  if (!effDef || effDef.timing !== 'once_per_round') {
    return { ok: false, state: inputState, error: '此領袖卡為永久被動能力，無須手動啟動' };
  }

  const baseDef = getLeaderById(leaderId);
  const displayName = baseDef?.name ?? effDef.name;

  if (effDef.effect.kind === 'once_set_colored_die_to_six') {
    const die = options?.dieColor;
    if (!die || !origPlayer.availableWorkers.includes(die)) {
      return {
        ok: false,
        state: inputState,
        error: '請指定一枚目前尚未派出的有色家族成員（黑、白或橘）',
      };
    }
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  const inst = player.leaders[instIdx];
  inst.usedThisRound = true;

  switch (effDef.effect.kind) {
    case 'once_gain_resources': {
      grantResourcesWithPenalties(state, player, effDef.effect.resources);
      pushLog(state, `${player.name} 啟動領袖「${displayName}」獲得資源`, playerId);
      break;
    }
    case 'once_council_privilege': {
      state.pendingActions.unshift({
        id: makePendingId(state, 'ldrpriv', instIdx),
        playerId,
        type: 'COUNCIL_PRIVILEGE',
        payload: {
          count: effDef.effect.count,
          mustBeDifferent: effDef.effect.mustBeDifferent,
          sourceName: `領袖：${displayName}`,
          activatedLeaderId: leaderId,
        },
      });
      pushLog(
        state,
        `${player.name} 啟動領袖「${displayName}」獲得議會特權`,
        playerId
      );
      break;
    }
    case 'once_bonus_harvest': {
      state.pendingActions.unshift({
        id: makePendingId(state, 'ldrharv', instIdx),
        playerId,
        type: 'BONUS_HARVEST',
        payload: {
          baseValue: effDef.effect.baseValue,
          sourceName: `領袖：${displayName}`,
          activatedLeaderId: leaderId,
        },
      });
      pushLog(
        state,
        `${player.name} 啟動領袖「${displayName}」觸發免費收成行動`,
        playerId
      );
      break;
    }
    case 'once_bonus_production': {
      state.pendingActions.unshift({
        id: makePendingId(state, 'ldrprod', instIdx),
        playerId,
        type: 'BONUS_PRODUCTION',
        payload: {
          baseValue: effDef.effect.baseValue,
          sourceName: `領袖：${displayName}`,
          activatedLeaderId: leaderId,
        },
      });
      pushLog(
        state,
        `${player.name} 啟動領袖「${displayName}」觸發免費生產行動`,
        playerId
      );
      break;
    }
    case 'once_set_colored_die_to_six': {
      const die = options!.dieColor!;
      inst.boostedDieColor = die;
      pushLog(
        state,
        `${player.name} 啟動領袖「${displayName}」，本輪將 ${die} 家族成員點數提升為 6`,
        playerId
      );
      break;
    }
    default:
      break;
  }

  return { ok: true, state };
}

export function discardLeader(
  inputState: GameState,
  playerId: string,
  leaderId: string
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.pendingActions.length > 0) {
    return { ok: false, state: inputState, error: '請先完成待處理的連鎖選擇' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你的回合' };
  }

  const origPlayer = inputState.players[playerId];
  const instIdx = origPlayer.leaders.findIndex(
    (l) => l.leaderId === leaderId && l.status === 'in_hand'
  );
  if (instIdx === -1) {
    return { ok: false, state: inputState, error: '你手中沒有這張可棄置的領袖卡' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  player.leaders[instIdx].status = 'discarded';
  state.pendingActions.unshift({
    id: makePendingId(state, 'ldrdisc', instIdx),
    playerId,
    type: 'COUNCIL_PRIVILEGE',
    payload: {
      count: 1,
      mustBeDifferent: true,
      sourceName: '棄置領袖卡',
      discardedLeaderId: leaderId,
    },
  });

  pushLog(state, `${player.name} 棄置 1 張領袖卡換取 1 個議會特權`, playerId);
  return { ok: true, state };
}

export function endTurnAfterMainAction(
  inputState: GameState,
  playerId: string,
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.pendingActions.length > 0) {
    return { ok: false, state: inputState, error: '請先完成待處理的連鎖選擇' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你的回合' };
  }
  if (!inputState.turnMainActionDone) {
    return { ok: false, state: inputState, error: '你尚未執行本回合的放置家族成員行動' };
  }

  const state = cloneState(inputState);
  state.turnMainActionDone = false;
  return { ok: true, state: advanceTurnOrPhase(state, rng) };
}
