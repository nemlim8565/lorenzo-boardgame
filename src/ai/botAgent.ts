import { getCardById } from '../engine/cards';
import {
  checkLeaderRequirement,
  getEffectiveLeaderDefinition,
  getLeaderById,
} from '../engine/leaders';
import {
  applyResourceGainPenalties,
  calculateActionValue,
  getEffectiveBaseDieValue,
  hasNoTowerFloorBonus,
} from '../engine/modifiers';
import { resolveBonusTowerAction } from '../engine/reducers';
import type {
  BotConfig,
  CardColor,
  ColoredDie,
  CostDiscount,
  CouncilPrivilegeOptionId,
  GameState,
  ResourceBundle,
  ResourceType,
  RngFn,
} from '../engine/types';
import { validateBonusTowerAction } from '../engine/validators';
import {
  generateBonusHarvestBreakpoints,
  generateBonusProductionBreakpoints,
  generateBonusTowerCandidates,
  generateMainActionCandidates,
} from './actionGenerator';
import {
  chooseBestCouncilPrivileges,
  createEvaluationContext,
  estimateHarvestEvpAtValue,
  evaluateActionCandidate,
  evaluateCardValue,
  evaluateDraftLeader,
  evaluatePersonalBonusTile,
  evaluateResourceDeltaEvp,
  evaluateVaticanDecision,
  pickBestLeaderToCopy,
  shouldDiscardLeader,
  solveOptimalProductionChoices,
} from './evaluator';
import type {
  BotDecisionOptions,
  BotMoveCommand,
  EvaluationContext,
  ScoredCandidate,
} from './types';
import { COUNCIL_PRIVILEGE_ORDER } from './weights';

export const MAX_LEADER_ACTIONS_PER_TURN = 6;

function softmaxPick<T>(
  scored: ScoredCandidate<T>[],
  temperature: number,
  rng: RngFn,
  topK?: number
): T {
  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const pool = topK ? sorted.slice(0, Math.min(topK, sorted.length)) : sorted;
  if (pool.length === 1 || temperature <= 0.05) {
    return pool[0].item;
  }

  const maxScore = pool[0].score;
  const weights = pool.map((c) => Math.exp((c.score - maxScore) / temperature));
  const total = weights.reduce((s, w) => s + w, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return pool[0].item;
  }

  let threshold = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    threshold -= weights[i];
    if (threshold <= 0) {
      return pool[i].item;
    }
  }
  return pool[0].item;
}

/**
 * 評估並決定是否執行落子前（pre）或落子後（post）領袖自由行動
 */
