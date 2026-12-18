import { describe, expect, it } from 'vitest';
import { createInitialState, placeWorker } from '../engine/reducers';
import { buildPreMoveIntent, evaluatePreMoveOnMyTurn } from './preMove';

describe('Milestone 5 P2：行動預約（Pre-move）驗證與防漲價取消測試', () => {
  it('輪到自己時若目標仍合法且無額外成本，應回傳 execute', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: () => 0.5,
    });
    state.dice = { black: 5, white: 4, orange: 3 };
    state.players['1'].resources.coin = 10;

    // 目前是玩家 0 的回合，玩家 1 預約「議會宮殿」
    const built = buildPreMoveIntent(state, '1', {
      workerColor: 'orange',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    // 玩家 0 行動完畢輪到玩家 1
    const afterP0 = placeWorker(
      state,
      '0',
      {
        workerColor: 'black',
        target: { type: 'market', slotIndex: 0 },
        servantsSpent: 0,
      },
      undefined,
      { autoEndTurn: true }
    );
    expect(afterP0.ok).toBe(true);

    const evalRes = evaluatePreMoveOnMyTurn(afterP0.state, '1', built.intent);
    expect(evalRes.status).toBe('execute');
  });

  it('預約議會宮殿時，若前面有其他玩家搶先進入議會宮殿（順位變動），應一律自動取消預約', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: () => 0.5,
    });
    state.dice = { black: 5, white: 4, orange: 3 };

    const built = buildPreMoveIntent(state, '1', {
      workerColor: 'orange',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    // 玩家 0 搶先進入議會宮殿
    const afterP0 = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(afterP0.ok).toBe(true);
    const p1TurnState = {
      ...afterP0.state,
      pendingActions: [],
      currentPlayerIndex: 1,
      turnMainActionDone: false,
    };

    const evalRes = evaluatePreMoveOnMyTurn(p1TurnState, '1', built.intent);
    expect(evalRes.status).toBe('cancelled');
    if (evalRes.status === 'cancelled') {
      expect(evalRes.reason).toContain('議會宮殿');
    }
  });

  it('預約高塔時若他家搶先進入同塔產生 3 金塔稅，應自動取消並提示', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: () => 0.5,
    });
    state.dice = { black: 6, white: 6, orange: 6 };
    state.players['0'].resources = {
      wood: 10,
      stone: 10,
      servant: 5,
      coin: 15,
      vp: 0,
      military: 10,
      faith: 0,
    };
    state.players['1'].resources = {
      wood: 10,
      stone: 10,
      servant: 5,
      coin: 15,
      vp: 0,
      military: 10,
      faith: 0,
    };

    // 玩家 1 趁領地高塔尚空（塔稅 0）預約領地 1F
    const built = buildPreMoveIntent(state, '1', {
      workerColor: 'black',
      target: { type: 'tower', color: 'territory', floor: 1 },
      servantsSpent: 0,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.intent.expectedTowerTax).toBe(0);

    // 玩家 0 先進入領地高塔 2F -> 同塔產生 3 金塔稅
    const afterP0 = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'territory', floor: 2 },
      servantsSpent: 0,
    });
    expect(afterP0.ok).toBe(true);
    // 清除可能產生的 pendingActions 以進入玩家 1 回合（或直接設回合）
    const p1TurnState = {
      ...afterP0.state,
      pendingActions: [],
      currentPlayerIndex: 1,
      turnMainActionDone: false,
    };

    const evalRes = evaluatePreMoveOnMyTurn(p1TurnState, '1', built.intent);
    expect(evalRes.status).toBe('cancelled');
    if (evalRes.status === 'cancelled') {
      expect(evalRes.reason).toContain('塔稅');
    }
  });

  it('預約目標格被他家搶先佔領時，應自動取消並提示原因', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: () => 0.5,
    });
    state.dice = { black: 5, white: 4, orange: 3 };

    const built = buildPreMoveIntent(state, '1', {
      workerColor: 'black',
      target: { type: 'market', slotIndex: 0 },
      servantsSpent: 0,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const afterP0 = placeWorker(
      state,
      '0',
      {
        workerColor: 'black',
        target: { type: 'market', slotIndex: 0 },
        servantsSpent: 0,
      },
      undefined,
      { autoEndTurn: true }
    );
    expect(afterP0.ok).toBe(true);

    const evalRes = evaluatePreMoveOnMyTurn(afterP0.state, '1', built.intent);
    expect(evalRes.status).toBe('cancelled');
  });

  it('輪到自己時若持有可打出或可啟動的領袖，應暫停自動執行（paused_for_leader）', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      rng: () => 0.5,
    });
    state.dice = { black: 5, white: 4, orange: 3 };
    state.players['1'].leaders = [
      {
        leaderId: 'ldr_michelangelo_buonarroti',
        status: 'played',
        usedThisRound: false,
      },
    ];

    const built = buildPreMoveIntent(state, '1', {
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const afterP0 = placeWorker(
      state,
      '0',
      {
        workerColor: 'black',
        target: { type: 'market', slotIndex: 0 },
        servantsSpent: 0,
      },
      undefined,
      { autoEndTurn: true }
    );
    expect(afterP0.ok).toBe(true);

    const evalRes = evaluatePreMoveOnMyTurn(afterP0.state, '1', built.intent);
    expect(evalRes.status).toBe('paused_for_leader');

    // 使用者確認略過領袖後可直接執行
    const forced = evaluatePreMoveOnMyTurn(afterP0.state, '1', built.intent, {
      skipLeaderPause: true,
    });
    expect(forced.status).toBe('execute');
  });
});
