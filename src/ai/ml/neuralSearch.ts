import { getCardById } from '../../engine/cards';
import { hasNoTowerFloorBonus } from '../../engine/modifiers';
import type {
  ActionDraft,
  BotConfig,
  GameState,
  RngFn,
} from '../../engine/types';
import { generateMainActionCandidates } from '../actionGenerator';
import {
  decideNextBotMove,
  decideSafeFallbackMove,
  isBotsTurnToAct,
  MAX_LEADER_ACTIONS_PER_TURN,
} from '../botAgent';
import {
  createEvaluationContext,
  evaluateActionCandidate,
} from '../evaluator';
import type { BotDecisionOptions, BotMoveCommand } from '../types';
import { applyBotMove } from './dispatcher';
import type { MlpCoreEvaluator } from './mlpCore';
import { getEvaluatorForState } from './modelRegistry';
import {
  computeBrownConservationPenalty,
  computeNextRoundTempoBonus,
  computeSingleSpaceDenialPenalty,
  decideSmartBonusTile,
  decideSmartDraftLeader,
  decideSmartFamilyAuction,
  decideSmartFreeAction,
  decideSmartPendingAction,
  estimateRemainingSpecialTokenEv,
  findResourceUnlockFreeAction,
  generateLeaderSpaceCandidates,
  getFamilySynergyColor,
} from './smartPending';

const DET_RNG: RngFn = () => 0.5;
const FAST_ROLLOUT_CONFIG: BotConfig = {
  difficulty: 'standard',
  archetype: 'balanced',
};

const LEADER_MOVES = new Set([
  'playLeader',
  'activateLeader',
  'discardLeader',
  'useEsteExchange',
  'redeemSpecialToken',
]);

function getCandidateCategory(
  draft: ActionDraft,
  familyColor: string | null
): string {
  if (draft.target.type === 'tower') {
    if (draft.target.color === 'special') return 'tower:special';
    if (familyColor && draft.target.color === familyColor) {
      return `tower:family:${familyColor}`;
    }
  }
  return draft.target.type;
}

function hasFreeTowerBonus(state: GameState, draft: ActionDraft): boolean {
  if (draft.target.type !== 'tower') return false;
  const fl =
    draft.target.color === 'special'
      ? state.specialTower?.[draft.target.floor - 1]
      : state.towers[draft.target.color]?.[draft.target.floor - 1];
  const card = fl?.cardId ? getCardById(fl.cardId) : undefined;
  return Boolean(
    card?.immediateEffects?.some(
      (e) =>
        e.kind === 'bonus_tower_action' ||
        e.kind === 'bonus_harvest' ||
        e.kind === 'bonus_production' ||
        e.kind === 'activate_another_card_ignore_value'
    )
  );
}

function selectDiverseCandidates(
  state: GameState,
  scored: { draft: ActionDraft; prior: number }[],
  topK: number,
  familyColor: string | null
): { draft: ActionDraft; prior: number }[] {
  const sortedAll = [...scored].sort((a, b) => b.prior - a.prior);

  const seenTargetKeys = new Set<string>();
  const sorted: { draft: ActionDraft; prior: number }[] = [];
  for (const item of sortedAll) {
    const tKey = JSON.stringify(item.draft.target);
    if (seenTargetKeys.has(tKey)) continue;
    seenTargetKeys.add(tKey);
    sorted.push(item);
  }

  const chosen: { draft: ActionDraft; prior: number }[] = [];
  const chosenSet = new Set<ActionDraft>();

  const primaryCount = Math.max(1, Math.min(topK, sorted.length));
  for (let i = 0; i < primaryCount; i++) {
    chosen.push(sorted[i]);
    chosenSet.add(sorted[i].draft);
  }

  for (const item of sorted) {
    if (!chosenSet.has(item.draft) && hasFreeTowerBonus(state, item.draft)) {
      chosen.push(item);
      chosenSet.add(item.draft);
    }
  }

  const seenCounts = new Map<string, number>();
  for (const c of chosen) {
    const cat = getCandidateCategory(c.draft, familyColor);
    seenCounts.set(cat, (seenCounts.get(cat) ?? 0) + 1);
  }
  for (const item of sorted) {
    const cat = getCandidateCategory(item.draft, familyColor);
    const quota =
      cat === 'tower:special' || cat.startsWith('tower:family:') ? 2 : 1;
    if ((seenCounts.get(cat) ?? 0) < quota && !chosenSet.has(item.draft)) {
      chosen.push(item);
      chosenSet.add(item.draft);
      seenCounts.set(cat, (seenCounts.get(cat) ?? 0) + 1);
    }
  }
  return chosen;
}

