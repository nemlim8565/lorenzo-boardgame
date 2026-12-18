import { getCardById } from '../engine/cards';
import { getExcommunicationById } from '../engine/excommunications';
import { getLeaderById } from '../engine/leaders';
import { COUNCIL_PRIVILEGE_OPTIONS } from '../engine/mockCards';
import {
  applyResourceGainPenalties,
  calculateActionValue,
  getEffectiveBaseDieValue,
  getPlayerExcommunicationTiles,
  getServantCostMultiplier,
  getVaticanSupportBonusVp,
  hasDoubleCardImmediateResources,
  hasIgnoreTerritoryMilitary,
  hasNoTowerFloorBonus,
} from '../engine/modifiers';
import { getPersonalBonusTileById } from '../engine/personalBonusTiles';
import {
  CARD_COLORS,
  CHARACTER_ENDGAME_VP,
  getFaithTrackVp,
  placeWorker,
  TERRITORY_ENDGAME_VP,
  VATICAN_FAITH_REQUIREMENT,
} from '../engine/reducers';
import type {
  ActionDraft,
  BotArchetype,
  BotConfig,
  CardColor,
  CardDefinition,
  CardEffect,
  ColoredDie,
  CouncilPrivilegeOptionId,
  ExcommunicationTile,
  GameState,
  LeaderDefinition,
  LeaderRequirement,
  PlayerState,
  ResourceBundle,
  ResourceType,
} from '../engine/types';
import {
  type BonusTowerSelection,
  MAX_CARDS_PER_COLOR,
  TERRITORY_MILITARY_REQUIREMENTS,
  validateAction,
  validateBonusTowerAction,
} from '../engine/validators';
import type {
  ArchetypeWeights,
  EvaluationContext,
  ProductionPlan,
} from './types';
import {
  ARCHETYPE_WEIGHTS,
  COUNCIL_PRIVILEGE_ORDER,
  DIFFICULTY_PARAMS,
  PERIOD_RESOURCE_BASE_VALUES,
} from './weights';

const ALL_RESOURCES: ResourceType[] = [
  'wood',
  'stone',
  'servant',
  'coin',
  'vp',
  'military',
  'faith',
];

const BASIC_RESOURCES: ResourceType[] = ['wood', 'stone', 'servant', 'coin'];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function createEvaluationContext(
  state: GameState,
  botId: string,
  config: BotConfig
): EvaluationContext {
  const player = state.players[botId];
  const weights = ARCHETYPE_WEIGHTS[config.archetype] ?? ARCHETYPE_WEIGHTS.balanced;
  const diffParams = DIFFICULTY_PARAMS[config.difficulty] ?? DIFFICULTY_PARAMS.standard;
  const period = state.period;
  const round = state.round;
  const roundsLeft = Math.max(1, 7 - round);
  const isVaticanRound = round === 2 || round === 4 || round === 6;

  const ownedExcommTiles = getPlayerExcommunicationTiles(state, botId);
  const currentPeriodTileId = state.excommunicationTiles[period - 1];
  const currentPeriodExcommTile = currentPeriodTileId
    ? getExcommunicationById(currentPeriodTileId)
    : undefined;

  const nextPeriodExcommTiles: ExcommunicationTile[] = [];
  for (let p = period + 1; p <= 3; p++) {
    const tid = state.excommunicationTiles[p - 1];
    const t = tid ? getExcommunicationById(tid) : undefined;
    if (t) nextPeriodExcommTiles.push(t);
  }

  const hasNoEndgameVpForColor: Record<CardColor, boolean> = {
    territory: false,
    character: false,
    building: false,
    venture: false,
  };
  let hasVpTaxExcomm = false;
  let vpTaxStep = 5;
  let hasMilitaryPenaltyExcomm = false;
  let militaryPenaltyStep = 1;
  let hasBuildingWoodStonePenalty = false;
  let hasResourcePenaltyExcomm = false;
  let hasServantMultiplierExcomm = false;

  for (const tile of ownedExcommTiles) {
    const eff = tile.effect;
    if (eff.kind === 'no_endgame_vp_for_color') {
      hasNoEndgameVpForColor[eff.color] = true;
    } else if (eff.kind === 'endgame_vp_loss_per_vp') {
      hasVpTaxExcomm = true;
      vpTaxStep = eff.step;
    } else if (eff.kind === 'endgame_vp_loss_per_military') {
      hasMilitaryPenaltyExcomm = true;
      militaryPenaltyStep = eff.step;
    } else if (eff.kind === 'endgame_vp_loss_per_building_wood_stone') {
      hasBuildingWoodStonePenalty = true;
    } else if (eff.kind === 'endgame_vp_loss_per_resource') {
      hasResourcePenaltyExcomm = true;
    } else if (eff.kind === 'servant_cost_multiplier') {
      hasServantMultiplierExcomm = true;
    }
  }

  const opponentIds = state.turnOrder.filter((id) => id !== botId);

  return {
    state,
    botId,
    player,
    config,
    weights,
    diffParams,
    period,
    round,
    roundsLeft,
    isVaticanRound,
    ownedExcommTiles,
    currentPeriodExcommTile,
    nextPeriodExcommTiles,
    opponentIds,
    hasNoEndgameVpForColor,
    hasVpTaxExcomm,
    vpTaxStep,
    hasMilitaryPenaltyExcomm,
    militaryPenaltyStep,
    hasBuildingWoodStonePenalty,
    hasResourcePenaltyExcomm,
    hasServantMultiplierExcomm,
  };
}

/**
 * 資料驅動量化某片教會絕罰對本電腦的預期傷害（eVP）
 */
export function estimateExcommPenaltyEvp(
  _state: GameState,
  player: PlayerState,
  tile: ExcommunicationTile | undefined,
  round: number,
  weights: ArchetypeWeights
): number {
  if (!tile) return 0;
  const eff = tile.effect;
  // 若於該時期教廷報告吃下此絕罰，後續剩餘輪數
  const roundsAfterPeriod = Math.max(0, 6 - tile.period * 2);
  const effRounds = Math.max(roundsAfterPeriod, 6 - round);

  switch (eff.kind) {
    case 'resource_gain_penalty': {
      let total = 0;
      for (const res of eff.resources) {
        if (res === 'wood' || res === 'stone') {
          total += 1.45 * effRounds * weights.woodStone;
        } else if (res === 'coin') {
          total += 1.9 * effRounds * weights.coin;
        } else if (res === 'servant') {
          total += 1.8 * effRounds;
        } else if (res === 'military') {
          total += 1.6 * effRounds * weights.military;
        } else {
          total += 1.5 * effRounds;
        }
      }
      return clamp(total, 3.0, 14.0);
    }

    case 'action_value_penalty': {
      const mag = Math.abs(eff.delta);
      if (eff.scope === 'harvest') {
        const count = player.cards.territory.length;
        // 若幾乎沒有領地卡且非收成流，吃下此絕罰的實質痛度很低（戰略性吃絕罰）
        if (count === 0 && weights.harvest <= 1.0) {
          return 2.4;
        }
        return clamp((2.5 + count * 2.2) * weights.harvest * (effRounds / 4), 3.0, 14.5);
      }
      if (eff.scope === 'production') {
        const count = player.cards.building.length;
        if (count === 0 && weights.production <= 1.0) {
          return 2.4;
        }
        return clamp((2.5 + count * 2.3) * weights.production * (effRounds / 4), 3.0, 14.5);
      }
      // 特定高塔 -4（第 2 時期，剩 2 輪）
      const owned = player.cards[eff.scope].length;
      const roomLeft = Math.max(0, MAX_CARDS_PER_COLOR - owned);
      if (roomLeft === 0) return 0.5;
      const colorWeight = weights[eff.scope];
      return clamp(mag * 0.9 * Math.min(3, roomLeft) * colorWeight, 2.5, 11.0);
    }

    case 'colored_dice_penalty': {
      return clamp(3.1 * effRounds * Math.abs(eff.delta), 6.0, 14.0);
    }

    case 'forbid_market': {
      return clamp(2.3 * effRounds, 2.5, 6.0);
    }

    case 'servant_cost_multiplier': {
      return clamp(3.8 * effRounds, 4.0, 10.0);
    }

    case 'skip_first_turn': {
      return clamp(4.2 * effRounds, 4.5, 10.5);
    }

    case 'no_endgame_vp_for_color': {
      const n = player.cards[eff.color].length;
      const projectedN = Math.min(6, n + (round <= 4 ? 2 : round === 5 ? 1 : 0));
      if (eff.color === 'territory') {
        return Math.max(
          TERRITORY_ENDGAME_VP[n],
          TERRITORY_ENDGAME_VP[projectedN] * 0.75
        );
      }
      if (eff.color === 'character') {
        return Math.max(
          CHARACTER_ENDGAME_VP[n],
          CHARACTER_ENDGAME_VP[projectedN] * 0.75
        );
      }
      if (eff.color === 'venture') {
        const currentVentureVp = player.cards.venture.reduce((s, cid) => {
          return s + (getCardById(cid)?.endGameVp ?? 0);
        }, 0);
        const projectedExtra = (projectedN - n) * 4.5;
        return currentVentureVp + projectedExtra * 0.6;
      }
      return 0;
    }

    case 'endgame_vp_loss_per_vp': {
      const projectedVp = Math.max(
        player.resources.vp + (7 - round) * 7,
        player.resources.vp
      );
      return Math.floor(projectedVp / Math.max(1, eff.step));
    }

    case 'endgame_vp_loss_per_military': {
      return Math.floor(player.resources.military / Math.max(1, eff.step)) + 1.5;
    }

    case 'endgame_vp_loss_per_building_wood_stone': {
      let costSum = 0;
      for (const cid of player.cards.building) {
        const c = getCardById(cid);
        if (!c?.cost) continue;
        costSum += (c.cost.wood ?? 0) + (c.cost.stone ?? 0);
      }
      return costSum + (round <= 4 ? 3 : 0);
    }

    case 'endgame_vp_loss_per_resource': {
      const currentBasic =
        player.resources.wood +
        player.resources.stone +
        player.resources.servant +
        player.resources.coin;
      return round === 6 ? currentBasic : Math.max(5, currentBasic * 0.7);
    }

    case 'special_token_gain_penalty': {
      return 2.0 * effRounds;
    }

    case 'forbid_special_tower': {
      return 2.2 * effRounds;
    }

    case 'endgame_vp_loss_per_card_over_four': {
      return 5.0;
    }

    default:
      return 0;
  }
}