function decideLeaderFreeAction(
  ctx: EvaluationContext,
  phase: 'pre' | 'post'
): BotMoveCommand | null {
  const { state, botId, player } = ctx;
  if (player.leaders.length === 0) return null;

  // 1. 檢查手牌中已達成門檻的領袖是否值得立刻打出
  for (const inst of player.leaders) {
    if (inst.status !== 'in_hand') continue;
    const def = getLeaderById(inst.leaderId);
    if (!def) continue;
    if (!checkLeaderRequirement(player, def.requirement)) continue;

    if (def.effect.kind === 'perm_copy_played_leader') {
      const bestTarget = pickBestLeaderToCopy(ctx);
      // 場上已有值得複製的領袖才打出（第 5-6 輪放寬門檻，前期至少 >= 4 eVP）
      const threshold = ctx.round >= 5 ? 1.5 : 4.0;
      if (bestTarget && bestTarget.value >= threshold) {
        return {
          move: 'playLeader',
          args: [inst.leaderId, { copiedLeaderId: bestTarget.leaderId }],
        };
      }
      continue;
    }

    // 永久增益或每輪一次領袖在達標時（落子前一律打出；落子後對高價值永久或可立刻啟動者打出）
    if (phase === 'pre') {
      return { move: 'playLeader', args: [inst.leaderId] };
    }
    // post-action：落子後若剛達標每輪一次型、或教廷前達標教廷加分型，立即打出
    if (
      def.timing === 'once_per_round' ||
      def.effect.kind === 'perm_vatican_support_bonus_vp'
    ) {
      return { move: 'playLeader', args: [inst.leaderId] };
    }
  }

  // 2. 檢查已打出且本輪尚未使用的每輪一次領袖
  for (const inst of player.leaders) {
    if (inst.status !== 'played' || inst.usedThisRound) continue;
    const effDef = getEffectiveLeaderDefinition(inst);
    if (!effDef || effDef.timing !== 'once_per_round') continue;

    const eff = effDef.effect;
    if (eff.kind === 'once_gain_resources' || eff.kind === 'once_council_privilege') {
      return { move: 'activateLeader', args: [inst.leaderId] };
    }

    if (eff.kind === 'once_raffaello_exchange') {
      if (player.resources.coin >= 1 || player.resources.vp >= 1) {
        return { move: 'activateLeader', args: [inst.leaderId] };
      }
      continue;
    }

    if (eff.kind === 'once_set_colored_die_to_six') {
      // 僅在落子前將手中尚未派出且目前點數最低 (< 6) 的有色骰設為 6
      if (phase === 'pre') {
        const coloredAvailable = player.availableWorkers.filter(
          (w): w is ColoredDie => w !== 'neutral' && w !== 'brown'
        );
        if (coloredAvailable.length > 0) {
          let weakest: ColoredDie | null = null;
          let weakestVal = 6;
          for (const die of coloredAvailable) {
            const val = getEffectiveBaseDieValue(state, botId, die);
            if (val < weakestVal) {
              weakestVal = val;
              weakest = die;
            }
          }
          if (weakest !== null) {
            return {
              move: 'activateLeader',
              args: [inst.leaderId, { dieColor: weakest }],
            };
          }
        }
      }
      continue;
    }

    if (eff.kind === 'once_bonus_harvest') {
      // 確認至少可達 1 點且具正效益才啟動，避免啟動後立刻被迫放棄
      const bps = generateBonusHarvestBreakpoints(ctx, eff.baseValue);
      let bestNet = -Infinity;
      for (const s of bps) {
        const bd = calculateActionValue(state, botId, {
          overrideBaseValue: eff.baseValue,
          target: { type: 'harvest', isMulti: false },
          servantsSpent: s,
        });
        if (bd.finalValue < 1) continue;
        const gainEvp = estimateHarvestEvpAtValue(ctx, bd.finalValue);
        const costEvp = s > 0 ? -evaluateResourceDeltaEvp(ctx, { servant: -s }) : 0;
        const net = gainEvp - costEvp;
        if (net > bestNet) bestNet = net;
      }
      if (bestNet > 0.2) {
        return { move: 'activateLeader', args: [inst.leaderId] };
      }
      continue;
    }

    if (eff.kind === 'once_bonus_production') {
      const bps = generateBonusProductionBreakpoints(ctx, eff.baseValue);
      let bestNet = -Infinity;
      for (const s of bps) {
        const bd = calculateActionValue(state, botId, {
          overrideBaseValue: eff.baseValue,
          target: { type: 'production', isMulti: false },
          servantsSpent: s,
        });
        if (bd.finalValue < 1) continue;
        const plan = solveOptimalProductionChoices(ctx, bd.finalValue, s);
        const costEvp = s > 0 ? -evaluateResourceDeltaEvp(ctx, { servant: -s }) : 0;
        const net = plan.netEvp - costEvp;
        if (net > bestNet) bestNet = net;
      }
      if (bestNet > 0.2) {
        return { move: 'activateLeader', args: [inst.leaderId] };
      }
      continue;
    }
  }

  // 3. 僅於落子前評估智慧棄牌換議會特權（Standard / Hard）
  if (phase === 'pre' && ctx.diffParams.useSmartDiscard) {
    for (const inst of player.leaders) {
      if (inst.status !== 'in_hand') continue;
      const def = getLeaderById(inst.leaderId);
      if (!def) continue;
      // 已達門檻者不棄（除了場上無人可複製且已是最後一輪的羅倫佐）
      if (
        checkLeaderRequirement(player, def.requirement) &&
        def.effect.kind !== 'perm_copy_played_leader'
      ) {
        continue;
      }
      if (def.effect.kind === 'perm_copy_played_leader') {
        const copyable = pickBestLeaderToCopy(ctx);
        if (!copyable && ctx.round === 6 && player.availableWorkers.length <= 2) {
          return { move: 'discardLeader', args: [inst.leaderId] };
        }
        continue;
      }
      if (shouldDiscardLeader(ctx, def)) {
        return { move: 'discardLeader', args: [inst.leaderId] };
      }
    }
  }

  return null;
}

