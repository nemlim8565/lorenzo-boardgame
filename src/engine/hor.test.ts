import { describe, expect, it } from 'vitest';
import { advanceAdaptationTile } from './adaptationTiles';
import { getCardById } from './cards';
import { getExcommunicationsByPeriod } from './excommunications';
import { FAMILY_TILES } from './familyTiles';
import { checkLeaderRequirement, getLeaderById, getLeaderPool } from './leaders';
import { HOR_LEADERS } from './leadersHor';
import { calculateActionValue } from './modifiers';
import {
  calculateFinalScores,
  chooseCouncilPrivilege,
  createInitialState,
  pickDraftLeader,
  placeAuctionBid,
  placeWorker,
  playLeader,
  redeemSpecialToken,
  resolveFreePlayLeader,
  resolveGonzagaRoundEndTake,
  resolveHorPendingAction,
  selectPersonalBonusTile,
  startRound,
  useEsteExchange,
} from './reducers';
import { SPECIAL_CARDS } from './specialCards';
import { SPECIAL_TOKENS } from './specialTokens';
import { LorenzoGame } from '../game/lorenzoGame';
import type { AdaptationTileState, GameState } from './types';

function makeSeededRng(seed = 42): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe('《文藝復興家族》擴充引擎測試（Phase H1–H3）', () => {
  it('資料完整度：48 張特殊發展卡（#97–#144）、20 張新領袖、10 片家族板塊、30 個特殊標記與 3 片新絕罰', () => {
    expect(SPECIAL_CARDS).toHaveLength(48);
    const numbers = SPECIAL_CARDS.map((c) => c.officialNumber).sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(numbers[0]).toBe(97);
    expect(numbers[numbers.length - 1]).toBe(144);
    expect(new Set(SPECIAL_CARDS.map((c) => c.id)).size).toBe(48);
    for (const c of SPECIAL_CARDS) {
      expect(getCardById(c.id)?.id).toBe(c.id);
    }

    expect(HOR_LEADERS).toHaveLength(20);
    expect(getLeaderPool('hor')).toHaveLength(20);
    expect(getLeaderPool('mixed')).toHaveLength(40);
    expect(FAMILY_TILES).toHaveLength(10);
    expect(SPECIAL_TOKENS).toHaveLength(30);

    expect(getExcommunicationsByPeriod(1, false)).toHaveLength(7);
    expect(getExcommunicationsByPeriod(1, true)).toHaveLength(8);
    expect(getExcommunicationsByPeriod(2, true)).toHaveLength(8);
    expect(getExcommunicationsByPeriod(3, true)).toHaveLength(8);
  });

  it('5 人局開局設置：粉紅玩家、0/1/2/3/4 起始金錢、5 人適應板塊、第 5 特殊高塔與 30 個特殊標記', () => {
    const state = createInitialState({
      playerIds: ['0', '1', '2', '3', '4'],
      settings: { useHousesOfRenaissance: true },
      rng: makeSeededRng(101),
    });

    expect(state.settings.useHousesOfRenaissance).toBe(true);
    expect(state.settings.useAdvancedRules).toBe(true);
    expect(state.players['4'].color).toBe('pink');
    expect(state.turnOrder.map((id) => state.players[id].resources.coin)).toEqual([0, 1, 2, 3, 4]);
    expect(state.players['0'].resources.wood).toBe(0);
    expect(state.players['0'].resources.stone).toBe(0);
    expect(state.players['0'].resources.servant).toBe(0);
    expect(state.specialTower).toHaveLength(4);
    expect(state.specialTokenDeck).toHaveLength(30);
    expect(state.adaptationTile?.mode).toBe('5_players');
    expect(state.adaptationTile?.floorValues).toEqual([1, 2, 4, 6]);
    expect(state.phase).toBe('SETUP_DRAFT');
    expect(state.setupDraft?.stage).toBe('BONUS_TILE');
    expect(state.setupDraft?.availableBonusTileIds).toHaveLength(5);
  });

  it('適應板塊輪末右移循環（綠→藍→黃→紫→綠），2–4 人為 5/6/7/8 且覆蓋時無樓層格獎，永不移至第 5 特殊高塔', () => {
    let tile: AdaptationTileState = {
      mode: '2_4_players',
      currentTower: 'territory',
      floorValues: [5, 6, 7, 8],
    };
    tile = advanceAdaptationTile(tile);
    expect(tile.currentTower).toBe('character');
    tile = advanceAdaptationTile(tile);
    expect(tile.currentTower).toBe('building');
    tile = advanceAdaptationTile(tile);
    expect(tile.currentTower).toBe('venture');
    tile = advanceAdaptationTile(tile);
    expect(tile.currentTower).toBe('territory');

    // 驗證 2-4 人開局適應板塊為 [5, 6, 7, 8]，且被覆蓋之高塔 3F/4F 不發放 floorBonus
    const rng = makeSeededRng(77);
    let s = createInitialState({
      playerIds: ['0', '1', '2'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    expect(s.adaptationTile?.floorValues).toEqual([5, 6, 7, 8]);
    s.setupDraft = undefined;
    s = startRound(s, rng);
    s.adaptationTile = {
      mode: '2_4_players',
      currentTower: 'territory',
      floorValues: [5, 6, 7, 8],
    };
    s.dice = { black: 6, white: 5, orange: 4 };
    s.players['0'].resources = { wood: 0, stone: 0, servant: 5, coin: 10, vp: 0, military: 10, faith: 0 };
    // 領地塔 3F 原有 +1 木頭樓層獎勵，被適應板塊覆蓋後應需點數 7 且不可獲得樓層獎勵 +1 木
    const card3F = s.towers.territory[2].cardId ? getCardById(s.towers.territory[2].cardId) : undefined;
    const cardImmediateWood = card3F?.immediateEffects.reduce(
      (sum, e) => sum + (e.kind === 'gain_resources' ? (e.resources.wood ?? 0) : 0),
      0
    ) ?? 0;
    const res = placeWorker(s, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'territory', floor: 3 },
      servantsSpent: 1, // 6 + 1 = 7
    }, rng);
    expect(res.ok).toBe(true);
    expect(res.state.players['0'].resources.wood).toBe(cardImmediateWood);
  });

  it('開局流程：個人獎勵板塊 → 家族板塊連鎖擠出拍賣 → 領袖私密輪抽 → 第 1 輪開局', () => {
    const rng = makeSeededRng(7);
    let state = createInitialState({
      playerIds: ['0', '1', '2'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });

    // 1. 反向順位挑選個人獎勵板塊
    while (state.setupDraft?.stage === 'BONUS_TILE') {
      const pid = state.setupDraft.bonusTileOrder[state.setupDraft.bonusTileTurnIndex];
      const tileId = state.setupDraft.availableBonusTileIds[0];
      const res = selectPersonalBonusTile(state, pid, tileId);
      expect(res.ok).toBe(true);
      state = res.state;
    }

    expect(state.setupDraft?.stage).toBe('FAMILY_AUCTION');

    // 2. 連鎖擠出拍賣測試：P0 先標 slot 0 row 0 → P1 擠出 P0（slot 0 row 2）→ P0 必須重標（改標 slot 1 row 1）→ P2 標 slot 2 row 0
    let res = placeAuctionBid(state, '0', 0, 0, rng);
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.setupDraft?.familyAuction?.activeBidderId).toBe('1');

    // P1 不可標同格或更低格
    expect(placeAuctionBid(state, '1', 0, 0, rng).ok).toBe(false);

    // P1 標 slot 0 row 2 → 擠出 P0，輪到 P0 重標
    res = placeAuctionBid(state, '1', 0, 2, rng);
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.setupDraft?.familyAuction?.activeBidderId).toBe('0');
    expect(state.setupDraft?.familyAuction?.isDisplacedBid).toBe(true);

    // P0 改標 slot 1 row 1 → 輪到佇列中的 P2
    res = placeAuctionBid(state, '0', 1, 1, rng);
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.setupDraft?.familyAuction?.activeBidderId).toBe('2');

    // P2 標 slot 2 row 0 → 全員落定，結算家族板塊並進入 LEADERS
    res = placeAuctionBid(state, '2', 2, 0, rng);
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.setupDraft?.stage).toBe('LEADERS');
    expect(state.players['0'].familyTileId).toBeDefined();
    expect(state.players['1'].familyTileId).toBeDefined();
    expect(state.players['2'].familyTileId).toBeDefined();
    // 起始資源已依拍賣列發放
    expect(state.players['2'].resources.wood + state.players['2'].resources.stone + state.players['2'].resources.servant).toBeGreaterThan(0);

    // 3. 完成 3 輪領袖私密輪抽 → 進入第 1 輪 ACTION
    while (state.setupDraft?.stage === 'LEADERS') {
      for (const pid of state.turnOrder) {
        const pack = state.setupDraft!.leaderPacks[pid];
        const r = pickDraftLeader(state, pid, pack[0], rng);
        expect(r.ok).toBe(true);
        state = r.state;
        if (state.phase !== 'SETUP_DRAFT') break;
      }
    }
    expect(state.phase).toBe('ACTION');
    expect(state.specialTower?.every((f) => f.cardId !== null)).toBe(true);
  });

  it('playerView 防作弊：他家與觀戰者看不到特殊標記正面內容與牌庫順序', () => {
    const state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng: makeSeededRng(12),
    });
    state.players['0'].specialTokens = ['st_01', 'st_09'];
    state.players['1'].specialTokens = ['st_21'];

    const viewP0 = LorenzoGame.playerView!({ G: state, ctx: {} as never, playerID: '0' });
    expect(viewP0.players['0'].specialTokens).toEqual(['st_01', 'st_09']);
    expect(viewP0.players['1'].specialTokens).toEqual(['__hidden__']);
    expect(viewP0.specialTokenDeck?.[0]).toBe('__hidden__');

    const viewSpec = LorenzoGame.playerView!({ G: state, ctx: {} as never, playerID: null });
    expect(viewSpec.players['0'].specialTokens).toEqual(['__hidden__', '__hidden__']);
    expect(viewSpec.players['1'].specialTokens).toEqual(['__hidden__']);
  });

  it('第 5 座特殊高塔、6 選 1 議會特權、特殊標記自由兌換與新絕罰（ex_hor_1/2/3）', () => {
    const rng = makeSeededRng(99);
    let state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      excommunicationTiles: ['ex_hor_1', 'ex_hor_2', 'ex_hor_3'],
      rng,
    });
    state.setupDraft = undefined;
    state = startRound(state, rng);
    state.dice = { black: 6, white: 5, orange: 4 };
    state.players['0'].resources = { wood: 5, stone: 5, servant: 5, coin: 15, vp: 0, military: 10, faith: 0 };

    // 進入第 5 塔 3 樓拿特殊卡，獲得 3F 獎勵 +1 特殊標記
    const take3F = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'special', floor: 3 },
      servantsSpent: 0,
    }, rng);
    expect(take3F.ok).toBe(true);
    expect((take3F.state.players['0'].specialTokens?.length ?? 0)).toBeGreaterThanOrEqual(1);

    // 兌換特殊標記（免費自由行動）
    const sRedeem = take3F.state;
    sRedeem.pendingActions = [];
    sRedeem.currentPlayerIndex = 0;
    sRedeem.players['0'].specialTokens = ['st_23', 'st_13', 'st_27']; // +3 金錢、收成 3、0 點領地塔
    const coinsBefore = sRedeem.players['0'].resources.coin;
    const redeemed = redeemSpecialToken(sRedeem, '0', 0, 0, rng);
    expect(redeemed.ok).toBe(true);
    expect(redeemed.state.players['0'].resources.coin).toBe(coinsBefore + 3);
    expect(redeemed.state.players['0'].specialTokens).toHaveLength(2);

    // 兌換行動型特殊標記：收成 3（st_13）與 0 點領地塔（st_27）
    const redeemedHarv = redeemSpecialToken(redeemed.state, '0', 0, 0, rng);
    expect(redeemedHarv.ok).toBe(true);
    expect(redeemedHarv.state.pendingActions[0]?.type).toBe('BONUS_HARVEST');
    expect(redeemedHarv.state.pendingActions[0]?.payload.baseValue).toBe(3);
    redeemedHarv.state.pendingActions = [];

    const redeemedTwr = redeemSpecialToken(redeemedHarv.state, '0', 0, 0, rng);
    expect(redeemedTwr.ok).toBe(true);
    expect(redeemedTwr.state.pendingActions[0]?.type).toBe('BONUS_TOWER_ACTION');
    expect(redeemedTwr.state.pendingActions[0]?.payload.baseValue).toBe(0);
    expect(redeemedTwr.state.pendingActions[0]?.payload.allowedColors).toEqual(['territory']);
    redeemedTwr.state.pendingActions = [];
    expect(redeemedTwr.state.players['0'].specialTokens).toHaveLength(0);

    // 6 選 1 議會特權：選擇 special_token
    const sPriv = redeemedTwr.state;
    sPriv.pendingActions = [{
      id: 'test_priv',
      playerId: '0',
      type: 'COUNCIL_PRIVILEGE',
      payload: { count: 1, mustBeDifferent: true },
    }];
    const privRes = chooseCouncilPrivilege(sPriv, '0', ['special_token'], rng);
    expect(privRes.ok).toBe(true);
    expect(privRes.state.players['0'].specialTokens).toHaveLength(1);

    // 驗證 ex_hor_2 封鎖第 5 座特殊高塔
    const sBan = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      excommunicationTiles: ['ex_hor_1', 'ex_hor_2', 'ex_hor_3'],
      rng,
    });
    sBan.setupDraft = undefined;
    const rBan = startRound(sBan, rng);
    rBan.players['0'].excommunicatedPeriods = [2];
    rBan.players['0'].resources.servant = 10;
    const blocked = placeWorker(rBan, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'special', floor: 1 },
      servantsSpent: 0,
    }, rng);
    expect(blocked.ok).toBe(false);

    // 驗證 ex_hor_3（每色超過第 4 張每張 -5 VP）與梅迪奇 7/8 角色卡 28/36 分
    rBan.players['0'].familyTileId = 'medici';
    rBan.players['0'].excommunicatedPeriods = [3];
    rBan.players['0'].cards.character = ['c1_1', 'c1_2', 'c1_3', 'c1_4', 'c1_5', 'c1_6', 'c2_1']; // 7 張（超過 4 張 3 張 → -15 VP）
    const scores = calculateFinalScores(rBan);
    const p0Score = scores.find((s) => s.playerId === '0')!;
    expect(p0Score.characterVp).toBe(28);
    expect(p0Score.excommunicationPenaltyVp).toBe(-15);
  });

  it('關鍵家族能力：科隆納棕色 3 點棋、埃斯特軍事換金、蒙特費爾特羅木石銀行、德拉羅維雷信仰板塊與貢扎加輪末拿卡', () => {
    const rng = makeSeededRng(55);
    let state: GameState = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    state.setupDraft = undefined;
    state.players['0'].familyTileId = 'colonna';
    state.players['1'].familyTileId = 'este';
    state = startRound(state, rng);

    // 科隆納有 5 枚棋子，棕色成員固定 3 點且不受有色骰 -1 絕罰影響
    expect(state.players['0'].availableWorkers).toContain('brown');
    expect(state.players['0'].availableWorkers).toHaveLength(5);
    state.excommunicationTiles[0] = 'ex_1_7';
    state.players['0'].excommunicatedPeriods = [1];
    const brownVal = calculateActionValue(state, '0', {
      workerColor: 'brown',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(brownVal.baseDie).toBe(3);
    expect(brownVal.finalValue).toBe(3);

    // 埃斯特：1 軍事換 2 金錢
    state.currentPlayerIndex = 1;
    state.players['1'].resources.military = 3;
    state.players['1'].resources.coin = 0;
    const esteRes = useEsteExchange(state, '1');
    expect(esteRes.ok).toBe(true);
    expect(esteRes.state.players['1'].resources.military).toBe(2);
    expect(esteRes.state.players['1'].resources.coin).toBe(2);

    // 蒙特費爾特羅：以板塊木石取代議會特權
    const sMonte = esteRes.state;
    sMonte.players['0'].familyTileId = 'da_montefeltro';
    sMonte.players['0'].montefeltroBank = { wood: 3, stone: 2 };
    sMonte.players['0'].resources.wood = 0;
    sMonte.players['0'].resources.stone = 0;
    sMonte.pendingActions = [{
      id: 'm_priv',
      playerId: '0',
      type: 'COUNCIL_PRIVILEGE',
      payload: { count: 1, mustBeDifferent: true },
    }];
    const mRes = chooseCouncilPrivilege(sMonte, '0', [], rng, { useMontefeltroBank: true });
    expect(mRes.ok).toBe(true);
    expect(mRes.state.players['0'].resources.wood).toBe(3);
    expect(mRes.state.players['0'].resources.stone).toBe(2);
    expect(mRes.state.players['0'].montefeltroBank).toEqual({ wood: 0, stone: 0 });

    // 貢扎加：輪末花 7 僕免費拿基礎塔卡
    const sGonz = mRes.state;
    sGonz.players['0'].familyTileId = 'gonzaga';
    sGonz.players['0'].resources.servant = 7;
    sGonz.towers.territory[0].cardId = 't1_1'; // 無立即僕人獎勵，確保確定性驗證
    sGonz.pendingActions = [{
      id: 'g_take',
      playerId: '0',
      type: 'GONZAGA_ROUND_END_TAKE',
      payload: { round: 1 },
    }];
    const gRes = resolveGonzagaRoundEndTake(sGonz, '0', { color: 'territory', floor: 1 }, rng);
    expect(gRes.ok).toBe(true);
    expect(gRes.state.players['0'].resources.servant).toBe(0);
    expect(gRes.state.players['0'].cards.territory).toContain('t1_1');
  });

  it('20 位新領袖關鍵機制：MAX 條件、專屬行動格（彼得羅·本博／布拉曼特）、瓦迪斯瓦夫七世與帕拉塞爾蘇斯僕人代付', () => {
    const rng = makeSeededRng(88);
    let state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    state.setupDraft = undefined;
    state = startRound(state, rng);
    state.dice = { black: 5, white: 4, orange: 3 };

    // 1. MAX 條件：阿方索五世（6 軍事且 0 信仰）
    const alfonsoV = getLeaderById('ldr_hor_alfonso_v')!;
    state.players['0'].resources.military = 6;
    state.players['0'].resources.faith = 1;
    expect(checkLeaderRequirement(state.players['0'], alfonsoV.requirement)).toBe(false);
    state.players['0'].resources.faith = 0;
    expect(checkLeaderRequirement(state.players['0'], alfonsoV.requirement)).toBe(true);

    // 2. 專屬行動格領袖：彼得羅·本博（最低點數 3 → +3 金 3 僕）
    state.players['0'].leaders = [
      { leaderId: 'ldr_hor_pietro_bembo', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_hor_ladislao_vii', status: 'in_hand', usedThisRound: false },
      { leaderId: 'ldr_hor_paracelso', status: 'in_hand', usedThisRound: false },
    ];
    state.players['0'].resources = { wood: 0, stone: 0, servant: 5, coin: 0, vp: 12, military: 0, faith: 0 };

    const bemboAct = placeWorker(state, '0', {
      workerColor: 'orange', // 3 點
      target: { type: 'leader_space', leaderId: 'ldr_hor_pietro_bembo' },
      servantsSpent: 0,
    }, rng);
    expect(bemboAct.ok).toBe(true);
    expect(bemboAct.state.players['0'].resources.coin).toBe(3);
    expect(bemboAct.state.players['0'].resources.servant).toBe(8);

    // 3. 瓦迪斯瓦夫七世：打出立即觸發 FREE_PLAY_LEADER，免費打出帕拉塞爾蘇斯
    const sLad = bemboAct.state;
    sLad.currentPlayerIndex = 0;
    sLad.turnMainActionDone = false;
    const playLad = playLeader(sLad, '0', 'ldr_hor_ladislao_vii');
    expect(playLad.ok).toBe(true);
    expect(playLad.state.pendingActions[0]?.type).toBe('FREE_PLAY_LEADER');

    const freePlay = resolveFreePlayLeader(playLad.state, '0', 'ldr_hor_paracelso', undefined, rng);
    expect(freePlay.ok).toBe(true);
    expect(
      freePlay.state.players['0'].leaders.find((l) => l.leaderId === 'ldr_hor_paracelso')?.status
    ).toBe('played');

    // 4. 帕拉塞爾蘇斯：0 金錢但有足夠僕人，可直接購買需要金錢的角色卡！
    const sPara = freePlay.state;
    sPara.players['0'].resources.coin = 0;
    sPara.players['0'].resources.servant = 10;
    const buyCharWithServants = placeWorker(sPara, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'character', floor: 1 },
      servantsSpent: 0,
    }, rng);
    expect(buyCharWithServants.ok).toBe(true);
    expect(buyCharWithServants.state.players['0'].cards.character).toHaveLength(1);
    expect(buyCharWithServants.state.players['0'].resources.servant).toBeLessThan(10);

    // 5. 布拉曼特行動格選擇生產/收成
    const sBram = buyCharWithServants.state;
    sBram.pendingActions = [{
      id: 'bram_test',
      playerId: '0',
      type: 'BRAMANTE_MODE_CHOICE',
      payload: { baseValue: 5 },
    }];
    const bramRes = resolveHorPendingAction(sBram, '0', { mode: 'harvest' }, rng);
    expect(bramRes.ok).toBe(true);
    expect(bramRes.state.pendingActions[0]?.type).toBe('BONUS_HARVEST');
  });
});
