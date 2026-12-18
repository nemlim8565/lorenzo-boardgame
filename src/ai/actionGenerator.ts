import { getCardById } from '../engine/cards';
import { calculateActionValue, getTowerCardDiscounts } from '../engine/modifiers';
import { CARD_COLORS } from '../engine/reducers';
import type {
  ActionDraft,
  ActionTarget,
  CardColor,
  CardDefinition,
  CostDiscount,
  FloorNumber,
  ResourceBundle,
  ResourceType,
} from '../engine/types';
import {
  type BonusTowerSelection,
  validateAction,
  validateBonusTowerAction,
} from '../engine/validators';
import {
  getMarginalResourceEvp,
  solveOptimalProductionChoices,
} from './evaluator';
import type { EvaluationContext } from './types';

/**
 * 計算在彈性折扣池下最有利的折抵分配（優先折抵玩家不足或邊際價值最高的資源）
 */
function computeBestDiscountAllocations(
  ctx: EvaluationContext,
  card: CardDefinition,
  bonusDiscount?: CostDiscount
): ResourceBundle | undefined {
  const { state, botId, player } = ctx;
  if (!card.cost) return undefined;

  const { fixed, flexiblePool } = getTowerCardDiscounts(
    state,
    botId,
    card.color,
    bonusDiscount
  );
  if (flexiblePool.length === 0) return undefined;

  // 先套用固定折扣算出剩餘需付費用
  const rem: ResourceBundle = {};
  for (const [k, v] of Object.entries(card.cost)) {
    if (!v || v <= 0) continue;
    const res = k as ResourceType;
    const afterFixed = Math.max(0, v - (fixed[res] ?? 0));
    if (afterFixed > 0) rem[res] = afterFixed;
  }

  const allocations: ResourceBundle = {};
  let anyAllocated = false;

  for (const pool of flexiblePool) {
    let left = pool.amount;
    // 優先折抵缺口資源，其次折抵邊際 eVP 最高者
    const sortedOpts = [...pool.eligibleResources].sort((a, b) => {
      const deficitA = Math.max(0, (rem[a] ?? 0) - player.resources[a]);
      const deficitB = Math.max(0, (rem[b] ?? 0) - player.resources[b]);
      if (deficitA !== deficitB) return deficitB - deficitA;
      return (
        getMarginalResourceEvp(ctx, b, player.resources[b]) -
        getMarginalResourceEvp(ctx, a, player.resources[a])
      );
    });

    for (const res of sortedOpts) {
      if (left <= 0) break;
      const need = rem[res] ?? 0;
      if (need <= 0) continue;
      const take = Math.min(left, need);
      allocations[res] = (allocations[res] ?? 0) + take;
      rem[res] = need - take;
      left -= take;
      anyAllocated = true;
    }
  }

  return anyAllocated ? allocations : undefined;
}

/**
 * 計算收成／生產的關鍵僕人臨界點（Breakpoints）：
 * 僅測試剛好達 1 點，以及剛好觸發每張高啟動點卡片的僕人數量
 */
function computeScalingServantBreakpoints(
  baseFinalValueAtZero: number,
  servantRatio: number,
  cardIds: string[],
  maxServants: number
): number[] {
  const targetValues = new Set<number>();
  targetValues.add(1);

  for (const cid of cardIds) {
    const card = getCardById(cid);
    if (card?.activationValue !== undefined && card.activationValue > 1) {
      targetValues.add(card.activationValue);
    }
  }

  const breakpoints = new Set<number>();
  for (const tv of targetValues) {
    const deficit = Math.max(0, tv - baseFinalValueAtZero);
    const servants = deficit * servantRatio;
    if (servants <= maxServants) {
      breakpoints.add(servants);
    }
  }

  return Array.from(breakpoints).sort((a, b) => a - b);
}

/**
 * 枚舉所有經過僕人區間剪枝的合法主行動候選（placeWorker）
 */