/**
 * 處理 BONUS_TOWER_ACTION 待辦項目
 */
function decideBonusTowerAction(
  ctx: EvaluationContext,
  payload: {
    allowedColors: CardColor[];
    baseValue: number;
    discount?: CostDiscount;
    allowSpecialTower?: boolean;
  }
): BotMoveCommand {
  const candidates = generateBonusTowerCandidates(ctx, payload);
  if (candidates.length === 0) {
    return { move: 'declinePendingAction', args: [] };
  }

  let bestSel = candidates[0];
  let bestScore = -Infinity;

  for (const sel of candidates) {
    const floorObj =
      sel.color === 'special'
        ? ctx.state.specialTower?.[sel.floor - 1]
        : ctx.state.towers[sel.color][sel.floor - 1];
    if (!floorObj) continue;
    const card = floorObj.cardId ? getCardById(floorObj.cardId) : undefined;
    if (!card) continue;

    let score = 0;
    if (ctx.diffParams.useDryRun) {
      const dry = resolveBonusTowerAction(ctx.state, ctx.botId, sel, () => 0.5);
      if (!dry.ok) continue;
      const afterP = dry.state.players[ctx.botId];
      const delta: ResourceBundle = {};
      for (const r of [
        'wood',
        'stone',
        'servant',
        'coin',
        'vp',
        'military',
        'faith',
      ] as ResourceType[]) {
        const d = afterP.resources[r] - ctx.player.resources[r];
        if (d !== 0) delta[r] = d;
      }
      score =
        evaluateResourceDeltaEvp(ctx, delta) +
        evaluateCardValue(ctx, card, { includeImmediate: false });
      // 若觸發更多連鎖特權／獎勵
      const addedPa =
        dry.state.pendingActions.length - (ctx.state.pendingActions.length - 1);
      if (addedPa > 0) {
        score += addedPa * 1.8;
      }
    } else {
      const val = validateBonusTowerAction(ctx.state, ctx.botId, payload, sel);
      if (!val.isValid) continue;
      const negCost: ResourceBundle = {};
      for (const [k, v] of Object.entries(val.totalCost)) {
        if (v) negCost[k as ResourceType] = -v;
      }
      if (sel.servantsSpent > 0) {
        negCost.servant = (negCost.servant ?? 0) - sel.servantsSpent;
      }
      const floorBonusEvp =
        floorObj.floorBonus && !hasNoTowerFloorBonus(ctx.state, ctx.botId)
          ? evaluateResourceDeltaEvp(
              ctx,
              applyResourceGainPenalties(ctx.state, ctx.botId, floorObj.floorBonus)
            )
          : 0;
      score =
        evaluateCardValue(ctx, card, { includeImmediate: true }) +
        floorBonusEvp +
        evaluateResourceDeltaEvp(ctx, negCost);
    }

    if (score > bestScore) {
      bestScore = score;
      bestSel = sel;
    }
  }

  // 若免費拿卡淨效益為正（或微負但不虧太多），執行拿卡；否則放棄保留資源
  if (bestScore > 0.1) {
    return { move: 'resolveBonusTowerAction', args: [bestSel] };
  }
  return { move: 'declinePendingAction', args: [] };
}

/**
 * 處理 BONUS_HARVEST 待辦項目
 */
function decideBonusHarvest(
  ctx: EvaluationContext,
  baseValue: number
): BotMoveCommand {
  const breakpoints = generateBonusHarvestBreakpoints(ctx, baseValue);
  if (breakpoints.length === 0) {
    return { move: 'declinePendingAction', args: [] };
  }

  let bestServants = -1;
  let bestNet = 0; // 放棄為 0 eVP 基準

  for (const s of breakpoints) {
    const bd = calculateActionValue(ctx.state, ctx.botId, {
      overrideBaseValue: baseValue,
      target: { type: 'harvest', isMulti: false },
      servantsSpent: s,
    });
    if (bd.finalValue < 1) continue;
    const gainEvp = estimateHarvestEvpAtValue(ctx, bd.finalValue);
    const costEvp = s > 0 ? -evaluateResourceDeltaEvp(ctx, { servant: -s }) : 0;
    const net = gainEvp - costEvp;
    if (net > bestNet) {
      bestNet = net;
      bestServants = s;
    }
  }

  if (bestServants >= 0) {
    return { move: 'resolveBonusHarvest', args: [{ servantsSpent: bestServants }] };
  }
  return { move: 'declinePendingAction', args: [] };
}

