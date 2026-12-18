import {
  advanceAdaptationTile,
  createAdaptationTile,
  isTowerCoveredByAdaptation,
} from './adaptationTiles';
import { AUCTION_TILES, getAuctionTileById } from './auctionTiles';
import { getCardById, getCardsByColorAndPeriod } from './cards';
import { getExcommunicationsByPeriod } from './excommunications';
import {
  createDellaRovereFaithTiles,
  createViscontiTokens,
  getFamilyTileById,
  getFamilyTilePool,
} from './familyTiles';
import { getKsCardsByColorAndPeriod } from './ksCards';
import {
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
  getLeaderPool,
} from './leaders';
import {
  COUNCIL_PRIVILEGE_OPTIONS,
  DEFAULT_PERSONAL_BONUS_TILE,
} from './mockCards';
import {
  applyResourceGainPenalties,
  calculateActionValue,
  getExtraCouncilPrivilegeCount,
  getIgnoreLeaderRequirementCount,
  getMacchiavelliBonusVp,
  getMaxCardsForColor,
  getOnExcommunicatedGainVp,
  getPlayedLeaderEntries,
  getPlayerExcommunicationTiles,
  getSpecialTokenGainPenalty,
  getVaticanSupportBonusVp,
  hasDoubleCardImmediateResources,
  hasDoubleTowerBonuses,
  hasImmuneExcommunication,
  hasNoTowerFloorBonus,
  hasParacelsoServants,
  hasPlayableOrActivatableLeader,
  hasSkipFirstTurnPenalty,
} from './modifiers';
import { getPazziCardsByColorAndPeriod } from './pazziCards';
import {
  ADVANCED_PERSONAL_BONUS_TILES,
  getEffectivePersonalBonusTile,
  getPersonalBonusTileById,
  HOR_ADVANCED_PERSONAL_BONUS_TILES,
} from './personalBonusTiles';
import { getSpecialCardsByPeriod, SPECIAL_CARDS } from './specialCards';
import { getSpecialTokenById, SPECIAL_TOKENS } from './specialTokens';
import type {
  ActionDraft,
  AuctionSlotState,
  BotConfig,
  CardColor,
  CardDefinition,
  CardEffect,
  ColoredDie,
  CostDiscount,
  CouncilPrivilegeOptionId,
  DieColor,
  FamilyAuctionState,
  FloorNumber,
  GameState,
  LeaderDeckMode,
  OpponentResponseChoice,
  OpponentResponseTask,
  PazziDeckSetupMode,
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
export const COLONNA_WORKERS: DieColor[] = ['black', 'white', 'orange', 'neutral', 'brown'];
export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow', 'pink'];
export const INITIAL_COINS_BY_ORDER = [5, 6, 7, 8] as const;
export const HOR_INITIAL_COINS_BY_ORDER = [0, 1, 2, 3, 4] as const;

export const TERRITORY_ENDGAME_VP = [0, 0, 0, 1, 4, 10, 20] as const;
export const CHARACTER_ENDGAME_VP = [0, 1, 3, 6, 10, 15, 21] as const;
export const MEDICI_CHARACTER_ENDGAME_VP = [0, 1, 3, 6, 10, 15, 21, 28, 36] as const;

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

function applyMacchiavelliBonusIfVpGained(
  state: GameState,
  player: PlayerState,
  vpGained: number
): void {
  if (vpGained <= 0) return;
  const bonus = getMacchiavelliBonusVp(state, player.id);
  if (bonus > 0) {
    player.resources.vp += bonus;
  }
}

function grantResourcesWithPenalties(
  state: GameState,
  player: PlayerState,
  bundle: ResourceBundle,
  rng: RngFn = Math.random
): ResourceBundle {
  const adjusted = applyResourceGainPenalties(state, player.id, bundle);
  addResourcesRaw(player.resources, adjusted);
  if ((adjusted.vp ?? 0) > 0) {
    applyMacchiavelliBonusIfVpGained(state, player, adjusted.vp!);
  }
  if ((adjusted.faith ?? 0) > 0) {
    checkDellaRovereFaithTiles(state, player, rng);
  }
  return adjusted;
}

function computeEffectivePrivilegeCount(
  state: GameState,
  playerId: string,
  baseCount: number,
  mustBeDifferent: boolean
): number {
  const extra = getExtraCouncilPrivilegeCount(state, playerId);
  const total = baseCount + extra;
  if (!mustBeDifferent) return total;
  const maxOptions =
    (state.settings.useHousesOfRenaissance ? 6 : 5) -
    (state.players[playerId]?.familyTileId === 'della_scala' ? 1 : 0);
  return Math.min(total, Math.max(1, maxOptions));
}

function triggerViscontiOnPlayLeader(
  state: GameState,
  player: PlayerState,
  rng: RngFn = Math.random
): void {
  if (player.familyTileId !== 'visconti' || !player.viscontiTokens) return;
  const hasInactive = player.viscontiTokens.some((t) => !t.activated);
  if (hasInactive) {
    state.pendingActions.unshift({
      id: makePendingId(state, 'visconti_tok', 0),
      playerId: player.id,
      type: 'VISCONTI_ACTIVATE_TOKEN',
      payload: { sourceName: '維斯孔蒂家族能力' },
    });
  } else {
    // 5 枚代幣皆已啟動（第 6 張起）：自動領取全部 5 枚獎勵總和
    const total: ResourceBundle = {};
    for (const tok of player.viscontiTokens) {
      addToBundle(total, tok.reward);
    }
    grantResourcesWithPenalties(state, player, total, rng);
    pushLog(
      state,
      `${player.name} 觸發維斯孔蒂全部 5 枚代幣獎勵`,
      player.id
    );
  }
}

function enqueueOpponentResponses(
  state: GameState,
  sourcePlayerId: string,
  tasks: OpponentResponseTask[]
): void {
  // 跨玩家互動會暴露對手選擇，立即鎖定 Undo
  state.turnUndoSnapshot = null;

  const actionable: OpponentResponseTask[] = [];
  for (const task of tasks) {
    const opp = state.players[task.targetPlayerId];
    if (!opp) continue;
    if (task.kind === 'DISCARD_CARD_CHOICE' && task.allowedColors) {
      const [c1, c2] = task.allowedColors;
      const total = opp.cards[c1].length + opp.cards[c2].length;
      if (total === 0) {
        pushLog(
          state,
          `${opp.name} 無符合類型發展卡，免除「${task.sourceCardName}」棄卡效果`,
          opp.id
        );
        continue;
      }
    } else if (task.kind === 'GIVE_ANY_RESOURCE_BUNDLE') {
      const sum =
        opp.resources.wood +
        opp.resources.stone +
        opp.resources.coin +
        opp.resources.servant;
      if (sum === 0) {
        pushLog(
          state,
          `${opp.name} 無任何基礎資源可繳納，免除「${task.sourceCardName}」貢賦`,
          opp.id
        );
        continue;
      }
    }
    actionable.push(task);
  }

  if (actionable.length === 0) return;

  state.opponentResponseQueue = [
    ...(state.opponentResponseQueue ?? []),
    ...actionable,
  ];
  if (!state.pendingActions.some((p) => p.type === 'OPPONENT_INTERACTION_WAIT')) {
    state.pendingActions.unshift({
      id: makePendingId(state, 'oppwait', 0),
      playerId: sourcePlayerId,
      type: 'OPPONENT_INTERACTION_WAIT',
      payload: {
        sourceCardId: actionable[0].sourceCardId,
        sourceCardName: actionable[0].sourceCardName,
      },
    });
  }
}

function drawSpecialTokens(
  state: GameState,
  player: PlayerState,
  rawCount: number,
  rng: RngFn = Math.random
): string[] {
  if (!state.specialTokenDeck) return [];
  const penalty = getSpecialTokenGainPenalty(state, player.id);
  const count = Math.max(0, rawCount + penalty);
  if (count <= 0) return [];
  if (!player.specialTokens) player.specialTokens = [];
  const drawn: string[] = [];
  for (let i = 0; i < count; i++) {
    if (state.specialTokenDeck.length === 0) {
      if (state.specialTokenDiscard && state.specialTokenDiscard.length > 0) {
        state.specialTokenDeck = shuffle(state.specialTokenDiscard, rng);
        state.specialTokenDiscard = [];
      } else {
        break;
      }
    }
    const nextToken = state.specialTokenDeck.shift();
    if (nextToken) {
      player.specialTokens.push(nextToken);
      drawn.push(nextToken);
    }
  }
  return drawn;
}

function consumeSpecialTokens(
  state: GameState,
  player: PlayerState,
  count: number,
  selectedIndices?: number[]
): boolean {
  if (count <= 0) return true;
  if (!player.specialTokens || player.specialTokens.length < count) return false;
  if (!state.specialTokenDiscard) state.specialTokenDiscard = [];

  if (
    selectedIndices &&
    selectedIndices.length === count &&
    new Set(selectedIndices).size === count &&
    selectedIndices.every((idx) => idx >= 0 && idx < player.specialTokens!.length)
  ) {
    const sortedDesc = [...selectedIndices].sort((a, b) => b - a);
    for (const idx of sortedDesc) {
      const [removed] = player.specialTokens.splice(idx, 1);
      if (removed) state.specialTokenDiscard.push(removed);
    }
    return true;
  }

  for (let i = 0; i < count; i++) {
    const removed = player.specialTokens.pop();
    if (removed) state.specialTokenDiscard.push(removed);
  }
  return true;
}

function checkDellaRovereFaithTiles(
  state: GameState,
  player: PlayerState,
  rng: RngFn = Math.random
): void {
  if (player.familyTileId !== 'della_rovere' || !state.specialFaithTiles) return;
  for (const tile of state.specialFaithTiles) {
    if (tile.claimedByPlayerId === null && player.resources.faith >= tile.step) {
      tile.claimedByPlayerId = player.id;
      if (tile.reward.resources) {
        addResourcesRaw(player.resources, tile.reward.resources);
      }
      if (tile.reward.specialTokens) {
        drawSpecialTokens(state, player, tile.reward.specialTokens, rng);
      }
      if (tile.reward.drawLeaders && state.remainingLeaderDeck) {
        for (let i = 0; i < tile.reward.drawLeaders; i++) {
          const nextLeader = state.remainingLeaderDeck.shift();
          if (nextLeader) {
            player.leaders.push({
              leaderId: nextLeader,
              status: 'in_hand',
              usedThisRound: false,
            });
          }
        }
      }
      if (
        tile.reward.freePlayLeader &&
        player.leaders.some((l) => l.status === 'in_hand')
      ) {
        state.pendingActions.unshift({
          id: makePendingId(state, `drfaith_ldr_${tile.step}`, 0),
          playerId: player.id,
          type: 'FREE_PLAY_LEADER',
          payload: {
            sourceName: `德拉羅維雷信仰板塊（${tile.step} 格）`,
          },
        });
      }
      if (tile.reward.councilPrivileges) {
        state.pendingActions.unshift({
          id: makePendingId(state, `drfaith_${tile.step}`, 0),
          playerId: player.id,
          type: 'COUNCIL_PRIVILEGE',
          payload: {
            count: tile.reward.councilPrivileges,
            mustBeDifferent: true,
            sourceName: `德拉羅維雷信仰板塊（${tile.step} 格）`,
          },
        });
      }
      pushLog(
        state,
        `${player.name} 抵達信仰軌第 ${tile.step} 格，領取德拉羅維雷特殊信仰板塊獎勵`,
        player.id
      );
    }
  }
}

function payResourcesWithParacelso(
  state: GameState,
  player: PlayerState,
  cost: ResourceBundle
): ResourceBundle {
  const paracelso = hasParacelsoServants(state, player.id);
  const actualPaid: ResourceBundle = {};
  for (const [key, amount] of Object.entries(cost)) {
    const res = key as ResourceType;
    if (!amount || amount <= 0) continue;
    const avail = player.resources[res];
    if (avail >= amount) {
      player.resources[res] -= amount;
      actualPaid[res] = (actualPaid[res] ?? 0) + amount;
    } else if (
      paracelso &&
      (res === 'wood' || res === 'stone' || res === 'coin')
    ) {
      const short = amount - avail;
      player.resources[res] = 0;
      if (avail > 0) actualPaid[res] = (actualPaid[res] ?? 0) + avail;
      player.resources.servant = Math.max(0, player.resources.servant - short);
      actualPaid.servant = (actualPaid.servant ?? 0) + short;
    } else {
      player.resources[res] = 0;
      if (avail > 0) actualPaid[res] = (actualPaid[res] ?? 0) + avail;
    }
  }
  return actualPaid;
}

function applySlottedTokenReward(
  state: GameState,
  player: PlayerState,
  tokenId: string,
  sourceName: string,
  rng: RngFn = Math.random,
  sourceCardId?: string
): void {
  const def = getSpecialTokenById(tokenId);
  if (!def) return;
  if (def.effect.kind === 'gain_resources') {
    grantResourcesWithPenalties(state, player, def.effect.resources, rng);
  } else if (def.effect.kind === 'choice_resources') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'slottedchoice', 0),
      playerId: player.id,
      type: 'SLOTTED_TOKEN_CHOICE',
      payload: {
        tokenId,
        options: def.effect.options,
        sourceName,
      },
    });
  } else if (def.effect.kind === 'council_privilege') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'slottedpriv', 0),
      playerId: player.id,
      type: 'COUNCIL_PRIVILEGE',
      payload: {
        count: def.effect.count,
        mustBeDifferent: true,
        sourceName,
      },
    });
  } else if (def.effect.kind === 'bonus_harvest') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'slottedharv', 0),
      playerId: player.id,
      type: 'BONUS_HARVEST',
      payload: {
        baseValue: def.effect.baseValue,
        sourceName,
        ...(sourceCardId ? { excludeCardIds: [sourceCardId] } : {}),
      },
    });
  } else if (def.effect.kind === 'bonus_production') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'slottedprod', 0),
      playerId: player.id,
      type: 'BONUS_PRODUCTION',
      payload: {
        baseValue: def.effect.baseValue,
        sourceName,
        ...(sourceCardId ? { excludeCardIds: [sourceCardId] } : {}),
      },
    });
  } else if (def.effect.kind === 'bonus_tower_action') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'slottedtwr', 0),
      playerId: player.id,
      type: 'BONUS_TOWER_ACTION',
      payload: {
        allowedColors: [def.effect.color],
        baseValue: def.effect.baseValue,
        sourceName,
      },
    });
  }
}

