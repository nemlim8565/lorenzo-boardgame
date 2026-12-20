import {
  generateBonusHarvestBreakpoints,
  generateBonusProductionBreakpoints,
  generateBonusTowerCandidates,
  generateMainActionCandidates,
} from '../actionGenerator';
import {
  decideNextBotMove,
  decideSafeFallbackMove,
  isBotsTurnToAct,
} from '../botAgent';
import {
  createEvaluationContext,
  evaluateDraftLeader,
  evaluatePersonalBonusTile,
  shouldDiscardLeader,
  solveOptimalProductionChoices,
} from '../evaluator';
import { getCardsByColorAndPeriod } from '../../engine/cards';
import {
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
} from '../../engine/leaders';
import {
  getEffectiveBaseDieValue,
  hasImmuneExcommunication,
} from '../../engine/modifiers';
import { BASIC_PERSONAL_BONUS_TILE } from '../../engine/personalBonusTiles';
import {
  CARD_COLORS,
  VATICAN_FAITH_REQUIREMENT,
} from '../../engine/reducers';
import { getSpecialTokenById, SPECIAL_TOKENS } from '../../engine/specialTokens';
import { validateAction } from '../../engine/validators';
import type { BotMoveCommand } from '../types';
import type {
  ActionDraft,
  BotConfig,
  CardColor,
  ColoredDie,
  CostDiscount,
  CouncilPrivilegeOptionId,
  FamilyTileId,
  FloorNumber,
  GameState,
  RngFn,
} from '../../engine/types';
import { applyBotMove } from './dispatcher';
import { classifySpecialToken } from './features';
import type { StateEvaluator } from './mlpCore';

const DET_RNG: RngFn = () => 0.5;
const FAST_SETTLE_CONFIG: BotConfig = {
  difficulty: 'standard',
  archetype: 'balanced',
};

const BASE_PRIVILEGES: CouncilPrivilegeOptionId[] = [
  'wood_stone',
  'servants',
  'coins',
  'military',
  'faith',
];

const HOR_PRIVILEGES: CouncilPrivilegeOptionId[] = [
  'wood_stone',
  'servants',
  'coins',
  'military',
  'faith',
  'special_token',
];

// Calibrated strategic base value (in eVP) of each HoR Family Tile for opening auction
const FAMILY_TILE_BASE_VALUE: Partial<Record<FamilyTileId, number>> = {
  sforza: 15.5,       // Free leader played immediately + extra leader
  medici: 14.5,       // +1 special token per character + 8-char cap
  colonna: 14.0,      // Extra fixed 3-value brown worker!
  aragonesi: 13.0,    // Instant harvest on every territory card
  da_montefeltro: 12.5, // Wood/stone bank refund via council privilege
  malatesta: 12.0,    // Free military venture cards
  gonzaga: 11.5,      // Round-end free card take for 7 servants
  orsini: 11.0,       // Set collection bonus
  este: 10.5,         // Flexible 1 military -> 2 coins anytime
};