/**
 * 計算在目前狀態下，某單一資源於「當前庫存量 currentVal」處再多 1 點的邊際 eVP
 */
export function getMarginalResourceEvp(
  ctx: EvaluationContext,
  res: ResourceType,
  currentVal: number
): number {
  const { state, player, period, round, roundsLeft, weights } = ctx;
  const base = PERIOD_RESOURCE_BASE_VALUES[period][res];

  switch (res) {
    case 'vp': {
      return ctx.hasVpTaxExcomm ? 1.0 - 1.0 / Math.max(1, ctx.vpTaxStep) : 1.0;
    }

    case 'wood':
    case 'stone': {
      if (ctx.hasResourcePenaltyExcomm && round === 6) {
        return -0.75;
      }
      let v = base * weights.woodStone;
      if (ctx.hasResourcePenaltyExcomm && round >= 5) {
        v *= 0.35;
      }
      // 若場上還有可買且缺該資源的黃／紫卡，微幅加權
      if (round <= 5 && currentVal < 4) {
        const neededOnBoard = isResourceNeededOnVisibleTowers(state, res, currentVal);
        if (neededOnBoard) {
          v += 0.16;
        }
      }
      if (round === 6 && !ctx.hasResourcePenaltyExcomm) {
        v = Math.max(v, 0.22);
      }
      return v;
    }

    case 'coin': {
      if (ctx.hasResourcePenaltyExcomm && round === 6) {
        return -0.75;
      }
      let v = base * weights.coin;
      // 前 3 金能付塔稅，價值顯著提升
      if (currentVal < 3 && roundsLeft >= 1 && player.availableWorkers.length > 0) {
        v = Math.max(v, 1.1 * weights.coin);
      } else if (currentVal < 6 && round <= 4) {
        v += 0.1;
      }
      if (ctx.hasResourcePenaltyExcomm && round >= 5) {
        v *= 0.35;
      }
      if (round === 6 && !ctx.hasResourcePenaltyExcomm) {
        v = Math.max(v, 0.22);
      }
      return v;
    }

    case 'servant': {
      if (ctx.hasResourcePenaltyExcomm && round === 6 && player.availableWorkers.length <= 1) {
        return -0.6;
      }
      let v = base;
      if (ctx.hasServantMultiplierExcomm) {
        v *= 0.6;
      }
      // 若本輪剩餘有色骰偏小（<= 3），僕人更有用
      const remainingColored = player.availableWorkers.filter(
        (w): w is ColoredDie => w !== 'neutral'
      );
      if (remainingColored.length > 0) {
        const avgDie =
          remainingColored.reduce(
            (sum, w) => sum + getEffectiveBaseDieValue(state, ctx.botId, w),
            0
          ) / remainingColored.length;
        if (avgDie <= 3.0) {
          v += 0.25;
        }
      }
      if (currentVal >= 7) {
        v *= 0.78;
      }
      return v;
    }

    case 'military': {
      if (ctx.hasMilitaryPenaltyExcomm) {
        return -0.85;
      }
      let v = base * weights.military;

      // 檢查距離下一個領地軍事門檻（3/7/12/18）的距離
      const terrCount = player.cards.territory.length;
      if (
        terrCount < MAX_CARDS_PER_COLOR &&
        !hasIgnoreTerritoryMilitary(state, ctx.botId)
      ) {
        const nextReq = TERRITORY_MILITARY_REQUIREMENTS[terrCount];
        if (currentVal < nextReq) {
          const gap = nextReq - currentVal;
          if (gap <= 2) {
            v += 0.45 * weights.territory;
          } else if (gap <= 4) {
            v += 0.2 * weights.territory;
          }
        }
      }

      // 第 3 時期（R5–R6）精算軍事排名第 1（+5 VP）/ 第 2（+2 VP）競爭價值
      if (round >= 5 && ctx.opponentIds.length > 0) {
        const oppMils = ctx.opponentIds
          .map((id) => state.players[id].resources.military)
          .sort((a, b) => b - a);
        const topOpp = oppMils[0] ?? 0;
        const secondOpp = oppMils[1] ?? -1;

        if (currentVal >= topOpp - 3 && currentVal <= topOpp + 2) {
          // 爭奪或守住第 1 名（+5 vs +2 或 0）
          v += round === 6 ? 0.9 : 0.55;
        } else if (
          ctx.opponentIds.length >= 2 &&
          currentVal >= secondOpp - 2 &&
          currentVal <= secondOpp + 1
        ) {
          v += round === 6 ? 0.45 : 0.28;
        }
      }

      return v;
    }

    case 'faith': {
      const req = VATICAN_FAITH_REQUIREMENT[period];
      const penaltyEvp =
        estimateExcommPenaltyEvp(
          state,
          player,
          ctx.currentPeriodExcommTile,
          round,
          weights
        ) * weights.excommAvoid;

      if (currentVal < req) {
        const gap = Math.max(1, req - currentVal);
        const vaticanBonus =
          getFaithTrackVp(req) + getVaticanSupportBonusVp(state, ctx.botId);
        const urgency = ctx.isVaticanRound
          ? player.availableWorkers.length <= 2
            ? 1.35
            : 1.15
          : 0.68;
        // 若絕罰傷害很低（戰略性吃絕罰），自然壓低急迫度；若傷害高，偶數輪急衝至 3.0~5.0 eVP/點
        const targetPerFaith =
          ((penaltyEvp + vaticanBonus * 0.45) / gap) * urgency * weights.faith;
        return clamp(targetPerFaith, 1.0, 5.2);
      }

      // 已達本期門檻：計算信仰軌邊際分數
      const nextTrackDelta =
        getFaithTrackVp(currentVal + 1) - getFaithTrackVp(currentVal);
      const trackDiscount = ctx.isVaticanRound ? 1.0 : 0.85;
      return nextTrackDelta * trackDiscount * weights.faith;
    }
  }
}