function onCardAcquiredHooks(
  state: GameState,
  player: PlayerState,
  card: CardDefinition,
  actualPaid: ResourceBundle,
  rng: RngFn = Math.random
): void {
  // 1. 蒙特費爾特羅：興建建築卡時實際花費的木頭與石頭存入家族板塊
  if (player.familyTileId === 'da_montefeltro' && card.color === 'building') {
    if (!player.montefeltroBank) player.montefeltroBank = { wood: 0, stone: 0 };
    player.montefeltroBank.wood += actualPaid.wood ?? 0;
    player.montefeltroBank.stone += actualPaid.stone ?? 0;
  }

  // 2. 梅迪奇：拿取角色卡時額外獲得 1 個特殊代幣
  if (player.familyTileId === 'medici' && card.color === 'character') {
    drawSpecialTokens(state, player, 1, rng);
  }

  // 3. 亞拉岡：拿取領地卡時立刻以「啟動點數 - 1」執行收成（不可加僕或角色卡加值）
  if (
    player.familyTileId === 'aragonesi' &&
    card.color === 'territory' &&
    card.activationValue !== undefined
  ) {
    const harvestVal = card.activationValue - 1;
    if (harvestVal >= 1) {
      executeHarvestEffects(state, player, harvestVal, rng);
      pushLog(
        state,
        `${player.name} 觸發亞拉岡家族能力，以點數 ${harvestVal} 執行收成`,
        player.id
      );
    }
  }

  // 4. 奧爾西尼：每湊齊 1 組四色發展卡各 1 張領取階段獎勵
  if (player.familyTileId === 'orsini') {
    const sets = Math.min(
      player.cards.territory.length,
      player.cards.character.length,
      player.cards.building.length,
      player.cards.venture.length
    );
    let claimed = player.orsiniSetsClaimed ?? 0;
    while (sets > claimed && claimed < 4) {
      claimed += 1;
      player.orsiniSetsClaimed = claimed;
      if (claimed === 1) {
        // 第 1 組：從剩餘領袖牌庫抽 2 張領袖卡
        let drawn = 0;
        for (let i = 0; i < 2; i++) {
          const nextLeader = state.remainingLeaderDeck?.shift();
          if (nextLeader) {
            player.leaders.push({
              leaderId: nextLeader,
              status: 'in_hand',
              usedThisRound: false,
            });
            drawn += 1;
          }
        }
        pushLog(
          state,
          `${player.name} 達成奧爾西尼第 1 組四色成套，抽取 ${drawn} 張領袖卡`,
          player.id
        );
      } else if (claimed === 2) {
        if (player.leaders.some((l) => l.status === 'in_hand')) {
          state.pendingActions.unshift({
            id: makePendingId(state, 'orsini2', claimed),
            playerId: player.id,
            type: 'FREE_PLAY_LEADER',
            payload: { sourceName: '奧爾西尼第 2 組獎勵' },
          });
        }
        pushLog(
          state,
          `${player.name} 達成奧爾西尼第 2 組四色成套，可無視條件打出 1 張領袖卡`,
          player.id
        );
      } else if (claimed === 3) {
        player.resources.vp += 10;
        pushLog(
          state,
          `${player.name} 達成奧爾西尼第 3 組四色成套，獲得 10 點勝利點數`,
          player.id
        );
      } else if (claimed === 4) {
        player.resources.vp += 15;
        pushLog(
          state,
          `${player.name} 達成奧爾西尼第 4 組四色成套，獲得 15 點勝利點數`,
          player.id
        );
      }
    }
  }

  // 5. 新領袖永久能力：拿取特定顏色發展卡時獲得資源
  for (const { definition } of getPlayedLeaderEntries(state, player.id)) {
    if (
      definition.effect.kind === 'perm_on_take_card_gain' &&
      definition.effect.color === card.color
    ) {
      grantResourcesWithPenalties(state, player, definition.effect.resources, rng);
    }
  }

  // 6. 特殊發展卡：若此卡可置放特殊代幣（綠框／市集連動）且玩家持有特殊代幣，推入選擇
  const needsSlot = card.permanentEffects.some(
    (e) =>
      e.kind === 'slot_special_token_on_activate' ||
      e.kind === 'slot_special_token_on_market'
  );
  if (needsSlot && (player.specialTokens?.length ?? 0) > 0) {
    state.pendingActions.unshift({
      id: makePendingId(state, 'slottoken', 0),
      playerId: player.id,
      type: 'SLOT_SPECIAL_TOKEN',
      payload: { cardId: card.id, cardName: card.name },
    });
  }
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
  rng: RngFn,
  settings?: Partial<RoomSettings>
): {
  decks: Record<CardColor, Record<Period, string[]>>;
  activeDeckCardIds?: string[];
} {
  const usePazzi = Boolean(settings?.usePazziConspiracy);
  const useKs = Boolean(settings?.useKickstarterCards);
  const isCustom = settings?.pazziDeckSetupMode === 'custom';
  const decks = {} as Record<CardColor, Record<Period, string[]>>;
  const selectedAll: string[] = [];

  for (const color of CARD_COLORS) {
    decks[color] = { 1: [], 2: [], 3: [] };
    for (const period of [1, 2, 3] as Period[]) {
      const customIds = isCustom
        ? settings?.customSelectedCardIds?.[color]?.[period]
        : undefined;
      let picked: string[];
      if (customIds && customIds.length === 8) {
        picked = shuffle(customIds, rng);
      } else {
        const pool = [
          ...getCardsByColorAndPeriod(color, period).map((c) => c.id),
          ...(usePazzi
            ? getPazziCardsByColorAndPeriod(color, period).map((c) => c.id)
            : []),
          ...(useKs
            ? getKsCardsByColorAndPeriod(color, period).map((c) => c.id)
            : []),
        ];
        picked = shuffle(pool, rng).slice(0, 8);
      }
      decks[color][period] = picked;
      selectedAll.push(...picked);
    }
  }

  return {
    decks,
    ...(usePazzi || useKs
      ? { activeDeckCardIds: [...selectedAll].sort() }
      : {}),
  };
}

function createEmptySpecialTower(): TowerFloor[] {
  const requiredValues = [1, 3, 5, 7];
  const floors: FloorNumber[] = [1, 2, 3, 4];
  return floors.map((floor, idx) => ({
    floor,
    requiredValue: requiredValues[idx],
    cardId: null,
    worker: null,
    specialTokenBonus: floor === 3 ? 1 : floor === 4 ? 2 : undefined,
  }));
}

function buildSpecialDeckAndAdaptationTower(rng: RngFn): {
  specialDeck: Record<Period, string[]>;
  initialAdaptationTower: CardColor;
  initialAdaptationCardId: string;
} {
  const specialDeck = {} as Record<Period, string[]>;
  const leftovers: CardDefinition[] = [];
  for (const period of [1, 2, 3] as Period[]) {
    const shuffled = shuffle(getSpecialCardsByPeriod(period), rng);
    specialDeck[period] = shuffled.slice(0, 8).map((c) => c.id);
    leftovers.push(...shuffled.slice(8));
  }
  const pickedLeftover =
    leftovers.length > 0
      ? leftovers[Math.floor(rng() * leftovers.length)]
      : SPECIAL_CARDS[0];
  return {
    specialDeck,
    initialAdaptationTower: pickedLeftover.color,
    initialAdaptationCardId: pickedLeftover.id,
  };
}

function drawExcommunicationTiles(
  rng: RngFn,
  includeHor = false
): [string, string, string] {
  const pick = (period: Period): string => {
    const pool = getExcommunicationsByPeriod(period, includeHor);
    return pool[Math.floor(rng() * pool.length)].id;
  };
  return [pick(1), pick(2), pick(3)];
}

function randomizeInitialTurnOrder(state: GameState, rng: RngFn): void {
  state.turnOrder = shuffle(state.turnOrder, rng);
  const coinTable = state.settings.useHousesOfRenaissance
    ? HOR_INITIAL_COINS_BY_ORDER
    : INITIAL_COINS_BY_ORDER;
  state.turnOrder.forEach((pid, idx) => {
    state.players[pid].resources.coin = coinTable[idx] ?? 0;
  });
  const orderSummary = state.turnOrder
    .map(
      (pid, idx) =>
        `${idx + 1}. ${state.players[pid].name}（${coinTable[idx] ?? 0}金）`
    )
    .join(' → ');
  pushLog(state, `隨機抽籤決定初始行動順位：${orderSummary}`);
}