function settleShallow(
  initialState: GameState,
  maxSteps = 10,
  evaluator?: StateEvaluator,
  actingPlayerId?: string,
  mlpDepth = 0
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
    // Recursively use MLP for chained pending actions (up to 4 layers deep:
    // e.g. Special Token -> Purple 2F -> Blue 1F -> 4th Card + Council Privilege / Harvest / Prod!)
    if (
      evaluator &&
      actingPlayerId &&
      activePid === actingPlayerId &&
      mlpDepth < 4
    ) {
      const smart = decideSmartPendingAction(
        simState,
        actingPlayerId,
        evaluator,
        mlpDepth + 1
      );
      if (smart) cmd = smart.cmd;
    }
    if (!cmd) {
      cmd = decideNextBotMove(simState, activePid, FAST_SETTLE_CONFIG, DET_RNG);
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
  return simState;
}

function pickBestCommand(
  state: GameState,
  playerId: string,
  candidates: BotMoveCommand[],
  evaluator: StateEvaluator,
  mlpDepth = 0
): { cmd: BotMoveCommand; score: number; nextState: GameState } | null {
  let best: { cmd: BotMoveCommand; score: number; nextState: GameState } | null = null;

  for (const cmd of candidates) {
    const res = applyBotMove(state, playerId, cmd, DET_RNG);
    if (!res.ok) continue;
    const settled = settleShallow(res.state, 8, evaluator, playerId, mlpDepth);
    const score = evaluator.evaluateState(settled, playerId);
    if (!best || score > best.score) {
      best = { cmd, score, nextState: settled };
    }
  }
  return best;
}

function generatePrivilegeCombos(
  pool: CouncilPrivilegeOptionId[],
  count: number,
  mustBeDifferent: boolean
): CouncilPrivilegeOptionId[][] {
  const cappedCount = Math.min(count, mustBeDifferent ? pool.length : 3);
  const results: CouncilPrivilegeOptionId[][] = [];

  function backtrack(startIdx: number, current: CouncilPrivilegeOptionId[]) {
    if (current.length === cappedCount) {
      results.push([...current]);
      return;
    }
    for (let i = startIdx; i < pool.length; i++) {
      current.push(pool[i]);
      backtrack(mustBeDifferent ? i + 1 : i, current);
      current.pop();
    }
  }

  backtrack(0, []);
  return results;
}

/**
 * Smart opening Personal Bonus Tile selector.
 * Compares both front ('advanced') and back ('basic': 1W1S1Serv / 2C1Mil) sides
 * for every available tile and picks the highest-value combination.
 */
export function decideSmartBonusTile(
  state: GameState,
  playerId: string
): BotMoveCommand | null {
  if (
    state.phase !== 'SETUP_DRAFT' ||
    state.setupDraft?.stage !== 'BONUS_TILE'
  ) {
    return null;
  }
  const avail = state.setupDraft.availableBonusTileIds;
  if (!avail || avail.length === 0) return null;

  const ctx = createEvaluationContext(state, playerId, {
    difficulty: 'hard',
    archetype: 'balanced',
  });
  const basicScore = evaluatePersonalBonusTile(ctx, BASIC_PERSONAL_BONUS_TILE.id);

  let bestTileId = avail[0];
  let bestSide: 'advanced' | 'basic' = 'advanced';
  let bestScore = -Infinity;

  for (const tileId of avail) {
    const advScore = evaluatePersonalBonusTile(ctx, tileId);
    if (advScore > bestScore) {
      bestScore = advScore;
      bestTileId = tileId;
      bestSide = 'advanced';
    }
    if (basicScore > bestScore) {
      bestScore = basicScore;
      bestTileId = tileId;
      bestSide = 'basic';
    }
  }

  return {
    move: 'selectPersonalBonusTile',
    args: [bestTileId, bestSide] as unknown as [string],
  };
}

/**
 * Smart opening Family Auction bidder for Houses of Renaissance.
 * Evaluates family strength minus bid-row cost instead of blindly picking slot 0.
 */
export function decideSmartFamilyAuction(
  state: GameState,
  _playerId: string
): BotMoveCommand | null {
  if (
    state.phase !== 'SETUP_DRAFT' ||
    state.setupDraft?.stage !== 'FAMILY_AUCTION' ||
    !state.setupDraft.familyAuction ||
    state.pendingActions.length > 0
  ) {
    return null;
  }

  const slots = state.setupDraft.familyAuction.slots;
  let bestMove: BotMoveCommand | null = null;
  let bestNet = -Infinity;

  slots.forEach((slot, idx) => {
    const nextRow = slot.bidderPlayerId === null ? 0 : (slot.bidRowIndex ?? 0) + 1;
    if (nextRow > 5) return;

    const baseVal = FAMILY_TILE_BASE_VALUE[slot.familyTileId] ?? 10.0;
    // Higher bid rows cost progressively more coins/resources/VP (~2.4 eVP per row)
    const rowCost = nextRow * 2.4;
    const net = baseVal - rowCost;
    if (net > bestNet) {
      bestNet = net;
      bestMove = { move: 'placeAuctionBid', args: [idx, nextRow] };
    }
  });

  return bestMove;
}

/**
 * Unified MLP-driven optimizer for ALL pending actions (base + HoR).
 * Replaces hardcoded index-0 / auto-decline fallbacks with real engine simulation + MLP scoring.
 */
export function decideSmartPendingAction(
  state: GameState,
  playerId: string,
  evaluator: StateEvaluator,
  mlpDepth = 0
): { cmd: BotMoveCommand; score: number; nextState: GameState } | null {
  if (state.pendingActions.length === 0) return null;
  const pa = state.pendingActions[0];
  if (pa.playerId !== playerId) return null;

  const player = state.players[playerId];
  if (!player) return null;

  switch (pa.type) {
    case 'COUNCIL_PRIVILEGE': {
      const count = Math.max(1, Number(pa.payload.count ?? 1));
      const mustBeDifferent = Boolean(pa.payload.mustBeDifferent ?? true);
      const pool = state.settings.useHousesOfRenaissance
        ? HOR_PRIVILEGES
        : BASE_PRIVILEGES;
      const combos = generatePrivilegeCombos(pool, count, mustBeDifferent);
      const candidates: BotMoveCommand[] = combos.map((choices) => ({
        move: 'chooseCouncilPrivilege',
        args: [choices],
      }));
      return pickBestCommand(state, playerId, candidates, evaluator);
    }

    case 'BONUS_TOWER_ACTION': {
      const ctx = createEvaluationContext(state, playerId, {
        difficulty: 'hard',
        archetype: 'balanced',
      });
      const towerCands = generateBonusTowerCandidates(ctx, {
        allowedColors: (pa.payload.allowedColors as CardColor[]) ?? [],
        baseValue: Number(pa.payload.baseValue ?? 1),
        discount: pa.payload.discount as CostDiscount | undefined,
      });
      const candidates: BotMoveCommand[] = towerCands.map((sel) => ({
        move: 'resolveBonusTowerAction',
        args: [sel],
      }));
      candidates.push({ move: 'declinePendingAction', args: [] });
      return pickBestCommand(state, playerId, candidates, evaluator, mlpDepth);
    }

    case 'BONUS_HARVEST': {
      const ctx = createEvaluationContext(state, playerId, {
        difficulty: 'hard',
        archetype: 'balanced',
      });
      const baseVal = Number(pa.payload.baseValue ?? 1);
      const bps = generateBonusHarvestBreakpoints(ctx, baseVal);
      const candidates: BotMoveCommand[] = bps.map((servantsSpent) => ({
        move: 'resolveBonusHarvest',
        args: [{ servantsSpent }],
      }));
      candidates.push({ move: 'declinePendingAction', args: [] });
      return pickBestCommand(state, playerId, candidates, evaluator, mlpDepth);
    }

    case 'BONUS_PRODUCTION': {
      const ctx = createEvaluationContext(state, playerId, {
        difficulty: 'hard',
        archetype: 'balanced',
      });
      const baseVal = Number(pa.payload.baseValue ?? 1);
      const bps = generateBonusProductionBreakpoints(ctx, baseVal);
      const candidates: BotMoveCommand[] = bps.map((servantsSpent) => {
        const plan = solveOptimalProductionChoices(
          ctx,
          baseVal + servantsSpent,
          servantsSpent
        );
        return {
          move: 'resolveBonusProduction',
          args: [
            {
              servantsSpent,
              productionChoices: plan.choices,
            },
          ],
        };
      });
      candidates.push({ move: 'declinePendingAction', args: [] });
      return pickBestCommand(state, playerId, candidates, evaluator, mlpDepth);
    }

    case 'VATICAN_DECISION': {
      return pickBestCommand(
        state,
        playerId,
        [
          { move: 'vaticanDecision', args: [true] },
          { move: 'vaticanDecision', args: [false] },
        ],
        evaluator
      );
    }

    case 'GONZAGA_ROUND_END_TAKE': {
      const candidates: BotMoveCommand[] = [
        { move: 'resolveGonzagaRoundEndTake', args: [null] },
      ];
      if (player.resources.servant >= 7) {
        for (const color of CARD_COLORS) {
          for (let f = 1; f <= 4; f++) {
            const floorObj = state.towers[color]?.[f - 1];
            if (floorObj?.cardId) {
              candidates.push({
                move: 'resolveGonzagaRoundEndTake',
                args: [{ color: color as CardColor, floor: f as FloorNumber }],
              });
            }
          }
        }
      }
      return pickBestCommand(state, playerId, candidates, evaluator);
    }

    case 'FREE_PLAY_LEADER': {
      const allowed = pa.payload.allowedLeaderIds as string[] | undefined;
      const candidates: BotMoveCommand[] = [];
      for (const l of player.leaders) {
        if (l.status !== 'in_hand') continue;
        if (allowed && !allowed.includes(l.leaderId)) continue;
        candidates.push({ move: 'resolveFreePlayLeader', args: [l.leaderId] });
      }
      if (candidates.length === 0) {
        return pickBestCommand(
          state,
          playerId,
          [{ move: 'declinePendingAction', args: [] }],
          evaluator
        );
      }
      return pickBestCommand(state, playerId, candidates, evaluator);
    }

    case 'TAKE_DISCARDED_BASE_CARD': {
      const discarded = state.discardedBaseCards ?? [];
      const candidates: BotMoveCommand[] = discarded.map((cardId) => ({
        move: 'resolveHorPendingAction',
        args: [{ cardId }],
      }));
      candidates.push({
        move: 'resolveHorPendingAction',
        args: [{ cardId: null }],
      });
      return pickBestCommand(state, playerId, candidates, evaluator);
    }

    case 'ACTIVATE_EXTRA_CARD_FREE': {
      const tc = pa.payload.targetColor as
        | 'building'
        | 'territory'
        | 'building_or_territory';
      const ex = pa.payload.excludeCardId as string | undefined;
      const pool =
        tc === 'building_or_territory'
          ? [...player.cards.building, ...player.cards.territory]
          : (player.cards[tc] ?? []);
      const candidates: BotMoveCommand[] = pool
        .filter((id) => id !== ex)
        .map((cardId) => ({
          move: 'resolveHorPendingAction',
          args: [{ cardId }],
        }));
      if (candidates.length === 0) {
        candidates.push({
          move: 'resolveHorPendingAction',
          args: [{ cardId: null }],
        });
      }
      return pickBestCommand(state, playerId, candidates, evaluator);
    }

    case 'SLOT_SPECIAL_TOKEN': {
      const tokens = player.specialTokens ?? [];
      let best: { cmd: BotMoveCommand; score: number; nextState: GameState } | null = null;
      for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
        const cmd: BotMoveCommand = {
          move: 'resolveHorPendingAction',
          args: [{ tokenIndex }],
        };
        const res = applyBotMove(state, playerId, cmd, DET_RNG);
        if (!res.ok) continue;
        const settled = settleShallow(res.state, 8);
        // Prefer slotting low-value fuel tokens so strong action/VP tokens are kept
        const tokInfo = classifySpecialToken(tokens[tokenIndex]);
        const fuelPref = (4.0 - tokInfo.intrinsicValue) * 0.35;
        const score = evaluator.evaluateState(settled, playerId) + fuelPref;
        if (!best || score > best.score) {
          best = { cmd, score, nextState: settled };
        }
      }
      const skipCmd: BotMoveCommand = {
        move: 'resolveHorPendingAction',
        args: [{ tokenIndex: -1 }],
      };
      const skipRes = applyBotMove(state, playerId, skipCmd, DET_RNG);
      if (skipRes.ok) {
        const settled = settleShallow(skipRes.state, 8);
        const score = evaluator.evaluateState(settled, playerId);
        if (!best || score > best.score) {
          best = { cmd: skipCmd, score, nextState: settled };
        }
      }
      return best;
    }

    case 'BRAMANTE_MODE_CHOICE': {
      return pickBestCommand(
        state,
        playerId,
        [
          { move: 'resolveHorPendingAction', args: [{ mode: 'production' }] },
          { move: 'resolveHorPendingAction', args: [{ mode: 'harvest' }] },
        ],
        evaluator
      );
    }

    case 'BEATRICE_EXCHANGE_CHOICE': {
      const tokens = player.specialTokens ?? [];
      const candidates: BotMoveCommand[] = [];
      for (let i = 0; i < tokens.length; i++) {
        candidates.push({
          move: 'resolveHorPendingAction',
          args: [{ choice: 'vp', tokenIndex: i }],
        });
        candidates.push({
          move: 'resolveHorPendingAction',
          args: [{ choice: 'coins', tokenIndex: i }],
        });
      }
      return candidates.length > 0
        ? pickBestCommand(state, playerId, candidates, evaluator)
        : null;
    }

    case 'REDEEM_SPECIAL_TOKEN_CHOICE': {
      return pickBestCommand(
        state,
        playerId,
        [
          { move: 'resolveHorPendingAction', args: [{ keepIndex: 0 }] },
          { move: 'resolveHorPendingAction', args: [{ keepIndex: 1 }] },
        ],
        evaluator
      );
    }

    case 'SLOTTED_TOKEN_CHOICE': {
      return pickBestCommand(
        state,
        playerId,
        [
          { move: 'resolveHorPendingAction', args: [{ choiceIndex: 0 }] },
          { move: 'resolveHorPendingAction', args: [{ choiceIndex: 1 }] },
        ],
        evaluator
      );
    }

    case 'TORQUEMADA_DISCARD_CHAR': {
      const candidates: BotMoveCommand[] = player.cards.character.map((cardId) => ({
        move: 'resolveHorPendingAction',
        args: [{ cardId }],
      }));
      return candidates.length > 0
        ? pickBestCommand(state, playerId, candidates, evaluator)
        : null;
    }

    default:
      return null;
  }
}