/**
 * 處理 BONUS_PRODUCTION 待辦項目
 */
function decideBonusProduction(
  ctx: EvaluationContext,
  baseValue: number
): BotMoveCommand {
  const breakpoints = generateBonusProductionBreakpoints(ctx, baseValue);
  if (breakpoints.length === 0) {
    return { move: 'declinePendingAction', args: [] };
  }

  let bestServants = -1;
  let bestChoices: Record<string, number | null> = {};
  let bestNet = 0;

  for (const s of breakpoints) {
    const bd = calculateActionValue(ctx.state, ctx.botId, {
      overrideBaseValue: baseValue,
      target: { type: 'production', isMulti: false },
      servantsSpent: s,
    });
    if (bd.finalValue < 1) continue;
    const plan = solveOptimalProductionChoices(ctx, bd.finalValue, s);
    const costEvp = s > 0 ? -evaluateResourceDeltaEvp(ctx, { servant: -s }) : 0;
    const net = plan.netEvp - costEvp;
    if (net > bestNet) {
      bestNet = net;
      bestServants = s;
      bestChoices = plan.choices;
    }
  }

  if (bestServants >= 0) {
    return {
      move: 'resolveBonusProduction',
      args: [{ servantsSpent: bestServants, productionChoices: bestChoices }],
    };
  }
  return { move: 'declinePendingAction', args: [] };
}

/**
 * 判斷目前狀態是否輪到指定 Bot 行動
 */
export function isBotsTurnToAct(state: GameState, botId: string): boolean {
  if (!state.players[botId]) return false;
  if (state.phase === 'GAME_OVER' || state.phase === 'LOBBY') return false;

  // 最高優先：跨玩家互動回應佇列（隊首對手必須回應）
  if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    return state.opponentResponseQueue[0].targetPlayerId === botId;
  }

  if (state.phase === 'SETUP_DRAFT' && state.setupDraft) {
    if (state.setupDraft.stage === 'BONUS_TILE') {
      return (
        state.setupDraft.bonusTileOrder[state.setupDraft.bonusTileTurnIndex] ===
        botId
      );
    }
    if (state.setupDraft.stage === 'FAMILY_AUCTION') {
      if (state.pendingActions.length > 0) {
        return state.pendingActions[0].playerId === botId;
      }
      return state.setupDraft.familyAuction?.activeBidderId === botId;
    }
    if (state.setupDraft.stage === 'LEADERS') {
      return state.setupDraft.leaderPendingPicks[botId] === null;
    }
    return false;
  }

  if (state.pendingActions.length > 0) {
    return state.pendingActions[0].playerId === botId;
  }

  if (state.phase === 'ACTION') {
    return state.turnOrder[state.currentPlayerIndex] === botId;
  }

  return false;
}

/**
 * 統一純函式 AI 決策核心入口
 * 嚴格依規格書第 3 節 6 層優先順序覆蓋全部 9 種決策節點
 */
