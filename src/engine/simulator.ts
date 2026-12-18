import { getCardById } from './cards';
import { calculateActionValue, getPlayedLeaderEntries, hasServantValueDouble } from './modifiers';
import { CARD_COLORS, placeWorker } from './reducers';
import type {
  ActionDraft,
  ActionTarget,
  BoardHighlightMap,
  DieColor,
  FloorNumber,
  GameState,
  PendingActionType,
  ResourceBundle,
  ResourceType,
  SimulationResult,
  SpaceHighlight,
} from './types';
import { validateAction } from './validators';

const ALL_RESOURCES: ResourceType[] = [
  'wood',
  'stone',
  'servant',
  'coin',
  'vp',
  'military',
  'faith',
];

const PENDING_TYPE_LABEL: Record<PendingActionType, string> = {
  COUNCIL_PRIVILEGE: '議會特權選擇',
  BONUS_TOWER_ACTION: '免費高塔拿卡行動',
  BONUS_HARVEST: '免費收成行動',
  BONUS_PRODUCTION: '免費生產行動',
  PRODUCTION_CHOICE: '建築生產轉換確認',
  VATICAN_DECISION: '教會報告決定',
  FREE_PLAY_LEADER: '免費打出領袖卡',
  REDEEM_SPECIAL_TOKEN_CHOICE: '特殊代幣獎勵選擇',
  MONTEFELTRO_PRIVILEGE_CHOICE: '蒙特費爾特羅木石或議會特權',
  GONZAGA_ROUND_END_TAKE: '貢扎加輪末免費拿卡',
  PAY_SPECIAL_TOKENS_SELECT: '選擇支付之特殊代幣',
  SLOT_SPECIAL_TOKEN: '置放特殊代幣於卡面',
  TAKE_DISCARDED_BASE_CARD: '免費拿取基礎棄牌',
  ACTIVATE_EXTRA_CARD_FREE: '額外免費啟動卡片',
  TORQUEMADA_DISCARD_CHAR: '棄置角色卡換信仰',
  BRAMANTE_MODE_CHOICE: '選擇執行生產或收成',
  BEATRICE_EXCHANGE_CHOICE: '棄置特殊代幣換金錢或分數',
  SLOTTED_TOKEN_CHOICE: '鑲嵌特殊代幣二選一',
  OPPONENT_INTERACTION_WAIT: '等待對手回應互動效果',
  BORROW_OPPONENT_ACTION: '借用對手建築／領地行動',
  DISCARD_OWN_CARD_FOR_VP: '棄置己方卡片換取勝利點數',
  EMPTY_MARKET_OR_PRIVILEGE: '領取空市集格獎勵或議會特權',
  COPY_OWN_TERRITORY_HARVEST: '複製另 1 張己方領地收成',
  KS9_FREE_CHARACTER_FROM_BOARD: '免費從圖板拿取 1 張角色卡',
  COPY_OPPONENT_CHAR_IMMEDIATE: '複製對手角色卡立即效果',
  COPY_OWN_VENTURE_IMMEDIATE: '複製己方投資卡立即效果',
  VISCONTI_ACTIVATE_TOKEN: '啟動維斯孔蒂家族代幣',
  RAFFAELLO_EXCHANGE_CHOICE: '拉斐爾金錢與勝利點數兌換',
};

function computeMinServantsNeeded(
  state: GameState,
  playerId: string,
  draft: ActionDraft
): number | null {
  const player = state.players[playerId];
  if (!player) return null;

  const baseBreakdown = calculateActionValue(state, playerId, {
    workerColor: draft.workerColor,
    target: draft.target,
    servantsSpent: 0,
  });

  const deficit = Math.max(
    0,
    baseBreakdown.requiredValue - baseBreakdown.finalValue
  );
  const perStep = hasServantValueDouble(state, playerId) ? 2 : 1;
  const stepsNeeded = Math.ceil(deficit / perStep);
  const needed = stepsNeeded * baseBreakdown.servantRatio;
  if (needed > player.resources.servant) return null;

  const check = validateAction(state, playerId, {
    ...draft,
    servantsSpent: needed,
  });
  return check.isValid ? needed : null;
}

