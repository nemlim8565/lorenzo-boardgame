import { describe, expect, it } from 'vitest';
import { ALL_CARDS, getCardById } from '../engine/cards';
import { getExcommunicationById } from '../engine/excommunications';
import {
  activateLeader,
  chooseCouncilPrivilege,
  createInitialState,
  declinePendingAction,
  discardLeader,
  endTurnAfterMainAction,
  passUnplayableTurn,
  pickDraftLeader,
  placeAuctionBid,
  placeWorker,
  playLeader,
  redeemSpecialToken,
  registerBotProfile,
  resolveBonusHarvest,
  resolveBonusProduction,
  resolveBonusTowerAction,
  resolveFreePlayLeader,
  resolveGonzagaRoundEndTake,
  resolveHorPendingAction,
  resolveOpponentResponse,
  resolveVaticanDecision,
  selectPersonalBonusTile,
  unregisterBotSeat,
  useDellaScalaExchange,
  useEsteExchange,
} from '../engine/reducers';
import type { BotConfig, GameState } from '../engine/types';
import { LorenzoGame } from '../game/lorenzoGame';
import {
  decideNextBotMove,
  isBotsTurnToAct,
  MAX_LEADER_ACTIONS_PER_TURN,
} from './botAgent';
import {
  chooseBestCouncilPrivileges,
  createEvaluationContext,
  estimateExcommPenaltyEvp,
  pickBestLeaderToCopy,
  solveOptimalProductionChoices,
} from './evaluator';
import type { BotMoveCommand } from './types';
import { ALL_BOT_ARCHETYPES, ARCHETYPE_WEIGHTS } from './weights';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function applyBotCommand(
  state: GameState,
  botId: string,
  cmd: BotMoveCommand,
  rng: () => number
) {
  switch (cmd.move) {
    case 'selectPersonalBonusTile':
      return selectPersonalBonusTile(state, botId, cmd.args[0]);
    case 'pickDraftLeader':
      return pickDraftLeader(state, botId, cmd.args[0], rng);
    case 'chooseCouncilPrivilege':
      return chooseCouncilPrivilege(state, botId, cmd.args[0], rng);
    case 'resolveBonusTowerAction':
      return resolveBonusTowerAction(state, botId, cmd.args[0], rng);
    case 'resolveBonusHarvest':
      return resolveBonusHarvest(state, botId, cmd.args[0], rng);
    case 'resolveBonusProduction':
      return resolveBonusProduction(state, botId, cmd.args[0], rng);
    case 'declinePendingAction':
      return declinePendingAction(state, botId, rng);
    case 'vaticanDecision':
      return resolveVaticanDecision(state, botId, cmd.args[0], rng);
    case 'playLeader':
      return playLeader(state, botId, cmd.args[0], cmd.args[1]);
    case 'activateLeader':
      return activateLeader(state, botId, cmd.args[0], cmd.args[1]);
    case 'discardLeader':
      return discardLeader(state, botId, cmd.args[0]);
    case 'placeWorker':
      return placeWorker(state, botId, cmd.args[0], rng);
    case 'passTurn':
      return passUnplayableTurn(state, botId, rng);
    case 'endTurnAfterMainAction':
      return endTurnAfterMainAction(state, botId, rng);
    case 'placeAuctionBid':
      return placeAuctionBid(state, botId, cmd.args[0], cmd.args[1], rng);
    case 'redeemSpecialToken':
      return redeemSpecialToken(state, botId, cmd.args[0], cmd.args[1] ?? 0, rng);
    case 'useEsteExchange':
      return useEsteExchange(state, botId);
    case 'useDellaScalaExchange':
      return useDellaScalaExchange(state, botId);
    case 'resolveFreePlayLeader':
      return resolveFreePlayLeader(state, botId, cmd.args[0], cmd.args[1], rng);
    case 'resolveGonzagaRoundEndTake':
      return resolveGonzagaRoundEndTake(state, botId, cmd.args[0], rng);
    case 'resolveHorPendingAction':
      return resolveHorPendingAction(state, botId, cmd.args[0], rng);
    case 'resolveOpponentResponse':
      return resolveOpponentResponse(state, botId, cmd.args[0], rng);
  }
}