export function decideNextBotMove(
  state: GameState,
  botId: string,
  config: BotConfig,
  rng: RngFn = Math.random,
  options: BotDecisionOptions = {}
): BotMoveCommand | null {
  if (!isBotsTurnToAct(state, botId)) {
    return null;
  }

  const ctx = createEvaluationContext(state, botId, config);

  // 優先級 1：跨玩家互動回應佇列（#155/#156/#158/#160/#163/#165/#167）
  if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    const task = state.opponentResponseQueue[0];
    if (task.targetPlayerId !== botId) return null;
    if (task.kind === 'DISCARD_CARD_CHOICE' && task.allowedColors) {
      const [c1, c2] = task.allowedColors;
      const owned = [...ctx.player.cards[c1], ...ctx.player.cards[c2]];
      let worstCardId = owned[0];
      let lowestVal = Infinity;
      for (const cid of owned) {
        const card = getCardById(cid);
        const val = card ? evaluateCardValue(ctx, card, { includeImmediate: false }) : 0;
        if (val < lowestVal) {
          lowestVal = val;
          worstCardId = cid;
        }
      }
      return {
        move: 'resolveOpponentResponse',
        args: [{ kind: 'discard_card', cardId: worstCardId }],
      };
    }
    if (task.kind === 'PAY_RESOURCE_OR_VP' && task.resourceOption) {
      const { resource, amount } = task.resourceOption;
      if (ctx.player.resources[resource] >= amount) {
        return { move: 'resolveOpponentResponse', args: [{ kind: 'pay_resource' }] };
      }
      return { move: 'resolveOpponentResponse', args: [{ kind: 'pay_vp' }] };
    }
    if (task.kind === 'GIVE_ANY_RESOURCE_BUNDLE') {
      const amount = task.tributeAmount ?? 1;
      const basicTypes = ['wood', 'stone', 'coin', 'servant'] as const;
      const fullPool = basicTypes.filter((r) => ctx.player.resources[r] >= amount);
      const pool =
        fullPool.length > 0
          ? fullPool
          : basicTypes.filter((r) => ctx.player.resources[r] > 0);
      const chosen = pool[0] ?? 'coin';
      return {
        move: 'resolveOpponentResponse',
        args: [{ kind: 'give_resource', resource: chosen }],
      };
    }
  }

  // 優先級 2：進階開局 - 個人獎勵板塊挑選
  if (
    state.phase === 'SETUP_DRAFT' &&
    state.setupDraft?.stage === 'BONUS_TILE'
  ) {
    const avail = state.setupDraft.availableBonusTileIds;
    if (avail.length === 0) return null;
    const scored = avail.map((tileId) => ({
      item: tileId,
      score: evaluatePersonalBonusTile(ctx, tileId),
    }));
    const picked = softmaxPick(
      scored,
      config.difficulty === 'easy' ? 2.5 : 0.2,
      rng
    );
    return { move: 'selectPersonalBonusTile', args: [picked] };
  }

  // 優先級 2b：斯福爾扎拍賣完畢立刻免費打出 1 張領袖（須於進入 LEADERS 輪抽前處理）
  if (
    state.phase === 'SETUP_DRAFT' &&
    state.setupDraft?.stage === 'FAMILY_AUCTION' &&
    state.pendingActions[0]?.type === 'FREE_PLAY_LEADER' &&
    state.pendingActions[0].playerId === botId
  ) {
    const allowed = state.pendingActions[0].payload.allowedLeaderIds as string[] | undefined;
    const pick = ctx.player.leaders.find(
      (l) => l.status === 'in_hand' && (!allowed || allowed.includes(l.leaderId))
    );
    if (pick) {
      return { move: 'resolveFreePlayLeader', args: [pick.leaderId] };
    }
  }

  // 優先級 2b：文藝復興家族 - 家族板塊開局拍賣
  if (
    state.phase === 'SETUP_DRAFT' &&
    state.setupDraft?.stage === 'FAMILY_AUCTION' &&
    state.setupDraft.familyAuction &&
    state.pendingActions.length === 0
  ) {
    const slots = state.setupDraft.familyAuction.slots;
    const emptyIdx = slots.findIndex((s) => s.bidderPlayerId === null);
    if (emptyIdx !== -1) {
      return { move: 'placeAuctionBid', args: [emptyIdx, 0] };
    }
    let bestSlot = -1;
    let lowestRow = 99;
    slots.forEach((s, idx) => {
      if (s.bidRowIndex !== null && s.bidRowIndex < 5 && s.bidRowIndex < lowestRow) {
        lowestRow = s.bidRowIndex;
        bestSlot = idx;
      }
    });
    if (bestSlot !== -1) {
      return { move: 'placeAuctionBid', args: [bestSlot, lowestRow + 1] };
    }
    return null;
  }

  // 優先級 3：進階開局 - 領袖卡私密輪抽
  if (state.phase === 'SETUP_DRAFT' && state.setupDraft?.stage === 'LEADERS') {
    const pack = state.setupDraft.leaderPacks[botId] ?? [];
    if (pack.length === 0) return null;
    const scored = pack.map((leaderId) => ({
      item: leaderId,
      score: evaluateDraftLeader(ctx, leaderId),
    }));
    const picked = softmaxPick(
      scored,
      config.difficulty === 'easy' ? 3.5 : 0.3,
      rng
    );
    return { move: 'pickDraftLeader', args: [picked] };
  }

  // 優先級 4：頂端 PendingAction 處理
  if (state.pendingActions.length > 0) {
    const pa = state.pendingActions[0];
    if (pa.playerId !== botId) return null;

    switch (pa.type) {
      case 'COUNCIL_PRIVILEGE': {
        const count = Number(pa.payload.count ?? 1);
        const mustBeDifferent = Boolean(pa.payload.mustBeDifferent ?? true);
        const { choices } = chooseBestCouncilPrivileges(
          ctx,
          count,
          mustBeDifferent
        );
        return { move: 'chooseCouncilPrivilege', args: [choices] };
      }

      case 'BONUS_TOWER_ACTION': {
        return decideBonusTowerAction(ctx, {
          allowedColors: (pa.payload.allowedColors as CardColor[]) ?? [],
          baseValue: Number(pa.payload.baseValue ?? 1),
          discount: pa.payload.discount as CostDiscount | undefined,
          allowSpecialTower:
            typeof pa.payload.allowSpecialTower === 'boolean'
              ? pa.payload.allowSpecialTower
              : undefined,
        });
      }

      case 'BONUS_HARVEST': {
        return decideBonusHarvest(ctx, Number(pa.payload.baseValue ?? 1));
      }

      case 'BONUS_PRODUCTION': {
        return decideBonusProduction(ctx, Number(pa.payload.baseValue ?? 1));
      }

      case 'VATICAN_DECISION': {
        const support = evaluateVaticanDecision(ctx);
        return { move: 'vaticanDecision', args: [support] };
      }

      case 'FREE_PLAY_LEADER': {
        const allowed = pa.payload.allowedLeaderIds as string[] | undefined;
        const pick = ctx.player.leaders.find(
          (l) => l.status === 'in_hand' && (!allowed || allowed.includes(l.leaderId))
        );
        if (pick) {
          return { move: 'resolveFreePlayLeader', args: [pick.leaderId] };
        }
        return { move: 'declinePendingAction', args: [] };
      }

      case 'GONZAGA_ROUND_END_TAKE': {
        return { move: 'resolveGonzagaRoundEndTake', args: [null] };
      }

      case 'SLOT_SPECIAL_TOKEN': {
        return {
          move: 'resolveHorPendingAction',
          args: [{ tokenIndex: (ctx.player.specialTokens?.length ?? 0) > 0 ? 0 : -1 }],
        };
      }

      case 'TAKE_DISCARDED_BASE_CARD': {
        const firstCard = state.discardedBaseCards?.[0] ?? null;
        return {
          move: 'resolveHorPendingAction',
          args: [{ cardId: firstCard }],
        };
      }

      case 'ACTIVATE_EXTRA_CARD_FREE': {
        const tc = pa.payload.targetColor as
          | 'building'
          | 'territory'
          | 'building_or_territory';
        const ex = pa.payload.excludeCardId as string | undefined;
        const pool =
          tc === 'building_or_territory'
            ? [...ctx.player.cards.building, ...ctx.player.cards.territory]
            : (ctx.player.cards[tc] ?? []);
        const cand = pool.find((id) => id !== ex) ?? null;
        return { move: 'resolveHorPendingAction', args: [{ cardId: cand }] };
      }

      case 'TORQUEMADA_DISCARD_CHAR': {
        const cid = ctx.player.cards.character[0];
        return { move: 'resolveHorPendingAction', args: [{ cardId: cid }] };
      }

      case 'BRAMANTE_MODE_CHOICE': {
        return { move: 'resolveHorPendingAction', args: [{ mode: 'production' }] };
      }

      case 'BEATRICE_EXCHANGE_CHOICE': {
        return {
          move: 'resolveHorPendingAction',
          args: [{ choice: 'vp', tokenIndex: 0 }],
        };
      }

      case 'REDEEM_SPECIAL_TOKEN_CHOICE': {
        return { move: 'resolveHorPendingAction', args: [{ keepIndex: 0 }] };
      }

      case 'SLOTTED_TOKEN_CHOICE': {
        return { move: 'resolveHorPendingAction', args: [{ choiceIndex: 0 }] };
      }

      case 'VISCONTI_ACTIVATE_TOKEN': {
        const nextTok = ctx.player.viscontiTokens?.find((t) => !t.activated);
        return {
          move: 'resolveHorPendingAction',
          args: [{ tokenId: nextTok?.id ?? 'visconti_coins' }],
        };
      }

      case 'RAFFAELLO_EXCHANGE_CHOICE': {
        const mode = ctx.player.resources.coin >= 1 ? 'coin_to_vp' : 'vp_to_coins';
        return { move: 'resolveHorPendingAction', args: [{ mode }] };
      }

      case 'BORROW_OPPONENT_ACTION': {
        const mode = pa.payload.mode === 'harvest' ? 'harvest' : 'production';
        const opps = state.turnOrder
          .filter((pid) => pid !== botId)
          .filter((pid) =>
            mode === 'production'
              ? state.players[pid].cards.building.length > 0
              : state.players[pid].cards.territory.length > 0
          );
        if (opps.length > 0) {
          return {
            move: 'resolveHorPendingAction',
            args: [{ targetPlayerId: opps[0], servantsSpent: 0 }],
          };
        }
        return { move: 'declinePendingAction', args: [] };
      }

      case 'DISCARD_OWN_CARD_FOR_VP': {
        const targetKind = pa.payload.target as 'character' | 'played_leader';
        if (targetKind === 'character' && ctx.player.cards.character.length > 0 && state.round >= 5) {
          return {
            move: 'resolveHorPendingAction',
            args: [{ cardId: ctx.player.cards.character[0] }],
          };
        }
        return { move: 'resolveHorPendingAction', args: [{ skip: true }] };
      }

      case 'EMPTY_MARKET_OR_PRIVILEGE': {
        const maxSlots = state.turnOrder.length >= 4 ? 4 : 2;
        const emptyIdx = Array.from({ length: maxSlots }, (_, i) => i).find(
          (i) => state.boardSpaces.market[i] === null
        );
        return {
          move: 'resolveHorPendingAction',
          args: [{ choice: emptyIdx !== undefined ? `market_${emptyIdx}` : 'privilege' }],
        };
      }

      case 'COPY_OWN_TERRITORY_HARVEST': {
        const ex = pa.payload.excludeCardId as string | undefined;
        const cand = ctx.player.cards.territory.find((cid) => cid !== ex) ?? '';
        return { move: 'resolveHorPendingAction', args: [{ cardId: cand }] };
      }

      case 'KS9_FREE_CHARACTER_FROM_BOARD': {
        const fl = state.towers.character.find((f) => f.cardId !== null);
        return {
          move: 'resolveHorPendingAction',
          args: [{ floor: fl?.floor ?? 1 }],
        };
      }

      case 'COPY_OPPONENT_CHAR_IMMEDIATE': {
        return { move: 'resolveHorPendingAction', args: [{ cardId: '' }] };
      }

      case 'COPY_OWN_VENTURE_IMMEDIATE': {
        return { move: 'resolveHorPendingAction', args: [{ cardId: '' }] };
      }

      default:
        return { move: 'declinePendingAction', args: [] };
    }
  }

  const leaderActionsUsed = options.leaderActionsUsedThisTurn ?? 0;

  // 優先級 5：已完成主落子（turnMainActionDone === true），評估領袖或結束回合
  if (state.phase === 'ACTION' && state.turnMainActionDone) {
    if (leaderActionsUsed < MAX_LEADER_ACTIONS_PER_TURN) {
      const postLeader = decideLeaderFreeAction(ctx, 'post');
      if (postLeader) return postLeader;
    }
    return { move: 'endTurnAfterMainAction', args: [] };
  }

  // 優先級 6：行動階段主回合（第 6 輪末兌換剩餘特殊代幣 -> 落子前領袖 -> 最佳主行動 -> 無合法步 passTurn）
  if (state.phase === 'ACTION') {
    if (
      state.round === 6 &&
      ctx.player.availableWorkers.length <= 1 &&
      (ctx.player.specialTokens?.length ?? 0) > 0
    ) {
      return { move: 'redeemSpecialToken', args: [0, 0] };
    }
    if (leaderActionsUsed < MAX_LEADER_ACTIONS_PER_TURN) {
      const preLeader = decideLeaderFreeAction(ctx, 'pre');
      if (preLeader) return preLeader;
    }

    const candidates = generateMainActionCandidates(ctx);
    if (candidates.length === 0) {
      return { move: 'passTurn', args: [] };
    }

    const scored = candidates.map((draft) => ({
      item: draft,
      score: evaluateActionCandidate(ctx, draft),
    }));

    const topK = config.difficulty === 'standard' ? 2 : undefined;
    const chosen = softmaxPick(
      scored,
      ctx.diffParams.temperature,
      rng,
      topK
    );

    return { move: 'placeWorker', args: [chosen] };
  }

  return null;
}

