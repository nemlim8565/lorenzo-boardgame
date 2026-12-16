import { getCardById } from './cards';
import { RESOURCE_LABELS } from './mockCards';
import {
  applyResourceGainPenalties,
  calculateActionValue,
  getTowerCardDiscounts,
  hasAllowOccupiedSpace,
  hasIgnoreTerritoryMilitary,
  hasMarketBan,
  hasNoTowerFloorBonus,
  hasNoTowerTax,
} from './modifiers';
import type {
  ActionDraft,
  CardColor,
  CardDefinition,
  CostDiscount,
  FloorNumber,
  GameState,
  PlacedWorker,
  PlayerState,
  ResourceBundle,
  ResourceType,
  ValidationResult,
} from './types';

export const MAX_CARDS_PER_COLOR = 6;
export const TOWER_TAX_COINS = 3;
export const TERRITORY_MILITARY_REQUIREMENTS = [0, 0, 3, 7, 12, 18] as const;

function hasOwnColoredWorker(
  workers: (PlacedWorker | null)[],
  playerId: string
): boolean {
  return workers.some(
    (w) => w !== null && w.playerId === playerId && w.workerColor !== 'neutral'
  );
}

export function resolveCardCostAndDiscounts(
  state: GameState,
  player: PlayerState,
  card: CardDefinition,
  options: {
    ventureCostChoice?: 'resource' | 'military';
    discountAllocations?: ResourceBundle;
    bonusDiscount?: CostDiscount;
    bonusMilitary?: number;
  }
): {
  cardCost: ResourceBundle;
  militaryRequirementError?: string;
  discountError?: string;
  flexibleDiscountPool: {
    amount: number;
    eligibleResources: ResourceType[];
    source: string;
  }[];
} {
  const { fixed, flexiblePool } = getTowerCardDiscounts(
    state,
    player.id,
    card.color,
    options.bonusDiscount
  );

  const hasResourceCost = Boolean(
    card.cost && Object.values(card.cost).some((v) => v && v > 0)
  );
  const hasMilitaryAlt =
    card.militaryRequirement !== undefined && card.militaryCost !== undefined;

  const useMilitary =
    hasMilitaryAlt &&
    (!hasResourceCost || options.ventureCostChoice === 'military');

  if (useMilitary) {
    const req = card.militaryRequirement!;
    const milCost = card.militaryCost!;
    const cardCost: ResourceBundle = { military: milCost };
    const effectiveMilitary =
      player.resources.military + (options.bonusMilitary ?? 0);
    const militaryRequirementError =
      effectiveMilitary < req
        ? `軍事點數未達門檻（需達 ${req} 軍事點數並支付 ${milCost}，目前 ${effectiveMilitary}）`
        : undefined;
    return {
      cardCost,
      militaryRequirementError,
      flexibleDiscountPool: [],
    };
  }

  // 複製卡片原價並先套用固定折扣（折扣僅折抵卡費，不可折抵塔稅，且不低於 0）
  const remainingCost: ResourceBundle = {};
  if (card.cost) {
    for (const [k, amount] of Object.entries(card.cost)) {
      const res = k as ResourceType;
      if (!amount) continue;
      const discounted = Math.max(0, amount - (fixed[res] ?? 0));
      if (discounted > 0) {
        remainingCost[res] = discounted;
      }
    }
  }

  // 套用彈性折扣（例如石匠大師：木或石擇一折抵 1）
  let discountError: string | undefined;
  const totalPoolCapacity = flexiblePool.reduce((s, p) => s + p.amount, 0);

  if (totalPoolCapacity > 0) {
    if (options.discountAllocations) {
      let allocatedTotal = 0;
      const eligibleUnion = new Set<ResourceType>(
        flexiblePool.flatMap((p) => p.eligibleResources)
      );
      for (const [k, v] of Object.entries(options.discountAllocations)) {
        const res = k as ResourceType;
        if (!v || v <= 0) continue;
        if (!eligibleUnion.has(res)) {
          discountError = `折扣不可套用於 ${RESOURCE_LABELS[res]}`;
          break;
        }
        allocatedTotal += v;
        const currentNeed = remainingCost[res] ?? 0;
        remainingCost[res] = Math.max(0, currentNeed - v);
      }
      if (!discountError && allocatedTotal > totalPoolCapacity) {
        discountError = `折扣分配總量不可超過可用折扣上限（${totalPoolCapacity}）`;
      }
    } else {
      // 未手動指定分配時，自動依序貪婪折抵卡片實際需要的資源
      for (const pool of flexiblePool) {
        let left = pool.amount;
        for (const res of pool.eligibleResources) {
          if (left <= 0) break;
          const need = remainingCost[res] ?? 0;
          if (need > 0) {
            const take = Math.min(left, need);
            remainingCost[res] = need - take;
            left -= take;
          }
        }
      }
    }
  }

  // 移除 0 值欄位
  const finalCardCost: ResourceBundle = {};
  for (const [k, v] of Object.entries(remainingCost)) {
    if (v && v > 0) {
      finalCardCost[k as ResourceType] = v;
    }
  }

  return {
    cardCost: finalCardCost,
    discountError,
    flexibleDiscountPool: flexiblePool,
  };
}