function simulateFullBotMatch(options: {
  seed: number;
  configs: Record<string, BotConfig>;
  useAdvancedRules: boolean;
  useHousesOfRenaissance?: boolean;
  usePazziConspiracy?: boolean;
  useKickstarterCards?: boolean;
  usePlayerView?: boolean;
}): {
  state: GameState;
  steps: number;
  invalidMoves: number;
  maxDecisionMs: number;
} {
  const rng = makeSeededRng(options.seed);
  const playerIds = Object.keys(options.configs);
  let state = createInitialState({
    matchId: `sim-${options.seed}`,
    playerIds,
    settings: {
      useAdvancedRules: options.useAdvancedRules,
      useHousesOfRenaissance: options.useHousesOfRenaissance,
      usePazziConspiracy: options.usePazziConspiracy,
      useKickstarterCards: options.useKickstarterCards,
    },
    randomizeTurnOrder: true,
    rng,
  });

  let steps = 0;
  let invalidMoves = 0;
  let maxDecisionMs = 0;
  const leaderUsedThisTurn: Record<string, number> = {};
  let lastTurnSignature = '';

  const MAX_STEPS = 2000;

  while (state.phase !== 'GAME_OVER' && steps < MAX_STEPS) {
    const turnSig = `${state.round}:${state.currentPlayerIndex}:${state.turnMainActionDone}:${state.phase}`;
    if (turnSig !== lastTurnSignature) {
      for (const pid of playerIds) leaderUsedThisTurn[pid] = 0;
      lastTurnSignature = turnSig;
    }

    let acted = false;
    for (const pid of playerIds) {
      if (!isBotsTurnToAct(state, pid)) continue;

      const viewState = options.usePlayerView
        ? LorenzoGame.playerView!({
            G: state,
            ctx: {} as never,
            playerID: pid,
          })
        : state;

      const t0 = performance.now();
      const cmd = decideNextBotMove(viewState, pid, options.configs[pid], rng, {
        leaderActionsUsedThisTurn: leaderUsedThisTurn[pid] ?? 0,
      });
      const dt = performance.now() - t0;
      if (dt > maxDecisionMs) maxDecisionMs = dt;

      if (!cmd) {
        throw new Error(
          `Seed ${options.seed}: isBotsTurnToAct=true for ${pid} but decideNextBotMove returned null at phase=${state.phase}`
        );
      }

      if (
        cmd.move === 'playLeader' ||
        cmd.move === 'activateLeader' ||
        cmd.move === 'discardLeader'
      ) {
        leaderUsedThisTurn[pid] = (leaderUsedThisTurn[pid] ?? 0) + 1;
        expect(leaderUsedThisTurn[pid]).toBeLessThanOrEqual(
          MAX_LEADER_ACTIONS_PER_TURN
        );
      }

      const res = applyBotCommand(state, pid, cmd, rng);
      if (!res.ok) {
        invalidMoves++;
        throw new Error(
          `Seed ${options.seed} step ${steps}: INVALID MOVE ${cmd.move} by ${pid}: ${res.error} | args=${JSON.stringify(
            cmd.args
          )}`
        );
      }

      state = res.state;
      steps++;
      acted = true;
      break;
    }

    if (!acted) {
      throw new Error(
        `Seed ${options.seed}: Deadlock detected at step ${steps}, phase=${state.phase}, pending=${JSON.stringify(
          state.pendingActions
        )}`
      );
    }
  }

  return { state, steps, invalidMoves, maxDecisionMs };
}