/**
 * Watchdog 安全降級決策（連續失敗 2 次時保證絕不卡死的合法步）
 */
export function decideSafeFallbackMove(
  state: GameState,
  botId: string
): BotMoveCommand | null {
  if (!isBotsTurnToAct(state, botId)) return null;

  if (state.opponentResponseQueue && state.opponentResponseQueue.length > 0) {
    const task = state.opponentResponseQueue[0];
    const p = state.players[botId];
    if (task.kind === 'DISCARD_CARD_CHOICE' && task.allowedColors) {
      const [c1, c2] = task.allowedColors;
      const cid = p.cards[c1][0] ?? p.cards[c2][0];
      return { move: 'resolveOpponentResponse', args: [{ kind: 'discard_card', cardId: cid }] };
    }
    if (task.kind === 'PAY_RESOURCE_OR_VP') {
      return { move: 'resolveOpponentResponse', args: [{ kind: 'pay_vp' }] };
    }
    const basicTypes = ['wood', 'stone', 'coin', 'servant'] as const;
    const amt = task.tributeAmount ?? 1;
    const res =
      basicTypes.find((r) => p.resources[r] >= amt) ??
      basicTypes.find((r) => p.resources[r] > 0) ??
      'coin';
    return { move: 'resolveOpponentResponse', args: [{ kind: 'give_resource', resource: res }] };
  }

  if (state.phase === 'SETUP_DRAFT' && state.setupDraft) {
    if (state.setupDraft.stage === 'BONUS_TILE') {
      const firstTile = state.setupDraft.availableBonusTileIds[0];
      return firstTile
        ? { move: 'selectPersonalBonusTile', args: [firstTile] }
        : null;
    }
    if (state.setupDraft.stage === 'FAMILY_AUCTION' && state.setupDraft.familyAuction) {
      const slots = state.setupDraft.familyAuction.slots;
      const emptyIdx = slots.findIndex((s) => s.bidderPlayerId === null);
      if (emptyIdx !== -1) return { move: 'placeAuctionBid', args: [emptyIdx, 0] };
      const bumpIdx = slots.findIndex((s) => s.bidRowIndex !== null && s.bidRowIndex < 5);
      if (bumpIdx !== -1) {
        return {
          move: 'placeAuctionBid',
          args: [bumpIdx, (slots[bumpIdx].bidRowIndex ?? 0) + 1],
        };
      }
      return null;
    }
    if (state.setupDraft.stage === 'LEADERS') {
      const firstLeader = state.setupDraft.leaderPacks[botId]?.[0];
      return firstLeader
        ? { move: 'pickDraftLeader', args: [firstLeader] }
        : null;
    }
  }

  if (state.pendingActions.length > 0) {
    const pa = state.pendingActions[0];
    if (pa.playerId !== botId) return null;
    if (pa.type === 'COUNCIL_PRIVILEGE') {
      const count = Math.max(1, Number(pa.payload.count ?? 1));
      const pool: CouncilPrivilegeOptionId[] = [
        ...COUNCIL_PRIVILEGE_ORDER.filter(
          (id) => !(id === 'faith' && state.players[botId]?.familyTileId === 'della_scala')
        ),
        ...(state.settings.useHousesOfRenaissance
          ? (['special_token'] as CouncilPrivilegeOptionId[])
          : []),
      ];
      const choices: CouncilPrivilegeOptionId[] = pool.slice(
        0,
        Math.min(count, pool.length)
      );
      return { move: 'chooseCouncilPrivilege', args: [choices] };
    }
    if (pa.type === 'VATICAN_DECISION') {
      return { move: 'vaticanDecision', args: [true] };
    }
    return { move: 'declinePendingAction', args: [] };
  }

  if (state.phase === 'ACTION') {
    if (state.turnMainActionDone) {
      return { move: 'endTurnAfterMainAction', args: [] };
    }
    const ctx = createEvaluationContext(state, botId, {
      difficulty: 'standard',
      archetype: 'balanced',
    });
    const candidates = generateMainActionCandidates(ctx, true);
    if (candidates.length > 0) {
      return { move: 'placeWorker', args: [candidates[0]] };
    }
    return { move: 'passTurn', args: [] };
  }

  return null;
}