/**
 * Evaluates optional free actions (Special Token redemption & Este 1-military -> 2-coins exchange)
 * both BEFORE and AFTER main worker placement using MLP value gain.
 */
export function decideSmartFreeAction(
  state: GameState,
  playerId: string,
  evaluator: StateEvaluator
): { cmd: BotMoveCommand; score: number; nextState: GameState } | null {
  if (state.phase !== 'ACTION' || state.pendingActions.length > 0) return null;
  const player = state.players[playerId];
  if (!player) return null;

  const baseScore = evaluator.evaluateState(state, playerId);
  let best: { cmd: BotMoveCommand; score: number; nextState: GameState } | null = null;
  let bestGain = 0;

  // 1. Special Token redemption with hidden-value / fuel preservation logic:
  //    - Fuel tokens (1W/1S, 1C/1Serv, 1Mil/1Serv, 1Faith) are SAVED in R1-R5
  //      for 5th-tower payments, slotting, or Beatrice (unless saving Vatican faith!)
  //    - Action tokens (free harvest/prod/tower) redeem when MLP gain > +2.0
  //    - High-value tokens redeem in R1-R5 only when holding >= 3 tokens & gain > +2.2
  //    - Round 6 last worker: cash out all remaining tokens (gain > 0.05)
  const tokens = player.specialTokens;
  if (tokens && tokens.length > 0) {
    const isFinalCashout =
      state.round === 6 && player.availableWorkers.length <= 1;
    const reqFaith = VATICAN_FAITH_REQUIREMENT[state.period];
    const faithCapped = player.resources.faith >= 15;
    const needsVaticanFaith =
      !hasImmuneExcommunication(state, playerId) &&
      player.resources.faith < reqFaith;

    for (let i = 0; i < tokens.length; i++) {
      const tid = tokens[i];
      if (!tid || tid === '__hidden__') continue;
      const def = getSpecialTokenById(tid);
      const tokInfo = classifySpecialToken(tid);

      const resObj =
        def?.effect.kind === 'gain_resources' ? def.effect.resources : undefined;
      const givesFaith = (resObj?.faith ?? 0) > 0;
      const isHybridFaith =
        givesFaith &&
        ((resObj?.wood ?? 0) > 0 ||
          (resObj?.stone ?? 0) > 0 ||
          (resObj?.vp ?? 0) > 0);

      // Determine whether this token is eligible to redeem right now
      let minGain = Infinity;
      if (isFinalCashout) {
        // Don't waste a pure-faith token if faith is already capped at 15 (30 VP)
        if (givesFaith && !isHybridFaith && faithCapped) continue;
        minGain = 0.05;
      } else if (givesFaith && !faithCapped && needsVaticanFaith) {
        // Faith is rare: redeem early in ANY round (R1-R6) when below Vatican requirement!
        minGain = 0.4;
      } else if (isHybridFaith && !faithCapped && player.resources.faith < 13) {
        // Hybrid faith+resource/VP tokens (st_05/06/07): redeem when clearly helpful before faith overflows
        minGain = 1.2;
      } else if (tokInfo.kind === 'action') {
        minGain = 2.0;
      } else if (tokInfo.kind === 'high' && tokens.length >= 3) {
        minGain = 2.2;
      } else {
        // Hold fuel tokens & non-surplus tokens in R1-R5 for 5th-tower / slotting synergy
        continue;
      }

      const choiceCount =
        def?.effect.kind === 'choice_resources' ? def.effect.options.length : 1;

      for (let c = 0; c < choiceCount; c++) {
        const cmd: BotMoveCommand = { move: 'redeemSpecialToken', args: [i, c] };
        const res = applyBotMove(state, playerId, cmd, DET_RNG);
        if (!res.ok) continue;
        const settled = settleShallow(res.state, 10, evaluator, playerId);
        const score = evaluator.evaluateState(settled, playerId);
        const gain = score - baseScore;
        if (gain > minGain && gain > bestGain) {
          bestGain = gain;
          best = { cmd, score, nextState: settled };
        }
      }
    }
  }

  // 2. Played once-per-round Leaders (covers ALL base + HoR leaders such as
  //    Pope Julius II, Beatrice, Torquemada, draw-2-keep-1 token, AND Federico die-to-6!)
  for (const inst of player.leaders) {
    if (inst.status !== 'played' || inst.usedThisRound) continue;
    const effDef = getEffectiveLeaderDefinition(inst);
    if (!effDef || effDef.timing !== 'once_per_round') continue;

    if (effDef.effect.kind === 'once_set_colored_die_to_six') {
      // Only set die to 6 before placing main worker, choosing whichever colored die < 6 gives best MLP value
      if (state.turnMainActionDone) continue;
      for (const w of player.availableWorkers) {
        if (w !== 'black' && w !== 'white' && w !== 'orange') continue;
        const val = getEffectiveBaseDieValue(state, playerId, w as ColoredDie);
        if (val >= 6) continue;
        const cmd: BotMoveCommand = {
          move: 'activateLeader',
          args: [inst.leaderId, { dieColor: w as ColoredDie }],
        };
        const res = applyBotMove(state, playerId, cmd, DET_RNG);
        if (!res.ok) continue;
        const score = evaluator.evaluateState(res.state, playerId);
        // Die-to-6 is strictly free & beneficial when a colored die < 6 is available
        const gain = Math.max(0.5, score - baseScore);
        if (gain > bestGain) {
          bestGain = gain;
          best = { cmd, score, nextState: res.state };
        }
      }
      continue;
    }

    const cmd: BotMoveCommand = { move: 'activateLeader', args: [inst.leaderId] };
    const res = applyBotMove(state, playerId, cmd, DET_RNG);
    if (!res.ok) continue;
    const settled = settleShallow(res.state, 10, evaluator, playerId);
    const score = evaluator.evaluateState(settled, playerId);
    const gain = score - baseScore;
    if (gain > 0.35 && gain > bestGain) {
      bestGain = gain;
      best = { cmd, score, nextState: settled };
    }
  }

  // 2b. Copy Leader (Lorenzo de' Medici: perm_copy_played_leader) evaluated by MLP
  for (const inst of player.leaders) {
    if (inst.status !== 'in_hand') continue;
    const def = getLeaderById(inst.leaderId);
    if (!def || def.effect.kind !== 'perm_copy_played_leader') continue;
    if (!checkLeaderRequirement(player, def.requirement)) continue;

    const copyMinGain = state.round <= 4 ? 2.0 : 0.4;
    for (const [oppId, opp] of Object.entries(state.players)) {
      if (oppId === playerId) continue;
      for (const oppL of opp.leaders) {
        if (oppL.status !== 'played') continue;
        const oppDef = getEffectiveLeaderDefinition(oppL);
        if (!oppDef || oppDef.effect.kind === 'perm_copy_played_leader') continue;
        const cmd: BotMoveCommand = {
          move: 'playLeader',
          args: [inst.leaderId, { copiedLeaderId: oppDef.id }],
        };
        const res = applyBotMove(state, playerId, cmd, DET_RNG);
        if (!res.ok) continue;
        const score = evaluator.evaluateState(res.state, playerId);
        const gain = score - baseScore;
        if (gain > copyMinGain && gain > bestGain) {
          bestGain = gain;
          best = { cmd, score, nextState: res.state };
        }
      }
    }
  }

  // 3. Discard unreachable in-hand Leader for 1 Council Privilege
  //    Guard: NEVER blindly dump leaders in R1-R2 (where temporary +2 military
  //    artificially inflates R1 liveScore by +5 VP!). Only consider discarding in
  //    R3+ when shouldDiscardLeader confirms the leader is genuinely unachievable/low-value,
  //    or in R5-R6 when MLP confirms clear positive gain.
  if (state.round >= 3) {
    const evalCtx = createEvaluationContext(state, playerId, {
      difficulty: 'hard',
      archetype: 'balanced',
    });
    const discardMinGain = state.round <= 4 ? 1.4 : 0.4;
    for (const inst of player.leaders) {
      if (inst.status !== 'in_hand') continue;
      const def = getLeaderById(inst.leaderId);
      if (!def) continue;
      if (checkLeaderRequirement(player, def.requirement)) continue;
      // In R3-R4, only discard if baseline achievability check also agrees it's worth discarding
      if (state.round <= 4 && !shouldDiscardLeader(evalCtx, def)) continue;

      const cmd: BotMoveCommand = { move: 'discardLeader', args: [inst.leaderId] };
      const res = applyBotMove(state, playerId, cmd, DET_RNG);
      if (!res.ok) continue;
      const settled = settleShallow(res.state, 10, evaluator, playerId);
      const score = evaluator.evaluateState(settled, playerId);
      const gain = score - baseScore;
      if (gain > discardMinGain && gain > bestGain) {
        bestGain = gain;
        best = { cmd, score, nextState: settled };
      }
    }
  }

  // 4. Este family exchange (1 military -> 2 coins anytime on your turn)
  if (player.familyTileId === 'este' && player.resources.military >= 1) {
    const cmd: BotMoveCommand = { move: 'useEsteExchange', args: [] };
    const res = applyBotMove(state, playerId, cmd, DET_RNG);
    if (res.ok) {
      const score = evaluator.evaluateState(res.state, playerId);
      const gain = score - baseScore;
      // Require meaningful gain so we don't oscillate or burn military needlessly
      if (gain > 0.75 && gain > bestGain) {
        bestGain = gain;
        best = { cmd, score, nextState: res.state };
      }
    }
  }

  return best;
}