export function simulateAction(
  state: GameState,
  playerId: string,
  draft: ActionDraft
): SimulationResult {
  const validation = validateAction(state, playerId, draft);
  const minServantsNeeded = computeMinServantsNeeded(state, playerId, draft);

  const triggeredCardIds: string[] = [];
  const willTriggerPendingActions: string[] = [];
  const resourceDelta: ResourceBundle = {};

  const player = state.players[playerId];
  if (player) {
    // 預覽可觸發的領地／建築卡（即使目前尚未點滿僕人也能先看到）
    const finalVal = validation.actionValueBreakdown.finalValue;
    if (draft.target.type === 'harvest') {
      for (const cid of player.cards.territory) {
        const card = getCardById(cid);
        if (
          card &&
          card.activationValue !== undefined &&
          finalVal >= card.activationValue
        ) {
          triggeredCardIds.push(cid);
        }
      }
    } else if (draft.target.type === 'production') {
      for (const cid of player.cards.building) {
        const card = getCardById(cid);
        if (
          card &&
          card.activationValue !== undefined &&
          finalVal >= card.activationValue
        ) {
          triggeredCardIds.push(cid);
        }
      }
    } else if (draft.target.type === 'tower') {
      const cid =
        draft.target.color === 'special'
          ? state.specialTower?.[draft.target.floor - 1]?.cardId
          : state.towers[draft.target.color]?.[draft.target.floor - 1]?.cardId;
      if (cid) triggeredCardIds.push(cid);
    }
  }

  // 若條件合法，直接對純函式引擎執行沙盒預演（Dry-Run），確保試算與後端結算 100% 一致
  if (validation.isValid && player) {
    const dryRun = placeWorker(state, playerId, draft, () => 0.5);
    if (dryRun.ok) {
      const afterPlayer = dryRun.state.players[playerId];
      for (const res of ALL_RESOURCES) {
        const diff = afterPlayer.resources[res] - player.resources[res];
        if (diff !== 0) {
          resourceDelta[res] = diff;
        }
      }
      for (const pa of dryRun.state.pendingActions) {
        if (pa.playerId === playerId) {
          const detail =
            pa.type === 'COUNCIL_PRIVILEGE'
              ? `${PENDING_TYPE_LABEL[pa.type]}（選 ${pa.payload.count ?? 1}）`
              : pa.type === 'BONUS_TOWER_ACTION'
              ? `${PENDING_TYPE_LABEL[pa.type]}（點數 ${pa.payload.baseValue ?? 1}）`
              : pa.type === 'BONUS_HARVEST' || pa.type === 'BONUS_PRODUCTION'
              ? `${PENDING_TYPE_LABEL[pa.type]}（點數 ${pa.payload.baseValue ?? 1}）`
              : PENDING_TYPE_LABEL[pa.type];
          willTriggerPendingActions.push(detail);
        }
      }
    }
  }

  return {
    isValid: validation.isValid,
    blockingReasons: validation.reasons,
    minServantsNeeded,
    actionValueBreakdown: validation.actionValueBreakdown,
    resourceDelta,
    triggeredCardIds,
    willTriggerPendingActions,
    towerTax: validation.towerTax,
    totalCost: validation.totalCost,
    flexibleDiscountPool: validation.flexibleDiscountPool,
  };
}

function evaluateSpaceHighlight(
  state: GameState,
  playerId: string,
  workerColor: DieColor,
  target: ActionTarget
): SpaceHighlight {
  // 針對投資卡同時考量資源與軍事兩種付款方式，任一可行即算可去
  const paymentChoices: ('resource' | 'military')[] =
    target.type === 'tower' && target.color === 'venture'
      ? ['resource', 'military']
      : ['resource'];

  let bestYellow: number | null = null;
  let lastReasons: string[] = [];

  for (const choice of paymentChoices) {
    const baseDraft: ActionDraft = {
      workerColor,
      target,
      servantsSpent: 0,
      ventureCostChoice: choice,
    };

    const atZero = validateAction(state, playerId, baseDraft);
    if (atZero.isValid) {
      return {
        status: 'green',
        minServantsNeeded: 0,
        reasons: [],
      };
    }

    lastReasons = atZero.reasons;
    const minServants = computeMinServantsNeeded(state, playerId, baseDraft);
    if (minServants !== null && minServants > 0) {
      if (bestYellow === null || minServants < bestYellow) {
        bestYellow = minServants;
      }
    }
  }

  if (bestYellow !== null) {
    return {
      status: 'yellow',
      minServantsNeeded: bestYellow,
      reasons: lastReasons,
    };
  }

  return {
    status: 'gray',
    minServantsNeeded: null,
    reasons: lastReasons,
  };
}

export function scanBoardHighlights(
  state: GameState,
  playerId: string,
  workerColor: DieColor | null
): BoardHighlightMap | null {
  if (!workerColor || state.phase !== 'ACTION') return null;

  const towers = {} as BoardHighlightMap['towers'];
  for (const color of CARD_COLORS) {
    towers[color] = ([1, 2, 3, 4] as FloorNumber[]).map((floor) =>
      evaluateSpaceHighlight(state, playerId, workerColor, {
        type: 'tower',
        color,
        floor,
      })
    );
  }

  const specialTower = state.specialTower
    ? ([1, 2, 3, 4] as FloorNumber[]).map((floor) =>
        evaluateSpaceHighlight(state, playerId, workerColor, {
          type: 'tower',
          color: 'special',
          floor,
        })
      )
    : undefined;

  const leaderSpaces: Record<string, SpaceHighlight> = {};
  for (const { instance, definition } of getPlayedLeaderEntries(state, playerId)) {
    if (definition.timing === 'action_space') {
      leaderSpaces[instance.leaderId] = evaluateSpaceHighlight(
        state,
        playerId,
        workerColor,
        { type: 'leader_space', leaderId: instance.leaderId }
      );
    }
  }

  return {
    towers,
    specialTower,
    leaderSpaces: Object.keys(leaderSpaces).length > 0 ? leaderSpaces : undefined,
    harvestSingle: evaluateSpaceHighlight(state, playerId, workerColor, {
      type: 'harvest',
      isMulti: false,
    }),
    harvestMulti: evaluateSpaceHighlight(state, playerId, workerColor, {
      type: 'harvest',
      isMulti: true,
    }),
    productionSingle: evaluateSpaceHighlight(state, playerId, workerColor, {
      type: 'production',
      isMulti: false,
    }),
    productionMulti: evaluateSpaceHighlight(state, playerId, workerColor, {
      type: 'production',
      isMulti: true,
    }),
    council: evaluateSpaceHighlight(state, playerId, workerColor, {
      type: 'council',
    }),
    market: ([0, 1, 2, 3] as const).map((slotIndex) =>
      evaluateSpaceHighlight(state, playerId, workerColor, {
        type: 'market',
        slotIndex,
      })
    ),
  };
}