function resolveImmediatePending(
  initialState: GameState,
  playerId: string,
  maxSteps: number,
  evaluator: MlpCoreEvaluator
): GameState {
  let simState = initialState;
  let steps = 0;
  while (
    simState.phase !== 'GAME_OVER' &&
    steps < maxSteps &&
    simState.pendingActions.length > 0
  ) {
    let activePid: string | null = null;
    for (const pid of simState.turnOrder) {
      if (isBotsTurnToAct(simState, pid)) {
        activePid = pid;
        break;
      }
    }
    if (!activePid) break;

    let cmd: BotMoveCommand | null = null;
    if (
      activePid === playerId &&
      simState.pendingActions[0].playerId === playerId
    ) {
      const smart = decideSmartPendingAction(simState, playerId, evaluator, 1);
      if (smart) cmd = smart.cmd;
    }
    if (!cmd) {
      cmd = decideNextBotMove(simState, activePid, FAST_ROLLOUT_CONFIG, DET_RNG);
    }

    let applied = false;
    if (cmd) {
      const res = applyBotMove(simState, activePid, cmd, DET_RNG);
      if (res.ok) {
        simState = res.state;
        applied = true;
      }
    }
    if (!applied) {
      const fb = decideSafeFallbackMove(simState, activePid);
      if (!fb) break;
      const fbRes = applyBotMove(simState, activePid, fb, DET_RNG);
      if (!fbRes.ok) break;
      simState = fbRes.state;
    }
    steps++;
  }

  if (
    simState.phase === 'ACTION' &&
    simState.turnMainActionDone &&
    simState.pendingActions.length === 0 &&
    simState.turnOrder[simState.currentPlayerIndex] === playerId
  ) {
    const endRes = applyBotMove(
      simState,
      playerId,
      { move: 'endTurnAfterMainAction', args: [] },
      DET_RNG
    );
    if (endRes.ok) simState = endRes.state;
  }

  return simState;
}

function rolloutToRoundEnd(
  initialState: GameState,
  startRound: number,
  maxSteps: number,
  focusPlayerId: string,
  evaluator: MlpCoreEvaluator
): GameState {
  let simState = initialState;
  const playerIds = simState.turnOrder;
  let steps = 0;
  let lastTurnSig = '';
  let leaderActions = 0;

  while (
    simState.phase !== 'GAME_OVER' &&
    simState.round === startRound &&
    steps < maxSteps
  ) {
    let activePid: string | null = null;
    for (const pid of playerIds) {
      if (isBotsTurnToAct(simState, pid)) {
        activePid = pid;
        break;
      }
    }
    if (!activePid) break;

    const sig = `${simState.round}:${simState.phase}:${simState.currentPlayerIndex}:${activePid}`;
    if (sig !== lastTurnSig) {
      lastTurnSig = sig;
      leaderActions = 0;
    }

    let cmd: BotMoveCommand | null = null;
    if (
      activePid === focusPlayerId &&
      simState.pendingActions.length > 0 &&
      simState.pendingActions[0].playerId === focusPlayerId
    ) {
      const smart = decideSmartPendingAction(simState, focusPlayerId, evaluator, 1);
      if (smart) cmd = smart.cmd;
    }
    if (!cmd) {
      cmd = decideNextBotMove(
        simState,
        activePid,
        FAST_ROLLOUT_CONFIG,
        DET_RNG,
        { leaderActionsUsedThisTurn: leaderActions }
      );
    }

    let applied = false;
    if (cmd) {
      const res = applyBotMove(simState, activePid, cmd, DET_RNG);
      if (res.ok) {
        simState = res.state;
        applied = true;
        if (LEADER_MOVES.has(cmd.move)) {
          leaderActions = Math.min(
            leaderActions + 1,
            MAX_LEADER_ACTIONS_PER_TURN + 2
          );
        }
      }
    }
    if (!applied) {
      const fb = decideSafeFallbackMove(simState, activePid);
      if (!fb) break;
      const fbRes = applyBotMove(simState, activePid, fb, DET_RNG);
      if (!fbRes.ok) break;
      simState = fbRes.state;
    }
    steps++;
  }

  return simState;
}

/**
 * Neural MLP + Search decision engine for:
 * - 'hard' (大師, ~100 VP): Fast MLP afterstate search WITH archetype flavor.
 * - 'grandmaster' (宗師, 120+ VP): Full MLP round-end lookahead + 4-layer chains +
 *   all HoR/family synergies + public card-counting + resource-unlock (no archetype lock).
 */
