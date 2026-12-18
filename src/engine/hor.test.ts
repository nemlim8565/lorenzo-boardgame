import { describe, expect, it } from 'vitest';
import { advanceAdaptationTile } from './adaptationTiles';
import { getCardById } from './cards';
import { getExcommunicationsByPeriod } from './excommunications';
import { FAMILY_TILES } from './familyTiles';
import { checkLeaderRequirement, getLeaderById, getLeaderPool } from './leaders';
import { HOR_LEADERS } from './leadersHor';
import { calculateActionValue } from './modifiers';
import {
  activateLeader,
  calculateFinalScores,
  chooseCouncilPrivilege,
  createInitialState,
  pickDraftLeader,
  placeAuctionBid,
  placeWorker,
  playLeader,
  redeemSpecialToken,
  resolveBonusHarvest,
  resolveBonusTowerAction,
  resolveFreePlayLeader,
  resolveGonzagaRoundEndTake,
  resolveHorPendingAction,
  selectPersonalBonusTile,
  slotSpecialTokenToCard,
  startRound,
  undoMainAction,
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
  it('資料完整度：48 張特殊發展卡（#97–#144）、20 張新領袖、10 片家族板塊、30 個特殊代幣與 3 片新絕罰', () => {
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

  it('5 人局開局設置：粉紅玩家、0/1/2/3/4 起始金錢、5 人適應板塊、第 5 特殊高塔與 30 個特殊代幣', () => {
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
    expect(state.players['0'].resources.servant).toBe(3);
    expect(state.specialTower).toHaveLength(4);
    expect(state.specialTokenDeck).toHaveLength(30);
    expect(state.adaptationTile?.mode).toBe('5_players');
    expect(state.adaptationTile?.floorValues).toEqual([1, 2, 4, 6]);
    // 抽出來決定適應板塊起始高塔的特殊卡不應出現在本局特殊高塔牌庫中
    const allSpecialDeckIds = [
      ...(state.specialDeck?.[1] ?? []),
      ...(state.specialDeck?.[2] ?? []),
      ...(state.specialDeck?.[3] ?? []),
    ];
    expect(state.adaptationTile?.initialCardId).toBeDefined();
    expect(allSpecialDeckIds).not.toContain(state.adaptationTile?.initialCardId);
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

    // 1. 反向順位挑選個人獎勵板塊（同時測試翻面選擇基礎面）
    let firstPicked = true;
    while (state.setupDraft?.stage === 'BONUS_TILE') {
      const pid = state.setupDraft.bonusTileOrder[state.setupDraft.bonusTileTurnIndex];
      const tileId = state.setupDraft.availableBonusTileIds[0];
      const res = selectPersonalBonusTile(state, pid, tileId, firstPicked ? 'basic' : 'advanced');
      expect(res.ok).toBe(true);
      if (firstPicked) {
        expect(res.state.players[pid].personalBonusTileSide).toBe('basic');
        firstPicked = false;
      }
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

  it('playerView 防作弊：他家與觀戰者看不到特殊代幣正面內容與牌庫順序', () => {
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

  it('第 5 座特殊高塔、6 選 1 議會特權、特殊代幣自由兌換與新絕罰（ex_hor_1/2/3）', () => {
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

    // 進入第 5 塔 3 樓拿特殊卡，獲得 3F 獎勵 +1 特殊代幣
    const take3F = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'special', floor: 3 },
      servantsSpent: 0,
    }, rng);
    expect(take3F.ok).toBe(true);
    expect((take3F.state.players['0'].specialTokens?.length ?? 0)).toBeGreaterThanOrEqual(1);

    // 兌換特殊代幣（免費自由行動）
    const sRedeem = take3F.state;
    sRedeem.pendingActions = [];
    sRedeem.currentPlayerIndex = 0;
    sRedeem.players['0'].specialTokens = ['st_23', 'st_13', 'st_27']; // +3 金錢、收成 3、0 點領地塔
    const coinsBefore = sRedeem.players['0'].resources.coin;
    const redeemed = redeemSpecialToken(sRedeem, '0', 0, 0, rng);
    expect(redeemed.ok).toBe(true);
    expect(redeemed.state.players['0'].resources.coin).toBe(coinsBefore + 3);
    expect(redeemed.state.players['0'].specialTokens).toHaveLength(2);

    // 兌換行動型特殊代幣：收成 3（st_13）與 0 點領地塔（st_27）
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

  it('補齊其餘 5 片家族板塊測試：亞拉岡、馬拉泰斯塔、斯福爾扎、奧爾西尼四階段、德拉羅維雷與貢扎加自動輪末觸發', () => {
    const rng = makeSeededRng(123);
    let state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    state.setupDraft = undefined;
    state = startRound(state, rng);
    state.dice = { black: 6, white: 5, orange: 4 };

    // 1. 亞拉岡：拿取啟動值 >= 2 的領地卡時立刻觸發點數-1 收成
    state.players['0'].familyTileId = 'aragonesi';
    state.players['0'].resources = { wood: 0, stone: 0, servant: 5, coin: 10, vp: 0, military: 10, faith: 0 };
    state.towers.territory[0].cardId = 't1_2'; // 領地卡啟動值 2 → 觸發點數 1 收成（含個人板塊收成）
    const araRes = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'territory', floor: 1 },
      servantsSpent: 0,
    }, rng);
    expect(araRes.ok).toBe(true);
    expect(araRes.state.actionLog.some((l) => l.message.includes('亞拉岡'))).toBe(true);

    // 2. 馬拉泰斯塔：拿取消耗軍事的投資卡只驗門檻不扣軍事
    let sMal = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sMal.setupDraft = undefined;
    sMal = startRound(sMal, rng);
    sMal.dice = { black: 6, white: 5, orange: 4 };
    sMal.players['0'].familyTileId = 'malatesta';
    sMal.players['0'].resources = { wood: 0, stone: 0, servant: 3, coin: 10, vp: 0, military: 10, faith: 0 };
    sMal.towers.venture[0].cardId = 'sv_139'; // 需 5 軍事消耗 5 軍事
    const malRes = placeWorker(sMal, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'venture', floor: 1 },
      servantsSpent: 0,
      ventureCostChoice: 'military',
    }, rng);
    expect(malRes.ok).toBe(true);
    expect(malRes.state.players['0'].resources.military).toBe(10);

    // 3. 奧爾西尼：湊齊第 1～4 組四色發展卡依序領獎（抽 2 領袖 / 免費打領袖 / +10 VP / +15 VP）
    let sOrs = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sOrs.setupDraft = undefined;
    sOrs = startRound(sOrs, rng);
    sOrs.dice = { black: 6, white: 5, orange: 4 };
    sOrs.remainingLeaderDeck = ['ldr_hor_pietro_bembo', 'ldr_hor_paracelso', 'ldr_hor_bramante'];
    sOrs.players['0'].familyTileId = 'orsini';
    sOrs.players['0'].cards = {
      territory: ['t1_1'],
      character: ['c1_1'],
      building: ['b1_1'],
      venture: [],
    };
    sOrs.players['0'].resources = { wood: 5, stone: 5, servant: 5, coin: 15, vp: 0, military: 10, faith: 0 };
    sOrs.towers.venture[0].cardId = 'v1_1';
    const ors1 = placeWorker(sOrs, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'venture', floor: 1 },
      servantsSpent: 0,
    }, rng);
    expect(ors1.ok).toBe(true);
    expect(ors1.state.players['0'].orsiniSetsClaimed).toBe(1);
    expect(ors1.state.players['0'].leaders).toHaveLength(2);

    // 4. 德拉羅維雷：信仰軌抵達 5 / 10 / 15 格自動領取特殊信仰板塊（抽 2 領袖、免費打 1 領袖、+10 VP）
    let sDr = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sDr.setupDraft = undefined;
    sDr = startRound(sDr, rng);
    sDr.players['0'].familyTileId = 'della_rovere';
    sDr.specialFaithTiles = [
      { step: 5, claimedByPlayerId: null, reward: { resources: { wood: 1, stone: 1, coin: 1, servant: 1, military: 1 }, drawLeaders: 2 } },
      { step: 10, claimedByPlayerId: null, reward: { resources: { wood: 1, stone: 1, coin: 2, servant: 1, military: 1 }, freePlayLeader: true } },
      { step: 15, claimedByPlayerId: null, reward: { resources: { vp: 10 } } },
    ];
    sDr.remainingLeaderDeck = ['ldr_hor_pietro_bembo', 'ldr_hor_paracelso'];
    sDr.players['0'].resources.faith = 4;
    sDr.players['0'].specialTokens = ['st_03']; // +1 信仰 → 達第 5 格
    const dr5 = redeemSpecialToken(sDr, '0', 0, 0, rng);
    expect(dr5.ok).toBe(true);
    expect(dr5.state.specialFaithTiles?.[0].claimedByPlayerId).toBe('0');
    expect(dr5.state.players['0'].leaders).toHaveLength(2);

    // 5. 貢扎加：當最後 1 枚棋子放完進入輪末，若有 >= 7 僕人會自動觸發 GONZAGA_ROUND_END_TAKE
    let sGon = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sGon.setupDraft = undefined;
    sGon = startRound(sGon, rng);
    sGon.dice = { black: 6, white: 5, orange: 4 };
    sGon.players['0'].familyTileId = 'gonzaga';
    sGon.players['0'].resources.servant = 7;
    sGon.players['0'].availableWorkers = ['black'];
    sGon.players['1'].availableWorkers = [];
    const gonAuto = placeWorker(sGon, '0', {
      workerColor: 'black',
      target: { type: 'market', slotIndex: 0 },
      servantsSpent: 0,
    }, rng);
    expect(gonAuto.ok).toBe(true);
    expect(gonAuto.state.pendingActions[0]?.type).toBe('GONZAGA_ROUND_END_TAKE');
  });

  it('新機制驗證：#127 忽略單一資源條件、#141 雙費擇一支付、事後鑲嵌代幣與二選一彈窗', () => {
    const rng = makeSeededRng(202);
    let state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    state.setupDraft = undefined;
    state = startRound(state, rng);
    state.dice = { black: 6, white: 5, orange: 4 };

    // 1. #127 王室特使：多資源條件缺其中 1 項時可忽略通過
    state.players['0'].resources = { wood: 4, stone: 0, servant: 3, coin: 10, vp: 0, military: 0, faith: 0 };
    expect(
      checkLeaderRequirement(
        state.players['0'],
        { kind: 'resources', resources: { wood: 4, stone: 4 } },
        0
      )
    ).toBe(false);
    expect(
      checkLeaderRequirement(
        state.players['0'],
        { kind: 'resources', resources: { wood: 4, stone: 4 } },
        1
      )
    ).toBe(true);

    // 2. #141 雙費擇一：0 資源但用 5 顆自選特殊代幣購買成功
    state.players['0'].resources = { wood: 0, stone: 0, servant: 3, coin: 0, vp: 0, military: 0, faith: 0 };
    state.players['0'].specialTokens = ['st_09', 'st_23', 'st_01', 'st_02', 'st_03', 'st_04'];
    state.specialTower![0].cardId = 'sv_141';
    const buy141 = placeWorker(state, '0', {
      workerColor: 'black',
      target: { type: 'tower', color: 'special', floor: 1 },
      servantsSpent: 0,
      specialTokenCostChoice: 'tokens',
      selectedSpecialTokenIndices: [0, 2, 3, 4, 5],
    }, rng);
    expect(buy141.ok).toBe(true);
    expect(buy141.state.players['0'].cards.venture).toContain('sv_141');
    // 應精準留下原本索引 1 的 st_23
    expect(buy141.state.players['0'].specialTokens).toEqual(['st_23']);

    // 3. 事後鑲嵌代幣（slotSpecialTokenToCard）與二選一代幣觸發 SLOTTED_TOKEN_CHOICE
    const sSlot = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sSlot.setupDraft = undefined;
    const rSlot = startRound(sSlot, rng);
    rSlot.dice = { black: 6, white: 5, orange: 4 };
    rSlot.players['0'].cards.character = ['sc_128'];
    rSlot.players['0'].specialTokens = ['st_09']; // 1 木或 1 石二選一
    const slotted = slotSpecialTokenToCard(rSlot, '0', 'sc_128', 0);
    expect(slotted.ok).toBe(true);
    expect(slotted.state.players['0'].slottedSpecialTokens?.['sc_128']).toBe('st_09');

    // 進入市集觸發 #128 鑲嵌的二選一代幣 → 應推入 SLOTTED_TOKEN_CHOICE 彈窗
    const marketRes = placeWorker(slotted.state, '0', {
      workerColor: 'black',
      target: { type: 'market', slotIndex: 0 },
      servantsSpent: 0,
    }, rng);
    expect(marketRes.ok).toBe(true);
    expect(marketRes.state.pendingActions[0]?.type).toBe('SLOTTED_TOKEN_CHOICE');
    const chosenRes = resolveHorPendingAction(marketRes.state, '0', { choiceIndex: 1 }, rng);
    expect(chosenRes.ok).toBe(true);
    expect(chosenRes.state.players['0'].resources.stone).toBe(1);

    // 4. 防套娃無限迴圈：#98 紋章莊園鑲嵌「收成 3」（st_13）時，僅額外觸發 1 次免費收成，不再重複觸發 #98 本身
    const sLoop = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sLoop.setupDraft = undefined;
    const rLoop = startRound(sLoop, rng);
    rLoop.dice = { black: 6, white: 5, orange: 4 };
    rLoop.players['0'].cards.territory = ['st_98'];
    rLoop.players['0'].slottedSpecialTokens = { st_98: 'st_13' }; // 執行 3 點收成行動
    const firstHarvest = placeWorker(rLoop, '0', {
      workerColor: 'black',
      target: { type: 'harvest', isMulti: false },
      servantsSpent: 0,
    }, rng);
    expect(firstHarvest.ok).toBe(true);
    expect(firstHarvest.state.pendingActions[0]?.type).toBe('BONUS_HARVEST');
    expect(firstHarvest.state.pendingActions[0]?.payload.excludeCardIds).toEqual(['st_98']);

    const secondHarvest = resolveBonusHarvest(firstHarvest.state, '0', { servantsSpent: 0 }, rng);
    expect(secondHarvest.ok).toBe(true);
    expect(secondHarvest.state.pendingActions).toHaveLength(0);

    // 5. 防 A ↔ B 互點套娃：#113 啟動 #114 後，#114 不可再選回 #113
    const sPing = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    sPing.setupDraft = undefined;
    const rPing = startRound(sPing, rng);
    rPing.dice = { black: 6, white: 5, orange: 4 };
    rPing.players['0'].cards.building = ['sb_113', 'sb_114'];
    rPing.pendingActions = [{
      id: 'ping_1',
      playerId: '0',
      type: 'ACTIVATE_EXTRA_CARD_FREE',
      payload: {
        targetColor: 'building',
        excludeCardId: 'sb_113',
        excludeCardIds: ['sb_113'],
        sourceName: '連鎖工坊',
      },
    }];
    const pingRes = resolveHorPendingAction(rPing, '0', { cardId: 'sb_114' }, rng);
    expect(pingRes.ok).toBe(true);
    // 場上僅剩 sb_113 與 sb_114，皆已在本連鎖排除 → 不得再推入新的 ACTIVATE_EXTRA_CARD_FREE
    expect(pingRes.state.pendingActions).toHaveLength(0);
  });

  it('連鎖反悔（Undo）完整回溯：特殊代幣高塔連鎖、代幣收成/生產、領袖啟動與貢扎加輪末拿卡', () => {
    const rng = makeSeededRng(303);

    // 1. 特殊代幣 st_28（角色高塔 0 點）→ 墊 1 僕買 1F「修道院院長」(c1_8) 觸發 4 點免費拿卡 → 按 Undo 應完整退還代幣、僕人、金錢與第一張卡
    let s1 = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    s1.setupDraft = undefined;
    s1 = startRound(s1, rng);
    s1.players['0'].resources = { wood: 0, stone: 0, servant: 3, coin: 10, vp: 0, military: 0, faith: 0 };
    s1.players['0'].specialTokens = ['st_28'];
    s1.towers.character[0].cardId = 'c1_8'; // 修道院院長：立即 +1 信仰 + 4 點免費任意高塔拿卡

    const step1 = redeemSpecialToken(s1, '0', 0, 0, rng);
    expect(step1.ok).toBe(true);
    expect(step1.state.players['0'].specialTokens).toEqual([]);
    expect(step1.state.pendingActions[0]?.type).toBe('BONUS_TOWER_ACTION');
    expect(step1.state.turnUndoSnapshot?.playerId).toBe('0');

    // 第 1 步直接 Undo → 應退回特殊代幣
    const undoStep1 = undoMainAction(step1.state, '0');
    expect(undoStep1.ok).toBe(true);
    expect(undoStep1.state.players['0'].specialTokens).toEqual(['st_28']);
    expect(undoStep1.state.pendingActions).toHaveLength(0);

    // 繼續第 1 步購買修道院院長 → 觸發第 2 步 4 點免費高塔拿卡
    const step2 = resolveBonusTowerAction(
      step1.state,
      '0',
      { color: 'character', floor: 1, servantsSpent: 1 },
      rng
    );
    expect(step2.ok).toBe(true);
    expect(step2.state.players['0'].cards.character).toContain('c1_8');
    expect(step2.state.towers.character[0].cardId).toBeNull();
    expect(step2.state.pendingActions[0]?.type).toBe('BONUS_TOWER_ACTION');
    expect(step2.state.pendingActions[0]?.payload.baseValue).toBe(4);

    // 在第 2 步按 Undo → 應完整還原到「尚未花費特殊代幣」的初始狀態
    const undoStep2 = undoMainAction(step2.state, '0');
    expect(undoStep2.ok).toBe(true);
    expect(undoStep2.state.players['0'].specialTokens).toEqual(['st_28']);
    expect(undoStep2.state.specialTokenDiscard).not.toContain('st_28');
    expect(undoStep2.state.players['0'].cards.character).not.toContain('c1_8');
    expect(undoStep2.state.towers.character[0].cardId).toBe('c1_8');
    expect(undoStep2.state.players['0'].resources.servant).toBe(3);
    expect(undoStep2.state.players['0'].resources.coin).toBe(10);
    expect(undoStep2.state.players['0'].resources.faith).toBe(0);
    expect(undoStep2.state.pendingActions).toHaveLength(0);

    // 2. 特殊代幣 st_13（3 點收成）與 st_15（3 點生產）按 Undo 應完整退還代幣
    let s2 = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    s2.setupDraft = undefined;
    s2 = startRound(s2, rng);
    s2.players['0'].specialTokens = ['st_13', 'st_15'];
    const harvRedeem = redeemSpecialToken(s2, '0', 0, 0, rng);
    expect(harvRedeem.ok).toBe(true);
    expect(harvRedeem.state.pendingActions[0]?.type).toBe('BONUS_HARVEST');
    const harvUndo = undoMainAction(harvRedeem.state, '0');
    expect(harvUndo.ok).toBe(true);
    expect(harvUndo.state.players['0'].specialTokens).toEqual(['st_13', 'st_15']);

    // 3. 領袖啟動（貝阿特麗切、托爾克馬達、領袖收成連鎖鑲嵌代幣）按 Undo 應還原領袖未使用狀態與前期獎勵
    let s3 = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    s3.setupDraft = undefined;
    s3 = startRound(s3, rng);
    s3.players['0'].specialTokens = ['st_01'];
    s3.players['0'].leaders = [
      { leaderId: 'ldr_hor_beatrice_deste', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_francesco_sforza', status: 'played', usedThisRound: false },
    ];
    const beatriceAct = activateLeader(s3, '0', 'ldr_hor_beatrice_deste');
    expect(beatriceAct.ok).toBe(true);
    expect(beatriceAct.state.pendingActions[0]?.type).toBe('BEATRICE_EXCHANGE_CHOICE');
    const beatriceUndo = undoMainAction(beatriceAct.state, '0');
    expect(beatriceUndo.ok).toBe(true);
    expect(beatriceUndo.state.players['0'].leaders[0].usedThisRound).toBe(false);
    expect(beatriceUndo.state.pendingActions).toHaveLength(0);

    // 領袖免費收成觸發鑲嵌代幣二選一（第 2 步）→ 按 Undo 應連同領袖使用次數一併還原
    s3.players['0'].cards.territory = ['st_116']; // 假設領地卡鑲嵌代幣
    s3.players['0'].slottedSpecialTokens = { st_116: 'st_09' };
    const sforzaAct = activateLeader(s3, '0', 'ldr_francesco_sforza');
    expect(sforzaAct.ok).toBe(true);
    expect(sforzaAct.state.turnUndoSnapshot?.playerId).toBe('0');
    const sforzaHarv = resolveBonusHarvest(sforzaAct.state, '0', { servantsSpent: 0 }, rng);
    expect(sforzaHarv.ok).toBe(true);
    if (sforzaHarv.state.pendingActions.length > 0) {
      const sforzaUndo = undoMainAction(sforzaHarv.state, '0');
      expect(sforzaUndo.ok).toBe(true);
      expect(sforzaUndo.state.players['0'].leaders[1].usedThisRound).toBe(false);
    }

    // 4. 貢扎加輪末花 7 僕拿取觸發連鎖的卡（c1_8）→ 按 Undo 應退還 7 僕、將卡放回高塔並回到 GONZAGA_ROUND_END_TAKE
    let s4 = createInitialState({
      playerIds: ['0', '1'],
      settings: { useHousesOfRenaissance: true },
      rng,
    });
    s4.setupDraft = undefined;
    s4 = startRound(s4, rng);
    s4.players['0'].familyTileId = 'gonzaga';
    s4.players['0'].resources.servant = 7;
    s4.towers.character[0].cardId = 'c1_8';
    s4.pendingActions = [
      { id: 'gon_test', playerId: '0', type: 'GONZAGA_ROUND_END_TAKE', payload: { round: 1 } },
    ];
    const gonTake = resolveGonzagaRoundEndTake(s4, '0', { color: 'character', floor: 1 }, rng);
    expect(gonTake.ok).toBe(true);
    expect(gonTake.state.players['0'].resources.servant).toBe(0);
    expect(gonTake.state.pendingActions[0]?.type).toBe('BONUS_TOWER_ACTION');
    const gonUndo = undoMainAction(gonTake.state, '0');
    expect(gonUndo.ok).toBe(true);
    expect(gonUndo.state.players['0'].resources.servant).toBe(7);
    expect(gonUndo.state.towers.character[0].cardId).toBe('c1_8');
    expect(gonUndo.state.pendingActions[0]?.type).toBe('GONZAGA_ROUND_END_TAKE');
  });
});