export function generateMainActionCandidates(
  ctx: EvaluationContext,
  ignoreDifficultyServantCap = false
): ActionDraft[] {
  const { state, botId, player, diffParams } = ctx;
  const maxServants = ignoreDifficultyServantCap
    ? player.resources.servant
    : Math.min(player.resources.servant, diffParams.maxServants);

  const candidates: ActionDraft[] = [];

  for (const workerColor of player.availableWorkers) {
    // 1. 四座基礎高塔 1F–4F ＋（擴充）第 5 座特殊高塔 1F–4F
    const towerKeys: (import('../engine/types').TowerKey)[] = state.specialTower
      ? [...CARD_COLORS, 'special']
      : CARD_COLORS;
    for (const color of towerKeys) {
      for (const floor of [1, 2, 3, 4] as FloorNumber[]) {
        const floorObj =
          color === 'special'
            ? state.specialTower?.[floor - 1]
            : state.towers[color][floor - 1];
        if (!floorObj || !floorObj.cardId) continue;
        const card = getCardById(floorObj.cardId);
        if (!card) continue;

        const target: ActionTarget = { type: 'tower', color, floor };
        const bd0 = calculateActionValue(state, botId, {
          workerColor,
          target,
          servantsSpent: 0,
        });
        const deficit = Math.max(0, bd0.requiredValue - bd0.finalValue);
        const minServants = deficit * bd0.servantRatio;
        if (minServants > maxServants) continue;

        const hasMilAlt =
          card.militaryRequirement !== undefined &&
          card.militaryCost !== undefined;
        const hasResCost = Boolean(
          card.cost && Object.values(card.cost).some((v) => v && v > 0)
        );
        const paymentChoices: ('resource' | 'military')[] =
          hasMilAlt && hasResCost
            ? ['resource', 'military']
            : hasMilAlt
            ? ['military']
            : ['resource'];

        const bestDiscounts = computeBestDiscountAllocations(ctx, card);

        for (const ventureCostChoice of paymentChoices) {
          const draft: ActionDraft = {
            workerColor,
            target,
            servantsSpent: minServants,
            ventureCostChoice,
            discountAllocations:
              ventureCostChoice === 'resource' ? bestDiscounts : undefined,
          };
          if (validateAction(state, botId, draft).isValid) {
            candidates.push(draft);
          }
        }
      }
    }

    // 2. 收成（單格與大格）
    for (const isMulti of [false, true]) {
      const target: ActionTarget = { type: 'harvest', isMulti };
      const bd0 = calculateActionValue(state, botId, {
        workerColor,
        target,
        servantsSpent: 0,
      });
      const breakpoints = computeScalingServantBreakpoints(
        bd0.finalValue,
        bd0.servantRatio,
        player.cards.territory,
        maxServants
      );
      for (const servantsSpent of breakpoints) {
        const draft: ActionDraft = { workerColor, target, servantsSpent };
        if (validateAction(state, botId, draft).isValid) {
          candidates.push(draft);
        }
      }
    }

    // 3. 生產（單格與大格，搭配最佳生產轉換組合）
    for (const isMulti of [false, true]) {
      const target: ActionTarget = { type: 'production', isMulti };
      const bd0 = calculateActionValue(state, botId, {
        workerColor,
        target,
        servantsSpent: 0,
      });
      const breakpoints = computeScalingServantBreakpoints(
        bd0.finalValue,
        bd0.servantRatio,
        player.cards.building,
        maxServants
      );
      for (const servantsSpent of breakpoints) {
        const finalVal =
          bd0.finalValue + Math.floor(servantsSpent / bd0.servantRatio);
        const plan = solveOptimalProductionChoices(ctx, finalVal, servantsSpent);
        const draft: ActionDraft = {
          workerColor,
          target,
          servantsSpent,
          productionChoices: plan.choices,
        };
        if (validateAction(state, botId, draft).isValid) {
          candidates.push(draft);
        }
      }
    }

    // 4. 市場（0..3）
    for (const slotIndex of [0, 1, 2, 3] as const) {
      const target: ActionTarget = { type: 'market', slotIndex };
      const bd0 = calculateActionValue(state, botId, {
        workerColor,
        target,
        servantsSpent: 0,
      });
      const deficit = Math.max(0, bd0.requiredValue - bd0.finalValue);
      const minServants = deficit * bd0.servantRatio;
      if (minServants > maxServants) continue;

      const draft: ActionDraft = {
        workerColor,
        target,
        servantsSpent: minServants,
      };
      if (validateAction(state, botId, draft).isValid) {
        candidates.push(draft);
      }
    }

    // 5. 議會宮殿
    {
      const target: ActionTarget = { type: 'council' };
      const bd0 = calculateActionValue(state, botId, {
        workerColor,
        target,
        servantsSpent: 0,
      });
      const deficit = Math.max(0, bd0.requiredValue - bd0.finalValue);
      const minServants = deficit * bd0.servantRatio;
      if (minServants <= maxServants) {
        const draft: ActionDraft = {
          workerColor,
          target,
          servantsSpent: minServants,
        };
        if (validateAction(state, botId, draft).isValid) {
          candidates.push(draft);
        }
      }
    }
  }

  // 若在 Easy 僕人上限下完全沒有合法步，解除上限重試一次避免不必要棄權
  if (candidates.length === 0 && !ignoreDifficultyServantCap) {
    return generateMainActionCandidates(ctx, true);
  }

  return candidates;
}

