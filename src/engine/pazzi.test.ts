import { describe, expect, it } from 'vitest';
import { getCardById } from './cards';
import { createViscontiTokens, getFamilyTilePool } from './familyTiles';
import { KS_CARDS } from './ksCards';
import { getLeaderPool } from './leaders';
import { PAZZI_LEADERS } from './leadersPazzi';
import { calculateActionValue } from './modifiers';
import { PAZZI_CARDS } from './pazziCards';
import {
  activateLeader,
  calculateFinalScores,
  chooseCouncilPrivilege,
  createInitialState,
  placeWorker,
  playLeader,
  resolveBonusTowerAction,
  resolveHorPendingAction,
  resolveOpponentResponse,
  resolveVaticanDecision,
  useDellaScalaExchange,
} from './reducers';
import type { CardColor, GameState, Period } from './types';

function makeSeededRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function createActionState(overrides?: Partial<GameState['settings']>): GameState {
  const state = createInitialState({
    playerIds: ['0', '1', '2'],
    playerNames: { '0': '阿爾法', '1': '貝塔', '2': '伽瑪' },
    settings: {
      useAdvancedRules: false,
      usePazziConspiracy: true,
      useKickstarterCards: true,
      ...overrides,
    },
    rng: makeSeededRng(7),
  });
  state.dice = { black: 5, white: 5, orange: 5 };
  return state;
}