export function validateAction(
  state: GameState,
  playerId: string,
  draft: ActionDraft
): ValidationResult {
  const reasons: string[] = [];
  const totalCost: ResourceBundle = {};
  let towerTax = 0;
  let flexibleDiscountPool: ValidationResult['flexibleDiscountPool'] = [];

  const actionValueBreakdown = calculateActionValue(state, playerId, {
    workerColor: draft.workerColor,
    target: draft.target,
    servantsSpent: draft.servantsSpent,
  });

  if (state.phase !== 'ACTION') {
    reasons.push('目前並非行動階段，無法放置家族成員');
  }

  if (state.turnMainActionDone) {
    reasons.push('本回合已完成落子，請執行領袖行動或點擊結束回合');
  }

  if (state.pendingActions.length > 0) {
    reasons.push('尚有未完成的特權或連鎖選擇，請先完成處理');
  }

  const currentPlayerId = state.turnOrder[state.currentPlayerIndex];
  if (currentPlayerId !== playerId) {
    reasons.push('目前尚未輪到你的回合');
  }

  const player = state.players[playerId];
  if (!player) {
    reasons.push('找不到指定玩家資料');
    return {
      isValid: false,
      reasons,
      actionValueBreakdown,
      towerTax,
      totalCost,
      flexibleDiscountPool,
    };
  }

  if (!player.availableWorkers.includes(draft.workerColor)) {
    reasons.push('此家族成員本輪已使用或不可用');
  }

  if (!Number.isInteger(draft.servantsSpent) || draft.servantsSpent < 0) {
    reasons.push('花費的僕人數量必須為大於或等於 0 的整數');
  } else if (draft.servantsSpent > player.resources.servant) {
    reasons.push(
      `僕人不足（欲花費 ${draft.servantsSpent}，目前僅有 ${player.resources.servant}）`
    );
  }

  if (actionValueBreakdown.finalValue < actionValueBreakdown.requiredValue) {
    reasons.push(
      `行動點數不足（目前 ${actionValueBreakdown.finalValue}，需求 ${actionValueBreakdown.requiredValue}）`
    );
  }

  const playerCount = state.turnOrder.length;
  const { target } = draft;

  switch (target.type) {
    case 'tower': {
      const towerFloors = state.towers[target.color];
      const floorObj = towerFloors?.[target.floor - 1];
      if (!floorObj) {
        reasons.push('無效的高塔樓層');
        break;
      }

      if (floorObj.worker !== null && !hasAllowOccupiedSpace(state, playerId)) {
        reasons.push(`此高塔第 ${target.floor} 樓已被其他家族成員佔據`);
      }

      if (floorObj.cardId === null) {
        reasons.push(`此高塔第 ${target.floor} 樓目前沒有發展卡可拿取`);
      }

      const towerWorkers = towerFloors.flatMap((f) => [
        f.worker,
        ...(f.extraWorkers ?? []),
      ]);
      if (
        draft.workerColor !== 'neutral' &&
        hasOwnColoredWorker(towerWorkers, playerId)
      ) {
        reasons.push(
          '同座高塔內不可放置兩枚自己的有色家族成員（無色中立成員不受限）'
        );
      }

      if (towerWorkers.some((w) => w !== null) && !hasNoTowerTax(state, playerId)) {
        towerTax = TOWER_TAX_COINS;
        totalCost.coin = (totalCost.coin ?? 0) + towerTax;
      }

      // 官方規則（Page 7）：3/4 樓格獎不可用於支付 3 金塔稅，但可先領取並用於支付卡費或軍事門檻
      const effectiveFloorBonus: ResourceBundle =
        floorObj.floorBonus && !hasNoTowerFloorBonus(state, playerId)
          ? applyResourceGainPenalties(state, playerId, floorObj.floorBonus)
          : {};

      if (towerTax > 0 && player.resources.coin < towerTax) {
        reasons.push(
          `金錢不足以支付 ${towerTax} 元塔稅（不可使用高塔格獎支付，目前 ${player.resources.coin}）`
        );
      }

      const ownedCount = player.cards[target.color].length;
      if (ownedCount >= MAX_CARDS_PER_COLOR) {
        reasons.push(`該顏色發展卡槽位已滿（上限 ${MAX_CARDS_PER_COLOR} 張）`);
      }

      if (
        target.color === 'territory' &&
        ownedCount < MAX_CARDS_PER_COLOR &&
        !hasIgnoreTerritoryMilitary(state, playerId)
      ) {
        const requiredMilitary = TERRITORY_MILITARY_REQUIREMENTS[ownedCount];
        const militaryWithFloorBonus =
          player.resources.military + (effectiveFloorBonus.military ?? 0);
        if (militaryWithFloorBonus < requiredMilitary) {
          reasons.push(
            `軍事點數不足，拿取第 ${ownedCount + 1} 張領地卡需達 ${requiredMilitary} 軍事點數（目前 ${militaryWithFloorBonus}）`
          );
        }
      }

      if (floorObj.cardId !== null) {
        const card = getCardById(floorObj.cardId);
        if (!card) {
          reasons.push(`找不到發展卡定義（${floorObj.cardId}）`);
        } else {
          const costInfo = resolveCardCostAndDiscounts(state, player, card, {
            ventureCostChoice: draft.ventureCostChoice,
            discountAllocations: draft.discountAllocations,
            bonusMilitary: effectiveFloorBonus.military ?? 0,
          });
          flexibleDiscountPool = costInfo.flexibleDiscountPool;
          if (costInfo.militaryRequirementError) {
            reasons.push(costInfo.militaryRequirementError);
          }
          if (costInfo.discountError) {
            reasons.push(costInfo.discountError);
          }
          for (const [resKey, amount] of Object.entries(costInfo.cardCost)) {
            const res = resKey as ResourceType;
            if (!amount) continue;
            totalCost[res] = (totalCost[res] ?? 0) + amount;
          }
        }
      }

      for (const [resKey, amount] of Object.entries(totalCost)) {
        const res = resKey as ResourceType;
        if (!amount) continue;
        const requiredTotal =
          res === 'servant' ? amount + Math.max(0, draft.servantsSpent) : amount;
        const availableWithFloorBonus =
          player.resources[res] + (effectiveFloorBonus[res] ?? 0);
        if (availableWithFloorBonus < requiredTotal) {
          // 若金錢已因塔稅不足而報錯，且總差額相同則不重複顯示兩次金錢不足
          if (res === 'coin' && towerTax > 0 && player.resources.coin < towerTax) {
            continue;
          }
          const label = RESOURCE_LABELS[res];
          const taxNote =
            res === 'coin' && towerTax > 0 ? `（含 ${towerTax} 元塔稅）` : '';
          reasons.push(
            `${label}不足${taxNote}（需要 ${requiredTotal}，目前 ${availableWithFloorBonus}）`
          );
        }
      }
      break;
    }

    case 'harvest': {
      if (!target.isMulti) {
        if (
          state.boardSpaces.harvestSingle !== null &&
          !hasAllowOccupiedSpace(state, playerId)
        ) {
          reasons.push('收成左側單人行動格已被佔據');
        }
      } else if (playerCount <= 2) {
        reasons.push('2 人局不開放收成右側大行動格');
      }

      const harvestWorkers = [
        state.boardSpaces.harvestSingle,
        ...(state.boardSpaces.harvestSingleExtra ?? []),
        ...state.boardSpaces.harvestMulti,
      ];
      if (
        draft.workerColor !== 'neutral' &&
        hasOwnColoredWorker(harvestWorkers, playerId)
      ) {
        reasons.push(
          '收成區不可放置兩枚自己的有色家族成員（無色中立成員不受限）'
        );
      }
      break;
    }

    case 'production': {
      if (!target.isMulti) {
        if (
          state.boardSpaces.productionSingle !== null &&
          !hasAllowOccupiedSpace(state, playerId)
        ) {
          reasons.push('生產左側單人行動格已被佔據');
        }
      } else if (playerCount <= 2) {
        reasons.push('2 人局不開放生產右側大行動格');
      }

      const productionWorkers = [
        state.boardSpaces.productionSingle,
        ...(state.boardSpaces.productionSingleExtra ?? []),
        ...state.boardSpaces.productionMulti,
      ];
      if (
        draft.workerColor !== 'neutral' &&
        hasOwnColoredWorker(productionWorkers, playerId)
      ) {
        reasons.push(
          '生產區不可放置兩枚自己的有色家族成員（無色中立成員不受限）'
        );
      }
      break;
    }

    case 'market': {
      if (hasMarketBan(state, playerId)) {
        reasons.push('受教會懲罰「逐出市集」影響，無法派遣成員進入市場區');
      }
      if (target.slotIndex < 0 || target.slotIndex > 3) {
        reasons.push('無效的市場行動格');
        break;
      }
      if (playerCount < 4 && target.slotIndex >= 2) {
        reasons.push('2～3 人局僅開放前 2 格市場');
      }
      if (
        state.boardSpaces.market[target.slotIndex] !== null &&
        !hasAllowOccupiedSpace(state, playerId)
      ) {
        reasons.push(`市集第 ${target.slotIndex + 1} 格已被佔據`);
      }
      break;
    }

    case 'council': {
      break;
    }
  }

  return {
    isValid: reasons.length === 0,
    reasons,
    actionValueBreakdown,
    towerTax,
    totalCost,
    flexibleDiscountPool,
  };
}