/**
 * Generates legal ActionDraft candidates for played Leaders that have a dedicated
 * action space (timing === 'action_space'), which baseline actionGenerator omits.
 */
export function generateLeaderSpaceCandidates(
  state: GameState,
  playerId: string
): ActionDraft[] {
  const player = state.players[playerId];
  if (!player || player.availableWorkers.length === 0) return [];

  const results: ActionDraft[] = [];

  for (const inst of player.leaders) {
    if (inst.status !== 'played') continue;
    const effDef = getEffectiveLeaderDefinition(inst);
    if (!effDef || effDef.timing !== 'action_space') continue;

    for (const workerColor of player.availableWorkers) {
      const baseDraft: ActionDraft = {
        workerColor,
        target: { type: 'leader_space', leaderId: inst.leaderId },
        servantsSpent: 0,
      };
      const baseCheck = validateAction(state, playerId, baseDraft);
      if (baseCheck.isValid) {
        results.push(baseDraft);
        continue;
      }

      const b = baseCheck.actionValueBreakdown;
      const deficit = Math.max(0, b.requiredValue - b.finalValue);
      if (deficit > 0) {
        const needed = deficit * b.servantRatio;
        if (needed <= player.resources.servant) {
          const boosted: ActionDraft = {
            ...baseDraft,
            servantsSpent: needed,
          };
          if (validateAction(state, playerId, boosted).isValid) {
            results.push(boosted);
          }
        }
      }
    }
  }

  return results;
}

