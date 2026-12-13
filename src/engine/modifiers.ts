import { getCardById } from './cards';
import { getExcommunicationById } from './excommunications';
import {
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
} from './leaders';
import type {
  ActionTarget,
  ActionValueBreakdown,
  CardColor,
  CostDiscount,
  DieColor,
  ExcommunicationTile,
  GameState,
  LeaderDefinition,
  LeaderInstance,
  ResourceBundle,
  ResourceType,
} from './types';

export interface ActionValueContext {
  workerColor?: DieColor;
  overrideBaseValue?: number; // 供連鎖免費行動（BONUS_TOWER_ACTION / BONUS_HARVEST / BONUS_PRODUCTION）使用
  target: ActionTarget;
  servantsSpent: number;
}

export function getPlayerExcommunicationTiles(
  state: GameState,
  playerId: string
): ExcommunicationTile[] {
  const player = state.players[playerId];
  if (!player) return [];
  const tiles: ExcommunicationTile[] = [];
  for (const period of player.excommunicatedPeriods) {
    const tileId = state.excommunicationTiles[period - 1];
    const tile = tileId ? getExcommunicationById(tileId) : undefined;
    if (tile) tiles.push(tile);
  }
  return tiles;
}

export function getServantCostMultiplier(
  state: GameState,
  playerId: string
): number {
  const tiles = getPlayerExcommunicationTiles(state, playerId);
  let multiplier = 1;
  for (const tile of tiles) {
    if (tile.effect.kind === 'servant_cost_multiplier') {
      multiplier = Math.max(multiplier, tile.effect.multiplier);
    }
  }
  return multiplier;
}

export function hasMarketBan(state: GameState, playerId: string): boolean {
  return getPlayerExcommunicationTiles(state, playerId).some(
    (tile) => tile.effect.kind === 'forbid_market'
  );
}

export function hasSkipFirstTurnPenalty(
  state: GameState,
  playerId: string
): boolean {
  return getPlayerExcommunicationTiles(state, playerId).some(
    (tile) => tile.effect.kind === 'skip_first_turn'
  );
}

export function getPlayedLeaderEntries(
  state: GameState,
  playerId: string
): { instance: LeaderInstance; definition: LeaderDefinition }[] {
  const player = state.players[playerId];
  if (!player) return [];
  const entries: { instance: LeaderInstance; definition: LeaderDefinition }[] =
    [];
  for (const inst of player.leaders) {
    if (inst.status !== 'played') continue;
    const def = getEffectiveLeaderDefinition(inst);
    if (def) {
      entries.push({ instance: inst, definition: def });
    }
  }
  return entries;
}

export function hasNoTowerTax(state: GameState, playerId: string): boolean {
  return getPlayedLeaderEntries(state, playerId).some(
    ({ definition }) => definition.effect.kind === 'perm_no_tower_tax'
  );
}

export function hasIgnoreTerritoryMilitary(
  state: GameState,
  playerId: string
): boolean {
  return getPlayedLeaderEntries(state, playerId).some(
    ({ definition }) =>
      definition.effect.kind === 'perm_ignore_territory_military'
  );
}

export function hasAllowOccupiedSpace(
  state: GameState,
  playerId: string
): boolean {
  return getPlayedLeaderEntries(state, playerId).some(
    ({ definition }) => definition.effect.kind === 'perm_allow_occupied_space'
  );
}

export function hasDoubleCardImmediateResources(
  state: GameState,
  playerId: string
): boolean {
  return getPlayedLeaderEntries(state, playerId).some(
    ({ definition }) =>
      definition.effect.kind === 'perm_double_card_immediate_resources'
  );
}

export function getVaticanSupportBonusVp(
  state: GameState,
  playerId: string
): number {
  let bonus = 0;
  for (const { definition } of getPlayedLeaderEntries(state, playerId)) {
    if (definition.effect.kind === 'perm_vatican_support_bonus_vp') {
      bonus += definition.effect.vp;
    }
  }
  return bonus;
}

export function getEffectiveBaseDieValue(
  state: GameState,
  playerId: string,
  workerColor?: DieColor
): number {
  if (!workerColor || workerColor === 'neutral') return 0;
  const played = getPlayedLeaderEntries(state, playerId);
  // 費德里科·達·蒙特費爾特羅本輪指定有色成員點數為 6
  if (played.some(({ instance }) => instance.boostedDieColor === workerColor)) {
    return 6;
  }
  // 路德維科·伊爾·莫羅：所有有色成員基礎點數固定為 5
  for (const { definition } of played) {
    if (definition.effect.kind === 'perm_colored_dice_fixed') {
      return definition.effect.value;
    }
  }
  return state.dice[workerColor];
}