function isResourceNeededOnVisibleTowers(
  state: GameState,
  res: ResourceType,
  currentVal: number
): boolean {
  for (const color of ['building', 'venture'] as const) {
    for (const floor of state.towers[color]) {
      if (!floor.cardId) continue;
      const card = getCardById(floor.cardId);
      const need = card?.cost?.[res] ?? 0;
      if (need > currentVal && need <= currentVal + 3) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 計算資源增減量（可正可負）的精確邊際 eVP（逐點積分，避免跨門檻重複計分）
 */
export function evaluateResourceDeltaEvp(
  ctx: EvaluationContext,
  delta: ResourceBundle,
  baseResources?: Record<ResourceType, number>
): number {
  const startRes = baseResources ?? ctx.player.resources;
  let total = 0;

  for (const res of ALL_RESOURCES) {
    const amount = delta[res];
    if (!amount || amount === 0) continue;

    if (amount > 0) {
      let cur = startRes[res];
      for (let i = 0; i < amount; i++) {
        total += getMarginalResourceEvp(ctx, res, cur);
        cur += 1;
      }
    } else {
      let cur = startRes[res];
      const spend = Math.abs(amount);
      for (let i = 0; i < spend; i++) {
        cur = Math.max(0, cur - 1);
        total -= getMarginalResourceEvp(ctx, res, cur);
      }
    }
  }

  return total;
}

/**
 * 選擇最佳的 N 個議會特權並回傳其總估值
 */
export function chooseBestCouncilPrivileges(
  ctx: EvaluationContext,
  count: number,
  mustBeDifferent: boolean
): { choices: CouncilPrivilegeOptionId[]; totalEvp: number } {
  const allowedIds: CouncilPrivilegeOptionId[] = [
    ...COUNCIL_PRIVILEGE_ORDER.filter(
      (id) => !(id === 'faith' && ctx.player.familyTileId === 'della_scala')
    ),
    ...(ctx.state.settings.useHousesOfRenaissance
      ? (['special_token'] as CouncilPrivilegeOptionId[])
      : []),
  ];
  const scored = allowedIds.map((id) => {
    if (id === 'special_token') {
      return { id, evp: 2.2 };
    }
    const opt = COUNCIL_PRIVILEGE_OPTIONS[id];
    const effectiveGain = applyResourceGainPenalties(
      ctx.state,
      ctx.botId,
      opt.reward
    );
    const evp = evaluateResourceDeltaEvp(ctx, effectiveGain);
    return { id, evp };
  });

  scored.sort((a, b) => b.evp - a.evp);

  const choices: CouncilPrivilegeOptionId[] = [];
  let totalEvp = 0;

  if (mustBeDifferent) {
    const k = Math.min(count, scored.length);
    for (let i = 0; i < k; i++) {
      choices.push(scored[i].id);
      totalEvp += scored[i].evp;
    }
  } else {
    for (let i = 0; i < count; i++) {
      choices.push(scored[0].id);
      totalEvp += scored[0].evp;
    }
  }

  return { choices, totalEvp };
}

export function estimatePrivilegeEvp(
  ctx: EvaluationContext,
  count: number,
  mustBeDifferent = true
): number {
  return chooseBestCouncilPrivileges(ctx, count, mustBeDifferent).totalEvp;
}

function canAffordPool(
  pool: Record<ResourceType, number>,
  cost: ResourceBundle
): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if (!v || v <= 0) continue;
    if (pool[k as ResourceType] < v) return false;
  }
  return true;
}

function subtractPool(
  pool: Record<ResourceType, number>,
  cost: ResourceBundle
): Record<ResourceType, number> {
  const next = { ...pool };
  for (const [k, v] of Object.entries(cost)) {
    if (!v || v <= 0) continue;
    next[k as ResourceType] = Math.max(0, next[k as ResourceType] - v);
  }
  return next;
}

function addBundleInto(target: ResourceBundle, src: ResourceBundle): void {
  for (const [k, v] of Object.entries(src)) {
    if (!v) continue;
    const res = k as ResourceType;
    target[res] = (target[res] ?? 0) + v;
  }
}

/**
 * 嚴格遵守「生產暫存區（Production Buffer）」規則的建築生產轉換最佳化：
 * - standard / hard：精確回溯搜尋（Bounded Backtracking）找出所有可負擔組合中淨 eVP 最高者
 * - easy：依序簡易貪婪（單卡淨值 > 0 即觸發）
 */
export function solveOptimalProductionChoices(
  ctx: EvaluationContext,
  finalValue: number,
  servantsAlreadySpent = 0
): ProductionPlan {
  const { state, player, botId } = ctx;
  const initialPool: Record<ResourceType, number> = {
    ...player.resources,
    servant: Math.max(0, player.resources.servant - servantsAlreadySpent),
  };

  // 收集已啟動的建築卡與其固定產出／轉換選項
  const tile = getPersonalBonusTileById(player.personalBonusTileId);
  const fixedGain: ResourceBundle = {};
  addBundleInto(
    fixedGain,
    applyResourceGainPenalties(state, botId, tile.productionGain)
  );
  let fixedPrivileges = 0;

  interface ConvertCardItem {
    key: string;
    options: {
      optionIdx: number;
      cost: ResourceBundle;
      adjustedGain: ResourceBundle;
      privilegeCount: number;
      netEvp: number;
    }[];
  }

  const convertCards: ConvertCardItem[] = [];

  player.cards.building.forEach((cardId, cardIdx) => {
    const card = getCardById(cardId);
    if (
      !card ||
      card.activationValue === undefined ||
      finalValue < card.activationValue
    ) {
      return;
    }

    const key = `${cardId}#${cardIdx}`;
    for (const effect of card.permanentEffects) {
      if (effect.kind === 'gain_resources') {
        addBundleInto(
          fixedGain,
          applyResourceGainPenalties(state, botId, effect.resources)
        );
      } else if (effect.kind === 'gain_per_card') {
        const count = player.cards[effect.targetColor].length;
        if (count > 0) {
          const scaled: ResourceBundle = {};
          for (const [k, v] of Object.entries(effect.gain)) {
            if (v) scaled[k as ResourceType] = v * count;
          }
          addBundleInto(
            fixedGain,
            applyResourceGainPenalties(state, botId, scaled)
          );
        }
      } else if (effect.kind === 'council_privilege') {
        fixedPrivileges += effect.count;
      } else if (effect.kind === 'convert') {
        const opts = effect.options.map((opt, optionIdx) => {
          const adjustedGain = applyResourceGainPenalties(state, botId, opt.gain);
          const privCount = opt.privilegeCount ?? 0;
          const gainEvp =
            evaluateResourceDeltaEvp(ctx, adjustedGain, initialPool) +
            (privCount > 0 ? estimatePrivilegeEvp(ctx, privCount, true) : 0);
          const negCost: ResourceBundle = {};
          for (const [ck, cv] of Object.entries(opt.cost)) {
            if (cv) negCost[ck as ResourceType] = -cv;
          }
          const costEvp = -evaluateResourceDeltaEvp(ctx, negCost, initialPool);
          return {
            optionIdx,
            cost: opt.cost,
            adjustedGain,
            privilegeCount: privCount,
            netEvp: gainEvp - costEvp,
          };
        });
        convertCards.push({ key, options: opts });
      }
    }
  });

  const fixedEvp =
    evaluateResourceDeltaEvp(ctx, fixedGain, initialPool) +
    (fixedPrivileges > 0 ? estimatePrivilegeEvp(ctx, fixedPrivileges, true) : 0);

  if (!ctx.diffParams.useKnapsack) {
    // Easy 模式：簡易逐張貪婪
    let pool = { ...initialPool };
    const choices: Record<string, number | null> = {};
    const totalGain: ResourceBundle = { ...fixedGain };
    const totalCost: ResourceBundle = {};
    let totalPriv = fixedPrivileges;
    let convertNet = 0;

    for (const item of convertCards) {
      let chosen: (typeof item.options)[number] | null = null;
      for (const opt of item.options) {
        if (opt.netEvp > 0 && canAffordPool(pool, opt.cost)) {
          if (!chosen || opt.netEvp > chosen.netEvp) {
            chosen = opt;
          }
        }
      }
      if (chosen) {
        choices[item.key] = chosen.optionIdx;
        pool = subtractPool(pool, chosen.cost);
        addBundleInto(totalGain, chosen.adjustedGain);
        addBundleInto(totalCost, chosen.cost);
        totalPriv += chosen.privilegeCount;
        convertNet += chosen.netEvp;
      } else {
        choices[item.key] = null;
      }
    }

    return {
      choices,
      netEvp: fixedEvp + convertNet,
      gainBundle: totalGain,
      costBundle: totalCost,
      privilegeCount: totalPriv,
    };
  }

  // Standard / Hard：精確回溯最佳化（Bounded Backtracking）
  let bestNet = -Infinity;
  let bestChoices: Record<string, number | null> = {};
  let bestGain: ResourceBundle = { ...fixedGain };
  let bestCost: ResourceBundle = {};
  let bestPriv = fixedPrivileges;

  const currentChoices: Record<string, number | null> = {};

  const dfs = (
    idx: number,
    pool: Record<ResourceType, number>,
    accNet: number,
    accGain: ResourceBundle,
    accCost: ResourceBundle,
    accPriv: number
  ) => {
    if (idx >= convertCards.length) {
      if (accNet > bestNet) {
        bestNet = accNet;
        bestChoices = { ...currentChoices };
        bestGain = { ...accGain };
        bestCost = { ...accCost };
        bestPriv = accPriv;
      }
      return;
    }

    const cardItem = convertCards[idx];

    // 選項 A：不啟動此張轉換
    currentChoices[cardItem.key] = null;
    dfs(idx + 1, pool, accNet, accGain, accCost, accPriv);

    // 選項 B：嘗試每個可負擔且具正收益（或略微可接受）的轉換方案
    for (const opt of cardItem.options) {
      if (opt.netEvp <= -0.1) continue;
      if (!canAffordPool(pool, opt.cost)) continue;
      currentChoices[cardItem.key] = opt.optionIdx;
      const nextPool = subtractPool(pool, opt.cost);
      const nextGain: ResourceBundle = { ...accGain };
      addBundleInto(nextGain, opt.adjustedGain);
      const nextCost: ResourceBundle = { ...accCost };
      addBundleInto(nextCost, opt.cost);
      dfs(
        idx + 1,
        nextPool,
        accNet + opt.netEvp,
        nextGain,
        nextCost,
        accPriv + opt.privilegeCount
      );
    }
  };

  dfs(0, initialPool, 0, { ...fixedGain }, {}, fixedPrivileges);

  return {
    choices: bestChoices,
    netEvp: fixedEvp + (bestNet === -Infinity ? 0 : bestNet),
    gainBundle: bestGain,
    costBundle: bestCost,
    privilegeCount: bestPriv,
  };
}

function activationEaseFactor(activationValue: number | undefined): number {
  const v = activationValue ?? 1;
  if (v <= 1) return 1.0;
  if (v === 2) return 0.94;
  if (v === 3) return 0.86;
  if (v === 4) return 0.76;
  if (v === 5) return 0.64;
  return 0.52;
}

function expectedHarvestRuns(ctx: EvaluationContext): number {
  // 剩餘輪數估算還可執行幾次收成
  const base = Math.max(0.4, (ctx.roundsLeft - 0.35) * 0.75);
  return base * ctx.weights.harvest;
}

function expectedProductionRuns(ctx: EvaluationContext): number {
  const base = Math.max(0.4, (ctx.roundsLeft - 0.35) * 0.72);
  return base * ctx.weights.production;
}

/**
 * 評估單張卡片的一組效果（即時或啟動時）的期望 eVP
 */
function evaluateEffectsEvp(
  ctx: EvaluationContext,
  effects: CardEffect[],
  options: {
    isCardImmediate?: boolean;
    targetCardColor?: CardColor;
    depth?: number;
  } = {}
): number {
  const { state, player, botId } = ctx;
  const depth = options.depth ?? 0;
  const doubleBasic =
    Boolean(options.isCardImmediate) &&
    hasDoubleCardImmediateResources(state, botId);

  let total = 0;

  for (const eff of effects) {
    switch (eff.kind) {
      case 'gain_resources': {
        let bundle = eff.resources;
        if (doubleBasic) {
          const doubled: ResourceBundle = { ...bundle };
          for (const r of BASIC_RESOURCES) {
            if (doubled[r]) doubled[r] = doubled[r]! * 2;
          }
          bundle = doubled;
        }
        const adjusted = applyResourceGainPenalties(state, botId, bundle);
        total += evaluateResourceDeltaEvp(ctx, adjusted);
        break;
      }

      case 'council_privilege': {
        total += estimatePrivilegeEvp(ctx, eff.count, eff.mustBeDifferent);
        break;
      }

      case 'gain_per_card': {
        const curCount =
          player.cards[eff.targetColor].length +
          (options.isCardImmediate && options.targetCardColor === eff.targetColor
            ? 1
            : 0);
        // 若是永久生產卡，計入未來預期多買 0.5~1 張
        const effCount = options.isCardImmediate
          ? curCount
          : curCount + (ctx.roundsLeft >= 3 ? 0.8 : 0.2);
        if (effCount > 0) {
          const scaled: ResourceBundle = {};
          for (const [k, v] of Object.entries(eff.gain)) {
            if (v) scaled[k as ResourceType] = Math.round(v * effCount);
          }
          const adjusted = applyResourceGainPenalties(state, botId, scaled);
          total += evaluateResourceDeltaEvp(ctx, adjusted);
        }
        break;
      }

      case 'gain_per_resource': {
        const units = Math.floor(player.resources[eff.sourceResource] / eff.step);
        if (units > 0) {
          const scaled: ResourceBundle = {};
          for (const [k, v] of Object.entries(eff.gain)) {
            if (v) scaled[k as ResourceType] = v * units;
          }
          const adjusted = applyResourceGainPenalties(state, botId, scaled);
          total += evaluateResourceDeltaEvp(ctx, adjusted);
        }
        break;
      }

      case 'convert': {
        let bestNet = 0;
        for (const opt of eff.options) {
          const adjGain = applyResourceGainPenalties(state, botId, opt.gain);
          const privVal = opt.privilegeCount
            ? estimatePrivilegeEvp(ctx, opt.privilegeCount, true)
            : 0;
          const gainVal = evaluateResourceDeltaEvp(ctx, adjGain) + privVal;
          const negCost: ResourceBundle = {};
          for (const [k, v] of Object.entries(opt.cost)) {
            if (v) negCost[k as ResourceType] = -v;
          }
          const costVal = -evaluateResourceDeltaEvp(ctx, negCost);
          const net = gainVal - costVal;
          if (net > bestNet) bestNet = net;
        }
        total += bestNet;
        break;
      }

      case 'bonus_tower_action': {
        // 限制連鎖估計遞迴深度為 1，避免同塔兩張連鎖免費拿卡互相遞迴
        if (depth >= 1) {
          total += 2.2;
          break;
        }
        const est = estimateBestBonusTowerEvp(
          ctx,
          eff.allowedColors,
          eff.baseValue,
          eff.discount,
          depth + 1
        );
        total += Math.max(0.8, est);
        break;
      }

      case 'bonus_harvest': {
        const est = estimateHarvestEvpAtValue(ctx, eff.baseValue);
        total += Math.max(0.5, est);
        break;
      }

      case 'bonus_production': {
        const est = solveOptimalProductionChoices(ctx, eff.baseValue).netEvp;
        total += Math.max(0.5, est);
        break;
      }

      default:
        break;
    }
  }

  return total;
}

/**
 * 評估某張發展卡的長期與即時總價值（不扣除購買成本；成本由外部或 Dry-Run 計算）
 */
export function evaluateCardValue(
  ctx: EvaluationContext,
  card: CardDefinition,
  options: { includeImmediate?: boolean; depth?: number } = {}
): number {
  const { player, roundsLeft, weights } = ctx;
  const includeImmediate = options.includeImmediate ?? true;
  const depth = options.depth ?? 0;

  let total = 0;

  if (includeImmediate) {
    total += evaluateEffectsEvp(ctx, card.immediateEffects, {
      isCardImmediate: true,
      targetCardColor: card.color,
      depth,
    });
  }

  const ownedCount = player.cards[card.color].length;

  switch (card.color) {
    case 'territory': {
      const nextCount = Math.min(6, ownedCount + 1);
      const endgameDelta = ctx.hasNoEndgameVpForColor.territory
        ? 0
        : TERRITORY_ENDGAME_VP[nextCount] - TERRITORY_ENDGAME_VP[ownedCount];
      const harvestYield = evaluateEffectsEvp(ctx, card.permanentEffects);
      const engineVal =
        expectedHarvestRuns(ctx) *
        harvestYield *
        activationEaseFactor(card.activationValue);
      total += (endgameDelta + engineVal) * weights.territory;
      break;
    }

    case 'character': {
      const nextCount = Math.min(6, ownedCount + 1);
      const endgameDelta = ctx.hasNoEndgameVpForColor.character
        ? 0
        : CHARACTER_ENDGAME_VP[nextCount] - CHARACTER_ENDGAME_VP[ownedCount];

      let permVal = 0;
      for (const eff of card.permanentEffects) {
        if (eff.kind === 'permanent_action_modifier') {
          const expectedUses =
            eff.scope === 'harvest'
              ? expectedHarvestRuns(ctx)
              : eff.scope === 'production'
              ? expectedProductionRuns(ctx)
              : Math.min(
                  MAX_CARDS_PER_COLOR - player.cards[eff.scope].length,
                  Math.max(0.6, roundsLeft * 0.55)
                );
          // 每 +1 點行動點數約值 0.45 eVP（省僕人／開高樓層）
          permVal += eff.delta * 0.45 * expectedUses;

          if (eff.discount) {
            let discountVal = 0;
            if (eff.discount.fixed) {
              discountVal += evaluateResourceDeltaEvp(ctx, eff.discount.fixed);
            }
            if (eff.discount.choice) {
              const bestResVal = Math.max(
                ...eff.discount.choice.options.map((r) =>
                  getMarginalResourceEvp(ctx, r, player.resources[r])
                )
              );
              discountVal += eff.discount.choice.amount * bestResVal;
            }
            permVal += discountVal * Math.max(0.5, expectedUses * 0.7);
          }
        } else if (eff.kind === 'no_tower_floor_bonus') {
          // 無法拿 3F/4F 樓層獎勵的負面代價
          permVal -= 1.2 * Math.max(0.5, roundsLeft * 0.6);
        }
      }

      total += (endgameDelta + permVal) * weights.character;
      break;
    }

    case 'building': {
      const prodYield = evaluateEffectsEvp(ctx, card.permanentEffects);
      const engineVal =
        expectedProductionRuns(ctx) *
        prodYield *
        activationEaseFactor(card.activationValue);

      let excommRisk = 0;
      if (ctx.hasBuildingWoodStonePenalty && card.cost) {
        excommRisk = (card.cost.wood ?? 0) + (card.cost.stone ?? 0);
      }
      total += engineVal * weights.building - excommRisk;
      break;
    }

    case 'venture': {
      const vp = ctx.hasNoEndgameVpForColor.venture ? 0 : card.endGameVp ?? 0;
      total += vp * weights.venture;
      break;
    }
  }

  return total;
}

export function estimateHarvestEvpAtValue(
  ctx: EvaluationContext,
  finalValue: number
): number {
  const { state, player, botId } = ctx;
  if (finalValue < 1) return -5;
  const tile = getPersonalBonusTileById(player.personalBonusTileId);
  const tileGain = applyResourceGainPenalties(state, botId, tile.harvestGain);
  let total = evaluateResourceDeltaEvp(ctx, tileGain);

  for (const cardId of player.cards.territory) {
    const card = getCardById(cardId);
    if (
      card &&
      card.activationValue !== undefined &&
      finalValue >= card.activationValue
    ) {
      total += evaluateEffectsEvp(ctx, card.permanentEffects);
    }
  }
  return total;
}

function estimateBestBonusTowerEvp(
  ctx: EvaluationContext,
  allowedColors: CardColor[],
  baseValue: number,
  discount?: CardDefinition['cost'] extends never ? never : import('../engine/types').CostDiscount,
  depth = 1
): number {
  const { state, botId, player } = ctx;
  const colors = allowedColors.length > 0 ? allowedColors : CARD_COLORS;
  let best = 0;

  for (const color of colors) {
    for (const floor of [1, 2, 3, 4] as const) {
      const floorObj = state.towers[color][floor - 1];
      if (!floorObj.cardId) continue;
      const card = getCardById(floorObj.cardId);
      if (!card) continue;

      const breakdown0 = calculateActionValue(state, botId, {
        overrideBaseValue: baseValue,
        target: { type: 'tower', color, floor },
        servantsSpent: 0,
      });
      const deficit = Math.max(0, breakdown0.requiredValue - breakdown0.finalValue);
      const minServants = deficit * breakdown0.servantRatio;
      if (minServants > player.resources.servant) continue;

      const sel: BonusTowerSelection = {
        color,
        floor,
        servantsSpent: minServants,
        ventureCostChoice: 'resource',
      };
      const val = validateBonusTowerAction(
        state,
        botId,
        { allowedColors, baseValue, discount },
        sel
      );
      if (!val.isValid) continue;

      const cardEvp = evaluateCardValue(ctx, card, {
        includeImmediate: true,
        depth,
      });
      const negCost: ResourceBundle = {};
      for (const [k, v] of Object.entries(val.totalCost)) {
        if (v) negCost[k as ResourceType] = -v;
      }
      if (minServants > 0) {
        negCost.servant = (negCost.servant ?? 0) - minServants;
      }
      const costEvp = -evaluateResourceDeltaEvp(ctx, negCost);
      const floorBonusEvp =
        floorObj.floorBonus && !hasNoTowerFloorBonus(state, botId)
          ? evaluateResourceDeltaEvp(
              ctx,
              applyResourceGainPenalties(state, botId, floorObj.floorBonus)
            )
          : 0;
      const net = cardEvp + floorBonusEvp - costEvp;
      if (net > best) best = net;
    }
  }
  return best;
}

/**
 * 評估「議會順位與節奏」價值（R1-R5 有效，R6 順位價值歸零）
 */
function evaluateCouncilTempoEvp(ctx: EvaluationContext): number {
  const { state, botId, round, weights } = ctx;
  if (round >= 6) return 0; // 第 6 輪是最後一輪，沒有下一輪順位！

  const council = state.boardSpaces.councilPalace;
  // 若自己已經在議會宮殿，再放不會更前移順位
  if (council.some((w) => w.playerId === botId)) {
    return 0;
  }

  const distinctBefore = new Set(council.map((w) => w.playerId)).size;
  const currentRank = state.turnOrder.indexOf(botId);
  if (distinctBefore >= currentRank && distinctBefore > 0) {
    return 0.15 * weights.councilTempo;
  }

  const playerFactor = state.turnOrder.length >= 3 ? 1.15 : 0.9;
  if (distinctBefore === 0) {
    return 1.6 * playerFactor * weights.councilTempo;
  }
  if (distinctBefore === 1) {
    return 0.85 * playerFactor * weights.councilTempo;
  }
  return 0.35 * weights.councilTempo;
}

/**
 * 評估「大骰小用」超額點數懲罰（Overkill Penalty）
 */
function evaluateOverkillPenalty(
  ctx: EvaluationContext,
  draft: ActionDraft,
  requiredValue: number
): number {
  const { state, botId, player } = ctx;
  // 收成與生產點數越高越好，不套用大骰小用懲罰
  if (draft.target.type === 'harvest' || draft.target.type === 'production') {
    return 0;
  }
  if (draft.workerColor === 'neutral') {
    return 0;
  }

  const effectiveDie = getEffectiveBaseDieValue(state, botId, draft.workerColor);
  if (effectiveDie <= requiredValue) return 0;

  // 檢查手中是否還有更小點數可用棋子（有色骰點數較小，或中立棋子在無需僕人時可替代）
  const hasSmallerWorker = player.availableWorkers.some((w) => {
    if (w === draft.workerColor) return false;
    if (w === 'neutral') return requiredValue <= 1;
    return getEffectiveBaseDieValue(state, botId, w) < effectiveDie;
  });

  if (!hasSmallerWorker) return 0;

  // 若場上還有高樓層卡片或尚未啟動的高點數卡，保留大骰價值較高
  let highValueSlots = 0;
  for (const color of CARD_COLORS) {
    if (state.towers[color][2]?.cardId) highValueSlots++;
    if (state.towers[color][3]?.cardId) highValueSlots++;
  }
  const remainingHighFactor = clamp(0.6 + highValueSlots * 0.08, 0.5, 1.3);

  return (effectiveDie - requiredValue) * 0.48 * remainingHighFactor;
}

/**
 * 大師難度專屬：同輪剩餘棋子組合前瞻（Worker Portfolio Lookahead）
 */
function evaluateWorkerLookahead(
  ctx: EvaluationContext,
  draft: ActionDraft
): number {
  const { state, botId, player } = ctx;
  const remaining = player.availableWorkers.filter((w) => w !== draft.workerColor);
  if (remaining.length === 0) return 0;

  let bonus = 0;

  // 若高塔內已有自己的有色棋子，使用中立棋子具備獨特戰術優勢
  if (draft.workerColor === 'neutral') {
    if (draft.target.type === 'tower') {
      const towerFloors =
        draft.target.color === 'special'
          ? (state.specialTower ?? [])
          : state.towers[draft.target.color];
      const towerHasOwnColored = towerFloors.some(
        (f) =>
          f.worker?.playerId === botId &&
          f.worker.workerColor !== 'neutral' &&
          f.worker.workerColor !== 'brown'
      );
      if (towerHasOwnColored) {
        bonus += 0.55;
      }
    }
    // 若還剩很多高塔空位但自己只剩低骰，把中立用在 1 點格可保留有色骰
    if (
      draft.target.type === 'council' ||
      draft.target.type === 'market' ||
      (draft.target.type === 'tower' && draft.target.floor === 1)
    ) {
      const minColored = remaining
        .filter((w): w is ColoredDie => w !== 'neutral')
        .reduce(
          (min, w) => Math.min(min, getEffectiveBaseDieValue(state, botId, w)),
          7
        );
      if (minColored >= 4) {
        bonus += 0.35;
      }
    }
  } else {
    // 保留高骰用於還沒去的收成／生產高啟動點卡
    const myDieVal = getEffectiveBaseDieValue(state, botId, draft.workerColor);
    const maxRemainingDie = remaining.reduce(
      (m, w) => Math.max(m, getEffectiveBaseDieValue(state, botId, w)),
      0
    );
    if (
      draft.target.type !== 'harvest' &&
      draft.target.type !== 'production' &&
      myDieVal >= 5 &&
      maxRemainingDie <= 3
    ) {
      const hasHighActivationCard =
        player.cards.territory.some(
          (cid) => (getCardById(cid)?.activationValue ?? 0) >= 4
        ) ||
        player.cards.building.some(
          (cid) => (getCardById(cid)?.activationValue ?? 0) >= 4
        );
      if (hasHighActivationCard) {
        bonus -= 0.65;
      }
    }
  }

  return bonus;
}

/**
 * 大師難度專屬：關鍵對手干擾加分（Denial / Blocking）
 */
function evaluateDenialValue(
  ctx: EvaluationContext,
  draft: ActionDraft
): number {
  const { state, opponentIds } = ctx;
  const activeOpponents = opponentIds
    .map((id) => state.players[id])
    .filter((p) => p && p.availableWorkers.length > 0);
  if (activeOpponents.length === 0) return 0;

  let denial = 0;

  if (draft.target.type === 'harvest' && !draft.target.isMulti) {
    // 2 人局無收成大格，搶單格封鎖極具戰略意義
    if (state.turnOrder.length === 2) {
      const opp = activeOpponents[0];
      if (opp.cards.territory.length >= 2) {
        denial += clamp(0.6 * opp.cards.territory.length, 1.0, 2.2);
      }
    }
  } else if (draft.target.type === 'production' && !draft.target.isMulti) {
    if (state.turnOrder.length === 2) {
      const opp = activeOpponents[0];
      if (opp.cards.building.length >= 2) {
        denial += clamp(0.65 * opp.cards.building.length, 1.0, 2.3);
      }
    }
  } else if (draft.target.type === 'tower') {
    const towerFloors =
      draft.target.color === 'special'
        ? (state.specialTower ?? [])
        : state.towers[draft.target.color];
    const floorObj = towerFloors[draft.target.floor - 1];
    const card = floorObj?.cardId ? getCardById(floorObj.cardId) : undefined;
    if (!card) return 0;

    // 1. 搶走對手高價值目標卡
    for (const opp of activeOpponents) {
      if (opp.cards[card.color].length >= MAX_CARDS_PER_COLOR) continue;

      let oppDesire = 0;
      if (card.color === 'territory' && opp.cards.territory.length >= 4) {
        oppDesire += opp.cards.territory.length === 5 ? 2.0 : 1.3;
      } else if (card.color === 'character' && opp.cards.character.length >= 4) {
        oppDesire += 1.4;
      } else if (card.color === 'venture' && (card.endGameVp ?? 0) >= 6) {
        oppDesire += 1.5;
      }
      // 偶數輪對手急缺信仰時，搶走立即給信仰的卡
      if (
        ctx.isVaticanRound &&
        opp.resources.faith < VATICAN_FAITH_REQUIREMENT[ctx.period]
      ) {
        const givesFaith = card.immediateEffects.some(
          (e) => e.kind === 'gain_resources' && (e.resources.faith ?? 0) > 0
        );
        if (givesFaith) {
          oppDesire += 1.2;
        }
      }

      if (oppDesire > 0) {
        // 簡查對手是否大略負擔得起
        const canLikelyAfford =
          !card.cost ||
          Object.entries(card.cost).every(
            ([rk, rv]) => !rv || opp.resources[rk as ResourceType] + 2 >= rv
          );
        if (canLikelyAfford) {
          denial = Math.max(denial, oppDesire);
        }
      }
    }

    // 2. 率先進入空塔，迫使後續進入該塔的對手付 3 金塔稅
    const targetFloor = draft.target.floor;
    const isTowerEmpty = towerFloors.every((f) => f.worker === null);
    if (isTowerEmpty) {
      const otherCardsInTower = towerFloors.filter(
        (f) => f.floor !== targetFloor && f.cardId !== null
      ).length;
      if (otherCardsInTower >= 2) {
        denial += 0.45;
      }
    }
  }

  return clamp(denial, 0, 2.5);
}

/**
 * 統一主行動估值函式：
 * Score(a) = ΔV_res + ΔV_card + ΔV_pending + V_tempo - P_overkill + V_denial + V_lookahead
 */
export function evaluateActionCandidate(
  ctx: EvaluationContext,
  draft: ActionDraft
): number {
  const { state, botId, player, diffParams } = ctx;

  let resDeltaEvp = 0;
  let cardLongTermEvp = 0;
  let pendingEvp = 0;
  let requiredValue = 1;

  if (diffParams.useDryRun) {
    const dryRun = placeWorker(state, botId, draft, () => 0.5);
    if (!dryRun.ok) {
      return -1e6;
    }

    const afterState = dryRun.state;
    const afterPlayer = afterState.players[botId];

    // 1. ΔV_res（從 Dry-Run 精準算出所有實際資源增減，已含塔稅、折扣、僕人、絕罰減產、聖麗塔翻倍、樓層獎勵、即時資源）
    const delta: ResourceBundle = {};
    for (const res of ALL_RESOURCES) {
      const d = afterPlayer.resources[res] - player.resources[res];
      if (d !== 0) delta[res] = d;
    }
    resDeltaEvp = evaluateResourceDeltaEvp(ctx, delta);

    // 2. ΔV_card（長遠價值，不含已於 Dry-Run 結算的即時資源與待辦項目）
    if (draft.target.type === 'tower') {
      const floorObj =
        draft.target.color === 'special'
          ? state.specialTower?.[draft.target.floor - 1]
          : state.towers[draft.target.color][draft.target.floor - 1];
      if (floorObj) {
        requiredValue = floorObj.requiredValue;
        const card = floorObj.cardId ? getCardById(floorObj.cardId) : undefined;
        if (card) {
          cardLongTermEvp = evaluateCardValue(ctx, card, {
            includeImmediate: false,
          });
        }
      }
    }

    // 3. ΔV_pending（Dry-Run 新推入的連鎖行動估值）
    const addedPendingCount =
      afterState.pendingActions.length - state.pendingActions.length;
    for (let i = 0; i < Math.max(0, addedPendingCount); i++) {
      const pa = afterState.pendingActions[i];
      if (!pa || pa.playerId !== botId) continue;
      if (pa.type === 'COUNCIL_PRIVILEGE') {
        const count = Number(pa.payload.count ?? 1);
        const diff = Boolean(pa.payload.mustBeDifferent ?? true);
        pendingEvp += estimatePrivilegeEvp(ctx, count, diff);
      } else if (pa.type === 'BONUS_TOWER_ACTION') {
        const afterCtx = createEvaluationContext(afterState, botId, ctx.config);
        pendingEvp += estimateBestBonusTowerEvp(
          afterCtx,
          (pa.payload.allowedColors as CardColor[]) ?? [],
          Number(pa.payload.baseValue ?? 1),
          pa.payload.discount as import('../engine/types').CostDiscount | undefined
        );
      } else if (pa.type === 'BONUS_HARVEST') {
        const afterCtx = createEvaluationContext(afterState, botId, ctx.config);
        pendingEvp += Math.max(
          0,
          estimateHarvestEvpAtValue(afterCtx, Number(pa.payload.baseValue ?? 1))
        );
      } else if (pa.type === 'BONUS_PRODUCTION') {
        const afterCtx = createEvaluationContext(afterState, botId, ctx.config);
        pendingEvp += Math.max(
          0,
          solveOptimalProductionChoices(afterCtx, Number(pa.payload.baseValue ?? 1))
            .netEvp
        );
      }
    }
  } else {
    // Easy 模式：輕量 1-ply 啟發式評分（不跑完整沙盒）
    const val = validateAction(state, botId, draft);
    if (!val.isValid) return -1e6;
    requiredValue = val.actionValueBreakdown.requiredValue;
    const finalValue = val.actionValueBreakdown.finalValue;

    const negCost: ResourceBundle = {};
    for (const [k, v] of Object.entries(val.totalCost)) {
      if (v) negCost[k as ResourceType] = -v;
    }
    if (draft.servantsSpent > 0) {
      negCost.servant = (negCost.servant ?? 0) - draft.servantsSpent;
    }
    resDeltaEvp = evaluateResourceDeltaEvp(ctx, negCost);

    if (draft.target.type === 'tower') {
      const floorObj =
        draft.target.color === 'special'
          ? state.specialTower?.[draft.target.floor - 1]
          : state.towers[draft.target.color][draft.target.floor - 1];
      const card = floorObj?.cardId ? getCardById(floorObj.cardId) : undefined;
      if (card) {
        cardLongTermEvp = evaluateCardValue(ctx, card, { includeImmediate: true });
      }
      if (floorObj?.floorBonus && !hasNoTowerFloorBonus(state, botId)) {
        resDeltaEvp += evaluateResourceDeltaEvp(
          ctx,
          applyResourceGainPenalties(state, botId, floorObj.floorBonus)
        );
      }
    } else if (draft.target.type === 'harvest') {
      resDeltaEvp += estimateHarvestEvpAtValue(ctx, finalValue);
    } else if (draft.target.type === 'production') {
      resDeltaEvp += solveOptimalProductionChoices(
        ctx,
        finalValue,
        draft.servantsSpent
      ).netEvp;
    } else if (draft.target.type === 'council') {
      resDeltaEvp += evaluateResourceDeltaEvp(ctx, { coin: 1 });
      pendingEvp += estimatePrivilegeEvp(ctx, 1, true);
    } else if (draft.target.type === 'market') {
      const idx = draft.target.slotIndex;
      if (idx === 0) resDeltaEvp += evaluateResourceDeltaEvp(ctx, { coin: 5 });
      else if (idx === 1) resDeltaEvp += evaluateResourceDeltaEvp(ctx, { servant: 5 });
      else if (idx === 2)
        resDeltaEvp += evaluateResourceDeltaEvp(ctx, { military: 3, coin: 2 });
      else if (idx === 3) pendingEvp += estimatePrivilegeEvp(ctx, 2, true);
    }
  }

  // 4. V_tempo（議會順位價值）
  const tempoEvp =
    draft.target.type === 'council' ? evaluateCouncilTempoEvp(ctx) : 0;

  // 5. P_overkill（防大骰小用懲罰；Easy 僅施加微弱懲罰）
  const overkillPenalty =
    evaluateOverkillPenalty(ctx, draft, requiredValue) *
    (ctx.config.difficulty === 'easy' ? 0.3 : 1.0);

  // 6. V_denial（大師專屬對手干擾）
  const denialEvp = diffParams.useDenial ? evaluateDenialValue(ctx, draft) : 0;

  // 7. V_lookahead（大師專屬剩餘棋子組合前瞻）
  const lookaheadEvp = diffParams.useLookahead
    ? evaluateWorkerLookahead(ctx, draft)
    : 0;

  return (
    resDeltaEvp +
    cardLongTermEvp +
    pendingEvp +
    tempoEvp -
    overkillPenalty +
    denialEvp +
    lookaheadEvp
  );
}

/**
 * 評估教廷開示決定：true = 支持教會，false = 拒絕支持並保留信仰承受絕罰
 */
export function evaluateVaticanDecision(ctx: EvaluationContext): boolean {
  const { state, botId, player, period, weights } = ctx;
  const faith = player.resources.faith;

  const supportEvp =
    getFaithTrackVp(faith) + getVaticanSupportBonusVp(state, botId);

  const excommPenalty =
    estimateExcommPenaltyEvp(
      state,
      player,
      ctx.currentPeriodExcommTile,
      ctx.round,
      weights
    ) * weights.excommAvoid;

  // 拒絕支持可保留信仰：第 1、2 時期有助下個時期衝高信仰軌；第 3 時期（第 6 輪）保留信仰毫無分數
  let keepFaithValue = 0;
  if (period === 1) {
    keepFaithValue = getFaithTrackVp(Math.min(15, faith + 3)) * 0.45;
  } else if (period === 2) {
    keepFaithValue = getFaithTrackVp(Math.min(15, faith + 2)) * 0.4;
  }

  const refuseEvp = -excommPenalty + keepFaithValue;
  return supportEvp >= refuseEvp;
}

/**
 * 評估個人獎勵板塊挑選（SETUP_DRAFT / BONUS_TILE）
 */
export function evaluatePersonalBonusTile(
  ctx: EvaluationContext,
  tileId: string
): number {
  const tile = getPersonalBonusTileById(tileId);
  const { weights, state, botId } = ctx;
  const orderIdx = state.turnOrder.indexOf(botId);

  // 順位靠前玩家初始金錢較少，更重視產金與資源
  const coinBoost = orderIdx === 0 ? 1.15 : 1.0;

  const scoreBundle = (bundle: ResourceBundle) => {
    let s = 0;
    for (const [k, v] of Object.entries(bundle)) {
      if (!v) continue;
      const res = k as ResourceType;
      if (res === 'wood' || res === 'stone') s += v * 1.0 * weights.woodStone;
      else if (res === 'coin') s += v * 0.9 * weights.coin * coinBoost;
      else if (res === 'servant') s += v * 1.05;
      else if (res === 'military') s += v * 0.85 * weights.military;
      else if (res === 'faith') s += v * 1.65 * weights.faith;
      else s += v * 1.0;
    }
    return s;
  };

  return (
    scoreBundle(tile.harvestGain) * 1.05 * weights.harvest +
    scoreBundle(tile.productionGain) * 1.0 * weights.production
  );
}

/**
 * 資料驅動估算領袖卡效果在剩餘輪數下的價值（eVP）
 */
export function evaluateLeaderEffectValue(
  ctx: EvaluationContext,
  def: LeaderDefinition
): number {
  const { roundsLeft, weights, player, state } = ctx;
  const eff = def.effect;

  switch (eff.kind) {
    case 'once_gain_resources': {
      const perRound = evaluateResourceDeltaEvp(
        ctx,
        applyResourceGainPenalties(state, ctx.botId, eff.resources)
      );
      return perRound * Math.max(1, roundsLeft * 0.9);
    }

    case 'once_council_privilege': {
      const perRound = estimatePrivilegeEvp(ctx, eff.count, eff.mustBeDifferent);
      return perRound * Math.max(1, roundsLeft * 0.9);
    }

    case 'once_bonus_harvest': {
      const perRound = Math.max(1.5, estimateHarvestEvpAtValue(ctx, Math.max(1, eff.baseValue)));
      return perRound * Math.max(1, roundsLeft * 0.85) * weights.harvest;
    }

    case 'once_bonus_production': {
      const perRound = Math.max(
        1.5,
        solveOptimalProductionChoices(ctx, Math.max(1, eff.baseValue)).netEvp
      );
      return perRound * Math.max(1, roundsLeft * 0.85) * weights.production;
    }

    case 'once_set_colored_die_to_six': {
      // 每輪將最弱有色骰變 6，約多出 2.5~3.5 點行動值
      return 2.6 * Math.max(1, roundsLeft * 0.9);
    }

    case 'perm_no_tower_tax': {
      return 2.8 * Math.max(1, roundsLeft * 0.85) * weights.coin;
    }

    case 'perm_ignore_territory_military': {
      const remainingTerr = Math.max(0, 6 - player.cards.territory.length);
      return remainingTerr * 2.2 * weights.territory;
    }

    case 'perm_neutral_worker_bonus': {
      return eff.delta * 0.95 * Math.max(1, roundsLeft * 0.95);
    }

    case 'perm_colored_dice_fixed': {
      // 固定基礎點數 5，對 3 顆有色骰極強
      return 3.8 * Math.max(1, roundsLeft * 0.95);
    }

    case 'perm_colored_dice_bonus': {
      return eff.delta * 1.9 * Math.max(1, roundsLeft * 0.95);
    }

    case 'perm_allow_occupied_space': {
      return 2.4 * Math.max(1, roundsLeft * 0.85);
    }

    case 'perm_card_coin_discount': {
      return eff.amount * 1.25 * Math.max(1, roundsLeft * 0.85) * weights.coin;
    }

    case 'perm_vatican_support_bonus_vp': {
      const remainingVaticans =
        ctx.round <= 2 ? 3 : ctx.round <= 4 ? 2 : 1;
      return eff.vp * remainingVaticans * 0.85 * weights.faith;
    }

    case 'perm_double_card_immediate_resources': {
      return 3.4 * Math.max(1, roundsLeft * 0.9);
    }

    case 'perm_copy_played_leader': {
      // 估算複製場上最強領袖的期望價值
      return 7.5 * (roundsLeft / 6);
    }

    default: {
      return 4.5 * Math.max(1, roundsLeft * 0.7);
    }
  }
}

/**
 * 評估領袖打出條件的達成難易度（0.05 ~ 1.0）
 */
export function estimateLeaderFeasibility(
  ctx: EvaluationContext,
  req: LeaderRequirement
): number {
  const { player, roundsLeft, weights } = ctx;

  switch (req.kind) {
    case 'resources': {
      let minRatio = 1.0;
      let hardestGap = 0;
      for (const [k, need] of Object.entries(req.resources)) {
        if (!need || need <= 0) continue;
        const res = k as ResourceType;
        const have = player.resources[res];
        const gap = Math.max(0, need - have);
        hardestGap += gap;
        if (gap === 0) continue;

        // 依剩餘輪數估算每輪平均可得該資源量
        const ratePerRound =
          res === 'vp'
            ? 10
            : res === 'coin'
            ? 3.8
            : res === 'servant'
            ? 2.8
            : res === 'military'
            ? 3.2 * weights.military
            : res === 'faith'
            ? 2.2 * weights.faith
            : 2.8 * weights.woodStone;

        const feasible = clamp((roundsLeft * ratePerRound) / (gap + 1.5), 0.08, 0.95);
        minRatio = Math.min(minRatio, feasible);
      }
      if (hardestGap === 0) return 1.0;
      return minRatio;
    }

    case 'card_count': {
      const have = player.cards[req.color].length;
      const gap = Math.max(0, req.count - have);
      if (gap === 0) return 1.0;
      // 每輪大約最多能拿 1 張同色卡
      if (gap > roundsLeft + 1) return 0.05;
      const colorBias = weights[req.color];
      return clamp(((roundsLeft - gap + 1.5) / (roundsLeft + 1.5)) * colorBias * 0.85, 0.08, 0.95);
    }

    case 'any_color_card_count': {
      const bestHave = Math.max(
        ...CARD_COLORS.map((c) => player.cards[c].length)
      );
      const gap = Math.max(0, req.count - bestHave);
      if (gap === 0) return 1.0;
      if (gap > roundsLeft + 1) return 0.05;
      return clamp((roundsLeft - gap + 1.2) / (roundsLeft + 2), 0.1, 0.9);
    }

    case 'all_colors_card_count': {
      let totalGap = 0;
      for (const c of CARD_COLORS) {
        totalGap += Math.max(0, req.countPerColor - player.cards[c].length);
      }
      if (totalGap === 0) return 1.0;
      if (totalGap > roundsLeft * 2 + 1) return 0.06;
      return clamp((roundsLeft * 2 - totalGap + 2) / (roundsLeft * 2 + 3), 0.12, 0.92);
    }

    case 'max_resource':
    case 'max_combined_resources':
    case 'max_card_count':
    case 'total_cards':
    case 'special_token_count':
    case 'played_leader_count': {
      return 0.55;
    }

    case 'combined': {
      let prod = 1.0;
      for (const item of req.items) {
        prod *= estimateLeaderFeasibility(ctx, item);
      }
      return clamp(prod, 0.05, 1.0);
    }
  }
}

/**
 * 輪抽階段評估單張領袖卡（SETUP_DRAFT / LEADERS）
 */
export function evaluateDraftLeader(
  ctx: EvaluationContext,
  leaderId: string
): number {
  const def = getLeaderById(leaderId);
  if (!def) return 0;

  const effectVal = evaluateLeaderEffectValue(ctx, def);
  const feasibility = estimateLeaderFeasibility(ctx, def.requirement);

  // 與個人獎勵板塊與已抽領袖的協同加成
  let synergy = 1.0;
  const tile = getPersonalBonusTileById(ctx.player.personalBonusTileId);
  if (
    def.effect.kind === 'perm_vatican_support_bonus_vp' &&
    ((tile.harvestGain.faith ?? 0) > 0 || (tile.productionGain.faith ?? 0) > 0)
  ) {
    synergy += 0.25;
  }
  if (
    def.effect.kind === 'once_bonus_harvest' &&
    ctx.weights.harvest > 1.05
  ) {
    synergy += 0.2;
  }
  if (
    def.effect.kind === 'once_bonus_production' &&
    ctx.weights.production > 1.05
  ) {
    synergy += 0.2;
  }

  return effectVal * (0.25 + 0.75 * feasibility) * synergy;
}

/**
 * 判斷某張手牌領袖是否應該棄置換取 1 個議會特權
 */
export function shouldDiscardLeader(
  ctx: EvaluationContext,
  def: LeaderDefinition
): boolean {
  if (!ctx.diffParams.useSmartDiscard) return false;
  const privilegeEvp = estimatePrivilegeEvp(ctx, 1, true);
  const feasibility = estimateLeaderFeasibility(ctx, def.requirement);
  const effectVal = evaluateLeaderEffectValue(ctx, def);

  // 第 6 輪最後一個或倒數第 2 個行動：沒辦法達成門檻就直接換資源／分數
  if (ctx.round === 6 && feasibility < 0.85) {
    return true;
  }

  // 門檻幾乎不可能達成
  if (feasibility <= 0.14) {
    return true;
  }

  // 剩餘輪數的期望價值低於立刻拿 1 個特權
  const expectedVal = effectVal * feasibility;
  if (ctx.roundsLeft <= 2 && expectedVal < privilegeEvp * 1.15) {
    return true;
  }
  if (ctx.roundsLeft <= 3 && feasibility < 0.28 && expectedVal < privilegeEvp) {
    return true;
  }

  return false;
}

/**
 * 為羅倫佐·德·梅迪奇（perm_copy_played_leader）挑選場上價值最高的已打出領袖
 */
export function pickBestLeaderToCopy(
  ctx: EvaluationContext
): { leaderId: string; value: number } | null {
  const { state } = ctx;
  const seen = new Set<string>();
  let best: { leaderId: string; value: number } | null = null;

  for (const p of Object.values(state.players)) {
    if (p.id === ctx.botId) continue;
    for (const inst of p.leaders) {
      if (inst.status !== 'played') continue;
      if (seen.has(inst.leaderId)) continue;
      const def = getLeaderById(inst.leaderId);
      if (!def || def.effect.kind === 'perm_copy_played_leader') continue;
      seen.add(inst.leaderId);

      const val = evaluateLeaderEffectValue(ctx, def);
      if (!best || val > best.value) {
        best = { leaderId: inst.leaderId, value: val };
      }
    }
  }

  return best;
}

export function getServantMultiplierForBot(ctx: EvaluationContext): number {
  return getServantCostMultiplier(ctx.state, ctx.botId);
}

/**
 * 依玩家目前已持有的發展卡與信仰狀態動態推斷最適合的 AI 流派性格（供斷線接管使用）
 */
export function inferArchetypeFromPlayerState(player: PlayerState): BotArchetype {
  const territoryScore =
    player.cards.territory.length * 1.4 +
    (player.resources.military >= 7 ? 1.2 : 0);
  const buildingScore = player.cards.building.length * 1.45;
  const charVentureScore =
    (player.cards.character.length + player.cards.venture.length) * 0.95;
  const faithScore =
    player.resources.faith >= 4 ? player.resources.faith * 0.65 : 0;

  const ranked: { archetype: BotArchetype; score: number }[] = [
    { archetype: 'territory', score: territoryScore },
    { archetype: 'building', score: buildingScore },
    { archetype: 'character_venture', score: charVentureScore },
    { archetype: 'faith', score: faithScore },
  ];
  ranked.sort((a, b) => b.score - a.score);

  if (ranked[0].score < 2.0) {
    return 'balanced';
  }
  return ranked[0].archetype;
}