export function decideNeuralBotMove(
  state: GameState,
  botId: string,
  config: BotConfig,
  rng: RngFn = Math.random,
  options: BotDecisionOptions = {}
): BotMoveCommand | null {
  if (!isBotsTurnToAct(state, botId)) return null;

  const isGrandmaster = config.difficulty === 'grandmaster';
  const evaluator = getEvaluatorForState(state);
  const leaderActionsUsed = options.leaderActionsUsedThisTurn ?? 0;

  // 1. Opening Draft (Bonus Tile front/back, Family Auction, Family-Synergy Leader Draft)
  const bonusTileCmd = decideSmartBonusTile(state, botId);
  if (bonusTileCmd) return bonusTileCmd;

  const auctionCmd = decideSmartFamilyAuction(state, botId);
  if (auctionCmd) return auctionCmd;

  if (isGrandmaster) {
    const draftLeaderCmd = decideSmartDraftLeader(state, botId);
    if (draftLeaderCmd) return draftLeaderCmd;
  }

  // 2. Smart MLP Pending Actions (Council Privilege, Gonzaga, Bonus Tower/Harvest/Prod, HoR, Vatican)
  if (
    state.pendingActions.length > 0 &&
    state.pendingActions[0].playerId === botId
  ) {
    const smartPa = decideSmartPendingAction(state, botId, evaluator);
    if (smartPa) return smartPa.cmd;
  }

  // Delegate non-ACTION phases to standard heuristic helper (avoid recursive call back to neural!)
  const fallbackConfig: BotConfig = {
    difficulty: 'standard',
    archetype: isGrandmaster ? 'balanced' : config.archetype,
  };

  // 3. Post-action free actions (tokens / leaders / Este) before ending turn
  if (
    state.phase === 'ACTION' &&
    state.turnMainActionDone &&
    state.pendingActions.length === 0
  ) {
    if (leaderActionsUsed < MAX_LEADER_ACTIONS_PER_TURN) {
      const freePost = decideSmartFreeAction(state, botId, evaluator);
      if (freePost) return freePost.cmd;
    }
    return decideNextBotMove(state, botId, fallbackConfig, rng, options);
  }

  const isMainWorkerPhase =
    state.phase === 'ACTION' &&
    !state.turnMainActionDone &&
    state.pendingActions.length === 0;

  if (!isMainWorkerPhase) {
    return decideNextBotMove(state, botId, fallbackConfig, rng, options);
  }

  // 4. Pre-action free actions (tokens / once-per-round leaders / copy leader / die-6 / Este)
  if (leaderActionsUsed < MAX_LEADER_ACTIONS_PER_TURN) {
    const freePre = decideSmartFreeAction(state, botId, evaluator);
    if (freePre) return freePre.cmd;
  }

  // Check if baseline wants to play a newly-eligible permanent leader first
  const preBaseline = decideNextBotMove(state, botId, fallbackConfig, rng, options);
  if (preBaseline && preBaseline.move !== 'placeWorker') {
    return preBaseline;
  }

  // 5. Main Worker Placement
  //    - 'hard' (大師): respects config.archetype via higher priorBlend (0.35) + fast afterstate
  //    - 'grandmaster' (宗師): balanced/flexible (priorBlend 0.03) + full round_end lookahead
  const ctx = createEvaluationContext(state, botId, {
    difficulty: 'standard',
    archetype: isGrandmaster ? 'balanced' : config.archetype,
  });

  const candidates = [
    ...generateMainActionCandidates(ctx),
    ...generateLeaderSpaceCandidates(state, botId),
  ];
  if (candidates.length === 0) {
    return { move: 'passTurn', args: [] };
  }
  if (candidates.length === 1) {
    return { move: 'placeWorker', args: [candidates[0]] };
  }

  const noFloorBonus = hasNoTowerFloorBonus(state, botId);
  const familyColor = getFamilySynergyColor(state, botId);
  const tokenEv = state.specialTower
    ? estimateRemainingSpecialTokenEv(state, botId)
    : 2.6;

  const scored = candidates.map((draft) => {
    let prior = evaluateActionCandidate(ctx, draft);
    if (
      !noFloorBonus &&
      draft.target.type === 'tower' &&
      draft.target.color === 'special'
    ) {
      const fl = state.specialTower?.[draft.target.floor - 1];
      if (fl?.specialTokenBonus) {
        prior += fl.specialTokenBonus * tokenEv;
      }
    }
    if (
      familyColor &&
      draft.target.type === 'tower' &&
      draft.target.color === familyColor
    ) {
      prior += 2.2;
    }
    return { draft, prior };
  });

  const topK = isGrandmaster ? 6 : 8;
  const finalists = selectDiverseCandidates(state, scored, topK, familyColor);
  const priorBlend = isGrandmaster ? 0.03 : 0.35;

  let bestDraft = finalists[0].draft;
  let bestValue = -Infinity;

  for (const { draft, prior } of finalists) {
    const stepRes = applyBotMove(
      state,
      botId,
      { move: 'placeWorker', args: [draft] },
      DET_RNG
    );
    if (!stepRes.ok) continue;

    const rolledState = isGrandmaster
      ? rolloutToRoundEnd(stepRes.state, state.round, 120, botId, evaluator)
      : resolveImmediatePending(stepRes.state, botId, 16, evaluator);

    const tempoBonus = isGrandmaster
      ? computeNextRoundTempoBonus(rolledState, state.round, botId)
      : 0;
    const brownPenalty = computeBrownConservationPenalty(state, botId, draft);
    const denialPenalty = computeSingleSpaceDenialPenalty(state, draft);
    const value =
      evaluator.evaluateState(rolledState, botId) +
      tempoBonus +
      brownPenalty +
      denialPenalty +
      priorBlend * prior;

    if (value > bestValue) {
      bestValue = value;
      bestDraft = draft;
    }
  }

  // Resource-Unlock Lookahead (Grandmaster only)
  if (isGrandmaster && leaderActionsUsed < MAX_LEADER_ACTIONS_PER_TURN) {
    const unlock = findResourceUnlockFreeAction(state, botId, bestValue, evaluator);
    if (unlock) return unlock.cmd;
  }

  return { move: 'placeWorker', args: [bestDraft] };
}