export function hasPlayableOrActivatableLeader(
  state: GameState,
  playerId: string
): boolean {
  const player = state.players[playerId];
  if (!player || player.leaders.length === 0) return false;
  for (const inst of player.leaders) {
    if (inst.status === 'in_hand') {
      const def = getLeaderById(inst.leaderId);
      if (def && checkLeaderRequirement(player, def.requirement)) {
        if (def.effect.kind === 'perm_copy_played_leader') {
          // 羅倫佐僅能複製「其他玩家」已打出的領袖卡
          const anyOtherPlayed = Object.values(state.players).some(
            (p) =>
              p.id !== playerId &&
              p.leaders.some(
                (l) =>
                  l.status === 'played' &&
                  l.leaderId !== 'ldr_lorenzo_de_medici'
              )
          );
          if (anyOtherPlayed) return true;
        } else {
          return true;
        }
      }
    } else if (inst.status === 'played' && !inst.usedThisRound) {
      const eff = getEffectiveLeaderDefinition(inst);
      if (eff && eff.timing === 'once_per_round') {
        // 費德里科需手中尚有未派出的有色家族成員才可啟動
        if (eff.effect.kind === 'once_set_colored_die_to_six') {
          if (player.availableWorkers.some((w) => w !== 'neutral')) {
            return true;
          }
          continue;
        }
        return true;
      }
    }
  }
  return false;
}

export function hasNoTowerFloorBonus(
  state: GameState,
  playerId: string
): boolean {
  const player = state.players[playerId];
  if (!player) return false;
  const allIds = [
    ...player.cards.territory,
    ...player.cards.character,
    ...player.cards.building,
    ...player.cards.venture,
  ];
  return allIds.some((id) =>
    getCardById(id)?.permanentEffects.some(
      (e) => e.kind === 'no_tower_floor_bonus'
    )
  );
}

export function applyResourceGainPenalties(
  state: GameState,
  playerId: string,
  bundle: ResourceBundle
): ResourceBundle {
  const tiles = getPlayerExcommunicationTiles(state, playerId);
  const penalties: Partial<Record<ResourceType, number>> = {};

  for (const tile of tiles) {
    if (tile.effect.kind === 'resource_gain_penalty') {
      for (const res of tile.effect.resources) {
        penalties[res] = (penalties[res] ?? 0) + tile.effect.delta; // delta 為負值
      }
    }
  }

  const adjusted: ResourceBundle = {};
  for (const [key, amount] of Object.entries(bundle)) {
    const res = key as ResourceType;
    if (!amount || amount <= 0) continue;
    const pen = penalties[res] ?? 0;
    const finalAmount = Math.max(0, amount + pen);
    if (finalAmount > 0) {
      adjusted[res] = finalAmount;
    }
  }
  return adjusted;
}

export function getTowerCardDiscounts(
  state: GameState,
  playerId: string,
  color: CardColor,
  bonusDiscount?: CostDiscount
): {
  fixed: ResourceBundle;
  flexiblePool: {
    amount: number;
    eligibleResources: ResourceType[];
    source: string;
  }[];
} {
  const fixed: ResourceBundle = {};
  const flexiblePool: {
    amount: number;
    eligibleResources: ResourceType[];
    source: string;
  }[] = [];

  const applyDiscount = (discount: CostDiscount, source: string) => {
    if (discount.fixed) {
      for (const [k, v] of Object.entries(discount.fixed)) {
        const res = k as ResourceType;
        if (v && v > 0) {
          fixed[res] = (fixed[res] ?? 0) + v;
        }
      }
    }
    if (discount.choice && discount.choice.amount > 0) {
      flexiblePool.push({
        amount: discount.choice.amount,
        eligibleResources: discount.choice.options,
        source,
      });
    }
  };

  const player = state.players[playerId];
  if (player) {
    const allCardIds = [
      ...player.cards.territory,
      ...player.cards.character,
      ...player.cards.building,
      ...player.cards.venture,
    ];
    for (const cardId of allCardIds) {
      const card = getCardById(cardId);
      if (!card) continue;
      for (const effect of card.permanentEffects) {
        if (
          effect.kind === 'permanent_action_modifier' &&
          effect.scope === color &&
          effect.discount
        ) {
          applyDiscount(effect.discount, card.name);
        }
      }
    }

    // 領袖卡永久折扣（皮科·德拉·米蘭多拉：所有發展卡金錢費用折抵 3 金，不折抵塔稅）
    for (const { definition } of getPlayedLeaderEntries(state, playerId)) {
      if (definition.effect.kind === 'perm_card_coin_discount') {
        applyDiscount(
          { fixed: { coin: definition.effect.amount } },
          definition.name
        );
      }
    }
  }

  if (bonusDiscount) {
    applyDiscount(bonusDiscount, '連鎖獎勵折扣');
  }

  return { fixed, flexiblePool };
}