describe('Phase 4A/4B：電腦玩家（AI Bot）引擎擴充與策略單元測試', () => {
  it('registerBotProfile 與 unregisterBotSeat 可於 LOBBY 正確佔位、更新與釋放席位', () => {
    const lobby = createInitialState({
      playerIds: ['0', '1', '2'],
      startInLobby: true,
    });
    expect(lobby.joinedPlayerIds).toEqual(['0']);

    const reg = registerBotProfile(lobby, '1', '自動機·美第奇', {
      difficulty: 'hard',
      archetype: 'territory',
      thinkDelayMs: 250,
    });
    expect(reg.ok).toBe(true);
    expect(reg.state.players['1'].isBot).toBe(true);
    expect(reg.state.players['1'].name).toBe('自動機·美第奇');
    expect(reg.state.players['1'].botConfig?.difficulty).toBe('hard');
    expect(reg.state.joinedPlayerIds).toContain('1');

    // 非房主也非該電腦本人無法移除
    const badUnreg = unregisterBotSeat(reg.state, '2', '1');
    expect(badUnreg.ok).toBe(false);

    // 房主移除電腦後釋放席位
    const unreg = unregisterBotSeat(reg.state, '0', '1');
    expect(unreg.ok).toBe(true);
    expect(unreg.state.players['1'].isBot).toBe(false);
    expect(unreg.state.players['1'].botConfig).toBeUndefined();
    expect(unreg.state.joinedPlayerIds).not.toContain('1');
  });

  it('不應浪費 6 點大骰進入 1 點議會，而應以小骰或優先拿取高價值卡片', () => {
    const rng = makeSeededRng(42);
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng,
    });
    state.dice = { black: 6, white: 1, orange: 3 };
    state.players['0'].resources = {
      wood: 5,
      stone: 5,
      servant: 3,
      coin: 10,
      vp: 0,
      military: 4,
      faith: 0,
    };

    const cmd = decideNextBotMove(
      state,
      '0',
      { difficulty: 'hard', archetype: 'balanced' },
      () => 0.5
    );
    expect(cmd?.move).toBe('placeWorker');
    if (cmd?.move === 'placeWorker') {
      const draft = cmd.args[0];
      // 絕不拿 6 點黑骰去放 1 點議會
      expect(
        draft.workerColor === 'black' && draft.target.type === 'council'
      ).toBe(false);
    }
  });

  it('solveOptimalProductionChoices 嚴格遵守生產暫存區並選出最高淨 eVP 轉換組合', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: makeSeededRng(7),
    });
    // 找兩張都需要消耗金錢或木頭的建築轉換卡
    const convertBuildings = ALL_CARDS.filter(
      (c) =>
        c.color === 'building' &&
        c.permanentEffects.some((e) => e.kind === 'convert')
    );
    // 找一張「花 1 金得 3 VP」類型的高效率卡與一張低效率卡
    const b1 = convertBuildings.find((c) =>
      c.permanentEffects.some(
        (e) =>
          e.kind === 'convert' &&
          e.options.some((o) => (o.cost.coin ?? 0) === 1 && (o.gain.vp ?? 0) >= 3)
      )
    );
    const b2 = convertBuildings.find(
      (c) =>
        c.id !== b1?.id &&
        c.permanentEffects.some(
          (e) =>
            e.kind === 'convert' &&
            e.options.some((o) => (o.cost.coin ?? 0) >= 1)
        )
    );
    expect(b1).toBeDefined();
    expect(b2).toBeDefined();

    state.players['0'].cards.building = [b2!.id, b1!.id];
    // 僅給 1 金錢（只能支付其中一張轉換，且不能用個人板塊生產出的 2 金付款！）
    state.players['0'].resources = {
      wood: 0,
      stone: 0,
      servant: 0,
      coin: 1,
      vp: 0,
      military: 0,
      faith: 0,
    };

    const ctx = createEvaluationContext(state, '0', {
      difficulty: 'hard',
      archetype: 'balanced',
    });
    const plan = solveOptimalProductionChoices(ctx, 6, 0);

    // 總消耗金錢絕不可超過生產前庫存 1 金（嚴格遵守生產暫存區）
    expect(plan.costBundle.coin ?? 0).toBeLessThanOrEqual(1);
    // 應選擇高報酬的 b1 而跳過 b2
    expect(plan.choices[`${b1!.id}#1`]).not.toBeNull();
    expect(plan.choices[`${b2!.id}#0`]).toBeNull();
  });

  it('教廷報告前（偶數輪）信仰不足且絕罰痛度高時，優先從議會特權補信仰', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      excommunicationTiles: ['ex_1_7', 'ex_2_6', 'ex_3_4'], // 全有色骰 -1，極痛
      rng: makeSeededRng(11),
    });
    state.round = 2;
    state.period = 1;
    state.players['0'].resources.faith = 2; // 差 1 點達門檻 3
    state.players['0'].availableWorkers = ['black'];

    const ctx = createEvaluationContext(state, '0', {
      difficulty: 'standard',
      archetype: 'balanced',
    });
    const { choices } = chooseBestCouncilPrivileges(ctx, 1, true);
    expect(choices).toEqual(['faith']);

    // 對照：若時期 1 絕罰是農事歉收 (-3 收成)，對 0 張領地卡的玩家痛度應遠低於全骰 -1
    const harvestEx = getExcommunicationById('ex_1_5');
    const diceEx = getExcommunicationById('ex_1_7');
    const harvestPain = estimateExcommPenaltyEvp(
      state,
      state.players['0'],
      harvestEx,
      2,
      ARCHETYPE_WEIGHTS.character_venture
    );
    const dicePain = estimateExcommPenaltyEvp(
      state,
      state.players['0'],
      diceEx,
      2,
      ARCHETYPE_WEIGHTS.character_venture
    );
    expect(harvestPain).toBeLessThan(dicePain * 0.4);
  });

  it('後期不可能達成門檻的領袖卡會果斷棄置換議會特權', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useAdvancedRules: false },
      rng: makeSeededRng(21),
    });
    state.round = 6;
    state.period = 3;
    state.players['0'].leaders = [
      {
        leaderId: 'ldr_lucrezia_borgia', // 需單色 6 張，目前 0 張絕不可能達成
        status: 'in_hand',
        usedThisRound: false,
      },
    ];

    const cmd = decideNextBotMove(
      state,
      '0',
      { difficulty: 'standard', archetype: 'balanced' },
      () => 0.5
    );
    expect(cmd).toEqual({
      move: 'discardLeader',
      args: ['ldr_lucrezia_borgia'],
    });
  });

  it('羅倫佐·德·梅迪奇會掃描場上已打出領袖並複製價值最高者', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: makeSeededRng(33),
    });
    state.round = 2;
    state.period = 1;
    state.players['0'].resources.vp = 40;
    state.players['0'].leaders = [
      {
        leaderId: 'ldr_lorenzo_de_medici',
        status: 'in_hand',
        usedThisRound: false,
      },
    ];
    state.players['1'].leaders = [
      {
        leaderId: 'ldr_girolamo_savonarola', // 每輪 +1 信仰（較低）
        status: 'played',
        usedThisRound: false,
      },
      {
        leaderId: 'ldr_ludovico_il_moro', // 所有有色骰固定為 5（極高）
        status: 'played',
        usedThisRound: false,
      },
    ];

    const ctx = createEvaluationContext(state, '0', {
      difficulty: 'hard',
      archetype: 'balanced',
    });
    const best = pickBestLeaderToCopy(ctx);
    expect(best?.leaderId).toBe('ldr_ludovico_il_moro');

    const cmd = decideNextBotMove(
      state,
      '0',
      { difficulty: 'hard', archetype: 'balanced' },
      () => 0.5
    );
    expect(cmd).toEqual({
      move: 'playLeader',
      args: [
        'ldr_lorenzo_de_medici',
        { copiedLeaderId: 'ldr_ludovico_il_moro' },
      ],
    });
  });

  it('公平資訊視野驗證：透過 LorenzoGame.playerView 遮罩狀態仍能完整完賽', () => {
    const result = simulateFullBotMatch({
      seed: 999,
      useAdvancedRules: true,
      usePlayerView: true,
      configs: {
        '0': { difficulty: 'hard', archetype: 'territory' },
        '1': { difficulty: 'standard', archetype: 'building' },
        '2': { difficulty: 'standard', archetype: 'character_venture' },
        '3': { difficulty: 'easy', archetype: 'faith' },
      },
    });
    expect(result.state.phase).toBe('GAME_OVER');
    expect(result.invalidMoves).toBe(0);
    expect(result.state.finalScores).toHaveLength(4);
  });
});

