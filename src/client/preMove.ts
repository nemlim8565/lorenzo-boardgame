import { getCardById } from '../engine/cards';
import { getLeaderById } from '../engine/leaders';
import { hasPlayableOrActivatableLeader } from '../engine/modifiers';
import type {
  ActionDraft,
  ActionTarget,
  DieColor,
  GameState,
  ResourceBundle,
  ResourceType,
} from '../engine/types';
import { validateAction } from '../engine/validators';

export interface PreMoveIntent {
  workerColor: DieColor;
  target: ActionTarget;
  servantsSpent: number;
  ventureCostChoice?: 'resource' | 'military';
  discountAllocations?: ResourceBundle;
  productionChoices?: Record<string, number | null>;
  expectedTowerTax: number;
  expectedTotalCost: ResourceBundle;
  expectedCouncilCount?: number;
  targetLabel: string;
}

const TOWER_LABELS: Record<string, string> = {
  territory: '領地高塔',
  character: '角色高塔',
  building: '建築高塔',
  venture: '投資高塔',
  special: '特殊高塔',
};

export function formatPreMoveTargetLabel(
  G: GameState,
  target: ActionTarget
): string {
  switch (target.type) {
    case 'tower': {
      const cid =
        target.color === 'special'
          ? G.specialTower?.[target.floor - 1]?.cardId
          : G.towers[target.color]?.[target.floor - 1]?.cardId;
      const card = cid ? getCardById(cid) : undefined;
      return `${TOWER_LABELS[target.color]} ${target.floor}F${
        card ? `（${card.name}）` : ''
      }`;
    }
    case 'harvest':
      return target.isMulti ? '收成大拱門' : '收成單人格';
    case 'production':
      return target.isMulti ? '生產大拱門' : '生產單人格';
    case 'market':
      return `市集第 ${target.slotIndex + 1} 格`;
    case 'council':
      return '議會宮殿';
    case 'leader_space': {
      const ldr = getLeaderById(target.leaderId);
      return `領袖格：${ldr?.name ?? target.leaderId}`;
    }
  }
}

/**
 * 構造「假設現在輪到我行動」的淺拷貝狀態，讓非自己回合時也能使用
 * scanBoardHighlights / validateAction / simulateAction 進行預約預演。
 */
export function makeHypotheticalMyTurnState(
  G: GameState,
  myPlayerID: string
): GameState {
  const myIdx = G.turnOrder.indexOf(myPlayerID);
  if (myIdx === -1) return G;
  return {
    ...G,
    currentPlayerIndex: myIdx,
    pendingActions: [],
    turnMainActionDone: false,
  };
}

export function buildPreMoveIntent(
  G: GameState,
  myPlayerID: string,
  draft: ActionDraft
): { ok: true; intent: PreMoveIntent } | { ok: false; reasons: string[] } {
  const hypo = makeHypotheticalMyTurnState(G, myPlayerID);
  const validation = validateAction(hypo, myPlayerID, draft);
  if (!validation.isValid) {
    return { ok: false, reasons: validation.reasons };
  }

  return {
    ok: true,
    intent: {
      workerColor: draft.workerColor,
      target: draft.target,
      servantsSpent: draft.servantsSpent,
      ventureCostChoice: draft.ventureCostChoice,
      discountAllocations: draft.discountAllocations
        ? { ...draft.discountAllocations }
        : undefined,
      productionChoices: draft.productionChoices
        ? { ...draft.productionChoices }
        : undefined,
      expectedTowerTax: validation.towerTax,
      expectedTotalCost: { ...validation.totalCost },
      expectedCouncilCount: G.boardSpaces.councilPalace.length,
      targetLabel: formatPreMoveTargetLabel(G, draft.target),
    },
  };
}

export type PreMoveEvalResult =
  | { status: 'execute'; draft: ActionDraft }
  | { status: 'paused_for_leader'; reason: string }
  | { status: 'cancelled'; reason: string };

/**
 * 輪到自己回合時，重新驗證預約行動的合法性與成本是否膨脹（例如新增 3 金塔稅）
 */
export function evaluatePreMoveOnMyTurn(
  G: GameState,
  myPlayerID: string,
  intent: PreMoveIntent,
  options: { skipLeaderPause?: boolean } = {}
): PreMoveEvalResult {
  if (!options.skipLeaderPause && hasPlayableOrActivatableLeader(G, myPlayerID)) {
    return {
      status: 'paused_for_leader',
      reason:
        '你手上有可打出或可啟動的領袖卡，已暫停自動執行預約；你可以先操作領袖，或點擊下方直接執行預約。',
    };
  }

  const draft: ActionDraft = {
    workerColor: intent.workerColor,
    target: intent.target,
    servantsSpent: intent.servantsSpent,
    ventureCostChoice: intent.ventureCostChoice,
    discountAllocations: intent.discountAllocations,
    productionChoices: intent.productionChoices,
  };

  const validation = validateAction(G, myPlayerID, draft);
  if (!validation.isValid) {
    return {
      status: 'cancelled',
      reason: validation.reasons[0] ?? '目標格目前已無法放置',
    };
  }

  if (
    intent.target.type === 'council' &&
    intent.expectedCouncilCount !== undefined &&
    G.boardSpaces.councilPalace.length > intent.expectedCouncilCount
  ) {
    return {
      status: 'cancelled',
      reason:
        '已有其他玩家搶先進入議會宮殿（下輪順位已變動），已自動取消預約，請重新確認',
    };
  }

  if (validation.towerTax > intent.expectedTowerTax) {
    return {
      status: 'cancelled',
      reason: `${intent.targetLabel} 已被他家進入而新增 ${validation.towerTax} 金塔稅，已自動取消預約，請重新確認`,
    };
  }

  for (const [k, actualAmt] of Object.entries(validation.totalCost)) {
    const res = k as ResourceType;
    const expectedAmt = intent.expectedTotalCost[res] ?? 0;
    if ((actualAmt ?? 0) > expectedAmt) {
      return {
        status: 'cancelled',
        reason: `${intent.targetLabel} 實際所需成本高於預約當下，已自動取消預約，請重新確認`,
      };
    }
  }

  return { status: 'execute', draft };
}