/**
 * 枚舉 BONUS_TOWER_ACTION 的所有合法免費拿卡候選
 */
export function generateBonusTowerCandidates(
  ctx: EvaluationContext,
  payload: {
    allowedColors: CardColor[];
    baseValue: number;
    discount?: CostDiscount;
  }
): BonusTowerSelection[] {
  const { state, botId, player } = ctx;
  const maxServants = player.resources.servant;
  const colors =
    payload.allowedColors.length > 0 ? payload.allowedColors : CARD_COLORS;
  const candidates: BonusTowerSelection[] = [];

  for (const color of colors) {
    for (const floor of [1, 2, 3, 4] as FloorNumber[]) {
      const floorObj = state.towers[color][floor - 1];
      if (!floorObj || !floorObj.cardId) continue;
      const card = getCardById(floorObj.cardId);
      if (!card) continue;

      const bd0 = calculateActionValue(state, botId, {
        overrideBaseValue: payload.baseValue,
        target: { type: 'tower', color, floor },
        servantsSpent: 0,
      });
      const deficit = Math.max(0, bd0.requiredValue - bd0.finalValue);
      const minServants = deficit * bd0.servantRatio;
      if (minServants > maxServants) continue;

      const hasMilAlt =
        card.militaryRequirement !== undefined &&
        card.militaryCost !== undefined;
      const hasResCost = Boolean(
        card.cost && Object.values(card.cost).some((v) => v && v > 0)
      );
      const paymentChoices: ('resource' | 'military')[] =
        hasMilAlt && hasResCost
          ? ['resource', 'military']
          : hasMilAlt
          ? ['military']
          : ['resource'];

      const bestDiscounts = computeBestDiscountAllocations(
        ctx,
        card,
        payload.discount
      );

      for (const ventureCostChoice of paymentChoices) {
        const sel: BonusTowerSelection = {
          color,
          floor,
          servantsSpent: minServants,
          ventureCostChoice,
          discountAllocations:
            ventureCostChoice === 'resource' ? bestDiscounts : undefined,
        };
        if (validateBonusTowerAction(state, botId, payload, sel).isValid) {
          candidates.push(sel);
        }
      }
    }
  }

  return candidates;
}

/**
 * 枚舉 BONUS_HARVEST 的關鍵僕人臨界點
 */
export function generateBonusHarvestBreakpoints(
  ctx: EvaluationContext,
  baseValue: number
): number[] {
  const { state, botId, player } = ctx;
  const bd0 = calculateActionValue(state, botId, {
    overrideBaseValue: baseValue,
    target: { type: 'harvest', isMulti: false },
    servantsSpent: 0,
  });
  return computeScalingServantBreakpoints(
    bd0.finalValue,
    bd0.servantRatio,
    player.cards.territory,
    player.resources.servant
  );
}

/**
 * 枚舉 BONUS_PRODUCTION 的關鍵僕人臨界點
 */
export function generateBonusProductionBreakpoints(
  ctx: EvaluationContext,
  baseValue: number
): number[] {
  const { state, botId, player } = ctx;
  const bd0 = calculateActionValue(state, botId, {
    overrideBaseValue: baseValue,
    target: { type: 'production', isMulti: false },
    servantsSpent: 0,
  });
  return computeScalingServantBreakpoints(
    bd0.finalValue,
    bd0.servantRatio,
    player.cards.building,
    player.resources.servant
  );
}