/**
 * Returns the tower color(s) with strongest synergy for the player's Family Tile
 * so candidate selection never prunes family-core towers before MLP evaluation.
 */
export function getFamilySynergyColor(
  state: GameState,
  playerId: string
): CardColor | null {
  const player = state.players[playerId];
  if (!player?.familyTileId) return null;

  switch (player.familyTileId) {
    case 'medici':
      return 'character';
    case 'aragonesi':
      return 'territory';
    case 'malatesta':
      return 'venture';
    case 'da_montefeltro':
      return 'building';
    case 'orsini': {
      // Prioritize whichever color has the fewest cards to complete 4-color sets
      let minColor: CardColor = 'territory';
      let minCount = Infinity;
      for (const c of CARD_COLORS) {
        if (player.cards[c].length < minCount) {
          minCount = player.cards[c].length;
          minColor = c;
        }
      }
      return minColor;
    }
    default:
      return null;
  }
}

/**
 * Public-information card-counting & Period-Transition Tempo Bonus.
 * Rewards securing 1st turn order + 5-6+ coins right before rounds where
 * high-impact free-tower-action cards (Period 2: 4/8 Blue cards; Period 3:
 * 7-value ANY-tower bombs in Blue & Purple) are guaranteed or highly likely to flip!
 */
export function computeNextRoundTempoBonus(
  rolledState: GameState,
  startRound: number,
  playerId: string
): number {
  if (rolledState.phase === 'GAME_OVER' || startRound >= 6) return 0;
  const player = rolledState.players[playerId];
  if (!player) return 0;

  const nextRound = startRound + 1;
  const coins = player.resources.coin;

  const turnOrderNext =
    rolledState.round > startRound
      ? rolledState.turnOrder
      : (() => {
          const councilOrder: string[] = [];
          for (const w of rolledState.boardSpaces.councilPalace) {
            if (!councilOrder.includes(w.playerId)) councilOrder.push(w.playerId);
          }
          for (const pid of rolledState.turnOrder) {
            if (!councilOrder.includes(pid)) councilOrder.push(pid);
          }
          return councilOrder;
        })();

  const nextRank = turnOrderNext.indexOf(playerId);
  const isFirst = nextRank === 0;
  const isSecond = nextRank === 1;

  // Period 1 -> Period 2 (entering R3): 4/8 Period 2 Blue cards grant free tower actions
  if (nextRound === 3) {
    let bonus = 0;
    if (isFirst) bonus += 1.6;
    else if (isSecond) bonus += 0.6;
    if (coins >= 5) bonus += 1.4;
    else if (coins >= 4) bonus += 0.6;
    if (isFirst && coins >= 5) bonus += 1.5; // 0 tower tax double-card spike
    return bonus;
  }

  // Period 2 -> Period 3 (entering R5): 7-value ANY-tower bombs in Blue & Purple
  if (nextRound === 5) {
    let bonus = 0;
    if (isFirst) bonus += 2.0;
    else if (isSecond) bonus += 0.8;
    if (coins >= 6) bonus += 1.5;
    else if (coins >= 5) bonus += 0.8;
    if (isFirst && coins >= 6) bonus += 2.0; // Period 3 Turn-1 7-value bomb spike
    return bonus;
  }

  // Exact public-info card-counting for R3->R4 (Period 2) and R5->R6 (Period 3):
  // Count free-tower-action cards not yet seen on board/players/discard (guaranteed next round!)
  if (nextRound === 4 || nextRound === 6) {
    const period = nextRound === 4 ? 2 : 3;
    const seenIds = new Set<string>();
    for (const p of Object.values(rolledState.players)) {
      for (const cid of p.cards.character) seenIds.add(cid);
      for (const cid of p.cards.venture) seenIds.add(cid);
    }
    for (const fl of rolledState.towers.character) {
      if (fl.cardId) seenIds.add(fl.cardId);
    }
    for (const fl of rolledState.towers.venture) {
      if (fl.cardId) seenIds.add(fl.cardId);
    }
    for (const cid of rolledState.discardedBaseCards ?? []) {
      seenIds.add(cid);
    }

    const periodCards = [
      ...getCardsByColorAndPeriod('character', period),
      ...(period === 3 ? getCardsByColorAndPeriod('venture', 3) : []),
    ];
    let remainingFreeTowerBombs = 0;
    for (const card of periodCards) {
      if (seenIds.has(card.id)) continue;
      const hasFreeTower = card.immediateEffects.some(
        (e) => e.kind === 'bonus_tower_action'
      );
      if (hasFreeTower) {
        remainingFreeTowerBombs += period === 3 ? 1.5 : 1.0;
      }
    }

    if (remainingFreeTowerBombs <= 0) return 0;
    const mult = Math.min(2.0, remainingFreeTowerBombs * 0.7);
    let bonus = 0;
    if (isFirst) bonus += 1.2 * mult;
    if (coins >= 5) bonus += 0.9 * mult;
    if (isFirst && coins >= 5) bonus += 1.1 * mult;
    return bonus;
  }

  return 0;
}