export interface BonusTowerSelection {
  color: CardColor;
  floor: FloorNumber;
  servantsSpent: number;
  ventureCostChoice?: 'resource' | 'military';
  discountAllocations?: ResourceBundle;
}

export function validateBonusTowerAction(
  state: GameState,
  playerId: string,
  payload: {
    allowedColors: CardColor[];
    baseValue: number;
    discount?: CostDiscount;
  },
  selection: BonusTowerSelection
): ValidationResult {
  const reasons: string[] = [];
  const totalCost: ResourceBundle = {};
  let towerTax = 0;
  let flexibleDiscountPool: ValidationResult['flexibleDiscountPool'] = [];

  const target = {
    type: 'tower' as const,
    color: selection.color,
    floor: selection.floor,
  };
  const actionValueBreakdown = calculateActionValue(state, playerId, {
    overrideBaseValue: payload.baseValue,
    target,
    servantsSpent: selection.servantsSpent,
  });

  const player = state.players[playerId];
  if (!player) {
    reasons.push('找不到指定玩家資料');
    return {
      isValid: false,
      reasons,
      actionValueBreakdown,
      towerTax,
      totalCost,
      flexibleDiscountPool,
    };
  }

  if (
    payload.allowedColors.length > 0 &&
    !payload.allowedColors.includes(selection.color)
  ) {
    reasons.push('此免費高塔行動不可拿取該顏色高塔的卡片');
  }

  if (!Number.isInteger(selection.servantsSpent) || selection.servantsSpent < 0) {
    reasons.push('花費的僕人數量必須為大於或等於 0 的整數');
  } else if (selection.servantsSpent > player.resources.servant) {
    reasons.push(
      `僕人不足（欲花費 ${selection.servantsSpent}，目前僅有 ${player.resources.servant}）`
    );
  }

  if (actionValueBreakdown.finalValue < actionValueBreakdown.requiredValue) {
    reasons.push(
      `免費行動點數不足（目前 ${actionValueBreakdown.finalValue}，需求 ${actionValueBreakdown.requiredValue}）`
    );
  }

  const towerFloors = state.towers[selection.color];
  const floorObj = towerFloors?.[selection.floor - 1];
  if (!floorObj || floorObj.cardId === null) {
    reasons.push('此樓層目前沒有發展卡可拿取');
  } else {
    // 免費拿卡不放置工人（不受樓層佔格與同塔有色限制），但若該塔已有任一工人仍需支付 3 元塔稅（布魯內萊斯基可免）
    if (
      towerFloors.some((f) => f.worker !== null) &&
      !hasNoTowerTax(state, playerId)
    ) {
      towerTax = TOWER_TAX_COINS;
      totalCost.coin = (totalCost.coin ?? 0) + towerTax;
    }

    // 官方規則（Page 7）：3/4 樓格獎不可用於支付 3 金塔稅，但可先領取並用於支付卡費或軍事門檻
    const effectiveFloorBonus: ResourceBundle =
      floorObj.floorBonus && !hasNoTowerFloorBonus(state, playerId)
        ? applyResourceGainPenalties(state, playerId, floorObj.floorBonus)
        : {};

    if (towerTax > 0 && player.resources.coin < towerTax) {
      reasons.push(
        `金錢不足以支付 ${towerTax} 元塔稅（不可使用高塔格獎支付，目前 ${player.resources.coin}）`
      );
    }

    const ownedCount = player.cards[selection.color].length;
    if (ownedCount >= MAX_CARDS_PER_COLOR) {
      reasons.push(`該顏色發展卡槽位已滿（上限 ${MAX_CARDS_PER_COLOR} 張）`);
    }

    if (
      selection.color === 'territory' &&
      ownedCount < MAX_CARDS_PER_COLOR &&
      !hasIgnoreTerritoryMilitary(state, playerId)
    ) {
      const requiredMilitary = TERRITORY_MILITARY_REQUIREMENTS[ownedCount];
      const militaryWithFloorBonus =
        player.resources.military + (effectiveFloorBonus.military ?? 0);
      if (militaryWithFloorBonus < requiredMilitary) {
        reasons.push(
          `軍事點數不足，拿取第 ${ownedCount + 1} 張領地卡需達 ${requiredMilitary} 軍事點數（目前 ${militaryWithFloorBonus}）`
        );
      }
    }

    const card = getCardById(floorObj.cardId);
    if (!card) {
      reasons.push(`找不到發展卡定義（${floorObj.cardId}）`);
    } else {
      const costInfo = resolveCardCostAndDiscounts(state, player, card, {
        ventureCostChoice: selection.ventureCostChoice,
        discountAllocations: selection.discountAllocations,
        bonusDiscount: payload.discount,
        bonusMilitary: effectiveFloorBonus.military ?? 0,
      });
      flexibleDiscountPool = costInfo.flexibleDiscountPool;
      if (costInfo.militaryRequirementError) {
        reasons.push(costInfo.militaryRequirementError);
      }
      if (costInfo.discountError) {
        reasons.push(costInfo.discountError);
      }
      for (const [resKey, amount] of Object.entries(costInfo.cardCost)) {
        const res = resKey as ResourceType;
        if (!amount) continue;
        totalCost[res] = (totalCost[res] ?? 0) + amount;
      }
    }

    for (const [resKey, amount] of Object.entries(totalCost)) {
      const res = resKey as ResourceType;
      if (!amount) continue;
      const requiredTotal =
        res === 'servant'
          ? amount + Math.max(0, selection.servantsSpent)
          : amount;
      const availableWithFloorBonus =
        player.resources[res] + (effectiveFloorBonus[res] ?? 0);
      if (availableWithFloorBonus < requiredTotal) {
        if (res === 'coin' && towerTax > 0 && player.resources.coin < towerTax) {
          continue;
        }
        const label = RESOURCE_LABELS[res];
        const taxNote =
          res === 'coin' && towerTax > 0 ? `（含 ${towerTax} 元塔稅）` : '';
        reasons.push(
          `${label}不足${taxNote}（需要 ${requiredTotal}，目前 ${availableWithFloorBonus}）`
        );
      }
    }
  }

  return {
    isValid: reasons.length === 0,
    reasons,
    actionValueBreakdown,
    towerTax,
    totalCost,
    flexibleDiscountPool,
  };
}