export function getRequiredValueForTarget(
  state: GameState,
  target: ActionTarget
): number {
  if (target.type === 'tower') {
    const floorObj = state.towers[target.color]?.[target.floor - 1];
    return floorObj ? floorObj.requiredValue : 1;
  }
  return 1;
}

export function calculateActionValue(
  state: GameState,
  playerId: string,
  actionContext: ActionValueContext
): ActionValueBreakdown {
  const { workerColor, overrideBaseValue, target, servantsSpent } =
    actionContext;
  const isBonusAction = overrideBaseValue !== undefined;

  const baseDie = isBonusAction
    ? overrideBaseValue
    : getEffectiveBaseDieValue(state, playerId, workerColor);

  const servantRatio = getServantCostMultiplier(state, playerId);
  const effectiveServantBonus = Math.floor(
    Math.max(0, Math.floor(servantsSpent)) / servantRatio
  );

  const modifiers: { source: string; delta: number }[] = [];

  // 0. 領袖卡永久點數修正（中立 +3 / 有色 +2）
  if (!isBonusAction && workerColor) {
    for (const { definition } of getPlayedLeaderEntries(state, playerId)) {
      if (
        definition.effect.kind === 'perm_neutral_worker_bonus' &&
        workerColor === 'neutral'
      ) {
        modifiers.push({
          source: `領袖：${definition.name}`,
          delta: definition.effect.delta,
        });
      } else if (
        definition.effect.kind === 'perm_colored_dice_bonus' &&
        workerColor !== 'neutral'
      ) {
        modifiers.push({
          source: `領袖：${definition.name}`,
          delta: definition.effect.delta,
        });
      }
    }
  }

  // 1. 大行動格懲罰（-3）
  if (!isBonusAction && target.type === 'harvest' && target.isMulti) {
    modifiers.push({ source: '收成大行動格懲罰', delta: -3 });
  }
  if (!isBonusAction && target.type === 'production' && target.isMulti) {
    modifiers.push({ source: '生產大行動格懲罰', delta: -3 });
  }

  // 2. 已擁有角色卡／發展卡之永久修正
  const player = state.players[playerId];
  if (player) {
    const allCardIds = [
      ...player.cards.territory,
      ...player.cards.character,
      ...player.cards.building,
      ...player.cards.venture,
    ];
    for (const cardId of allCardIds) {
      const card = getCardById(cardId);
      if (!card) continue;
      for (const effect of card.permanentEffects) {
        if (effect.kind !== 'permanent_action_modifier') continue;
        const matches =
          (target.type === 'tower' && effect.scope === target.color) ||
          (target.type === 'harvest' && effect.scope === 'harvest') ||
          (target.type === 'production' && effect.scope === 'production');
        if (matches) {
          modifiers.push({ source: card.name, delta: effect.delta });
        }
      }
    }
  }

  // 3. 教會懲罰板塊修正（有色骰 -1、收成/生產 -3、特定高塔 -4）
  const excommTiles = getPlayerExcommunicationTiles(state, playerId);
  for (const tile of excommTiles) {
    if (
      tile.effect.kind === 'colored_dice_penalty' &&
      !isBonusAction &&
      workerColor &&
      workerColor !== 'neutral'
    ) {
      modifiers.push({ source: `懲罰：${tile.name}`, delta: tile.effect.delta });
    } else if (tile.effect.kind === 'action_value_penalty') {
      const matches =
        (target.type === 'tower' && tile.effect.scope === target.color) ||
        (target.type === 'harvest' && tile.effect.scope === 'harvest') ||
        (target.type === 'production' && tile.effect.scope === 'production');
      if (matches) {
        modifiers.push({
          source: `懲罰：${tile.name}`,
          delta: tile.effect.delta,
        });
      }
    }
  }

  const modifierTotal = modifiers.reduce((sum, item) => sum + item.delta, 0);
  const finalValue = baseDie + effectiveServantBonus + modifierTotal;
  const requiredValue = getRequiredValueForTarget(state, target);

  return {
    baseDie,
    servants: effectiveServantBonus,
    servantRatio,
    modifiers,
    finalValue,
    requiredValue,
  };
}