describe('Phase P1–P3：《帕齊陰謀》與 Kickstarter 促銷卡引擎測試', () => {
  it('資料完整度與牌庫 12 小疊抽 8 張、嚴格隔離第 5 特殊高塔', () => {
    expect(PAZZI_CARDS).toHaveLength(24);
    expect(KS_CARDS).toHaveLength(24);
    expect(PAZZI_LEADERS).toHaveLength(4);
    expect(getFamilyTilePool(false)).toHaveLength(10);
    expect(getFamilyTilePool(true)).toHaveLength(12);
    expect(getLeaderPool('base', true)).toHaveLength(24);
    expect(getLeaderPool('mixed', true)).toHaveLength(44);

    const state = createInitialState({
      playerIds: ['0', '1', '2', '3'],
      settings: {
        useHousesOfRenaissance: true,
        usePazziConspiracy: true,
        useKickstarterCards: true,
      },
      rng: makeSeededRng(101),
    });

    // 4 座基礎塔牌庫每色每時期皆為 8 張，且 activeDeckCardIds 合計 96 張
    expect(state.activeDeckCardIds).toHaveLength(96);
    for (const color of ['territory', 'character', 'building', 'venture'] as CardColor[]) {
      for (const period of [1, 2, 3] as Period[]) {
        expect(state.decks[color][period]).toHaveLength(8);
      }
    }
    // 第 5 特殊高塔牌庫絕不含任何帕齊或 KS 卡
    for (const period of [1, 2, 3] as Period[]) {
      for (const cid of state.specialDeck![period]) {
        expect(getCardById(cid)?.isSpecialCard).toBe(true);
      }
    }
  });

  it('家族板塊：德拉·斯卡拉議會特權禁選信仰並額外 +1 信仰，且可無限 1 信換 1金1僕1軍', () => {
    const state = createActionState();
    state.players['0'].familyTileId = 'della_scala';
    state.players['0'].resources.faith = 2;

    // 進入議會宮殿
    const res1 = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(res1.ok).toBe(true);

    // 嘗試選擇信仰 → 應被拒絕
    const badPick = chooseCouncilPrivilege(res1.state, '0', ['faith']);
    expect(badPick.ok).toBe(false);

    // 改選金錢 → 獲得 2 金並額外 +1 信仰
    const goodPick = chooseCouncilPrivilege(res1.state, '0', ['coins']);
    expect(goodPick.ok).toBe(true);
    expect(goodPick.state.players['0'].resources.faith).toBe(3);

    // 測試 1 信仰換 1金1僕1軍
    const exState = goodPick.state;
    exState.currentPlayerIndex = 0;
    const coinBefore = exState.players['0'].resources.coin;
    const servBefore = exState.players['0'].resources.servant;
    const milBefore = exState.players['0'].resources.military;
    const exRes = useDellaScalaExchange(exState, '0');
    expect(exRes.ok).toBe(true);
    expect(exRes.state.players['0'].resources.faith).toBe(2);
    expect(exRes.state.players['0'].resources.coin).toBe(coinBefore + 1);
    expect(exRes.state.players['0'].resources.servant).toBe(servBefore + 1);
    expect(exRes.state.players['0'].resources.military).toBe(milBefore + 1);
  });

  it('家族板塊：維斯孔蒂打出領袖累進啟動 5 枚代幣，第 6 張起全數觸發', () => {
    const state = createActionState();
    const p0 = state.players['0'];
    p0.familyTileId = 'visconti';
    p0.viscontiTokens = createViscontiTokens();
    p0.resources = {
      wood: 20,
      stone: 20,
      servant: 20,
      coin: 20,
      vp: 25,
      military: 20,
      faith: 10,
    };
    p0.leaders = [
      { leaderId: 'ldr_pz_carlo_viii', status: 'in_hand', usedThisRound: false },
      { leaderId: 'ldr_michelangelo_buonarroti', status: 'in_hand', usedThisRound: false },
    ];

    // 打出第 1 張領袖 → 推入 VISCONTI_ACTIVATE_TOKEN
    const r1 = playLeader(state, '0', 'ldr_pz_carlo_viii');
    expect(r1.ok).toBe(true);
    expect(r1.state.pendingActions[0]?.type).toBe('VISCONTI_ACTIVATE_TOKEN');

    const coinBefore = r1.state.players['0'].resources.coin;
    const r1Tok = resolveHorPendingAction(r1.state, '0', { tokenId: 'visconti_coins' });
    expect(r1Tok.ok).toBe(true);
    expect(r1Tok.state.players['0'].resources.coin).toBe(coinBefore + 2);

    // 打出第 2 張領袖 → 啟動 visconti_wood_vp，同時再次獲得 visconti_coins (+2 金) + 1 木 + 1 勝
    const r2 = playLeader(r1Tok.state, '0', 'ldr_michelangelo_buonarroti');
    expect(r2.ok).toBe(true);
    const woodBefore = r2.state.players['0'].resources.wood;
    const coinBefore2 = r2.state.players['0'].resources.coin;
    const vpBefore2 = r2.state.players['0'].resources.vp;
    const r2Tok = resolveHorPendingAction(r2.state, '0', { tokenId: 'visconti_wood_vp' });
    expect(r2Tok.ok).toBe(true);
    expect(r2Tok.state.players['0'].resources.coin).toBe(coinBefore2 + 2);
    expect(r2Tok.state.players['0'].resources.wood).toBe(woodBefore + 1);
    expect(r2Tok.state.players['0'].resources.vp).toBe(vpBefore2 + 1);

    // 模擬已全部啟動 5 枚後再打第 6 張領袖 → 自動全觸發不彈窗
    const s6 = r2Tok.state;
    s6.players['0'].viscontiTokens!.forEach((t) => {
      t.activated = true;
    });
    s6.players['0'].leaders.push({
      leaderId: 'ldr_sandro_botticelli',
      status: 'in_hand',
      usedThisRound: false,
    });
    const faithBefore6 = s6.players['0'].resources.faith;
    const r6 = playLeader(s6, '0', 'ldr_sandro_botticelli');
    expect(r6.ok).toBe(true);
    expect(r6.state.pendingActions).toHaveLength(0);
    expect(r6.state.players['0'].resources.faith).toBe(faithBefore6 + 1);
  });

  it('4 位新領袖：查理八世僕人 +2、馬基維利任意來源 +1 VP、拉斐爾兌換、薩爾維亞蒂額外議會特權', () => {
    const state = createActionState();
    const p0 = state.players['0'];
    p0.leaders = [
      { leaderId: 'ldr_pz_carlo_viii', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_pz_niccolo_macchiavelli', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_pz_raffaello_sanzio', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_pz_jacopo_salviati', status: 'played', usedThisRound: false },
    ];
    p0.resources.coin = 5;
    p0.resources.vp = 5;

    // 查理八世：花 2 名僕人應增加 +4 點
    const breakdown = calculateActionValue(state, '0', {
      workerColor: 'neutral',
      target: { type: 'council' },
      servantsSpent: 2,
    });
    expect(breakdown.servants).toBe(4);
    expect(breakdown.finalValue).toBe(4);

    // 拉斐爾啟動：1 金換 3 勝 + 馬基維利額外 +1 勝 = +4 勝
    const actRaff = activateLeader(state, '0', 'ldr_pz_raffaello_sanzio');
    expect(actRaff.ok).toBe(true);
    expect(actRaff.state.pendingActions[0]?.type).toBe('RAFFAELLO_EXCHANGE_CHOICE');
    const resRaff = resolveHorPendingAction(actRaff.state, '0', { mode: 'coin_to_vp' });
    expect(resRaff.ok).toBe(true);
    expect(resRaff.state.players['0'].resources.coin).toBe(4);
    expect(resRaff.state.players['0'].resources.vp).toBe(9); // 5 + 3 + 1(馬基維利)

    // 薩爾維亞蒂：進議會宮殿原本 1 特權 → 變為 2 個不同特權
    const resCouncil = placeWorker(resRaff.state, '0', {
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(resCouncil.ok).toBe(true);
    expect(resCouncil.state.pendingActions[0]?.payload.count).toBe(2);
  });

  it('跨玩家互動佇列：#155 破壞者依順位棄卡（無卡自動跳過）與 #158 稅務公署資源不足強制付 3 VP', () => {
    const state = createActionState();
    state.towers.character[0].cardId = 'pz_155';
    state.players['0'].resources.coin = 10;
    state.players['1'].cards.territory = ['t1_1']; // 玩家 1 有領地卡
    state.players['2'].cards.territory = [];
    state.players['2'].cards.building = []; // 玩家 2 無符合卡片應自動跳過

    const takeRes = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'character', floor: 1 },
      servantsSpent: 0,
    });
    expect(takeRes.ok).toBe(true);
    expect(takeRes.state.turnUndoSnapshot).toBeNull(); // 跨玩家互動鎖定 Undo
    expect(takeRes.state.opponentResponseQueue).toHaveLength(1);
    expect(takeRes.state.opponentResponseQueue![0].targetPlayerId).toBe('1');

    // 玩家 1 回應棄置 t1_1
    const respRes = resolveOpponentResponse(takeRes.state, '1', {
      kind: 'discard_card',
      cardId: 't1_1',
    });
    expect(respRes.ok).toBe(true);
    expect(respRes.state.players['1'].cards.territory).toHaveLength(0);
    expect(respRes.state.opponentResponseQueue).toBeUndefined();
    expect(respRes.state.pendingActions).toHaveLength(0);

    // 測試 #158 稅務公署（生產 6）：玩家 1 只有 1 金 → 禁止選 pay_resource，強制付 3 VP
    const s2 = createActionState();
    s2.players['0'].cards.building = ['pz_158'];
    s2.players['0'].resources.vp = 5;
    s2.players['1'].resources.coin = 1;
    s2.players['1'].resources.vp = 6;
    s2.players['2'].resources.coin = 5;

    const prodRes = placeWorker(s2, '0', {
      workerColor: 'black',
      target: { type: 'production', isMulti: false },
      servantsSpent: 1, // 5 + 1 = 6
    });
    expect(prodRes.ok).toBe(true);
    expect(prodRes.state.players['0'].resources.vp).toBe(3); // 5 - 2(兩位對手)
    expect(prodRes.state.opponentResponseQueue).toHaveLength(2);

    const failPay = resolveOpponentResponse(prodRes.state, '1', { kind: 'pay_resource' });
    expect(failPay.ok).toBe(false);

    const payVp = resolveOpponentResponse(prodRes.state, '1', { kind: 'pay_vp' });
    expect(payVp.ok).toBe(true);
    expect(payVp.state.players['1'].resources.vp).toBe(3);

    const payCoin = resolveOpponentResponse(payVp.state, '2', { kind: 'pay_resource' });
    expect(payCoin.ok).toBe(true);
    expect(payCoin.state.players['2'].resources.coin).toBe(3);
    expect(payCoin.state.opponentResponseQueue).toBeUndefined();
  });

  it('帕齊與 KS 關鍵特殊卡：#151 無視大格-3、#168 禁第5塔、KS2 雙倍樓層獎、KS14 絕罰+5分、KS16 無絕罰+6分、KS18 對手生產-1、KS22 ⌊VP/4⌋', () => {
    const state = createActionState({ useHousesOfRenaissance: true });
    state.phase = 'ACTION';
    state.adaptationTile = undefined;
    // #151 無視生產大格 -3
    state.players['0'].cards.character = ['pz_151', 'ks_2', 'ks_14'];
    // KS18 在對手玩家 1 場上 → 玩家 0 生產受 -1
    state.players['1'].cards.character = ['ks_18'];

    const prodBreakdown = calculateActionValue(state, '0', {
      workerColor: 'black',
      target: { type: 'production', isMulti: true },
      servantsSpent: 0,
    });
    // 5(骰) + 0(無視 -3) - 1(KS18) = 4
    expect(prodBreakdown.finalValue).toBe(4);

    // KS2 高塔 3F 樓層獎勵加倍（領地塔 3F 原為 +1 木 → 變為 +2 木）
    state.towers.territory[2].cardId = 't1_1';
    state.players['0'].resources.wood = 0;
    const takeT3 = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'territory', floor: 3 },
      servantsSpent: 0,
    });
    expect(takeT3.ok).toBe(true);
    expect(takeT3.state.players['0'].resources.wood).toBe(2);

    // KS22 領主：23 VP → +⌊23/4⌋ = +5 VP
    const s22 = createActionState();
    s22.players['0'].resources.coin = 10;
    s22.players['0'].resources.vp = 23;
    s22.towers.character[0].cardId = 'ks_22';
    const r22 = placeWorker(s22, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'character', floor: 1 },
      servantsSpent: 0,
    });
    expect(r22.ok).toBe(true);
    expect(r22.state.players['0'].resources.vp).toBe(28);

    // #168 免費高塔行動禁止拿第 5 特殊高塔
    const s168 = createActionState({ useHousesOfRenaissance: true });
    s168.phase = 'ACTION';
    s168.adaptationTile = undefined;
    s168.specialTower![0].cardId = 's1_t1';
    s168.players['0'].resources.wood = 7;
    s168.towers.venture[0].cardId = 'pz_168';
    const r168 = placeWorker(s168, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'venture', floor: 1 },
      servantsSpent: 0,
      alternativeCostIndex: 0,
    });
    expect(r168.ok).toBe(true);
    expect(r168.state.pendingActions[0]?.type).toBe('BONUS_TOWER_ACTION');
    const trySpecial = resolveBonusTowerAction(r168.state, '0', {
      color: 'special',
      floor: 1,
      servantsSpent: 0,
    });
    expect(trySpecial.ok).toBe(false);

    // KS14 絕罰得 5 VP + KS16 無絕罰終局得 6 VP
    const sVat = createActionState();
    sVat.phase = 'VATICAN_REPORT';
    sVat.period = 1;
    sVat.players['0'].cards.character = ['ks_14'];
    sVat.players['0'].resources.faith = 4;
    sVat.players['0'].resources.vp = 10;
    sVat.players['1'].cards.venture = ['ks_16'];
    sVat.pendingActions = [
      { id: 'v1', playerId: '0', type: 'VATICAN_DECISION', payload: { period: 1 } },
    ];
    const vatRes = resolveVaticanDecision(sVat, '0', false);
    expect(vatRes.ok).toBe(true);
    expect(vatRes.state.players['0'].everExcommunicated).toBe(true);
    expect(vatRes.state.players['0'].resources.vp).toBe(15); // +5 VP from KS14

    const scores = calculateFinalScores(vatRes.state);
    const p1Score = scores.find((s) => s.playerId === '1')!;
    expect(p1Score.ventureVp).toBe(6); // KS16 never excommunicated
  });
});