/**
 * 檢查玩家目前可用家族成員（含投入全部僕人）是否至少有 1 枚能合法進入「議會宮殿」。
 * 議會宮殿無容量與同家族限制亦無費用，僅需行動點數 >= 1；
 * 若連議會宮殿都無法進入，規則允許玩家主動棄置 1 枚成員跳過本回合。
 */
export function canEnterCouncilPalace(
  state: GameState,
  playerId: string
): boolean {
  const player = state.players[playerId];
  if (
    !player ||
    state.phase !== 'ACTION' ||
    state.pendingActions.length > 0 ||
    state.turnOrder[state.currentPlayerIndex] !== playerId
  ) {
    return false;
  }

  const maxServants = player.resources.servant;
  for (const workerColor of player.availableWorkers) {
    if (
      validateAction(state, playerId, {
        workerColor,
        target: { type: 'council' },
        servantsSpent: maxServants,
      }).isValid
    ) {
      return true;
    }
  }
  return false;
}

export function hasAnyLegalMove(state: GameState, playerId: string): boolean {
  const player = state.players[playerId];
  if (
    !player ||
    state.phase !== 'ACTION' ||
    state.pendingActions.length > 0 ||
    state.turnOrder[state.currentPlayerIndex] !== playerId
  ) {
    return false;
  }

  const maxServants = player.resources.servant;
  for (const workerColor of player.availableWorkers) {
    if (
      validateAction(state, playerId, {
        workerColor,
        target: { type: 'council' },
        servantsSpent: maxServants,
      }).isValid
    ) {
      return true;
    }

    for (const color of ['territory', 'character', 'building', 'venture'] as const) {
      for (const floor of [1, 2, 3, 4] as const) {
        if (
          validateAction(state, playerId, {
            workerColor,
            target: { type: 'tower', color, floor },
            servantsSpent: maxServants,
            ventureCostChoice: 'resource',
          }).isValid ||
          validateAction(state, playerId, {
            workerColor,
            target: { type: 'tower', color, floor },
            servantsSpent: maxServants,
            ventureCostChoice: 'military',
          }).isValid
        ) {
          return true;
        }
      }
    }

    for (const isMulti of [false, true]) {
      if (
        validateAction(state, playerId, {
          workerColor,
          target: { type: 'harvest', isMulti },
          servantsSpent: maxServants,
        }).isValid ||
        validateAction(state, playerId, {
          workerColor,
          target: { type: 'production', isMulti },
          servantsSpent: maxServants,
        }).isValid
      ) {
        return true;
      }
    }

    for (const slotIndex of [0, 1, 2, 3] as const) {
      if (
        validateAction(state, playerId, {
          workerColor,
          target: { type: 'market', slotIndex },
          servantsSpent: maxServants,
        }).isValid
      ) {
        return true;
      }
    }
  }

  return false;
}