/**
 * Smart Leader Draft selector that combines baseline leader value with
 * strong synergy bonuses for the player's already-won Family Tile!
 */
export function decideSmartDraftLeader(
  state: GameState,
  playerId: string
): BotMoveCommand | null {
  if (state.phase !== 'SETUP_DRAFT' || state.setupDraft?.stage !== 'LEADERS') {
    return null;
  }
  const pack = state.setupDraft.leaderPacks[playerId];
  if (!pack || pack.length === 0) return null;

  const player = state.players[playerId];
  const fam = player?.familyTileId;
  const ctx = createEvaluationContext(state, playerId, {
    difficulty: 'hard',
    archetype: 'balanced',
  });

  let bestLeader = pack[0];
  let bestScore = -Infinity;

  for (const leaderId of pack) {
    let score = evaluateDraftLeader(ctx, leaderId);
    const def = getLeaderById(leaderId);
    if (def && fam) {
      const eff = def.effect;
      // Family x Leader synergy bonuses
      if (fam === 'medici') {
        if (
          eff.kind === 'perm_card_coin_discount' ||
          eff.kind === 'perm_no_tower_tax' ||
          (eff.kind === 'once_gain_resources' && (eff.resources.coin ?? 0) > 0)
        ) {
          score += 3.5;
        }
      } else if (fam === 'gonzaga') {
        if (
          (eff.kind === 'once_gain_resources' && (eff.resources.servant ?? 0) > 0) ||
          eff.kind === 'perm_colored_dice_bonus' ||
          eff.kind === 'perm_colored_dice_fixed'
        ) {
          score += 3.5;
        }
      } else if (fam === 'aragonesi') {
        if (
          eff.kind === 'perm_ignore_territory_military' ||
          eff.kind === 'once_bonus_harvest' ||
          (eff.kind === 'perm_on_take_card_gain' && eff.color === 'territory')
        ) {
          score += 3.5;
        }
      } else if (fam === 'malatesta' || fam === 'este') {
        if (
          (eff.kind === 'once_gain_resources' && (eff.resources.military ?? 0) > 0) ||
          (eff.kind === 'perm_on_take_card_gain' && eff.color === 'venture')
        ) {
          score += 3.0;
        }
      } else if (fam === 'da_montefeltro') {
        if (
          eff.kind === 'once_bonus_production' ||
          eff.kind === 'once_council_privilege' ||
          (eff.kind === 'once_gain_resources' &&
            ((eff.resources.wood ?? 0) > 0 || (eff.resources.stone ?? 0) > 0))
        ) {
          score += 3.0;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestLeader = leaderId;
    }
  }

  return { move: 'pickDraftLeader', args: [bestLeader] };
}

/**
 * Colonna Brown Worker Conservation:
 * Brown worker (fixed 3) counts as a DIFFERENT family member, letting Colonna place
 * a 3rd worker in Harvest/Production or double-dip a tower! Penalize wasting Brown
 * early in the round when >= 2 colored dice remain and the space doesn't need Brown's bypass.
 */
export function computeBrownConservationPenalty(
  state: GameState,
  playerId: string,
  draft: ActionDraft
): number {
  if (draft.workerColor !== 'brown') return 0;
  const player = state.players[playerId];
  if (!player) return 0;

  const coloredLeft = player.availableWorkers.filter(
    (w) => w === 'black' || w === 'white' || w === 'orange'
  ).length;
  if (coloredLeft < 2) return 0;

  // Check if this placement actually leverages Brown's "different family member" superpower
  const t = draft.target;
  if (t.type === 'harvest') {
    const hasOwn =
      state.boardSpaces.harvestSingle?.playerId === playerId ||
      state.boardSpaces.harvestMulti.some((w) => w.playerId === playerId);
    if (hasOwn) return 0;
  } else if (t.type === 'production') {
    const hasOwn =
      state.boardSpaces.productionSingle?.playerId === playerId ||
      state.boardSpaces.productionMulti.some((w) => w.playerId === playerId);
    if (hasOwn) return 0;
  } else if (t.type === 'tower') {
    const floors =
      t.color === 'special'
        ? (state.specialTower ?? [])
        : state.towers[t.color];
    const hasOwnColored = floors.some(
      (fl) =>
        fl.worker?.playerId === playerId &&
        fl.worker.workerColor !== 'neutral' &&
        fl.worker.workerColor !== 'brown'
    );
    if (hasOwnColored) return 0;
  }

  // Otherwise, gently prefer spending a regular colored die first and saving Brown!
  return -1.3;
}

/**
 * Single-Space Denial:
 * When the scarce Single Harvest or Single Production space is still empty,
 * strictly prefer occupying it over the Multi (-3) arch space to deny opponents!
 */
export function computeSingleSpaceDenialPenalty(
  state: GameState,
  draft: ActionDraft
): number {
  if (
    draft.target.type === 'harvest' &&
    draft.target.isMulti &&
    state.boardSpaces.harvestSingle === null
  ) {
    return -2.5;
  }
  if (
    draft.target.type === 'production' &&
    draft.target.isMulti &&
    state.boardSpaces.productionSingle === null
  ) {
    return -2.5;
  }
  return 0;
}

/**
 * Resource-Unlock Lookahead:
 * Checks whether redeeming a resource token (coin/wood/stone/servant) or using Este
 * (1 military -> 2 coins) unlocks a NEW tower card that beats the best currently-affordable move!
 */
export function findResourceUnlockFreeAction(
  state: GameState,
  playerId: string,
  bestCurrentMainScore: number,
  evaluator: StateEvaluator
): { cmd: BotMoveCommand; score: number; nextState: GameState } | null {
  if (state.phase !== 'ACTION' || state.turnMainActionDone || state.pendingActions.length > 0) {
    return null;
  }
  const player = state.players[playerId];
  if (!player) return null;

  const freeUnlockCandidates: BotMoveCommand[] = [];

  // 1. Este 1 military -> 2 coins
  if (player.familyTileId === 'este' && player.resources.military >= 1) {
    freeUnlockCandidates.push({ move: 'useEsteExchange', args: [] });
  }

  // 2. Resource/military-giving special tokens (coins / wood / stone / servants / military)
  const tokens = player.specialTokens ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const tid = tokens[i];
    if (!tid || tid === '__hidden__') continue;
    const def = getSpecialTokenById(tid);
    if (!def) continue;
    if (def.effect.kind === 'gain_resources') {
      const r = def.effect.resources;
      if (
        (r.coin ?? 0) > 0 ||
        (r.wood ?? 0) > 0 ||
        (r.stone ?? 0) > 0 ||
        (r.servant ?? 0) > 0 ||
        (r.military ?? 0) > 0
      ) {
        freeUnlockCandidates.push({ move: 'redeemSpecialToken', args: [i, 0] });
      }
    } else if (def.effect.kind === 'choice_resources') {
      for (let c = 0; c < def.effect.options.length; c++) {
        freeUnlockCandidates.push({ move: 'redeemSpecialToken', args: [i, c] });
      }
    }
  }

  // 3. Selling 1 unplayable in-hand Leader -> Council Privilege (e.g. +1 wood +1 stone
  //    to buy a monster card like #136 ??蝒必 0->12 military!). Uses a strict higher
  //    margin so leaders are ONLY sold early when unlocking a truly game-changing card.
  const leaderUnlockMinDelta = state.round <= 2 ? 3.5 : 2.0;
  for (const inst of player.leaders) {
    if (inst.status !== 'in_hand') continue;
    const def = getLeaderById(inst.leaderId);
    if (!def || checkLeaderRequirement(player, def.requirement)) continue;
    freeUnlockCandidates.push({ move: 'discardLeader', args: [inst.leaderId] });
  }

  if (freeUnlockCandidates.length === 0) return null;

  // Baseline set of tower targets currently affordable + apples-to-apples best afterstate score
  const baseCtx = createEvaluationContext(state, playerId, {
    difficulty: 'hard',
    archetype: 'balanced',
  });
  const baseCands = generateMainActionCandidates(baseCtx);
  const baseTowerKeys = new Set(
    baseCands
      .filter((d) => d.target.type === 'tower')
      .map((d) =>
        d.target.type === 'tower' ? `${d.target.color}:${d.target.floor}` : ''
      )
  );

  // Evaluate best currently-affordable move on the SAME afterstate scale as unlocked cards
  let bestBaseAfterstate = -Infinity;
  const seenBaseTargets = new Set<string>();
  for (const d of baseCands) {
    const tk = JSON.stringify(d.target);
    if (seenBaseTargets.has(tk)) continue;
    seenBaseTargets.add(tk);
    const r = applyBotMove(state, playerId, { move: 'placeWorker', args: [d] }, DET_RNG);
    if (!r.ok) continue;
    const settled = settleShallow(r.state, 10, evaluator, playerId, 1);
    const sc = evaluator.evaluateState(settled, playerId);
    if (sc > bestBaseAfterstate) bestBaseAfterstate = sc;
    if (seenBaseTargets.size >= 8) break;
  }

  const baselineRef =
    bestBaseAfterstate > -Infinity ? bestBaseAfterstate : bestCurrentMainScore;

  let bestUnlock: { cmd: BotMoveCommand; score: number; nextState: GameState } | null = null;
  let bestScore = baselineRef + 1.2; // Must clearly beat best currently-affordable move on same scale

  for (const freeCmd of freeUnlockCandidates) {
    const isLeaderDiscard = freeCmd.move === 'discardLeader';
    const requiredFloor = isLeaderDiscard
      ? baselineRef + leaderUnlockMinDelta
      : baselineRef + 1.2;

    const freeRes = applyBotMove(state, playerId, freeCmd, DET_RNG);
    if (!freeRes.ok) continue;

    // If discardLeader created a COUNCIL_PRIVILEGE, test each resource privilege option
    const postFreeStates: GameState[] = [];
    if (
      isLeaderDiscard &&
      freeRes.state.pendingActions[0]?.type === 'COUNCIL_PRIVILEGE'
    ) {
      for (const priv of ['wood_stone', 'coins', 'servants', 'military'] as CouncilPrivilegeOptionId[]) {
        const pr = applyBotMove(
          freeRes.state,
          playerId,
          { move: 'chooseCouncilPrivilege', args: [[priv]] },
          DET_RNG
        );
        if (pr.ok) postFreeStates.push(pr.state);
      }
    } else {
      postFreeStates.push(freeRes.state);
    }

    for (const unlockedState of postFreeStates) {
      const afterCtx = createEvaluationContext(unlockedState, playerId, {
        difficulty: 'hard',
        archetype: 'balanced',
      });
      const newTowerDrafts = generateMainActionCandidates(afterCtx).filter(
        (d) =>
          d.target.type === 'tower' &&
          !baseTowerKeys.has(`${d.target.color}:${d.target.floor}`)
      );
      if (newTowerDrafts.length === 0) continue;

      for (const draft of newTowerDrafts.slice(0, 4)) {
        const stepRes = applyBotMove(
          unlockedState,
          playerId,
          { move: 'placeWorker', args: [draft] },
          DET_RNG
        );
        if (!stepRes.ok) continue;
        const settled = settleShallow(stepRes.state, 10, evaluator, playerId, 1);
        const score = evaluator.evaluateState(settled, playerId);
        if (score > requiredFloor && score > bestScore) {
          bestScore = score;
          bestUnlock = { cmd: freeCmd, score, nextState: freeRes.state };
        }
      }
    }
  }

  return bestUnlock;
}

/**
 * Public-information Special Token pool counting (fixed 30-token deck):
 * Subtracts all publicly discarded tokens, all slotted tokens, and player's own
 * held tokens from the 30-token pool to compute the exact expected value of
 * drawing a fresh Special Token right now!
 */
export function estimateRemainingSpecialTokenEv(
  state: GameState,
  playerId: string
): number {
  const knownIds = new Set<string>();
  for (const tid of state.specialTokenDiscard ?? []) {
    if (tid && tid !== '__hidden__') knownIds.add(tid);
  }
  for (const p of Object.values(state.players)) {
    for (const tid of Object.values(p.slottedSpecialTokens ?? {})) {
      if (tid && tid !== '__hidden__') knownIds.add(tid);
    }
  }
  for (const tid of state.players[playerId]?.specialTokens ?? []) {
    if (tid && tid !== '__hidden__') knownIds.add(tid);
  }

  let sumVal = 0;
  let remainingCount = 0;
  for (const def of SPECIAL_TOKENS) {
    if (knownIds.has(def.id)) continue;
    sumVal += classifySpecialToken(def.id).intrinsicValue;
    remainingCount++;
  }

  if (remainingCount === 0) return 2.2;
  // Scale slightly above intrinsicValue to reflect flexibility / 5th-tower payment value
  return (sumVal / remainingCount) * 1.15;
}