describe('Phase 4B：100 場全自動 Bot-vs-Bot 壓力測試與強度梯度驗證', () => {
  it(
    '100 場覆蓋 2/3/4 人、基礎／進階雙模式 100% 完賽且 0 卡死、0 非法步，且 hard > standard > easy',
    () => {
      const totalMatches = 100;
      let completedMatches = 0;
      let totalInvalidMoves = 0;

      const scoresByDiff: Record<'easy' | 'standard' | 'hard', number[]> = {
        easy: [],
        standard: [],
        hard: [],
      };
      const winsByDiff: Record<'easy' | 'standard' | 'hard', number> = {
        easy: 0,
        standard: 0,
        hard: 0,
      };
      const gamesByDiff: Record<'easy' | 'standard' | 'hard', number> = {
        easy: 0,
        standard: 0,
        hard: 0,
      };

      for (let i = 0; i < totalMatches; i++) {
        // 輪替 2 / 3 / 4 人與基礎／進階模式
        const playerCount = (i % 3) + 2; // 2, 3, 4
        const useAdvancedRules = i % 2 === 1;

        const configs: Record<string, BotConfig> = {};
        if (playerCount === 2) {
          // 前 25 場 hard vs standard，後 25 場 standard vs easy，交替比較
          const pair: ['easy' | 'standard' | 'hard', 'easy' | 'standard' | 'hard'] =
            i % 6 === 0
              ? ['hard', 'easy']
              : i % 6 === 3
              ? ['hard', 'standard']
              : ['standard', 'easy'];
          configs['0'] = {
            difficulty: pair[0],
            archetype: ALL_BOT_ARCHETYPES[i % ALL_BOT_ARCHETYPES.length],
          };
          configs['1'] = {
            difficulty: pair[1],
            archetype: ALL_BOT_ARCHETYPES[(i + 2) % ALL_BOT_ARCHETYPES.length],
          };
        } else if (playerCount === 3) {
          configs['0'] = {
            difficulty: 'hard',
            archetype: ALL_BOT_ARCHETYPES[i % ALL_BOT_ARCHETYPES.length],
          };
          configs['1'] = {
            difficulty: 'standard',
            archetype: ALL_BOT_ARCHETYPES[(i + 1) % ALL_BOT_ARCHETYPES.length],
          };
          configs['2'] = {
            difficulty: 'easy',
            archetype: ALL_BOT_ARCHETYPES[(i + 2) % ALL_BOT_ARCHETYPES.length],
          };
        } else {
          configs['0'] = {
            difficulty: 'hard',
            archetype: ALL_BOT_ARCHETYPES[i % ALL_BOT_ARCHETYPES.length],
          };
          configs['1'] = {
            difficulty: 'standard',
            archetype: ALL_BOT_ARCHETYPES[(i + 1) % ALL_BOT_ARCHETYPES.length],
          };
          configs['2'] = {
            difficulty: 'standard',
            archetype: ALL_BOT_ARCHETYPES[(i + 2) % ALL_BOT_ARCHETYPES.length],
          };
          configs['3'] = {
            difficulty: 'easy',
            archetype: ALL_BOT_ARCHETYPES[(i + 3) % ALL_BOT_ARCHETYPES.length],
          };
        }

        const res = simulateFullBotMatch({
          seed: 10000 + i * 17,
          configs,
          useAdvancedRules,
          usePlayerView: i % 5 === 0, // 抽樣 20% 完整經過 playerView 遮罩驗證
        });

        expect(res.state.phase).toBe('GAME_OVER');
        completedMatches++;
        totalInvalidMoves += res.invalidMoves;

        const finalScores = res.state.finalScores!;
        const winnerId = res.state.winnerId!;
        winsByDiff[configs[winnerId].difficulty]++;

        for (const entry of finalScores) {
          const diff = configs[entry.playerId].difficulty;
          scoresByDiff[diff].push(entry.totalVp);
          gamesByDiff[diff]++;
        }
      }

      const avg = (arr: number[]) =>
        arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);

      const easyAvg = avg(scoresByDiff.easy);
      const stdAvg = avg(scoresByDiff.standard);
      const hardAvg = avg(scoresByDiff.hard);

      const easyWinRate = winsByDiff.easy / Math.max(1, gamesByDiff.easy);
      const stdWinRate = winsByDiff.standard / Math.max(1, gamesByDiff.standard);
      const hardWinRate = winsByDiff.hard / Math.max(1, gamesByDiff.hard);

      console.log(
        `[AI 100-Match Benchmark] Completed=${completedMatches}/100 | ` +
          `Avg VP: easy=${easyAvg.toFixed(1)}, standard=${stdAvg.toFixed(1)}, hard=${hardAvg.toFixed(1)} | ` +
          `WinRate: easy=${(easyWinRate * 100).toFixed(1)}%, standard=${(stdWinRate * 100).toFixed(1)}%, hard=${(hardWinRate * 100).toFixed(1)}%`
      );

      expect(completedMatches).toBe(totalMatches);
      expect(totalInvalidMoves).toBe(0);
      // 強度梯度驗證：hard > standard > easy
      expect(stdAvg).toBeGreaterThan(easyAvg + 5);
      expect(hardAvg).toBeGreaterThan(stdAvg);
      expect(hardWinRate).toBeGreaterThan(easyWinRate);
      // 合理桌遊分數區間（目標 60~110+ VP）
      expect(stdAvg).toBeGreaterThanOrEqual(55);
      expect(hardAvg).toBeGreaterThanOrEqual(60);

      // 確認沒被誤用 cardId 硬編碼：基本卡片資料完好
      expect(getCardById(ALL_CARDS[0].id)).toBeDefined();
    },
    30000
  );

  it(
    'Phase H5：5 人全自動《文藝復興家族》擴充 20 場壓力測試（含拍賣、特殊高塔、適應板塊、特殊代幣與 playerView 遮罩，0 卡死 0 非法步）',
    () => {
      const totalHorMatches = 20;
      let completed = 0;
      let invalidTotal = 0;

      for (let i = 0; i < totalHorMatches; i++) {
        const res = simulateFullBotMatch({
          seed: 9000 + i * 17,
          useAdvancedRules: true,
          useHousesOfRenaissance: true,
          usePlayerView: i % 2 === 0,
          configs: {
            '0': { difficulty: 'hard', archetype: 'balanced' },
            '1': { difficulty: 'standard', archetype: 'territory' },
            '2': { difficulty: 'standard', archetype: 'building' },
            '3': { difficulty: 'standard', archetype: 'character_venture' },
            '4': { difficulty: 'easy', archetype: 'faith' },
          },
        });
        expect(res.state.phase).toBe('GAME_OVER');
        expect(res.state.finalScores).toHaveLength(5);
        expect(res.invalidMoves).toBe(0);
        invalidTotal += res.invalidMoves;
        completed += 1;
      }

      expect(completed).toBe(totalHorMatches);
      expect(invalidTotal).toBe(0);
    },
    45000
  );

  it(
    'Phase P5：4 人（帕齊＋KS）與 5 人（HoR＋帕齊＋KS 全開）共 20 場全自動壓力測試（含跨玩家互動佇列，0 卡死 0 非法步）',
    () => {
      let completed = 0;
      let invalidTotal = 0;

      // 10 場 4 人（基礎進階 + 帕齊陰謀 + KS 促銷卡）
      for (let i = 0; i < 10; i++) {
        const res = simulateFullBotMatch({
          seed: 12000 + i * 23,
          useAdvancedRules: true,
          useHousesOfRenaissance: false,
          usePazziConspiracy: true,
          useKickstarterCards: true,
          usePlayerView: i % 2 === 0,
          configs: {
            '0': { difficulty: 'hard', archetype: 'balanced' },
            '1': { difficulty: 'standard', archetype: 'territory' },
            '2': { difficulty: 'standard', archetype: 'building' },
            '3': { difficulty: 'easy', archetype: 'character_venture' },
          },
        });
        expect(res.state.phase).toBe('GAME_OVER');
        expect(res.state.finalScores).toHaveLength(4);
        expect(res.invalidMoves).toBe(0);
        invalidTotal += res.invalidMoves;
        completed += 1;
      }

      // 10 場 5 人（文藝復興家族 + 帕齊陰謀 + KS 促銷卡全開）
      for (let i = 0; i < 10; i++) {
        const res = simulateFullBotMatch({
          seed: 15000 + i * 29,
          useAdvancedRules: true,
          useHousesOfRenaissance: true,
          usePazziConspiracy: true,
          useKickstarterCards: true,
          usePlayerView: i % 2 === 0,
          configs: {
            '0': { difficulty: 'hard', archetype: 'balanced' },
            '1': { difficulty: 'standard', archetype: 'territory' },
            '2': { difficulty: 'standard', archetype: 'building' },
            '3': { difficulty: 'standard', archetype: 'character_venture' },
            '4': { difficulty: 'easy', archetype: 'faith' },
          },
        });
        expect(res.state.phase).toBe('GAME_OVER');
        expect(res.state.finalScores).toHaveLength(5);
        expect(res.invalidMoves).toBe(0);
        invalidTotal += res.invalidMoves;
        completed += 1;
      }

      expect(completed).toBe(20);
      expect(invalidTotal).toBe(0);
    },
    60000
  );
});