function initializeAdvancedSetupDraft(state: GameState, rng: RngFn): GameState {
  const playerIds = state.turnOrder;
  const isHor = Boolean(state.settings.useHousesOfRenaissance);
  const isPazzi = Boolean(state.settings.usePazziConspiracy);
  const leaderMode: LeaderDeckMode = isHor
    ? (state.settings.leaderDeckMode ?? 'mixed')
    : 'base';
  const shuffledLeaders = shuffle(
    getLeaderPool(leaderMode, isPazzi).map((l) => l.id),
    rng
  );

  let cursor = 0;
  let familyAuction: FamilyAuctionState | undefined;

  if (isHor) {
    const pickedFamilies = shuffle(getFamilyTilePool(isPazzi), rng).slice(
      0,
      playerIds.length
    );
    const pickedAuctions = shuffle(AUCTION_TILES, rng).slice(0, playerIds.length);
    const slots: AuctionSlotState[] = pickedFamilies.map((fam, idx) => {
      let sforzaPreviewLeaderIds: [string, string] | undefined;
      if (
        (fam.id === 'sforza' || fam.id === 'visconti') &&
        shuffledLeaders.length >= cursor + 2
      ) {
        sforzaPreviewLeaderIds = [
          shuffledLeaders[cursor],
          shuffledLeaders[cursor + 1],
        ];
        cursor += 2;
      }
      return {
        auctionTileId: pickedAuctions[idx].id,
        familyTileId: fam.id,
        sforzaPreviewLeaderIds,
        bidderPlayerId: null,
        bidRowIndex: null,
      };
    });
    familyAuction = {
      slots,
      queueOrder: playerIds.slice(1),
      activeBidderId: playerIds[0],
      isDisplacedBid: false,
    };
  }

  const leaderPacks: Record<string, string[]> = {};
  const leaderPendingPicks: Record<string, string | null> = {};
  playerIds.forEach((pid) => {
    leaderPacks[pid] = shuffledLeaders.slice(cursor, cursor + 4);
    cursor += 4;
    leaderPendingPicks[pid] = null;
  });

  if (isHor || isPazzi || state.settings.useKickstarterCards) {
    state.remainingLeaderDeck = shuffledLeaders.slice(cursor);
  }

  const bonusTilePool = isHor
    ? HOR_ADVANCED_PERSONAL_BONUS_TILES
    : ADVANCED_PERSONAL_BONUS_TILES;

  state.phase = 'SETUP_DRAFT';
  state.setupDraft = {
    stage: 'BONUS_TILE',
    bonusTileOrder: [...playerIds].reverse(),
    bonusTileTurnIndex: 0,
    availableBonusTileIds: bonusTilePool.map((t) => t.id),
    ...(familyAuction ? { familyAuction } : {}),
    leaderDraftRound: 1,
    leaderPacks,
    leaderPendingPicks,
  };
  pushLog(
    state,
    isHor
      ? '進入《文藝復興家族》開局準備：挑選個人獎勵板塊 → 家族板塊拍賣 → 領袖卡私密輪抽'
      : '進入進階模式開局準備：依反向順位挑選個人獎勵板塊，接著進行領袖卡私密輪抽'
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
  isCardImmediate = false,
  rng: RngFn = Math.random,
  actionValue?: number,
  sourceCardId?: string,
  excludeCardIds?: string[]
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
        if ((effectiveBundle.vp ?? 0) > 0) {
          applyMacchiavelliBonusIfVpGained(state, player, effectiveBundle.vp!);
        }
        if ((effectiveBundle.faith ?? 0) > 0) {
          checkDellaRovereFaithTiles(state, player, rng);
        }
        break;
      }
      case 'lose_resources': {
        for (const [k, amt] of Object.entries(effect.resources)) {
          const res = k as ResourceType;
          if (!amt || amt <= 0) continue;
          player.resources[res] = Math.max(0, player.resources[res] - amt);
        }
        break;
      }
      case 'lose_all_servants': {
        player.resources.servant = 0;
        if (effect.gain) {
          grantResourcesWithPenalties(state, player, effect.gain, rng);
        }
        break;
      }
      case 'opponents_lose_resource': {
        for (const other of Object.values(state.players)) {
          if (other.id === player.id) continue;
          other.resources[effect.resource] = Math.max(
            0,
            other.resources[effect.resource] - effect.amount
          );
        }
        break;
      }
      case 'gain_vp_per_four_vp': {
        const gainVp = Math.floor(player.resources.vp / 4);
        if (gainVp > 0) {
          grantResourcesWithPenalties(state, player, { vp: gainVp }, rng);
        }
        break;
      }
      case 'gain_special_tokens': {
        drawSpecialTokens(state, player, effect.count, rng);
        break;
      }
      case 'draw_leader_card': {
        for (let i = 0; i < effect.count; i++) {
          const nextLeader = state.remainingLeaderDeck?.shift();
          if (nextLeader) {
            player.leaders.push({
              leaderId: nextLeader,
              status: 'in_hand',
              usedThisRound: false,
            });
          }
        }
        break;
      }
      case 'jump_to_military_first': {
        const maxMil = Math.max(
          ...Object.values(state.players).map((p) => p.resources.military)
        );
        if (maxMil > player.resources.military) {
          player.resources.military = maxMil;
        }
        break;
      }
      case 'slot_special_token_on_activate': {
        if (sourceCardId && player.slottedSpecialTokens?.[sourceCardId]) {
          applySlottedTokenReward(
            state,
            player,
            player.slottedSpecialTokens[sourceCardId],
            sourceName,
            rng,
            sourceCardId
          );
        }
        break;
      }
      case 'gain_per_card': {
        const count = player.cards[effect.targetColor].length;
        if (count > 0) {
          grantResourcesWithPenalties(
            state,
            player,
            scaleBundle(effect.gain, count),
            rng
          );
        }
        break;
      }
      case 'gain_per_card_capped_by_value': {
        const rawCount = player.cards[effect.targetColor].length;
        const cap = actionValue !== undefined ? Math.max(0, actionValue) : rawCount;
        const count = Math.min(rawCount, cap);
        if (count > 0) {
          grantResourcesWithPenalties(
            state,
            player,
            scaleBundle(effect.gain, count),
            rng
          );
        }
        break;
      }
      case 'gain_per_played_leader': {
        const playedCount = player.leaders.filter((l) => l.status === 'played').length;
        if (playedCount > 0) {
          grantResourcesWithPenalties(
            state,
            player,
            scaleBundle(effect.gain, playedCount),
            rng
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
            scaleBundle(effect.gain, units),
            rng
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
        const effCount = computeEffectivePrivilegeCount(
          state,
          player.id,
          effect.count,
          effect.mustBeDifferent
        );
        newlyQueued.push({
          id: makePendingId(state, 'priv', idx),
          playerId: player.id,
          type: 'COUNCIL_PRIVILEGE',
          payload: {
            count: effCount,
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
            allowSpecialTower: effect.allowSpecialTower,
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
      case 'free_play_leader': {
        if (player.leaders.some((l) => l.status === 'in_hand')) {
          newlyQueued.push({
            id: makePendingId(state, 'freeldr', idx),
            playerId: player.id,
            type: 'FREE_PLAY_LEADER',
            payload: { sourceName },
          });
        }
        break;
      }
      case 'take_discarded_base_card_free': {
        const candidates = (state.discardedBaseCards ?? []).filter((cid) =>
          effect.onlyColor ? getCardById(cid)?.color === effect.onlyColor : true
        );
        if (candidates.length > 0) {
          newlyQueued.push({
            id: makePendingId(state, 'takedisc', idx),
            playerId: player.id,
            type: 'TAKE_DISCARDED_BASE_CARD',
            payload: { sourceName, onlyColor: effect.onlyColor },
          });
        }
        break;
      }
      case 'activate_another_card_ignore_value': {
        const pool =
          effect.targetColor === 'building_or_territory'
            ? [...player.cards.building, ...player.cards.territory]
            : player.cards[effect.targetColor];
        const excludeSet = new Set<string>([
          ...(excludeCardIds ?? []),
          ...(sourceCardId ? [sourceCardId] : []),
        ]);
        const candidates = pool.filter((cid) => !excludeSet.has(cid));
        const repeatCount = Math.min(effect.count ?? 1, candidates.length);
        const mergedExcludeIds = Array.from(excludeSet);
        for (let r = 0; r < repeatCount; r++) {
          newlyQueued.push({
            id: makePendingId(state, `actextra_${r}`, idx),
            playerId: player.id,
            type: 'ACTIVATE_EXTRA_CARD_FREE',
            payload: {
              targetColor: effect.targetColor,
              excludeCardId: sourceCardId,
              excludeCardIds: mergedExcludeIds,
              sourceName,
            },
          });
        }
        break;
      }
      case 'borrow_opponent_action': {
        const eligibleOpponents = state.turnOrder.filter((pid) => {
          if (pid === player.id) return false;
          const opp = state.players[pid];
          return effect.mode === 'production'
            ? opp.cards.building.length > 0
            : opp.cards.territory.length > 0;
        });
        if (eligibleOpponents.length > 0) {
          newlyQueued.push({
            id: makePendingId(state, 'borrow', idx),
            playerId: player.id,
            type: 'BORROW_OPPONENT_ACTION',
            payload: {
              mode: effect.mode,
              baseValue: effect.baseValue,
              sourceName,
            },
          });
        }
        break;
      }
      case 'opponents_discard_card': {
        const oppOrder = state.turnOrder.filter((pid) => pid !== player.id);
        const tasks: OpponentResponseTask[] = oppOrder.map((oppId, tIdx) => ({
          id: makePendingId(state, `oppdisc_${tIdx}`, idx),
          sourcePlayerId: player.id,
          targetPlayerId: oppId,
          sourceCardId: sourceCardId ?? '',
          sourceCardName: sourceName,
          kind: 'DISCARD_CARD_CHOICE',
          allowedColors: effect.allowedColors,
        }));
        enqueueOpponentResponses(state, player.id, tasks);
        break;
      }
      case 'tribute_from_opponents': {
        const oppOrder = state.turnOrder.filter((pid) => pid !== player.id);
        const tasks: OpponentResponseTask[] = oppOrder.map((oppId, tIdx) => ({
          id: makePendingId(state, `opptrib_${tIdx}`, idx),
          sourcePlayerId: player.id,
          targetPlayerId: oppId,
          sourceCardId: sourceCardId ?? '',
          sourceCardName: sourceName,
          kind: 'GIVE_ANY_RESOURCE_BUNDLE',
          tributeAmount: effect.amount,
        }));
        enqueueOpponentResponses(state, player.id, tasks);
        break;
      }
      case 'copy_own_territory_harvest': {
        const others = player.cards.territory.filter((cid) => cid !== sourceCardId);
        if (others.length > 0) {
          newlyQueued.push({
            id: makePendingId(state, 'copyterr', idx),
            playerId: player.id,
            type: 'COPY_OWN_TERRITORY_HARVEST',
            payload: { excludeCardId: sourceCardId, sourceName },
          });
        }
        break;
      }
      case 'ks9_free_character_from_board': {
        const charMax = getMaxCardsForColor(state, player.id, 'character');
        const hasAnyCharOnBoard = state.towers.character.some(
          (f) => f.cardId !== null
        );
        if (player.cards.character.length < charMax && hasAnyCharOnBoard) {
          newlyQueued.push({
            id: makePendingId(state, 'ks9char', idx),
            playerId: player.id,
            type: 'KS9_FREE_CHARACTER_FROM_BOARD',
            payload: { sourceName },
          });
        }
        break;
      }
      case 'copy_opponent_character_immediate': {
        const copiedThisTurn = effect.oncePerTurnPerCard
          ? (player.ks11CopiedCardIdsThisTurn ?? [])
          : [];
        const hasValidTarget = state.turnOrder.some((pid) => {
          if (pid === player.id) return false;
          return state.players[pid].cards.character.some((cid) => {
            if (copiedThisTurn.includes(cid)) return false;
            const c = getCardById(cid);
            return (
              c &&
              c.immediateEffects.length > 0 &&
              !c.immediateEffects.some(
                (e) => e.kind === 'copy_opponent_character_immediate'
              )
            );
          });
        });
        if (hasValidTarget) {
          newlyQueued.push({
            id: makePendingId(state, 'copyoppchar', idx),
            playerId: player.id,
            type: 'COPY_OPPONENT_CHAR_IMMEDIATE',
            payload: {
              oncePerTurnPerCard: Boolean(effect.oncePerTurnPerCard),
              sourceName,
            },
          });
        }
        break;
      }
      case 'copy_own_venture_immediate': {
        const hasValidVenture = player.cards.venture.some((cid) => {
          const c = getCardById(cid);
          return c && c.immediateEffects.length > 0;
        });
        if (hasValidVenture) {
          newlyQueued.push({
            id: makePendingId(state, 'copyvent', idx),
            playerId: player.id,
            type: 'COPY_OWN_VENTURE_IMMEDIATE',
            payload: { sourceName },
          });
        }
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
  finalValue: number,
  rng: RngFn = Math.random,
  maxCards?: number,
  options?: {
    harvestChoices?: Record<string, number>;
    overrideTerritoryCardIds?: string[];
    skipPersonalBonus?: boolean;
    excludeCardIds?: string[];
  }
): string[] {
  if (!options?.skipPersonalBonus) {
    const tile = getEffectivePersonalBonusTile(player);
    grantResourcesWithPenalties(state, player, tile.harvestGain, rng);
  }

  const territoryList =
    options?.overrideTerritoryCardIds ?? player.cards.territory;
  const triggeredNames: string[] = [];
  for (const cardId of territoryList) {
    if (options?.excludeCardIds?.includes(cardId)) continue;
    if (maxCards !== undefined && triggeredNames.length >= maxCards) break;
    const card = getCardById(cardId);
    if (
      card &&
      card.activationValue !== undefined &&
      finalValue >= card.activationValue
    ) {
      triggeredNames.push(card.name);
      // 處理收成二選一（#147/#148/#149）
      const remainingEffects: CardEffect[] = [];
      for (const eff of card.permanentEffects) {
        if (eff.kind === 'choice_gain' && eff.options.length > 0) {
          const chosenIdx = options?.harvestChoices?.[card.id] ?? 0;
          const opt = eff.options[chosenIdx] ?? eff.options[0];
          grantResourcesWithPenalties(state, player, opt.gain, rng);
        } else {
          remainingEffects.push(eff);
        }
      }
      if (remainingEffects.length > 0) {
        resolveImmediateEffects(
          state,
          player,
          remainingEffects,
          card.name,
          false,
          rng,
          finalValue,
          card.id
        );
      }
    }
  }
  return triggeredNames;
}

function executeProductionEffects(
  state: GameState,
  player: PlayerState,
  finalValue: number,
  productionChoices?: Record<string, number | null>,
  rng: RngFn = Math.random,
  maxCards?: number,
  productionTokenIndices?: Record<string, number[]>,
  options?: {
    overrideBuildingCardIds?: string[];
    skipPersonalBonus?: boolean;
    excludeCardIds?: string[];
  }
): string[] {
  // 嚴格執行「生產暫存區（Production Buffer）」：
  // 建築 A 產出的資源先寫入暫存區，不可支付同一輪建築 B 的轉換費用，全部確認後才併入玩家資源庫
  const productionBuffer: ResourceBundle = {};
  if (!options?.skipPersonalBonus) {
    const tile = getEffectivePersonalBonusTile(player);
    const personalGain = applyResourceGainPenalties(
      state,
      player.id,
      tile.productionGain
    );
    addToBundle(productionBuffer, personalGain);
  }

  const triggeredNames: string[] = [];
  const newlyQueued: PendingAction[] = [];
  let activatedCardCount = 0;
  const buildingList = options?.overrideBuildingCardIds ?? player.cards.building;

  buildingList.forEach((cardId, cardIdx) => {
    if (options?.excludeCardIds?.includes(cardId)) return;
    if (maxCards !== undefined && activatedCardCount >= maxCards) return;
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

    let cardTriggered = false;
    for (const effect of card.permanentEffects) {
      if (effect.kind === 'gain_resources') {
        const adjusted = applyResourceGainPenalties(
          state,
          player.id,
          effect.resources
        );
        addToBundle(productionBuffer, adjusted);
        triggeredNames.push(card.name);
        cardTriggered = true;
      } else if (effect.kind === 'gain_special_tokens') {
        drawSpecialTokens(state, player, effect.count, rng);
        triggeredNames.push(card.name);
        cardTriggered = true;
      } else if (effect.kind === 'slot_special_token_on_activate') {
        if (player.slottedSpecialTokens?.[card.id]) {
          applySlottedTokenReward(
            state,
            player,
            player.slottedSpecialTokens[card.id],
            card.name,
            rng,
            card.id
          );
          triggeredNames.push(card.name);
          cardTriggered = true;
        }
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
          cardTriggered = true;
        }
      } else if (effect.kind === 'gain_per_card_capped_by_value') {
        const count = Math.min(
          player.cards[effect.targetColor].length,
          Math.max(0, finalValue)
        );
        if (count > 0) {
          const adjusted = applyResourceGainPenalties(
            state,
            player.id,
            scaleBundle(effect.gain, count)
          );
          addToBundle(productionBuffer, adjusted);
          triggeredNames.push(card.name);
          cardTriggered = true;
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
        cardTriggered = true;
      } else if (effect.kind === 'activate_another_card_ignore_value') {
        const pool =
          effect.targetColor === 'building_or_territory'
            ? [...player.cards.building, ...player.cards.territory]
            : player.cards[effect.targetColor];
        const candidates = pool.filter((cid) => cid !== card.id);
        const repeatCount = Math.min(effect.count ?? 1, candidates.length);
        if (repeatCount > 0) {
          for (let r = 0; r < repeatCount; r++) {
            newlyQueued.push({
              id: makePendingId(state, `prodextra_${r}`, cardIdx),
              playerId: player.id,
              type: 'ACTIVATE_EXTRA_CARD_FREE',
              payload: {
                targetColor: effect.targetColor,
                excludeCardId: card.id,
                sourceName: card.name,
              },
            });
          }
          triggeredNames.push(card.name);
          cardTriggered = true;
        }
      } else if (effect.kind === 'convert_up_to_activation_value') {
        if (explicitChoice === null) continue;
        const maxTimes = Math.max(0, finalValue);
        const desiredTimes =
          explicitChoice !== undefined
            ? Math.min(maxTimes, Math.max(0, explicitChoice))
            : maxTimes;
        let executed = 0;
        for (let t = 0; t < desiredTimes; t++) {
          if (!canAfford(player.resources, effect.cost)) break;
          payResources(player.resources, effect.cost);
          const adjustedGain = applyResourceGainPenalties(
            state,
            player.id,
            effect.gain
          );
          addToBundle(productionBuffer, adjustedGain);
          executed += 1;
        }
        if (executed > 0) {
          triggeredNames.push(`${card.name}(×${executed})`);
          cardTriggered = true;
        }
      } else if (effect.kind === 'gain_token_or_pay_tokens_play_leader') {
        if (explicitChoice === null) continue;
        const canPayForLeader =
          (player.specialTokens?.length ?? 0) >= effect.payTokens &&
          player.leaders.some((l) => l.status === 'in_hand');
        if (explicitChoice === 1 && canPayForLeader) {
          consumeSpecialTokens(
            state,
            player,
            effect.payTokens,
            productionTokenIndices?.[choiceKey]
          );
          newlyQueued.push({
            id: makePendingId(state, 'prodplayldr', cardIdx),
            playerId: player.id,
            type: 'FREE_PLAY_LEADER',
            payload: { sourceName: card.name },
          });
          triggeredNames.push(`${card.name}(免費打領袖)`);
          cardTriggered = true;
        } else {
          drawSpecialTokens(state, player, 1, rng);
          triggeredNames.push(`${card.name}(+1標記)`);
          cardTriggered = true;
        }
      } else if (effect.kind === 'convert') {
        if (explicitChoice === null) {
          // 玩家明確選擇本次不發動此建築轉換
          continue;
        }
        const canAffordOpt = (opt: (typeof effect.options)[number]) =>
          canAfford(player.resources, opt.cost) &&
          (!opt.specialTokenCost ||
            (player.specialTokens?.length ?? 0) >= opt.specialTokenCost);

        const chosenOption =
          explicitChoice !== undefined
            ? effect.options[explicitChoice]
            : effect.options.find(canAffordOpt);

        if (chosenOption && canAffordOpt(chosenOption)) {
          payResources(player.resources, chosenOption.cost);
          if (chosenOption.specialTokenCost) {
            consumeSpecialTokens(
              state,
              player,
              chosenOption.specialTokenCost,
              productionTokenIndices?.[choiceKey]
            );
          }
          const adjustedGain = applyResourceGainPenalties(
            state,
            player.id,
            chosenOption.gain
          );
          addToBundle(productionBuffer, adjustedGain);
          if (chosenOption.specialTokenGain) {
            drawSpecialTokens(state, player, chosenOption.specialTokenGain, rng);
          }
          if (chosenOption.privilegeCount && chosenOption.privilegeCount > 0) {
            const effPrivCount = computeEffectivePrivilegeCount(
              state,
              player.id,
              chosenOption.privilegeCount,
              true
            );
            newlyQueued.push({
              id: makePendingId(state, 'prodpriv', cardIdx),
              playerId: player.id,
              type: 'COUNCIL_PRIVILEGE',
              payload: {
                count: effPrivCount,
                mustBeDifferent: true,
                sourceName: card.name,
              },
            });
          }
          triggeredNames.push(`${card.name}(${chosenOption.label})`);
          cardTriggered = true;
        }
      } else if (effect.kind === 'extort_opponents') {
        if (explicitChoice === null) continue;
        const oppOrder = state.turnOrder.filter((pid) => pid !== player.id);
        const totalNeed = effect.costPerOpponent * oppOrder.length;
        if (player.resources[effect.costResource] >= totalNeed && oppOrder.length > 0) {
          player.resources[effect.costResource] -= totalNeed;
          const tasks: OpponentResponseTask[] = oppOrder.map((oppId, tIdx) => ({
            id: makePendingId(state, `extort_${tIdx}`, cardIdx),
            sourcePlayerId: player.id,
            targetPlayerId: oppId,
            sourceCardId: card.id,
            sourceCardName: card.name,
            kind: 'PAY_RESOURCE_OR_VP',
            resourceOption: effect.opponentResourceOption,
            vpFallbackAmount: effect.opponentVpFallback,
          }));
          enqueueOpponentResponses(state, player.id, tasks);
          triggeredNames.push(card.name);
          cardTriggered = true;
        }
      } else if (effect.kind === 'discard_own_card_for_vp') {
        if (explicitChoice === null) continue;
        const hasTarget =
          effect.target === 'character'
            ? player.cards.character.length > 0
            : player.leaders.some((l) => l.status === 'played');
        if (hasTarget) {
          newlyQueued.push({
            id: makePendingId(state, 'discvp', cardIdx),
            playerId: player.id,
            type: 'DISCARD_OWN_CARD_FOR_VP',
            payload: {
              target: effect.target,
              vp: effect.vp,
              sourceName: card.name,
            },
          });
          triggeredNames.push(card.name);
          cardTriggered = true;
        }
      } else if (effect.kind === 'empty_market_or_privilege') {
        if (explicitChoice === null) continue;
        newlyQueued.push({
          id: makePendingId(state, 'emptymkt', cardIdx),
          playerId: player.id,
          type: 'EMPTY_MARKET_OR_PRIVILEGE',
          payload: { sourceName: card.name },
        });
        triggeredNames.push(card.name);
        cardTriggered = true;
      } else if (effect.kind === 'convert_servant_to_leader') {
        if (explicitChoice === null) continue;
        if (
          player.resources.servant >= effect.servants &&
          state.remainingLeaderDeck &&
          state.remainingLeaderDeck.length > 0
        ) {
          player.resources.servant -= effect.servants;
          const nextLeader = state.remainingLeaderDeck.shift();
          if (nextLeader) {
            player.leaders.push({
              leaderId: nextLeader,
              status: 'in_hand',
              usedThisRound: false,
            });
          }
          triggeredNames.push(`${card.name}(抽領袖)`);
          cardTriggered = true;
        }
      } else if (
        effect.kind === 'copy_opponent_character_immediate' ||
        effect.kind === 'copy_own_venture_immediate'
      ) {
        if (explicitChoice === null) continue;
        resolveImmediateEffects(
          state,
          player,
          [effect],
          card.name,
          false,
          rng,
          finalValue,
          card.id
        );
        triggeredNames.push(card.name);
        cardTriggered = true;
      }
    }
    if (cardTriggered) activatedCardCount += 1;
  });

  // 全部建築確認完畢後才統一合併暫存區進入玩家資源庫
  addResourcesRaw(player.resources, productionBuffer);
  if ((productionBuffer.vp ?? 0) > 0) {
    applyMacchiavelliBonusIfVpGained(state, player, productionBuffer.vp!);
  }
  if ((productionBuffer.faith ?? 0) > 0) {
    checkDellaRovereFaithTiles(state, player, rng);
  }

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

  if (playerIds.length < 2 || playerIds.length > 5) {
    throw new Error('玩家人數必須為 2 至 5 人');
  }

  const isHor = Boolean(partialSettings.useHousesOfRenaissance || playerIds.length === 5);
  const settings: RoomSettings = {
    ...DEFAULT_ROOM_SETTINGS,
    ...partialSettings,
    useHousesOfRenaissance: isHor,
    useAdvancedRules: isHor ? true : Boolean(partialSettings.useAdvancedRules),
    leaderDeckMode: isHor ? (partialSettings.leaderDeckMode ?? 'mixed') : undefined,
  };

  const coinTable = isHor ? HOR_INITIAL_COINS_BY_ORDER : INITIAL_COINS_BY_ORDER;

  const players: Record<string, PlayerState> = {};
  playerIds.forEach((id, index) => {
    players[id] = {
      id,
      name: playerNames[id] ?? `玩家 ${index + 1}`,
      color: PLAYER_COLORS[index],
      resources: {
        wood: isHor ? 0 : 2,
        stone: isHor ? 0 : 2,
        servant: 3,
        coin: coinTable[index] ?? 0,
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
      ...(isHor
        ? {
            specialTokens: [],
            slottedSpecialTokens: {},
            montefeltroBank: { wood: 0, stone: 0 },
            orsiniSetsClaimed: 0,
          }
        : {}),
    };
  });

  const horInit = isHor ? buildSpecialDeckAndAdaptationTower(rng) : null;
  const drawnExcomm = excommunicationTiles ?? drawExcommunicationTiles(rng, isHor);
  const builtDecks = buildPeriodDecks(rng, settings);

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
    excommunicationTiles: drawnExcomm,
    pendingActions: [],
    players,
    actionLog: [],
    decks: builtDecks.decks,
    ...(builtDecks.activeDeckCardIds
      ? { activeDeckCardIds: builtDecks.activeDeckCardIds }
      : {}),
    vaticanResolvedPlayers: [],
    joinedPlayerIds: startInLobby ? [playerIds[0]] : [...playerIds],
    hostPlayerId: playerIds[0],
    turnMainActionDone: false,
    ...(isHor || settings.usePazziConspiracy || settings.useKickstarterCards
      ? {
          remainingLeaderDeck: shuffle(
            getLeaderPool(
              isHor ? (settings.leaderDeckMode ?? 'mixed') : 'base',
              Boolean(settings.usePazziConspiracy)
            ).map((l) => l.id),
            rng
          ),
        }
      : {}),
    ...(isHor && horInit
      ? {
          specialTower: createEmptySpecialTower(),
          specialDeck: horInit.specialDeck,
          discardedBaseCards: [],
          adaptationTile: createAdaptationTile(
            playerIds.length,
            horInit.initialAdaptationTower,
            horInit.initialAdaptationCardId
          ),
          specialTokenDeck: shuffle(
            SPECIAL_TOKENS.map((t) => t.id),
            rng
          ),
          specialTokenDiscard: [],
          remainingLeaderDeck: [],
          leaderActionSpaces: {},
          leaderActionSpacesExtra: {},
        }
      : {}),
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

  // 1b. 若啟用《文藝復興家族》，從特殊發展卡牌庫翻 4 張填入第 5 座特殊高塔
  if (state.specialTower && state.specialDeck) {
    const specialQueue = state.specialDeck[state.period];
    for (let floorIdx = 0; floorIdx < 4; floorIdx++) {
      state.specialTower[floorIdx].cardId = specialQueue.shift() ?? null;
      state.specialTower[floorIdx].worker = null;
      state.specialTower[floorIdx].extraWorkers = [];
    }
  }
  if (state.leaderActionSpaces) {
    state.leaderActionSpaces = {};
    state.leaderActionSpacesExtra = {};
  }

  // 2. 擲三顆公用骰子
  state.dice = {
    black: rollDie(rng),
    white: rollDie(rng),
    orange: rollDie(rng),
  };

  // 3. 歸還所有玩家家族成員（科隆納含第 5 枚棕色棋）並重置每輪狀態
  for (const playerId of state.turnOrder) {
    const player = state.players[playerId];
    player.availableWorkers =
      player.familyTileId === 'colonna' ? [...COLONNA_WORKERS] : [...ALL_WORKERS];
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
        player.familyTileId === 'medici'
          ? MEDICI_CHARACTER_ENDGAME_VP[Math.min(8, player.cards.character.length)]
          : CHARACTER_ENDGAME_VP[Math.min(6, player.cards.character.length)];
      let ventureVp = player.cards.venture.reduce((sum, cardId) => {
        const card = getCardById(cardId);
        if (!card) return sum;
        let vp = card.endGameVp ?? 0;
        if (card.endGameVpRule) {
          const rule = card.endGameVpRule;
          if (rule.kind === 'per_special_token') {
            vp += Math.min(rule.maxVp, (player.specialTokens?.length ?? 0) * rule.vpPerUnit);
          } else if (rule.kind === 'per_wood_stone_pair') {
            vp += Math.min(
              rule.maxVp,
              Math.min(player.resources.wood, player.resources.stone) * rule.vpPerUnit
            );
          } else if (rule.kind === 'per_servant') {
            vp += Math.min(rule.maxVp, player.resources.servant * rule.vpPerUnit);
          } else if (rule.kind === 'per_military_step') {
            vp += Math.floor(player.resources.military / rule.step) * rule.vpPerUnit;
          } else if (rule.kind === 'per_played_leader') {
            const playedLeaders = player.leaders.filter((l) => l.status === 'played').length;
            vp += playedLeaders * rule.vpPerUnit;
          } else if (rule.kind === 'per_card_color') {
            vp += player.cards[rule.color].length * rule.vpPerUnit;
          } else if (rule.kind === 'if_never_excommunicated') {
            if (!player.everExcommunicated && player.excommunicatedPeriods.length === 0) {
              vp += rule.vp;
            }
          }
        }
        return sum + vp;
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
      let resourceVp = Math.floor(totalBasicResources / 5);

      // 尼可洛·馬基維利：終局每一獨立得分項目（> 0）皆額外 +1 勝利點數
      const macchiBonus = getMacchiavelliBonusVp(state, playerId);
      if (macchiBonus > 0) {
        if (territoryVp > 0) territoryVp += macchiBonus;
        if (characterVp > 0) characterVp += macchiBonus;
        if (ventureVp > 0) ventureVp += macchiBonus;
        if (militaryVp > 0) militaryVp += macchiBonus;
        if (resourceVp > 0) resourceVp += macchiBonus;
      }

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
        } else if (eff.kind === 'endgame_vp_loss_per_card_over_four') {
          for (const color of CARD_COLORS) {
            const excess = Math.max(0, player.cards[color].length - 4);
            excommunicationPenaltyVp -= excess * eff.penaltyPerCard;
          }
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
      if (floor.cardId && state.discardedBaseCards) {
        state.discardedBaseCards.push(floor.cardId);
      }
      floor.cardId = null;
      floor.worker = null;
      floor.extraWorkers = [];
    }
  }

  // 第 5 座特殊高塔剩餘卡片棄置（不加入基礎棄牌堆）
  if (state.specialTower) {
    for (const floor of state.specialTower) {
      floor.cardId = null;
      floor.worker = null;
      floor.extraWorkers = [];
    }
  }

  // 適應板塊每輪末向右移 1 座基礎高塔（永不移至第 5 特殊高塔）
  if (state.adaptationTile && state.round < 6) {
    state.adaptationTile = advanceAdaptationTile(state.adaptationTile);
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
      const immune = hasImmuneExcommunication(state, playerId);
      if (!immune && !player.excommunicatedPeriods.includes(state.period)) {
        player.excommunicatedPeriods.push(state.period);
        player.everExcommunicated = true;
        if (player.familyTileId === 'della_rovere') {
          player.resources.vp = Math.max(0, player.resources.vp - 5);
        }
        const excommGainVp = getOnExcommunicatedGainVp(state, playerId);
        if (excommGainVp > 0) {
          grantResourcesWithPenalties(state, player, { vp: excommGainVp }, rng);
        }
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
          immune
            ? `${player.name} 因馬丁·路德免疫第 3 時期絕罰，結算剩餘信仰獲得 ${vpGain} 點勝利點數`
            : `${player.name} 信仰點數不足（${spentFaith}/${requiredFaith}），承受第 3 時期教會絕罰後結算剩餘信仰，獲得 ${vpGain} 點勝利點數`,
          playerId
        );
      } else {
        pushLog(
          state,
          immune
            ? `${player.name} 信仰點數不足，但受馬丁·路德保護免疫第 ${state.period} 時期教會絕罰`
            : `${player.name} 信仰點數不足（${player.resources.faith}/${requiredFaith}），強制承受第 ${state.period} 時期教會懲罰`,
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
  for (const p of Object.values(state.players)) {
    if (p.ks11CopiedCardIdsThisTurn && p.ks11CopiedCardIdsThisTurn.length > 0) {
      p.ks11CopiedCardIdsThisTurn = [];
    }
  }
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
      const initialWorkerCount = candidate.familyTileId === 'colonna' ? 5 : 4;
      if (
        hasSkipFirstTurnPenalty(state, candidateId) &&
        !candidate.skippedFirstTurnThisRound &&
        candidate.availableWorkers.length === initialWorkerCount &&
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

  // 貢扎加家族能力：每輪行動階段結束時，若持有 >= 7 僕且基礎 4 塔尚有剩餘卡，可花 7 僕免費拿 1 張
  const gonzagaPlayer = Object.values(state.players).find(
    (p) => p.familyTileId === 'gonzaga'
  );
  if (
    gonzagaPlayer &&
    gonzagaPlayer.resources.servant >= 7 &&
    !state.vaticanResolvedPlayers.includes(`gonzaga_done_r${state.round}`)
  ) {
    const hasBaseTowerCard = CARD_COLORS.some((color) =>
      state.towers[color].some((f) => f.cardId !== null)
    );
    if (hasBaseTowerCard) {
      state.vaticanResolvedPlayers.push(`gonzaga_done_r${state.round}`);
      state.pendingActions.unshift({
        id: makePendingId(state, 'gonzaga', state.round),
        playerId: gonzagaPlayer.id,
        type: 'GONZAGA_ROUND_END_TAKE',
        payload: { round: state.round },
      });
      state.currentPlayerIndex = state.turnOrder.indexOf(gonzagaPlayer.id);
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
      const towerFloors: TowerFloor[] =
        target.color === 'special'
          ? state.specialTower!
          : state.towers[target.color];
      const floorObj = towerFloors[target.floor - 1];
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
        payResourcesWithParacelso(state, player, { coin: validation.towerTax });
      }

      // 領取 3/4 樓圖板格獎勵（若擁有苦行傳教士 c1_7 或該塔正被適應板塊覆蓋則無法領取；KS2 高塔監察官使獎勵加倍）
      const adaptationBlocked = isTowerCoveredByAdaptation(state, target.color);
      const doubleTowerBonus = hasDoubleTowerBonuses(state, playerId);
      if (floorObj.floorBonus && !hasNoTowerFloorBonus(state, playerId) && !adaptationBlocked) {
        const effFloorBonus = doubleTowerBonus
          ? scaleBundle(floorObj.floorBonus, 2)
          : floorObj.floorBonus;
        grantResourcesWithPenalties(state, player, effFloorBonus, rng);
      }
      if (floorObj.specialTokenBonus && !hasNoTowerFloorBonus(state, playerId)) {
        drawSpecialTokens(
          state,
          player,
          floorObj.specialTokenBonus * (doubleTowerBonus ? 2 : 1),
          rng
        );
      }

      const cardOnlyCost: ResourceBundle = { ...validation.totalCost };
      if (validation.towerTax > 0 && cardOnlyCost.coin !== undefined) {
        cardOnlyCost.coin = Math.max(0, cardOnlyCost.coin - validation.towerTax);
      }
      const actualPaid = payResourcesWithParacelso(state, player, cardOnlyCost);
      // KS7 / KS9：棄置 1 張己方對應顏色發展卡作為拿取費用
      if (card.discardOwnedCardColor) {
        const ownedList = player.cards[card.discardOwnedCardColor];
        const discardIdx = draft.discardCardIdForCost
          ? ownedList.indexOf(draft.discardCardIdForCost)
          : 0;
        if (discardIdx >= 0 && ownedList.length > 0) {
          ownedList.splice(discardIdx, 1);
        }
      }
      const shouldConsumeTokens =
        Boolean(card.specialTokenCost && card.specialTokenCost > 0) &&
        (card.specialTokenCostMode !== 'either' ||
          draft.specialTokenCostChoice === 'tokens');
      if (shouldConsumeTokens) {
        consumeSpecialTokens(
          state,
          player,
          card.specialTokenCost!,
          draft.selectedSpecialTokenIndices
        );
      }

      player.cards[card.color].push(cardId);
      resolveImmediateEffects(
        state,
        player,
        card.immediateEffects,
        card.name,
        true,
        rng,
        finalValue,
        card.id
      );
      onCardAcquiredHooks(state, player, card, actualPaid, rng);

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

      const triggeredNames = executeHarvestEffects(
        state,
        player,
        finalValue,
        rng,
        undefined,
        { harvestChoices: draft.harvestChoices }
      );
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
        draft.productionChoices,
        rng,
        undefined,
        draft.productionTokenIndices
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
        grantResourcesWithPenalties(state, player, { coin: 5 }, rng);
        pushLog(state, `${player.name} 進入市場格 1，獲得金錢`, playerId);
      } else if (target.slotIndex === 1) {
        grantResourcesWithPenalties(state, player, { servant: 5 }, rng);
        pushLog(state, `${player.name} 進入市場格 2，獲得僕人`, playerId);
      } else if (target.slotIndex === 2) {
        grantResourcesWithPenalties(state, player, { military: 3, coin: 2 }, rng);
        pushLog(
          state,
          `${player.name} 進入市場格 3，獲得軍事點數與金錢`,
          playerId
        );
      } else if (target.slotIndex === 3) {
        const effCount = computeEffectivePrivilegeCount(state, playerId, 2, true);
        state.pendingActions.unshift({
          id: makePendingId(state, 'market4', 0),
          playerId,
          type: 'COUNCIL_PRIVILEGE',
          payload: { count: effCount, mustBeDifferent: true, sourceName: '市場格 4' },
        });
        pushLog(
          state,
          `${player.name} 進入市場格 4，獲得 ${effCount} 個不同種類的議會特權`,
          playerId
        );
      }
      // 特殊發展卡（市集標記連動）：若玩家擁有已置放標記的市集卡，同時獲得該標記獎勵
      for (const cid of player.cards.character) {
        const c = getCardById(cid);
        if (
          c?.permanentEffects.some((e) => e.kind === 'slot_special_token_on_market') &&
          player.slottedSpecialTokens?.[cid]
        ) {
          applySlottedTokenReward(
            state,
            player,
            player.slottedSpecialTokens[cid],
            c.name,
            rng
          );
        }
      }
      break;
    }

    case 'council': {
      state.boardSpaces.councilPalace.push(placedWorker);
      grantResourcesWithPenalties(state, player, { coin: 1 }, rng);
      const effCount = computeEffectivePrivilegeCount(state, playerId, 1, true);
      state.pendingActions.unshift({
        id: makePendingId(state, 'council', 0),
        playerId,
        type: 'COUNCIL_PRIVILEGE',
        payload: { count: effCount, mustBeDifferent: true, sourceName: '議會宮殿' },
      });
      pushLog(
        state,
        `${player.name} 進入議會宮殿，獲得金錢與 1 個議會特權`,
        playerId
      );
      break;
    }

    case 'leader_space': {
      const matched = getPlayedLeaderEntries(state, playerId).find(
        ({ instance, definition }) =>
          (instance.leaderId === target.leaderId ||
            definition.id === target.leaderId) &&
          definition.timing === 'action_space'
      )!;
      if (!state.leaderActionSpaces) state.leaderActionSpaces = {};
      if (!state.leaderActionSpacesExtra) state.leaderActionSpacesExtra = {};
      const spaceKey = `${playerId}:${matched.instance.leaderId}`;
      if (!state.leaderActionSpaces[spaceKey]) {
        state.leaderActionSpaces[spaceKey] = placedWorker;
      } else {
        state.leaderActionSpacesExtra[spaceKey] = [
          ...(state.leaderActionSpacesExtra[spaceKey] ?? []),
          placedWorker,
        ];
      }
      const eff = matched.definition.effect;
      if (eff.kind === 'action_space_gain') {
        if (eff.resources) {
          grantResourcesWithPenalties(state, player, eff.resources, rng);
        }
        if (eff.specialTokens) {
          drawSpecialTokens(state, player, eff.specialTokens, rng);
        }
        pushLog(
          state,
          `${player.name} 派遣成員進入領袖「${matched.definition.name}」專屬行動格`,
          playerId
        );
      } else if (eff.kind === 'action_space_harvest_or_production') {
        state.pendingActions.unshift({
          id: makePendingId(state, 'bramante', 0),
          playerId,
          type: 'BRAMANTE_MODE_CHOICE',
          payload: {
            baseValue: finalValue,
            sourceName: matched.definition.name,
          },
        });
        pushLog(
          state,
          `${player.name} 派遣成員進入「${matched.definition.name}」專屬行動格（點數 ${finalValue}），選擇執行生產或收成`,
          playerId
        );
      }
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

  if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    state.turnUndoSnapshot = null;
    return { ok: true, state };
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
    `${player?.name ?? playerId} 反悔並復原了本次行動`,
    playerId
  );
  return { ok: true, state: restored };
}

export function chooseCouncilPrivilege(
  inputState: GameState,
  playerId: string,
  choices: CouncilPrivilegeOptionId[],
  rng: RngFn = Math.random,
  options?: { useMontefeltroBank?: boolean }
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

  const useMontefeltro = Boolean(
    options?.useMontefeltroBank &&
      inputState.players[playerId]?.familyTileId === 'da_montefeltro' &&
      ((inputState.players[playerId]?.montefeltroBank?.wood ?? 0) +
        (inputState.players[playerId]?.montefeltroBank?.stone ?? 0)) > 0
  );
  const expectedChoices = useMontefeltro ? requiredCount - 1 : requiredCount;

  if (choices.length !== expectedChoices) {
    return {
      ok: false,
      state: inputState,
      error: `請選擇剛好 ${expectedChoices} 個議會特權`,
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
    if (choice === 'special_token' && !inputState.settings.useHousesOfRenaissance) {
      return {
        ok: false,
        state: inputState,
        error: '基礎版未啟用特殊代幣議會特權',
      };
    }
    if (
      choice === 'faith' &&
      inputState.players[playerId]?.familyTileId === 'della_scala'
    ) {
      return {
        ok: false,
        state: inputState,
        error: '德拉·斯卡拉家族不可於議會特權選擇信仰點數（會自動額外獲得信仰）',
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

  if (useMontefeltro && player.montefeltroBank) {
    const bankWood = player.montefeltroBank.wood;
    const bankStone = player.montefeltroBank.stone;
    addResourcesRaw(player.resources, { wood: bankWood, stone: bankStone });
    player.montefeltroBank = { wood: 0, stone: 0 };
    labels.push(`蒙特費爾特羅板塊（${bankWood}木 ${bankStone}石）`);
  }

  for (const choice of choices) {
    const option = COUNCIL_PRIVILEGE_OPTIONS[choice];
    if (choice === 'special_token') {
      drawSpecialTokens(state, player, 1, rng);
    } else {
      grantResourcesWithPenalties(state, player, option.reward, rng);
    }
    // 德拉·斯卡拉家族：每次議會特權額外獲得 1 信仰點數
    if (player.familyTileId === 'della_scala') {
      grantResourcesWithPenalties(state, player, { faith: 1 }, rng);
    }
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
    allowSpecialTower:
      typeof pending.payload.allowSpecialTower === 'boolean'
        ? pending.payload.allowSpecialTower
        : undefined,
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

  const floorObj =
    selection.color === 'special'
      ? state.specialTower![selection.floor - 1]
      : state.towers[selection.color][selection.floor - 1];
  const cardId = floorObj.cardId!;
  const card = getCardById(cardId)!;
  floorObj.cardId = null;

  // 官方規則（Page 7）：先支付 3 金塔稅 → 領取 3/4 樓格獎（若有）→ 再支付發展卡費用
  if (validation.towerTax > 0) {
    payResourcesWithParacelso(state, player, { coin: validation.towerTax });
  }

  const adaptationBlocked = isTowerCoveredByAdaptation(state, selection.color);
  const doubleTowerBonus = hasDoubleTowerBonuses(state, playerId);
  if (floorObj.floorBonus && !hasNoTowerFloorBonus(state, playerId) && !adaptationBlocked) {
    const effFloorBonus = doubleTowerBonus
      ? scaleBundle(floorObj.floorBonus, 2)
      : floorObj.floorBonus;
    grantResourcesWithPenalties(state, player, effFloorBonus, rng);
  }
  if (floorObj.specialTokenBonus && !hasNoTowerFloorBonus(state, playerId)) {
    drawSpecialTokens(
      state,
      player,
      floorObj.specialTokenBonus * (doubleTowerBonus ? 2 : 1),
      rng
    );
  }

  const cardOnlyCost: ResourceBundle = { ...validation.totalCost };
  if (validation.towerTax > 0 && cardOnlyCost.coin !== undefined) {
    cardOnlyCost.coin = Math.max(0, cardOnlyCost.coin - validation.towerTax);
  }
  const actualPaid = payResourcesWithParacelso(state, player, cardOnlyCost);
  if (card.discardOwnedCardColor) {
    const ownedList = player.cards[card.discardOwnedCardColor];
    const discardIdx = selection.discardCardIdForCost
      ? ownedList.indexOf(selection.discardCardIdForCost)
      : 0;
    if (discardIdx >= 0 && ownedList.length > 0) {
      ownedList.splice(discardIdx, 1);
    }
  }
  const shouldConsumeTokens =
    Boolean(card.specialTokenCost && card.specialTokenCost > 0) &&
    (card.specialTokenCostMode !== 'either' ||
      selection.specialTokenCostChoice === 'tokens');
  if (shouldConsumeTokens) {
    consumeSpecialTokens(
      state,
      player,
      card.specialTokenCost!,
      selection.selectedSpecialTokenIndices
    );
  }

  player.cards[card.color].push(cardId);
  resolveImmediateEffects(
    state,
    player,
    card.immediateEffects,
    card.name,
    true,
    rng,
    validation.actionValueBreakdown.finalValue,
    card.id
  );
  onCardAcquiredHooks(state, player, card, actualPaid, rng);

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

  const maxCards =
    typeof pending.payload.maxCards === 'number'
      ? pending.payload.maxCards
      : undefined;
  const excludeCardIds = Array.isArray(pending.payload.excludeCardIds)
    ? (pending.payload.excludeCardIds as string[])
    : undefined;
  const triggeredNames = executeHarvestEffects(
    state,
    player,
    breakdown.finalValue,
    rng,
    maxCards,
    excludeCardIds ? { excludeCardIds } : undefined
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

  const maxCards =
    typeof pending.payload.maxCards === 'number'
      ? pending.payload.maxCards
      : undefined;
  const excludeCardIds = Array.isArray(pending.payload.excludeCardIds)
    ? (pending.payload.excludeCardIds as string[])
    : undefined;
  const triggeredNames = executeProductionEffects(
    state,
    player,
    breakdown.finalValue,
    selection.productionChoices,
    rng,
    maxCards,
    undefined,
    excludeCardIds ? { excludeCardIds } : undefined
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
    if (state.pendingActions.length === 0) {
      state.turnUndoSnapshot = null;
    }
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
    if (state.pendingActions.length === 0) {
      state.turnUndoSnapshot = null;
    }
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
    applyMacchiavelliBonusIfVpGained(state, player, vpGain);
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
    const immune = hasImmuneExcommunication(state, playerId);
    if (!immune && !player.excommunicatedPeriods.includes(period)) {
      player.excommunicatedPeriods.push(period);
      player.everExcommunicated = true;
      if (player.familyTileId === 'della_rovere') {
        player.resources.vp = Math.max(0, player.resources.vp - 5);
      }
      const excommGainVp = getOnExcommunicatedGainVp(state, playerId);
      if (excommGainVp > 0) {
        grantResourcesWithPenalties(state, player, { vp: excommGainVp }, rng);
      }
    }
    if (period === 3) {
      const spentFaith = player.resources.faith;
      const vpGain = getFaithTrackVp(spentFaith);
      player.resources.vp += vpGain;
      applyMacchiavelliBonusIfVpGained(state, player, vpGain);
      player.resources.faith = 0;
      player.period3FaithVp = vpGain;
      pushLog(
        state,
        immune
          ? `${player.name} 拒絕支持教會（馬丁·路德免疫絕罰），結算剩餘 ${spentFaith} 信仰獲得 ${vpGain} 點勝利點數`
          : `${player.name} 拒絕支持教會，承受第 3 時期絕罰後結算剩餘 ${spentFaith} 信仰，獲得 ${vpGain} 點勝利點數`,
        playerId
      );
    } else {
      pushLog(
        state,
        immune
          ? `${player.name} 拒絕支持教會，保留 ${player.resources.faith} 信仰點數並受馬丁·路德保護免疫絕罰`
          : `${player.name} 拒絕支持教會，保留 ${player.resources.faith} 信仰點數並承受第 ${period} 時期懲罰`,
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
      const v = w === 'neutral' ? 0 : w === 'brown' ? 3 : state.dice[w];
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
  tileId: string,
  side: 'advanced' | 'basic' = 'advanced'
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
  player.personalBonusTileSide = side;
  nextDraft.availableBonusTileIds = nextDraft.availableBonusTileIds.filter(
    (id) => id !== tileId
  );
  nextDraft.bonusTileTurnIndex += 1;

  const sideLabel = side === 'basic' ? '（基礎面）' : '（進階面）';
  pushLog(state, `${player.name} 挑選了「${tile.name}」${sideLabel}`, playerId);

  if (nextDraft.bonusTileTurnIndex >= nextDraft.bonusTileOrder.length) {
    if (state.settings.useHousesOfRenaissance && nextDraft.familyAuction) {
      nextDraft.stage = 'FAMILY_AUCTION';
      pushLog(state, '全員完成個人獎勵板塊挑選，進入家族板塊開局拍賣');
    } else {
      nextDraft.stage = 'LEADERS';
      pushLog(state, '全員完成個人獎勵板塊挑選，進入領袖卡私密輪抽（第 1 輪）');
    }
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

  const ignoreCount = getIgnoreLeaderRequirementCount(inputState, playerId);
  if (!checkLeaderRequirement(origPlayer, def.requirement, ignoreCount)) {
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

  // 特殊發展卡永久能力：每打出 1 張領袖卡獲得 1 個特殊代幣
  const allOwnedCardIds = [
    ...player.cards.territory,
    ...player.cards.character,
    ...player.cards.building,
    ...player.cards.venture,
  ];
  for (const cid of allOwnedCardIds) {
    const c = getCardById(cid);
    if (c?.permanentEffects.some((e) => e.kind === 'perm_on_play_leader_gain_token')) {
      drawSpecialTokens(state, player, 1);
    }
  }

  // 瓦迪斯瓦夫七世（或羅倫佐複製之）：立即無視條件打出另 1 張領袖卡
  const effDef = getEffectiveLeaderDefinition(targetInst);
  if (
    effDef?.effect.kind === 'immediate_free_play_leader' &&
    player.leaders.some((l) => l.status === 'in_hand')
  ) {
    if (!state.turnUndoSnapshot || state.turnUndoSnapshot.playerId !== playerId) {
      const prePlaySnapshot = cloneState(inputState);
      delete prePlaySnapshot.turnUndoSnapshot;
      delete prePlaySnapshot.canUndoMainAction;
      if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    state.turnUndoSnapshot = null;
    return { ok: true, state };
  }

  state.turnUndoSnapshot = {
        playerId,
        snapshot: prePlaySnapshot,
      };
    }
    state.pendingActions.unshift({
      id: makePendingId(state, 'ladislao', 0),
      playerId,
      type: 'FREE_PLAY_LEADER',
      payload: { sourceName: def.name },
    });
  }

  // 維斯孔蒂家族：每當打出 1 張領袖卡時啟動 1 枚代幣並累進領獎
  triggerViscontiOnPlayLeader(state, player);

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

  const preActivateSnapshot = cloneState(inputState);
  delete preActivateSnapshot.turnUndoSnapshot;
  delete preActivateSnapshot.canUndoMainAction;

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
      const effCount = computeEffectivePrivilegeCount(
        state,
        playerId,
        effDef.effect.count,
        effDef.effect.mustBeDifferent
      );
      state.pendingActions.unshift({
        id: makePendingId(state, 'ldrpriv', instIdx),
        playerId,
        type: 'COUNCIL_PRIVILEGE',
        payload: {
          count: effCount,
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
    case 'once_raffaello_exchange': {
      if (player.resources.vp < 1 && player.resources.coin < 1) {
        return {
          ok: false,
          state: inputState,
          error: '拉斐爾需要至少 1 勝利點數或 1 金錢才可啟動',
        };
      }
      state.pendingActions.unshift({
        id: makePendingId(state, 'raffaello', instIdx),
        playerId,
        type: 'RAFFAELLO_EXCHANGE_CHOICE',
        payload: {
          sourceName: `領袖：${displayName}`,
          activatedLeaderId: leaderId,
        },
      });
      pushLog(state, `${player.name} 啟動領袖「${displayName}」進行兌換`, playerId);
      break;
    }
    case 'once_bonus_harvest': {
      state.pendingActions.unshift({
        id: makePendingId(state, 'ldrharv', instIdx),
        playerId,
        type: 'BONUS_HARVEST',
        payload: {
          baseValue: effDef.effect.baseValue,
          maxCards: effDef.effect.maxCards,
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
          maxCards: effDef.effect.maxCards,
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
    case 'once_discard_character_gain_faith': {
      if (player.cards.character.length === 0) {
        return { ok: false, state: inputState, error: '你目前沒有可棄置的角色卡' };
      }
      state.pendingActions.unshift({
        id: makePendingId(state, 'torq', instIdx),
        playerId,
        type: 'TORQUEMADA_DISCARD_CHAR',
        payload: { faith: effDef.effect.faith, sourceName: displayName, activatedLeaderId: leaderId },
      });
      pushLog(state, `${player.name} 啟動領袖「${displayName}」，選擇棄置 1 張角色卡`, playerId);
      break;
    }
    case 'once_draw_two_tokens_keep_one': {
      const drawn = drawSpecialTokens(state, player, 2);
      if (drawn.length === 2) {
        // 暫時移出這 2 枚交由玩家選 1 留 1 棄
        const pickedPair = player.specialTokens!.splice(-2, 2);
        state.pendingActions.unshift({
          id: makePendingId(state, 'ficino', instIdx),
          playerId,
          type: 'REDEEM_SPECIAL_TOKEN_CHOICE',
          payload: {
            mode: 'keep_one',
            tokenIds: pickedPair,
            sourceName: displayName,
          },
        });
      }
      pushLog(state, `${player.name} 啟動領袖「${displayName}」，抽取 2 個特殊代幣選 1 保留`, playerId);
      break;
    }
    case 'once_discard_token_choice_coins_or_vp': {
      if ((player.specialTokens?.length ?? 0) === 0) {
        return { ok: false, state: inputState, error: '你目前沒有可棄置的特殊代幣' };
      }
      state.pendingActions.unshift({
        id: makePendingId(state, 'beatrice', instIdx),
        playerId,
        type: 'BEATRICE_EXCHANGE_CHOICE',
        payload: {
          coins: effDef.effect.coins,
          vp: effDef.effect.vp,
          sourceName: displayName,
          activatedLeaderId: leaderId,
        },
      });
      pushLog(state, `${player.name} 啟動領袖「${displayName}」，棄置 1 特殊代幣選擇 5 金或 5 勝`, playerId);
      break;
    }
    case 'once_pay_resources_gain_resources': {
      if (!canAfford(player.resources, effDef.effect.cost)) {
        return { ok: false, state: inputState, error: '資源不足以啟動此領袖能力' };
      }
      payResources(player.resources, effDef.effect.cost);
      grantResourcesWithPenalties(state, player, effDef.effect.gain);
      pushLog(state, `${player.name} 啟動領袖「${displayName}」支付資源換取信仰點數`, playerId);
      break;
    }
    default:
      break;
  }

  // 若啟動領袖進入連鎖待辦階段（排除費奇諾抽隱藏代幣以防偷看重抽），保存反悔快照供完整 Undo
  if (
    state.pendingActions.length > 0 &&
    effDef.effect.kind !== 'once_draw_two_tokens_keep_one' &&
    (!state.turnUndoSnapshot || state.turnUndoSnapshot.playerId !== playerId)
  ) {
    if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    state.turnUndoSnapshot = null;
    return { ok: true, state };
  }

  state.turnUndoSnapshot = {
      playerId,
      snapshot: preActivateSnapshot,
    };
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

  const preDiscardSnapshot = cloneState(inputState);
  delete preDiscardSnapshot.turnUndoSnapshot;
  delete preDiscardSnapshot.canUndoMainAction;

  const state = cloneState(inputState);
  const player = state.players[playerId];
  player.leaders[instIdx].status = 'discarded';
  if (!state.turnUndoSnapshot || state.turnUndoSnapshot.playerId !== playerId) {
    if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    state.turnUndoSnapshot = null;
    return { ok: true, state };
  }

  state.turnUndoSnapshot = {
      playerId,
      snapshot: preDiscardSnapshot,
    };
  }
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

// =========================================================================
// 《文藝復興家族》擴充專屬 Moves（拍賣、特殊代幣、家族能力與擴充連鎖）
// =========================================================================

export function setLobbyHousesOfRenaissance(
  inputState: GameState,
  playerId: string,
  enabled: boolean,
  leaderDeckMode: LeaderDeckMode = 'mixed',
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return { ok: false, state: inputState, error: '遊戲已開始，無法變更擴充設定' };
  }
  if (playerId !== getHostPlayerId(inputState)) {
    return { ok: false, state: inputState, error: '僅房主可調整擴充設定' };
  }
  if (!enabled && inputState.turnOrder.length === 5) {
    return { ok: false, state: inputState, error: '5 人局必須啟用《文藝復興家族》擴充' };
  }

  const state = cloneState(inputState);
  state.settings.useHousesOfRenaissance = enabled;
  if (enabled) {
    state.settings.useAdvancedRules = true;
    state.settings.leaderDeckMode = leaderDeckMode;
    const horInit = buildSpecialDeckAndAdaptationTower(rng);
    state.specialTower = createEmptySpecialTower();
    state.specialDeck = horInit.specialDeck;
    state.discardedBaseCards = [];
    state.adaptationTile = createAdaptationTile(
      state.turnOrder.length,
      horInit.initialAdaptationTower,
      horInit.initialAdaptationCardId
    );
    state.specialTokenDeck = shuffle(
      SPECIAL_TOKENS.map((t) => t.id),
      rng
    );
    state.specialTokenDiscard = [];
    state.remainingLeaderDeck = [];
    state.leaderActionSpaces = {};
    state.leaderActionSpacesExtra = {};
    state.excommunicationTiles = drawExcommunicationTiles(rng, true);
    state.turnOrder.forEach((pid, idx) => {
      const p = state.players[pid];
      p.resources.wood = 0;
      p.resources.stone = 0;
      p.resources.servant = 3;
      p.resources.coin = HOR_INITIAL_COINS_BY_ORDER[idx] ?? 0;
      p.specialTokens = [];
      p.slottedSpecialTokens = {};
      p.montefeltroBank = { wood: 0, stone: 0 };
      p.orsiniSetsClaimed = 0;
    });
  } else {
    state.settings.leaderDeckMode = undefined;
    state.specialTower = undefined;
    state.specialDeck = undefined;
    state.discardedBaseCards = undefined;
    state.adaptationTile = undefined;
    state.specialTokenDeck = undefined;
    state.specialTokenDiscard = undefined;
    state.remainingLeaderDeck = undefined;
    state.specialFaithTiles = undefined;
    state.leaderActionSpaces = undefined;
    state.leaderActionSpacesExtra = undefined;
    state.excommunicationTiles = drawExcommunicationTiles(rng, false);
    state.turnOrder.forEach((pid, idx) => {
      const p = state.players[pid];
      p.resources.wood = 2;
      p.resources.stone = 2;
      p.resources.servant = 3;
      p.resources.coin = INITIAL_COINS_BY_ORDER[idx] ?? 5;
      p.familyTileId = undefined;
      p.specialTokens = undefined;
      p.slottedSpecialTokens = undefined;
      p.montefeltroBank = undefined;
      p.orsiniSetsClaimed = undefined;
    });
  }
  return { ok: true, state };
}

export function placeAuctionBid(
  inputState: GameState,
  playerId: string,
  slotIndex: number,
  rowIndex: number,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const draft = inputState.setupDraft;
  const auction = draft?.familyAuction;
  if (
    inputState.phase !== 'SETUP_DRAFT' ||
    !draft ||
    draft.stage !== 'FAMILY_AUCTION' ||
    !auction
  ) {
    return { ok: false, state: inputState, error: '目前並非家族板塊開局拍賣階段' };
  }
  if (auction.activeBidderId !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你出價' };
  }
  const slot = auction.slots[slotIndex];
  if (!slot) {
    return { ok: false, state: inputState, error: '無效的拍賣板塊欄位' };
  }
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex > 5) {
    return { ok: false, state: inputState, error: '無效的出價列（須為 0 至 5）' };
  }
  if (slot.bidderPlayerId !== null) {
    if (slot.bidRowIndex !== null && rowIndex <= slot.bidRowIndex) {
      return {
        ok: false,
        state: inputState,
        error: '此家族已有他家出價，必須放入更高的出價格',
      };
    }
  }

  const state = cloneState(inputState);
  const nextAuction = state.setupDraft!.familyAuction!;
  const targetSlot = nextAuction.slots[slotIndex];
  const displacedPlayerId = targetSlot.bidderPlayerId;

  targetSlot.bidderPlayerId = playerId;
  targetSlot.bidRowIndex = rowIndex;

  const famName = getFamilyTileById(targetSlot.familyTileId)?.name ?? targetSlot.familyTileId;
  pushLog(
    state,
    `${state.players[playerId].name} 於「${famName}」出價第 ${rowIndex + 1} 格${
      displacedPlayerId ? `（取代 ${state.players[displacedPlayerId].name}）` : ''
    }`,
    playerId
  );

  if (displacedPlayerId && displacedPlayerId !== playerId) {
    nextAuction.activeBidderId = displacedPlayerId;
    nextAuction.isDisplacedBid = true;
    nextAuction.lastDisplacedFromSlot = slotIndex;
    return { ok: true, state };
  }

  if (nextAuction.queueOrder.length > 0) {
    nextAuction.activeBidderId = nextAuction.queueOrder.shift()!;
    nextAuction.isDisplacedBid = false;
    nextAuction.lastDisplacedFromSlot = undefined;
    return { ok: true, state };
  }

  // 全員皆已落定於不同拍賣板塊 → 結算家族板塊與起始資源！
  let hasSforzaPending = false;
  for (const s of nextAuction.slots) {
    if (!s.bidderPlayerId || s.bidRowIndex === null) continue;
    const p = state.players[s.bidderPlayerId];
    p.familyTileId = s.familyTileId;
    const aucTile = getAuctionTileById(s.auctionTileId);
    const row = aucTile?.rows[s.bidRowIndex];
    if (row) {
      addResourcesRaw(p.resources, row.resources);
      if (row.specialTokens) {
        drawSpecialTokens(state, p, row.specialTokens, rng);
      }
    }
    // 科隆納：獲得固定點數 3 的棕色成員
    if (s.familyTileId === 'colonna') {
      p.availableWorkers = [...COLONNA_WORKERS];
    }
    // 德拉羅維雷：信仰軌 5 / 10 / 15 格放置 3 片特殊信仰板塊
    if (s.familyTileId === 'della_rovere') {
      state.specialFaithTiles = createDellaRovereFaithTiles();
    }
    // 維斯孔蒂：獲得旁側 2 張領袖卡（加入手牌）與 5 枚未啟動代幣
    if (s.familyTileId === 'visconti') {
      if (s.sforzaPreviewLeaderIds) {
        for (const lid of s.sforzaPreviewLeaderIds) {
          p.leaders.push({
            leaderId: lid,
            status: 'in_hand',
            usedThisRound: false,
          });
        }
      }
      p.viscontiTokens = createViscontiTokens();
    }
    // 斯福爾扎：獲得旁側 2 張領袖卡，拍賣結束後立刻無視條件打出其中 1 張（再進入領袖輪抽）
    if (s.familyTileId === 'sforza' && s.sforzaPreviewLeaderIds) {
      for (const lid of s.sforzaPreviewLeaderIds) {
        p.leaders.push({
          leaderId: lid,
          status: 'in_hand',
          usedThisRound: false,
        });
      }
      hasSforzaPending = true;
      state.pendingActions.push({
        id: makePendingId(state, 'sforza_init', 0),
        playerId: p.id,
        type: 'FREE_PLAY_LEADER',
        payload: {
          sourceName: '斯福爾扎家族開局能力',
          allowedLeaderIds: [...s.sforzaPreviewLeaderIds],
        },
      });
    }
  }

  if (hasSforzaPending) {
    pushLog(state, '家族板塊拍賣結算完成，等待斯福爾扎家族先免費打出 1 張領袖卡');
    return { ok: true, state };
  }

  state.setupDraft!.stage = 'LEADERS';
  pushLog(state, '家族板塊拍賣結算完成，進入領袖卡私密輪抽（第 1 輪）');
  return { ok: true, state };
}

export function slotSpecialTokenToCard(
  inputState: GameState,
  playerId: string,
  cardId: string,
  tokenIndex: number
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '僅能在自己回合內鑲嵌特殊代幣' };
  }
  const origPlayer = inputState.players[playerId];
  const card = getCardById(cardId);
  if (
    !origPlayer ||
    !card ||
    !card.permanentEffects.some(
      (e) =>
        e.kind === 'slot_special_token_on_activate' ||
        e.kind === 'slot_special_token_on_market'
    )
  ) {
    return { ok: false, state: inputState, error: '此卡片不支援鑲嵌特殊代幣' };
  }
  const ownsCard =
    origPlayer.cards.territory.includes(cardId) ||
    origPlayer.cards.character.includes(cardId) ||
    origPlayer.cards.building.includes(cardId) ||
    origPlayer.cards.venture.includes(cardId);
  if (!ownsCard) {
    return { ok: false, state: inputState, error: '你尚未持有此卡片' };
  }
  if (origPlayer.slottedSpecialTokens?.[cardId]) {
    return { ok: false, state: inputState, error: '此卡片已鑲嵌特殊代幣，無法重複鑲嵌' };
  }
  if (!origPlayer.specialTokens || !origPlayer.specialTokens[tokenIndex]) {
    return { ok: false, state: inputState, error: '找不到指定的特殊代幣' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  const [tokenId] = player.specialTokens!.splice(tokenIndex, 1);
  if (!player.slottedSpecialTokens) player.slottedSpecialTokens = {};
  player.slottedSpecialTokens[cardId] = tokenId;
  pushLog(
    state,
    `${player.name} 將 1 個特殊代幣鑲嵌至「${card.name}」`,
    playerId
  );
  return { ok: true, state };
}

export function redeemSpecialToken(
  inputState: GameState,
  playerId: string,
  tokenIndex: number,
  choiceIndex = 0,
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '僅能在自己回合內兌換特殊代幣' };
  }
  const origPlayer = inputState.players[playerId];
  const tokenId = origPlayer?.specialTokens?.[tokenIndex];
  if (!tokenId) {
    return { ok: false, state: inputState, error: '找不到指定的特殊代幣' };
  }
  const def = getSpecialTokenById(tokenId);
  if (!def) {
    return { ok: false, state: inputState, error: '無效的特殊代幣定義' };
  }

  const preRedeemSnapshot = cloneState(inputState);
  delete preRedeemSnapshot.turnUndoSnapshot;
  delete preRedeemSnapshot.canUndoMainAction;

  const state = cloneState(inputState);
  const player = state.players[playerId];
  player.specialTokens!.splice(tokenIndex, 1);
  if (!state.specialTokenDiscard) state.specialTokenDiscard = [];
  state.specialTokenDiscard.push(tokenId);

  if (def.effect.kind === 'gain_resources') {
    grantResourcesWithPenalties(state, player, def.effect.resources, rng);
  } else if (def.effect.kind === 'choice_resources') {
    const chosen = def.effect.options[choiceIndex] ?? def.effect.options[0];
    grantResourcesWithPenalties(state, player, chosen, rng);
  } else if (def.effect.kind === 'council_privilege') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'stpriv', tokenIndex),
      playerId,
      type: 'COUNCIL_PRIVILEGE',
      payload: {
        count: def.effect.count,
        mustBeDifferent: true,
        sourceName: '特殊代幣',
      },
    });
  } else if (def.effect.kind === 'bonus_harvest') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'stharv', tokenIndex),
      playerId,
      type: 'BONUS_HARVEST',
      payload: {
        baseValue: def.effect.baseValue,
        sourceName: `特殊代幣（${def.description}）`,
      },
    });
  } else if (def.effect.kind === 'bonus_production') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'stprod', tokenIndex),
      playerId,
      type: 'BONUS_PRODUCTION',
      payload: {
        baseValue: def.effect.baseValue,
        sourceName: `特殊代幣（${def.description}）`,
      },
    });
  } else if (def.effect.kind === 'bonus_tower_action') {
    state.pendingActions.unshift({
      id: makePendingId(state, 'sttwr', tokenIndex),
      playerId,
      type: 'BONUS_TOWER_ACTION',
      payload: {
        allowedColors: [def.effect.color],
        baseValue: def.effect.baseValue,
        sourceName: `特殊代幣（${def.description}）`,
      },
    });
  }

  // 若兌換特殊代幣觸發連鎖待辦（且先前無更高層的 Undo 快照），保存兌換前快照，取消時可完整退還代幣與連鎖狀態
  if (
    state.pendingActions.length > 0 &&
    (!state.turnUndoSnapshot || state.turnUndoSnapshot.playerId !== playerId)
  ) {
    if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    state.turnUndoSnapshot = null;
    return { ok: true, state };
  }

  state.turnUndoSnapshot = {
      playerId,
      snapshot: preRedeemSnapshot,
    };
  }

  pushLog(state, `${player.name} 兌換特殊代幣（${def.description}）`, playerId);
  return { ok: true, state };
}

export function useEsteExchange(
  inputState: GameState,
  playerId: string
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '僅能在自己回合內使用埃斯特家族能力' };
  }
  const origPlayer = inputState.players[playerId];
  if (origPlayer?.familyTileId !== 'este') {
    return { ok: false, state: inputState, error: '你並非埃斯特家族' };
  }
  if (origPlayer.resources.military < 1) {
    return { ok: false, state: inputState, error: '軍事點數不足（至少需 1 點）' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  player.resources.military -= 1;
  grantResourcesWithPenalties(state, player, { coin: 2 });
  pushLog(state, `${player.name} 使用埃斯特家族能力：1 軍事點數換 2 金錢`, playerId);
  return { ok: true, state };
}

export function resolveFreePlayLeader(
  inputState: GameState,
  playerId: string,
  leaderId: string,
  options?: { copiedLeaderId?: string },
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending || pending.type !== 'FREE_PLAY_LEADER' || pending.playerId !== playerId) {
    return { ok: false, state: inputState, error: '目前沒有待處理的免費打出領袖行動' };
  }

  const allowedIds = pending.payload.allowedLeaderIds as string[] | undefined;
  if (allowedIds && !allowedIds.includes(leaderId)) {
    return { ok: false, state: inputState, error: '必須從指定領袖卡中選擇 1 張打出' };
  }

  const origPlayer = inputState.players[playerId];
  const instIdx = origPlayer.leaders.findIndex(
    (l) => l.leaderId === leaderId && l.status === 'in_hand'
  );
  if (instIdx === -1) {
    return { ok: false, state: inputState, error: '手中沒有這張可打出的領袖卡' };
  }
  const def = getLeaderById(leaderId);
  if (!def) {
    return { ok: false, state: inputState, error: '找不到領袖卡定義' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  state.pendingActions.shift();
  const targetInst = player.leaders[instIdx];
  targetInst.status = 'played';
  targetInst.usedThisRound = false;
  if (options?.copiedLeaderId) {
    targetInst.copiedLeaderId = options.copiedLeaderId;
  }

  pushLog(
    state,
    `${player.name} 無視條件免費打出領袖卡「${def.name}」`,
    playerId
  );

  // 維斯孔蒂家族：免費打出領袖同樣觸發代幣啟動
  triggerViscontiOnPlayLeader(state, player, rng);

  // 斯福爾扎拍賣結算後立即免費打 1 張領袖，打完即進入領袖卡私密輪抽
  if (
    state.phase === 'SETUP_DRAFT' &&
    state.setupDraft?.stage === 'FAMILY_AUCTION' &&
    state.pendingActions.length === 0
  ) {
    state.setupDraft.stage = 'LEADERS';
    pushLog(state, '斯福爾扎開局領袖打出完成，進入領袖卡私密輪抽（第 1 輪）');
    return { ok: true, state };
  }

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return { ok: true, state: finishTurnIfReady(state, playerId, rng) };
  }
  return { ok: true, state };
}

export function resolveGonzagaRoundEndTake(
  inputState: GameState,
  playerId: string,
  selection: { color: CardColor; floor: FloorNumber } | null,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (
    !pending ||
    pending.type !== 'GONZAGA_ROUND_END_TAKE' ||
    pending.playerId !== playerId
  ) {
    return { ok: false, state: inputState, error: '目前沒有待處理的貢扎加輪末拿卡行動' };
  }

  const preGonzagaSnapshot = cloneState(inputState);
  delete preGonzagaSnapshot.turnUndoSnapshot;
  delete preGonzagaSnapshot.canUndoMainAction;

  const state = cloneState(inputState);
  const player = state.players[playerId];
  state.pendingActions.shift();

  if (selection) {
    if (player.resources.servant < 7) {
      return { ok: false, state: inputState, error: '僕人不足 7 名' };
    }
    const floorObj = state.towers[selection.color]?.[selection.floor - 1];
    if (!floorObj || !floorObj.cardId) {
      return { ok: false, state: inputState, error: '該高塔樓層目前沒有發展卡' };
    }
    const card = getCardById(floorObj.cardId)!;
    const maxCap = getMaxCardsForColor(state, playerId, card.color);
    if (player.cards[card.color].length >= maxCap) {
      return { ok: false, state: inputState, error: `該色發展卡已達上限（${maxCap} 張）` };
    }
    player.resources.servant -= 7;
    const takenId = floorObj.cardId;
    floorObj.cardId = null;
    player.cards[card.color].push(takenId);
    resolveImmediateEffects(
      state,
      player,
      card.immediateEffects,
      card.name,
      true,
      rng,
      7,
      card.id
    );
    onCardAcquiredHooks(state, player, card, {}, rng);
    pushLog(
      state,
      `${player.name} 啟動貢扎加家族能力，花費 7 僕人免費拿取「${card.name}」`,
      playerId
    );
  } else {
    pushLog(state, `${player.name} 放棄本輪貢扎加輪末拿卡`, playerId);
  }

  if (state.pendingActions.length > 0) {
    if (
      selection &&
      (!state.turnUndoSnapshot || state.turnUndoSnapshot.playerId !== playerId)
    ) {
      if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    state.turnUndoSnapshot = null;
    return { ok: true, state };
  }

  state.turnUndoSnapshot = {
        playerId,
        snapshot: preGonzagaSnapshot,
      };
    }
    return { ok: true, state };
  }

  if (state.round === 2 || state.round === 4 || state.round === 6) {
    return { ok: true, state: beginVaticanReport(state, rng) };
  }
  return { ok: true, state: endRound(state, rng) };
}

export function resolveHorPendingAction(
  inputState: GameState,
  playerId: string,
  payload: Record<string, unknown>,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const pending = inputState.pendingActions[0];
  if (!pending || pending.playerId !== playerId) {
    return { ok: false, state: inputState, error: '目前沒有屬於你的擴充連鎖行動' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];

  switch (pending.type) {
    case 'SLOT_SPECIAL_TOKEN': {
      const tokenIndex = Number(payload.tokenIndex ?? -1);
      const cardId = String(pending.payload.cardId ?? '');
      state.pendingActions.shift();
      if (tokenIndex >= 0 && player.specialTokens && player.specialTokens[tokenIndex]) {
        const [tokenId] = player.specialTokens.splice(tokenIndex, 1);
        if (!player.slottedSpecialTokens) player.slottedSpecialTokens = {};
        player.slottedSpecialTokens[cardId] = tokenId;
        pushLog(state, `${player.name} 將 1 個特殊代幣置於卡片「${pending.payload.cardName ?? cardId}」上`, playerId);
      }
      break;
    }

    case 'TAKE_DISCARDED_BASE_CARD': {
      const cardId = payload.cardId as string | null;
      state.pendingActions.shift();
      if (cardId && state.discardedBaseCards?.includes(cardId)) {
        const card = getCardById(cardId);
        if (card && !card.isSpecialCard) {
          const maxCap = getMaxCardsForColor(state, playerId, card.color);
          if (player.cards[card.color].length < maxCap) {
            state.discardedBaseCards = state.discardedBaseCards.filter((id) => id !== cardId);
            player.cards[card.color].push(cardId);
            resolveImmediateEffects(state, player, card.immediateEffects, card.name, true, rng, 1, card.id);
            onCardAcquiredHooks(state, player, card, {}, rng);
            pushLog(state, `${player.name} 從基礎棄牌堆免費拿取「${card.name}」`, playerId);
          }
        }
      }
      break;
    }

    case 'ACTIVATE_EXTRA_CARD_FREE': {
      const cardId = payload.cardId as string | null;
      const targetColor = pending.payload.targetColor as
        | 'building'
        | 'territory'
        | 'building_or_territory';
      const excludeList = [
        ...(Array.isArray(pending.payload.excludeCardIds)
          ? (pending.payload.excludeCardIds as string[])
          : []),
        ...(typeof pending.payload.excludeCardId === 'string'
          ? [pending.payload.excludeCardId]
          : []),
      ];
      state.pendingActions.shift();
      const allowedList = (
        targetColor === 'building_or_territory'
          ? [...player.cards.building, ...player.cards.territory]
          : player.cards[targetColor]
      ).filter((id) => !excludeList.includes(id));

      if (cardId && allowedList.includes(cardId)) {
        // 若連續啟動第 2 張（#140/#144），將本次已選卡片加入後續同類待辦的排除名單
        for (const nextPa of state.pendingActions) {
          if (nextPa.type === 'ACTIVATE_EXTRA_CARD_FREE' && nextPa.playerId === playerId) {
            const prevEx = Array.isArray(nextPa.payload.excludeCardIds)
              ? (nextPa.payload.excludeCardIds as string[])
              : [];
            nextPa.payload.excludeCardIds = [...prevEx, cardId];
          }
        }
        const card = getCardById(cardId);
        if (card) {
          if (
            card.color === 'building' &&
            card.permanentEffects.some((e) => e.kind === 'convert')
          ) {
            for (const eff of card.permanentEffects) {
              if (eff.kind === 'convert') {
                const opt = eff.options.find(
                  (o) =>
                    canAfford(player.resources, o.cost) &&
                    (!o.specialTokenCost ||
                      (player.specialTokens?.length ?? 0) >= o.specialTokenCost)
                );
                if (opt) {
                  payResources(player.resources, opt.cost);
                  if (opt.specialTokenCost) {
                    consumeSpecialTokens(state, player, opt.specialTokenCost);
                  }
                  grantResourcesWithPenalties(state, player, opt.gain, rng);
                  if (opt.specialTokenGain) {
                    drawSpecialTokens(state, player, opt.specialTokenGain, rng);
                  }
                  if (opt.privilegeCount && opt.privilegeCount > 0) {
                    state.pendingActions.unshift({
                      id: makePendingId(state, 'extrapriv', 0),
                      playerId,
                      type: 'COUNCIL_PRIVILEGE',
                      payload: {
                        count: opt.privilegeCount,
                        mustBeDifferent: true,
                        sourceName: card.name,
                      },
                    });
                  }
                }
              }
            }
          } else {
            const chainExcludes = Array.from(new Set([...excludeList, cardId]));
            resolveImmediateEffects(
              state,
              player,
              card.permanentEffects,
              card.name,
              false,
              rng,
              99,
              card.id,
              chainExcludes
            );
          }
          pushLog(state, `${player.name} 額外免費啟動「${card.name}」`, playerId);
        }
      }
      break;
    }

    case 'SLOTTED_TOKEN_CHOICE': {
      const options = (pending.payload.options as ResourceBundle[]) ?? [];
      const choiceIdx = Number(payload.choiceIndex ?? 0);
      const chosen = options[choiceIdx] ?? options[0];
      state.pendingActions.shift();
      if (chosen) {
        grantResourcesWithPenalties(state, player, chosen, rng);
        pushLog(
          state,
          `${player.name} 領取鑲嵌代幣二選一獎勵（${String(pending.payload.sourceName ?? '')}）`,
          playerId
        );
      }
      break;
    }

    case 'TORQUEMADA_DISCARD_CHAR': {
      const cardId = payload.cardId as string | undefined;
      const idx = cardId ? player.cards.character.indexOf(cardId) : 0;
      if (idx === -1 || player.cards.character.length === 0) {
        return { ok: false, state: inputState, error: '找不到要棄置的角色卡' };
      }
      state.pendingActions.shift();
      const [removedId] = player.cards.character.splice(idx, 1);
      const faithGain = Number(pending.payload.faith ?? 3);
      grantResourcesWithPenalties(state, player, { faith: faithGain }, rng);
      pushLog(state, `${player.name} 棄置角色卡「${getCardById(removedId)?.name ?? removedId}」獲得 ${faithGain} 信仰點數`, playerId);
      break;
    }

    case 'BRAMANTE_MODE_CHOICE': {
      const mode = payload.mode === 'harvest' ? 'harvest' : 'production';
      const baseValue = Number(pending.payload.baseValue ?? 1);
      state.pendingActions.shift();
      state.pendingActions.unshift({
        id: makePendingId(state, `bramante_${mode}`, 0),
        playerId,
        type: mode === 'harvest' ? 'BONUS_HARVEST' : 'BONUS_PRODUCTION',
        payload: { baseValue, sourceName: '布拉曼特專屬行動格' },
      });
      break;
    }

    case 'BEATRICE_EXCHANGE_CHOICE': {
      const choice = payload.choice === 'vp' ? 'vp' : 'coins';
      const tokenIndex = Number(payload.tokenIndex ?? 0);
      if (!player.specialTokens || player.specialTokens.length === 0) {
        return { ok: false, state: inputState, error: '沒有可棄置的特殊代幣' };
      }
      state.pendingActions.shift();
      const safeIdx = tokenIndex >= 0 && tokenIndex < player.specialTokens.length ? tokenIndex : 0;
      const [removed] = player.specialTokens.splice(safeIdx, 1);
      if (!state.specialTokenDiscard) state.specialTokenDiscard = [];
      if (removed) state.specialTokenDiscard.push(removed);
      const reward =
        choice === 'vp'
          ? { vp: Number(pending.payload.vp ?? 5) }
          : { coin: Number(pending.payload.coins ?? 5) };
      grantResourcesWithPenalties(state, player, reward, rng);
      pushLog(
        state,
        `${player.name} 透過貝阿特麗切棄置 1 個特殊代幣，獲得 ${
          choice === 'vp' ? '5 點勝利點數' : '5 金錢'
        }`,
        playerId
      );
      break;
    }

    case 'REDEEM_SPECIAL_TOKEN_CHOICE': {
      const tokenIds = (pending.payload.tokenIds as string[]) ?? [];
      const keepIdx = Number(payload.keepIndex ?? 0);
      state.pendingActions.shift();
      if (tokenIds.length > 0) {
        const safeKeep = keepIdx >= 0 && keepIdx < tokenIds.length ? keepIdx : 0;
        if (!player.specialTokens) player.specialTokens = [];
        if (!state.specialTokenDiscard) state.specialTokenDiscard = [];
        tokenIds.forEach((tid, idx) => {
          if (idx === safeKeep) player.specialTokens!.push(tid);
          else state.specialTokenDiscard!.push(tid);
        });
        pushLog(state, `${player.name} 透過費奇諾保留 1 個特殊代幣並棄置另 1 個`, playerId);
      }
      break;
    }

    // ================= 《帕齊陰謀》與 KS 單人連鎖待辦 =================
    case 'BORROW_OPPONENT_ACTION': {
      const targetPlayerId = String(payload.targetPlayerId ?? '');
      const mode = pending.payload.mode === 'harvest' ? 'harvest' : 'production';
      const baseValue = Number(pending.payload.baseValue ?? 2);
      const servantsSpent = Math.max(0, Math.floor(Number(payload.servantsSpent ?? 0)));
      const targetOpp = state.players[targetPlayerId];
      if (!targetOpp || targetPlayerId === playerId) {
        return { ok: false, state: inputState, error: '請指定 1 位有效的對手' };
      }
      if (servantsSpent > player.resources.servant) {
        return { ok: false, state: inputState, error: '僕人數量不足' };
      }
      const breakdown = calculateActionValue(inputState, playerId, {
        overrideBaseValue: baseValue,
        target: { type: mode, isMulti: false },
        servantsSpent,
      });
      state.pendingActions.shift();
      if (servantsSpent > 0) {
        player.resources.servant -= servantsSpent;
      }
      if (mode === 'production') {
        const productionChoices = payload.productionChoices as
          | Record<string, number | null>
          | undefined;
        const triggered = executeProductionEffects(
          state,
          player,
          breakdown.finalValue,
          productionChoices,
          rng,
          undefined,
          undefined,
          {
            overrideBuildingCardIds: targetOpp.cards.building,
            skipPersonalBonus: true,
          }
        );
        pushLog(
          state,
          `${player.name} 借用 ${targetOpp.name} 的建築執行點數 ${breakdown.finalValue} 生產${
            triggered.length > 0 ? `（${triggered.join('、')}）` : ''
          }`,
          playerId
        );
      } else {
        const harvestChoices = payload.harvestChoices as
          | Record<string, number>
          | undefined;
        const triggered = executeHarvestEffects(
          state,
          player,
          breakdown.finalValue,
          rng,
          undefined,
          {
            harvestChoices,
            overrideTerritoryCardIds: targetOpp.cards.territory,
            skipPersonalBonus: true,
          }
        );
        pushLog(
          state,
          `${player.name} 借用 ${targetOpp.name} 的領地執行點數 ${breakdown.finalValue} 收成${
            triggered.length > 0 ? `（${triggered.join('、')}）` : ''
          }`,
          playerId
        );
      }
      break;
    }

    case 'DISCARD_OWN_CARD_FOR_VP': {
      const targetKind = pending.payload.target as 'character' | 'played_leader';
      const vpGain = Number(pending.payload.vp ?? 6);
      const skip = Boolean(payload.skip);
      state.pendingActions.shift();
      if (skip) {
        pushLog(state, `${player.name} 選擇不棄置卡片`, playerId);
        break;
      }
      if (targetKind === 'character') {
        const cardId = String(payload.cardId ?? player.cards.character[0] ?? '');
        const idx = player.cards.character.indexOf(cardId);
        if (idx === -1) {
          return { ok: false, state: inputState, error: '找不到要棄置的角色卡' };
        }
        const [removedId] = player.cards.character.splice(idx, 1);
        grantResourcesWithPenalties(state, player, { vp: vpGain }, rng);
        pushLog(
          state,
          `${player.name} 棄置角色卡「${getCardById(removedId)?.name ?? removedId}」獲得 ${vpGain} 勝利點數`,
          playerId
        );
      } else {
        const leaderId = String(
          payload.leaderId ??
            player.leaders.find((l) => l.status === 'played')?.leaderId ??
            ''
        );
        const inst = player.leaders.find(
          (l) => l.leaderId === leaderId && l.status === 'played'
        );
        if (!inst) {
          return { ok: false, state: inputState, error: '找不到要棄置的已打出領袖卡' };
        }
        inst.status = 'discarded';
        grantResourcesWithPenalties(state, player, { vp: vpGain }, rng);
        pushLog(
          state,
          `${player.name} 棄置已打出領袖「${getLeaderById(leaderId)?.name ?? leaderId}」獲得 ${vpGain} 勝利點數`,
          playerId
        );
      }
      break;
    }

    case 'EMPTY_MARKET_OR_PRIVILEGE': {
      const choice = String(payload.choice ?? 'privilege');
      state.pendingActions.shift();
      if (choice.startsWith('market_')) {
        const slotIdx = Number(choice.replace('market_', ''));
        const maxSlots = state.turnOrder.length >= 4 ? 4 : 2;
        if (
          slotIdx < 0 ||
          slotIdx >= maxSlots ||
          state.boardSpaces.market[slotIdx] !== null
        ) {
          return { ok: false, state: inputState, error: '指定的市集格並非開放空位' };
        }
        if (slotIdx === 0) {
          grantResourcesWithPenalties(state, player, { coin: 5 }, rng);
        } else if (slotIdx === 1) {
          grantResourcesWithPenalties(state, player, { servant: 5 }, rng);
        } else if (slotIdx === 2) {
          grantResourcesWithPenalties(state, player, { military: 3, coin: 2 }, rng);
        } else if (slotIdx === 3) {
          const effCount = computeEffectivePrivilegeCount(state, playerId, 2, true);
          state.pendingActions.unshift({
            id: makePendingId(state, 'emptymkt4', 0),
            playerId,
            type: 'COUNCIL_PRIVILEGE',
            payload: { count: effCount, mustBeDifferent: true, sourceName: '黑市商行（市集格 4）' },
          });
        }
        pushLog(
          state,
          `${player.name} 透過「${String(pending.payload.sourceName ?? '黑市商行')}」領取空市集格 ${slotIdx + 1} 獎勵`,
          playerId
        );
      } else {
        const effCount = computeEffectivePrivilegeCount(state, playerId, 1, true);
        state.pendingActions.unshift({
          id: makePendingId(state, 'emptymktpriv', 0),
          playerId,
          type: 'COUNCIL_PRIVILEGE',
          payload: { count: effCount, mustBeDifferent: true, sourceName: String(pending.payload.sourceName ?? '黑市商行') },
        });
        pushLog(state, `${player.name} 透過黑市商行改領議會特權`, playerId);
      }
      break;
    }

    case 'COPY_OWN_TERRITORY_HARVEST': {
      const excludeId = pending.payload.excludeCardId as string | undefined;
      const candidates = player.cards.territory.filter((cid) => cid !== excludeId);
      const cardId = String(payload.cardId ?? candidates[0] ?? '');
      state.pendingActions.shift();
      if (cardId && candidates.includes(cardId)) {
        const card = getCardById(cardId);
        if (card) {
          resolveImmediateEffects(
            state,
            player,
            card.permanentEffects,
            card.name,
            false,
            rng,
            99,
            card.id
          );
          pushLog(state, `${player.name} 複製領地「${card.name}」的收成效果`, playerId);
        }
      }
      break;
    }

    case 'KS9_FREE_CHARACTER_FROM_BOARD': {
      const floor = Number(payload.floor ?? -1);
      state.pendingActions.shift();
      const targetFloor =
        floor >= 1 && floor <= 4
          ? state.towers.character[floor - 1]
          : state.towers.character.find((f) => f.cardId !== null);
      if (targetFloor && targetFloor.cardId) {
        const charMax = getMaxCardsForColor(state, playerId, 'character');
        if (player.cards.character.length < charMax) {
          const cardId = targetFloor.cardId;
          const card = getCardById(cardId);
          targetFloor.cardId = null;
          if (card) {
            const adaptationBlocked = isTowerCoveredByAdaptation(state, 'character');
            const doubleTowerBonus = hasDoubleTowerBonuses(state, playerId);
            if (targetFloor.floorBonus && !hasNoTowerFloorBonus(state, playerId) && !adaptationBlocked) {
              const effFloorBonus = doubleTowerBonus
                ? scaleBundle(targetFloor.floorBonus, 2)
                : targetFloor.floorBonus;
              grantResourcesWithPenalties(state, player, effFloorBonus, rng);
            }
            player.cards.character.push(cardId);
            resolveImmediateEffects(state, player, card.immediateEffects, card.name, true, rng, 7, card.id);
            onCardAcquiredHooks(state, player, card, {}, rng);
            pushLog(state, `${player.name} 透過狂熱者小鎮免費拿取角色卡「${card.name}」（免塔稅）`, playerId);
          }
        }
      }
      break;
    }

    case 'COPY_OPPONENT_CHAR_IMMEDIATE': {
      const oncePerTurnPerCard = Boolean(pending.payload.oncePerTurnPerCard);
      const copiedSoFar = oncePerTurnPerCard
        ? (player.ks11CopiedCardIdsThisTurn ?? [])
        : [];
      const cardId = String(payload.cardId ?? '');
      const validIds: string[] = [];
      for (const pid of state.turnOrder) {
        if (pid === playerId) continue;
        for (const cid of state.players[pid].cards.character) {
          if (copiedSoFar.includes(cid)) continue;
          const c = getCardById(cid);
          if (
            c &&
            c.immediateEffects.length > 0 &&
            !c.immediateEffects.some(
              (e) => e.kind === 'copy_opponent_character_immediate'
            )
          ) {
            validIds.push(cid);
          }
        }
      }
      const chosenId = validIds.includes(cardId) ? cardId : validIds[0];
      state.pendingActions.shift();
      if (chosenId) {
        const card = getCardById(chosenId);
        if (card) {
          if (oncePerTurnPerCard) {
            player.ks11CopiedCardIdsThisTurn = [
              ...(player.ks11CopiedCardIdsThisTurn ?? []),
              chosenId,
            ];
          }
          resolveImmediateEffects(
            state,
            player,
            card.immediateEffects,
            `${String(pending.payload.sourceName ?? '複製')}→${card.name}`,
            true,
            rng,
            7,
            card.id
          );
          pushLog(state, `${player.name} 複製對手角色卡「${card.name}」的立即效果`, playerId);
        }
      }
      break;
    }

    case 'COPY_OWN_VENTURE_IMMEDIATE': {
      const validIds = player.cards.venture.filter(
        (cid) => (getCardById(cid)?.immediateEffects.length ?? 0) > 0
      );
      const cardId = String(payload.cardId ?? '');
      const chosenId = validIds.includes(cardId) ? cardId : validIds[0];
      state.pendingActions.shift();
      if (chosenId) {
        const card = getCardById(chosenId);
        if (card) {
          resolveImmediateEffects(
            state,
            player,
            card.immediateEffects,
            `遠征紀念堂→${card.name}`,
            true,
            rng,
            6,
            card.id
          );
          pushLog(state, `${player.name} 複製己方投資卡「${card.name}」的立即效果`, playerId);
        }
      }
      break;
    }

    case 'VISCONTI_ACTIVATE_TOKEN': {
      const tokenId = String(payload.tokenId ?? '');
      const tokens = player.viscontiTokens ?? [];
      const target =
        tokens.find((t) => t.id === tokenId && !t.activated) ??
        tokens.find((t) => !t.activated);
      state.pendingActions.shift();
      if (target) {
        target.activated = true;
        const totalReward: ResourceBundle = {};
        let activatedCount = 0;
        for (const tok of tokens) {
          if (tok.activated) {
            addToBundle(totalReward, tok.reward);
            activatedCount += 1;
          }
        }
        grantResourcesWithPenalties(state, player, totalReward, rng);
        pushLog(
          state,
          `${player.name} 啟動維斯孔蒂代幣（累計 ${activatedCount}/5 枚同時觸發）`,
          playerId
        );
      }
      break;
    }

    case 'RAFFAELLO_EXCHANGE_CHOICE': {
      const mode = payload.mode === 'vp_to_coins' ? 'vp_to_coins' : 'coin_to_vp';
      if (mode === 'vp_to_coins' && player.resources.vp < 1) {
        return { ok: false, state: inputState, error: '勝利點數不足（需至少 1 分）' };
      }
      if (mode === 'coin_to_vp' && player.resources.coin < 1) {
        return { ok: false, state: inputState, error: '金錢不足（需至少 1 金）' };
      }
      state.pendingActions.shift();
      if (mode === 'vp_to_coins') {
        player.resources.vp -= 1;
        grantResourcesWithPenalties(state, player, { coin: 3 }, rng);
        pushLog(state, `${player.name} 透過拉斐爾以 1 勝利點數換取 3 金錢`, playerId);
      } else {
        player.resources.coin -= 1;
        grantResourcesWithPenalties(state, player, { vp: 3 }, rng);
        pushLog(state, `${player.name} 透過拉斐爾以 1 金錢換取 3 勝利點數`, playerId);
      }
      break;
    }

    default:
      return { ok: false, state: inputState, error: `不支援的擴充連鎖類型：${pending.type}` };
  }

  if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
    return { ok: true, state: finishTurnIfReady(state, playerId, rng) };
  }
  return { ok: true, state };
}

/**
 * 德拉·斯卡拉家族回合內自由能力：1 信仰點數換 1 金錢 + 1 僕人 + 1 軍事點數（次數不限）
 */
export function useDellaScalaExchange(
  inputState: GameState,
  playerId: string
): ActionExecutionResult {
  if (inputState.phase !== 'ACTION') {
    return { ok: false, state: inputState, error: '目前並非行動階段' };
  }
  if (inputState.turnOrder[inputState.currentPlayerIndex] !== playerId) {
    return { ok: false, state: inputState, error: '僅能在自己回合內使用德拉·斯卡拉家族能力' };
  }
  const origPlayer = inputState.players[playerId];
  if (origPlayer?.familyTileId !== 'della_scala') {
    return { ok: false, state: inputState, error: '你並非德拉·斯卡拉家族' };
  }
  if (origPlayer.resources.faith < 1) {
    return { ok: false, state: inputState, error: '信仰點數不足（至少需 1 點）' };
  }

  const state = cloneState(inputState);
  const player = state.players[playerId];
  player.resources.faith -= 1;
  grantResourcesWithPenalties(state, player, { coin: 1, servant: 1, military: 1 });
  pushLog(
    state,
    `${player.name} 使用德拉·斯卡拉家族能力：1 信仰點數換 1 金錢、1 僕人、1 軍事點數`,
    playerId
  );
  return { ok: true, state };
}

/**
 * 大廳設定《帕齊陰謀》與 Kickstarter 促銷卡開關（僅房主於 LOBBY 可調）
 */
export function setLobbyPazziOptions(
  inputState: GameState,
  playerId: string,
  options: {
    usePazziConspiracy?: boolean;
    useKickstarterCards?: boolean;
    pazziDeckSetupMode?: PazziDeckSetupMode;
    customSelectedCardIds?: Record<CardColor, Record<Period, string[]>>;
  },
  rng: RngFn = Math.random
): ActionExecutionResult {
  if (inputState.phase !== 'LOBBY') {
    return { ok: false, state: inputState, error: '遊戲已開始，無法變更擴充設定' };
  }
  if (playerId !== getHostPlayerId(inputState)) {
    return { ok: false, state: inputState, error: '僅房主可調整擴充設定' };
  }

  const state = cloneState(inputState);
  if (options.usePazziConspiracy !== undefined) {
    state.settings.usePazziConspiracy = options.usePazziConspiracy;
  }
  if (options.useKickstarterCards !== undefined) {
    state.settings.useKickstarterCards = options.useKickstarterCards;
  }
  if (options.pazziDeckSetupMode !== undefined) {
    state.settings.pazziDeckSetupMode = options.pazziDeckSetupMode;
  }
  if (options.customSelectedCardIds !== undefined) {
    state.settings.customSelectedCardIds = options.customSelectedCardIds;
  }

  const rebuilt = buildPeriodDecks(rng, state.settings);
  state.decks = rebuilt.decks;
  state.activeDeckCardIds = rebuilt.activeDeckCardIds;

  if (
    state.settings.useHousesOfRenaissance ||
    state.settings.usePazziConspiracy ||
    state.settings.useKickstarterCards
  ) {
    state.remainingLeaderDeck = shuffle(
      getLeaderPool(
        state.settings.useHousesOfRenaissance
          ? (state.settings.leaderDeckMode ?? 'mixed')
          : 'base',
        Boolean(state.settings.usePazziConspiracy)
      ).map((l) => l.id),
      rng
    );
  }
  return { ok: true, state };
}

/**
 * 跨玩家互動回應（#155/#156 棄卡、#158/#160 繳金/僕或 3 勝、#163/#165/#167 繳資源）
 */
export function resolveOpponentResponse(
  inputState: GameState,
  playerId: string,
  choice: OpponentResponseChoice,
  rng: RngFn = Math.random
): ActionExecutionResult {
  const queue = inputState.opponentResponseQueue;
  if (!queue || queue.length === 0) {
    return { ok: false, state: inputState, error: '目前沒有待回應的對手互動項目' };
  }
  const task = queue[0];
  if (task.targetPlayerId !== playerId) {
    return { ok: false, state: inputState, error: '目前尚未輪到你回應此互動效果' };
  }

  const state = cloneState(inputState);
  const opp = state.players[playerId];
  const sourcePlayer = state.players[task.sourcePlayerId];

  if (task.kind === 'DISCARD_CARD_CHOICE') {
    if (choice.kind !== 'discard_card' || !task.allowedColors) {
      return { ok: false, state: inputState, error: '請選擇 1 張符合類型的卡片棄置' };
    }
    const [c1, c2] = task.allowedColors;
    const targetColor = opp.cards[c1].includes(choice.cardId)
      ? c1
      : opp.cards[c2].includes(choice.cardId)
        ? c2
        : null;
    if (!targetColor) {
      return { ok: false, state: inputState, error: '指定的卡片無效或不屬於可棄類型' };
    }
    const idx = opp.cards[targetColor].indexOf(choice.cardId);
    opp.cards[targetColor].splice(idx, 1);
    pushLog(
      state,
      `${opp.name} 因「${task.sourceCardName}」棄置發展卡「${getCardById(choice.cardId)?.name ?? choice.cardId}」`,
      opp.id
    );
  } else if (task.kind === 'PAY_RESOURCE_OR_VP') {
    const resOpt = task.resourceOption!;
    const vpFallback = task.vpFallbackAmount ?? 3;
    if (choice.kind === 'pay_resource') {
      if (opp.resources[resOpt.resource] < resOpt.amount) {
        return {
          ok: false,
          state: inputState,
          error: `資源不足 ${resOpt.amount}，必須改為支付 ${vpFallback} 勝利點數`,
        };
      }
      opp.resources[resOpt.resource] -= resOpt.amount;
      if (sourcePlayer) {
        grantResourcesWithPenalties(
          state,
          sourcePlayer,
          { [resOpt.resource]: resOpt.amount },
          rng
        );
      }
      pushLog(
        state,
        `${opp.name} 向 ${sourcePlayer?.name ?? ''} 繳納 ${resOpt.amount} ${resOpt.resource === 'coin' ? '金錢' : '僕人'}`,
        opp.id
      );
    } else if (choice.kind === 'pay_vp') {
      opp.resources.vp = Math.max(0, opp.resources.vp - vpFallback);
      if (sourcePlayer) {
        grantResourcesWithPenalties(state, sourcePlayer, { vp: vpFallback }, rng);
      }
      pushLog(
        state,
        `${opp.name} 向 ${sourcePlayer?.name ?? ''} 支付 ${vpFallback} 勝利點數`,
        opp.id
      );
    } else {
      return { ok: false, state: inputState, error: '無效的繳納選項' };
    }
  } else if (task.kind === 'GIVE_ANY_RESOURCE_BUNDLE') {
    if (choice.kind !== 'give_resource') {
      return { ok: false, state: inputState, error: '請選擇要繳納的資源種類' };
    }
    const amount = task.tributeAmount ?? 1;
    const basicTypes = ['wood', 'stone', 'coin', 'servant'] as const;
    const anyFull = basicTypes.some((r) => opp.resources[r] >= amount);
    if (anyFull && opp.resources[choice.resource] < amount) {
      return {
        ok: false,
        state: inputState,
        error: `該資源不足 ${amount}，請選擇持有量達 ${amount} 以上的資源`,
      };
    }
    const actualGive = Math.min(opp.resources[choice.resource], amount);
    opp.resources[choice.resource] -= actualGive;
    if (sourcePlayer && actualGive > 0) {
      grantResourcesWithPenalties(
        state,
        sourcePlayer,
        { [choice.resource]: actualGive },
        rng
      );
    }
    pushLog(
      state,
      `${opp.name} 向 ${sourcePlayer?.name ?? ''} 進貢 ${actualGive} ${choice.resource}`,
      opp.id
    );
  }

  state.opponentResponseQueue!.shift();
  if (state.opponentResponseQueue!.length === 0) {
    state.opponentResponseQueue = undefined;
    const waitIdx = state.pendingActions.findIndex(
      (p) => p.type === 'OPPONENT_INTERACTION_WAIT'
    );
    if (waitIdx !== -1) {
      state.pendingActions.splice(waitIdx, 1);
    }
    if (state.pendingActions.length === 0 && state.phase === 'ACTION') {
      return {
        ok: true,
        state: finishTurnIfReady(state, task.sourcePlayerId, rng),
      };
    }
  }

  return { ok: true, state };
}
