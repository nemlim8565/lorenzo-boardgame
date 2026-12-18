import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { LorenzoGame } from '../game/lorenzoGame';
import { ALL_LEADERS, checkLeaderRequirement, getLeaderById } from './leaders';
import {
  calculateActionValue,
  hasPlayableOrActivatableLeader,
} from './modifiers';
import {
  ADVANCED_PERSONAL_BONUS_TILES,
  getPersonalBonusTileById,
} from './personalBonusTiles';
import {
  activateLeader,
  chooseCouncilPrivilege,
  createInitialState,
  declinePendingAction,
  discardLeader,
  endTurnAfterMainAction,
  kickLobbyPlayer,
  pickDraftLeader,
  placeWorker,
  playLeader,
  resolveBonusHarvest,
  resolveVaticanDecision,
  selectPersonalBonusTile,
  setLobbyAdvancedRules,
  startMatchFromLobby,
  updatePlayerName,
} from './reducers';
import { validateAction } from './validators';

function makeDeterministicRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Milestone 3：進階個人獎勵板塊、20 張領袖卡與防作弊隔離', () => {
  it('1. 完整資料校對：4 組進階板塊與 20 張唯一領袖卡皆資料驅動定義', () => {
    expect(ADVANCED_PERSONAL_BONUS_TILES).toHaveLength(4);
    expect(ALL_LEADERS).toHaveLength(20);
    const ids = new Set(ALL_LEADERS.map((l) => l.id));
    expect(ids.size).toBe(20);
    for (const l of ALL_LEADERS) {
      expect(getLeaderById(l.id)?.name).toBe(l.name);
      expect(l.description.length).toBeGreaterThan(5);
    }
  });

  it('2. 進階模式開局輪抽：反向順位選板塊 → 4 輪私密傳牌 → 自動進入第 1 輪行動', () => {
    const rng = makeDeterministicRng(7);
    let state = createInitialState({
      playerIds: ['0', '1', '2'],
      settings: { useAdvancedRules: true },
      rng,
    });

    expect(state.phase).toBe('SETUP_DRAFT');
    expect(state.setupDraft?.stage).toBe('BONUS_TILE');
    expect(state.setupDraft?.bonusTileOrder).toEqual(['2', '1', '0']);

    // 非順位玩家不可先選
    expect(selectPersonalBonusTile(state, '0', 'adv_tile_1').ok).toBe(false);

    // 反向順位 2 -> 1 -> 0 依序挑選
    state = selectPersonalBonusTile(state, '2', 'adv_tile_2').state;
    state = selectPersonalBonusTile(state, '1', 'adv_tile_3').state;
    state = selectPersonalBonusTile(state, '0', 'adv_tile_4').state;

    expect(state.players['2'].personalBonusTileId).toBe('adv_tile_2');
    expect(state.players['1'].personalBonusTileId).toBe('adv_tile_3');
    expect(state.players['0'].personalBonusTileId).toBe('adv_tile_4');
    expect(state.setupDraft?.stage).toBe('LEADERS');
    expect(state.setupDraft?.leaderDraftRound).toBe(1);

    // 進行 3 輪 4→3→2 選 1 傳牌，最後第 4 張自動收下
    for (let r = 1; r <= 3; r++) {
      expect(state.setupDraft?.leaderDraftRound).toBe(r);
      for (const pid of ['0', '1', '2']) {
        const pack = state.setupDraft!.leaderPacks[pid];
        expect(pack).toHaveLength(5 - r);
        const res = pickDraftLeader(state, pid, pack[0], rng);
        expect(res.ok).toBe(true);
        state = res.state;
      }
    }

    expect(state.phase).toBe('ACTION');
    expect(state.setupDraft).toBeUndefined();
    for (const pid of ['0', '1', '2']) {
      expect(state.players[pid].leaders).toHaveLength(4);
      expect(state.players[pid].leaders.every((l) => l.status === 'in_hand')).toBe(
        true
      );
    }
  });

  it('3. 進階個人獎勵板塊實際影響收成與生產結算', () => {
    const rng = makeDeterministicRng(9);
    let state = createInitialState({ playerIds: ['0', '1'], rng });
    state.players['0'].personalBonusTileId = 'adv_tile_2'; // 收成：1僕 2軍；生產：1木 1石 1金
    state.dice.black = 5;

    const beforeMil = state.players['0'].resources.military;
    const beforeServ = state.players['0'].resources.servant;
    const res = placeWorker(
      state,
      '0',
      { workerColor: 'black', target: { type: 'harvest', isMulti: false }, servantsSpent: 0 },
      rng
    );
    expect(res.ok).toBe(true);
    const tile = getPersonalBonusTileById('adv_tile_2');
    expect(res.state.players['0'].resources.military).toBe(
      beforeMil + (tile.harvestGain.military ?? 0)
    );
    expect(res.state.players['0'].resources.servant).toBe(
      beforeServ + (tile.harvestGain.servant ?? 0)
    );
  });

  it('4. 永久領袖：菲利波·布魯內萊斯基（免 3 元塔稅）與皮科·德拉·米蘭多拉（發展卡折 3 金）', () => {
    const rng = makeDeterministicRng(11);
    const state = createInitialState({ playerIds: ['0', '1'], rng });
    state.dice.black = 6;
    state.players['0'].resources.coin = 5;
    // 在角色塔 1 樓先放一個他家工人觸發塔稅，卡片設為需要 4 金的 c1_2
    state.towers.character[0].worker = { playerId: '1', workerColor: 'white', actionValue: 2 };
    state.towers.character[1].cardId = 'c1_2'; // 費用 4 金
    state.towers.character[1].worker = null;

    // 沒領袖時：塔稅 3 金 + 卡費 4 金 = 7 金 > 5 金 → 不可買
    const draft = {
      workerColor: 'black' as const,
      target: { type: 'tower' as const, color: 'character' as const, floor: 2 as const },
      servantsSpent: 0,
    };
    expect(validateAction(state, '0', draft).isValid).toBe(false);

    // 給玩家 0 打出布魯內萊斯基（免塔稅）+ 皮科（卡費折 3 金，4 金 → 1 金）
    state.players['0'].leaders = [
      { leaderId: 'ldr_filippo_brunelleschi', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_pico_della_mirandola', status: 'played', usedThisRound: false },
    ];
    const check = validateAction(state, '0', draft);
    expect(check.isValid).toBe(true);
    expect(check.towerTax).toBe(0);
    expect(check.totalCost.coin).toBe(1);
  });

  it('5. 永久領袖：切薩雷·波吉亞（免領地軍事門檻）與阿里奧斯托（可進入已佔據格）', () => {
    const rng = makeDeterministicRng(13);
    const state = createInitialState({ playerIds: ['0', '1'], rng });
    state.dice.black = 6;
    state.players['0'].cards.territory = ['t1_1', 't1_2']; // 第 3 張正常需 3 軍事
    state.players['0'].resources.military = 0;
    state.towers.territory[0].worker = { playerId: '1', workerColor: 'white', actionValue: 3 };
    state.towers.territory[0].cardId = 't1_3';

    const draft = {
      workerColor: 'black' as const,
      target: { type: 'tower' as const, color: 'territory' as const, floor: 1 as const },
      servantsSpent: 0,
    };
    expect(validateAction(state, '0', draft).isValid).toBe(false);

    state.players['0'].leaders = [
      { leaderId: 'ldr_cesare_borgia', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_ludovico_ariosto', status: 'played', usedThisRound: false },
    ];
    expect(validateAction(state, '0', draft).isValid).toBe(true);
  });

  it('6. 永久領袖：馬拉泰斯塔（中立 +3）、伊爾莫羅（有色固定 5）、盧克雷齊亞（有色 +2）與費德里科（單骰設 6）', () => {
    const rng = makeDeterministicRng(15);
    let state = createInitialState({ playerIds: ['0', '1'], rng });
    state.dice = { black: 1, white: 2, orange: 1 };
    state.players['0'].leaders = [
      { leaderId: 'ldr_sigismondo_malatesta', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_ludovico_il_moro', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_lucrezia_borgia', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_federico_montefeltro', status: 'played', usedThisRound: false },
    ];

    const neutralVal = calculateActionValue(state, '0', {
      workerColor: 'neutral',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(neutralVal.finalValue).toBe(3);

    const blackBefore = calculateActionValue(state, '0', {
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    // 伊爾莫羅固定 5 + 盧克雷齊亞 +2 = 7
    expect(blackBefore.baseDie).toBe(5);
    expect(blackBefore.finalValue).toBe(7);

    // 啟動費德里科將黑成員設為 6 → 6 + 2 = 8
    const act = activateLeader(state, '0', 'ldr_federico_montefeltro', {
      dieColor: 'black',
    });
    expect(act.ok).toBe(true);
    state = act.state;
    const blackAfter = calculateActionValue(state, '0', {
      workerColor: 'black',
      target: { type: 'council' },
      servantsSpent: 0,
    });
    expect(blackAfter.baseDie).toBe(6);
    expect(blackAfter.finalValue).toBe(8);
  });

  it('7. 永久領袖：聖麗塔（發展卡立即基礎資源翻倍）與教宗西斯篤四世（支持教會 +5 分）', () => {
    const rng = makeDeterministicRng(17);
    let state = createInitialState({ playerIds: ['0', '1'], rng });
    state.dice.black = 6;
    state.players['0'].leaders = [
      { leaderId: 'ldr_santa_rita', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_sisto_iv', status: 'played', usedThisRound: false },
    ];
    // t1_8 商業小鎮：立即 +3 金錢 → 聖麗塔翻倍應得 +6 金錢
    state.towers.territory[0].cardId = 't1_8';
    const coinBefore = state.players['0'].resources.coin;
    const placed = placeWorker(
      state,
      '0',
      {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 1 },
        servantsSpent: 0,
      },
      rng
    );
    expect(placed.ok).toBe(true);
    expect(placed.state.players['0'].resources.coin).toBe(coinBefore + 6);

    // 測試西斯篤四世於教廷開示支持教會時多 +5 勝利點數
    state.phase = 'VATICAN_REPORT';
    state.period = 1;
    state.players['0'].resources.faith = 3; // 3 信仰基礎給 3 分 + 西斯篤 5 分 = 8 分
    state.players['0'].resources.vp = 0;
    state.pendingActions = [
      {
        id: 'vat_0',
        playerId: '0',
        type: 'VATICAN_DECISION',
        payload: { period: 1, requiredFaith: 3, currentFaith: 3, vpReward: 8 },
      },
    ];
    const vatRes = resolveVaticanDecision(state, '0', true, rng);
    expect(vatRes.ok).toBe(true);
    expect(vatRes.state.players['0'].resources.vp).toBe(8);
  });

  it('8. 每輪一次領袖、棄置領袖換特權、羅倫佐複製能力與方案 A 回合結束節奏', () => {
    const rng = makeDeterministicRng(19);
    let state = createInitialState({ playerIds: ['0', '1'], rng });
    state.dice.black = 6;
    // 讓玩家 1 已打出巴托洛梅奧（每輪一次 +4 分）
    state.players['1'].leaders = [
      { leaderId: 'ldr_bartolomeo_colleoni', status: 'played', usedThisRound: false },
    ];
    // 玩家 0 手上有羅倫佐（需 35 分）、斯福爾扎（需 5 紫卡，拿來棄掉）、米開朗基羅（需 10 石，已達標）
    state.players['0'].resources.vp = 35;
    state.players['0'].resources.stone = 10;
    state.players['0'].leaders = [
      { leaderId: 'ldr_lorenzo_de_medici', status: 'in_hand', usedThisRound: false },
      { leaderId: 'ldr_francesco_sforza', status: 'in_hand', usedThisRound: false },
      { leaderId: 'ldr_michelangelo_buonarroti', status: 'in_hand', usedThisRound: false },
    ];

    // 1. 條件驗證
    expect(
      checkLeaderRequirement(
        state.players['0'],
        getLeaderById('ldr_lorenzo_de_medici')!.requirement
      )
    ).toBe(true);
    expect(
      checkLeaderRequirement(
        state.players['0'],
        getLeaderById('ldr_francesco_sforza')!.requirement
      )
    ).toBe(false);

    // 2. 放棋子前先打出羅倫佐複製巴托洛梅奧，並啟動獲得 +4 分
    let r = playLeader(state, '0', 'ldr_lorenzo_de_medici', {
      copiedLeaderId: 'ldr_bartolomeo_colleoni',
    });
    expect(r.ok).toBe(true);
    state = r.state;
    r = activateLeader(state, '0', 'ldr_lorenzo_de_medici');
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.players['0'].resources.vp).toBe(39);
    // 同一輪不可重複啟動
    expect(activateLeader(state, '0', 'ldr_lorenzo_de_medici').ok).toBe(false);

    // 3. 放棋子前棄掉斯福爾扎換 1 議會特權，可先反悔取消收回手牌，再重新棄置並領取特權
    r = discardLeader(state, '0', 'ldr_francesco_sforza');
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');
    expect(state.pendingActions[0].payload.discardedLeaderId).toBe(
      'ldr_francesco_sforza'
    );

    // 反悔取消棄置 → 領袖卡必須恢復為 in_hand 且議會特權移除
    r = declinePendingAction(state, '0', rng);
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.pendingActions).toHaveLength(0);
    expect(
      state.players['0'].leaders.find(
        (l) => l.leaderId === 'ldr_francesco_sforza'
      )?.status
    ).toBe('in_hand');

    // 重新確認棄置並領取 2 金，仍留在玩家 0 回合（因為尚未放棋子！）
    r = discardLeader(state, '0', 'ldr_francesco_sforza');
    expect(r.ok).toBe(true);
    state = r.state;
    r = chooseCouncilPrivilege(state, '0', ['coins'], rng);
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.turnMainActionDone).toBe(false);

    // 4. 玩家 0 放置棋子去收成；因手上仍有可打出的米開朗基羅，方案 A 應暫停於 turnMainActionDone = true
    r = placeWorker(
      state,
      '0',
      { workerColor: 'black', target: { type: 'harvest', isMulti: false }, servantsSpent: 0 },
      rng
    );
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.turnMainActionDone).toBe(true);

    // 5. 補打出米開朗基羅並啟動，接著點擊結束回合交棒給玩家 1
    state = playLeader(state, '0', 'ldr_michelangelo_buonarroti').state;
    state = activateLeader(state, '0', 'ldr_michelangelo_buonarroti').state;
    const endRes = endTurnAfterMainAction(state, '0', rng);
    expect(endRes.ok).toBe(true);
    expect(endRes.state.currentPlayerIndex).toBe(1);
    expect(endRes.state.turnMainActionDone).toBe(false);
  });

  it('9. 免費收成領袖（斯福爾扎）可正確串接 BONUS_HARVEST 並保留本回合落子權', () => {
    const rng = makeDeterministicRng(21);
    let state = createInitialState({ playerIds: ['0', '1'], rng });
    state.players['0'].leaders = [
      { leaderId: 'ldr_francesco_sforza', status: 'played', usedThisRound: false },
    ];
    let r = activateLeader(state, '0', 'ldr_francesco_sforza');
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.pendingActions[0].type).toBe('BONUS_HARVEST');

    const woodBefore = state.players['0'].resources.wood;
    r = resolveBonusHarvest(state, '0', { servantsSpent: 0 }, rng);
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.players['0'].resources.wood).toBe(woodBefore + 1); // 基礎個人板塊 +1 木
    expect(state.currentPlayerIndex).toBe(0); // 還沒放棋子，不可提早換人
  });

  it('10. boardgame.io playerView 防作弊隔離：玩家 0 絕對無法偷看玩家 1 的輪抽卡包與領袖手牌', () => {
    const multiplayer = Local();
    const client0 = Client({
      game: LorenzoGame,
      numPlayers: 2,
      playerID: '0',
      multiplayer,
      // @ts-expect-error setupData 透過 Local 測試傳遞進階模式
      setupData: { useAdvancedRules: true },
    });
    const client1 = Client({
      game: LorenzoGame,
      numPlayers: 2,
      playerID: '1',
      multiplayer,
    });
    client0.start();
    client1.start();

    // 直接測試 playerView 純函式遮罩
    const rawState = createInitialState({
      playerIds: ['0', '1'],
      settings: { useAdvancedRules: true },
      rng: makeDeterministicRng(99),
    });
    const view0 = LorenzoGame.playerView!({
      G: rawState,
      ctx: {} as never,
      playerID: '0',
    });
    expect(
      view0.setupDraft!.leaderPacks['0'].every(
        (id: string) => id !== '__hidden__'
      )
    ).toBe(true);
    expect(
      view0.setupDraft!.leaderPacks['1'].every(
        (id: string) => id === '__hidden__'
      )
    ).toBe(true);

    // 模擬進入遊戲後，玩家 1 有一張手牌與一張已打出領袖
    rawState.players['1'].leaders = [
      { leaderId: 'ldr_santa_rita', status: 'in_hand', usedThisRound: false },
      { leaderId: 'ldr_sisto_iv', status: 'played', usedThisRound: false },
    ];
    const view0After = LorenzoGame.playerView!({
      G: rawState,
      ctx: {} as never,
      playerID: '0',
    });
    expect(view0After.players['1'].leaders[0].leaderId).toBe('__hidden__');
    expect(view0After.players['1'].leaders[1].leaderId).toBe('ldr_sisto_iv');

    client0.stop();
    client1.stop();
  });

  it('11. 等待大廳流程：未滿員不可開始，全員入座後由房主啟動進入進階輪抽或基礎開局', () => {
    const rng = makeDeterministicRng(101);
    let state = createInitialState({
      playerIds: ['0', '1'],
      settings: { useAdvancedRules: true },
      startInLobby: true,
      rng,
    });

    expect(state.phase).toBe('LOBBY');
    expect(state.joinedPlayerIds).toEqual(['0']);

    // 玩家 1 尚未加入時，房主無法開始
    expect(startMatchFromLobby(state, '0', rng).ok).toBe(false);

    // 玩家 1 進入並同步暱稱後，標記已入座
    state = updatePlayerName(state, '1', '梅迪奇');
    expect(state.joinedPlayerIds).toEqual(['0', '1']);
    expect(state.players['1'].name).toBe('梅迪奇');

    // 非房主不可切換規則、踢人或開始遊戲
    expect(setLobbyAdvancedRules(state, '1', false).ok).toBe(false);
    expect(kickLobbyPlayer(state, '1', '0').ok).toBe(false);
    expect(startMatchFromLobby(state, '1', rng).ok).toBe(false);

    // 房主可踢除離線／幽靈玩家並釋放席位，且不可踢除自己
    expect(kickLobbyPlayer(state, '0', '0').ok).toBe(false);
    const kicked = kickLobbyPlayer(state, '0', '1');
    expect(kicked.ok).toBe(true);
    expect(kicked.state.joinedPlayerIds).toEqual(['0']);
    expect(startMatchFromLobby(kicked.state, '0', rng).ok).toBe(false);

    // 玩家重新加入後即可正常開局
    state = updatePlayerName(kicked.state, '1', '梅迪奇');

    // 房主點擊開始 → 進入進階開局 SETUP_DRAFT，且初始順位與金錢依隨機抽籤更新
    const started = startMatchFromLobby(state, '0', rng);
    expect(started.ok).toBe(true);
    expect(started.state.phase).toBe('SETUP_DRAFT');
    expect(started.state.setupDraft?.stage).toBe('BONUS_TILE');
    expect(started.state.setupDraft?.bonusTileOrder).toEqual(
      [...started.state.turnOrder].reverse()
    );
    expect(
      started.state.players[started.state.turnOrder[0]].resources.coin
    ).toBe(5);
    expect(
      started.state.players[started.state.turnOrder[1]].resources.coin
    ).toBe(6);
  });

  it('12. 開局隨機抽順位：依抽出順序配發 5/6/7/8 初始金錢與反向板塊挑選順位', () => {
    const ordersSeen = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      const rng = makeDeterministicRng(seed * 37);
      let state = createInitialState({
        playerIds: ['0', '1', '2', '3'],
        settings: { useAdvancedRules: true },
        startInLobby: true,
        rng,
      });
      state = updatePlayerName(state, '1', '麥地奇');
      state = updatePlayerName(state, '2', '史特羅齊');
      state = updatePlayerName(state, '3', '帕齊');

      const started = startMatchFromLobby(state, '0', rng);
      expect(started.ok).toBe(true);
      const next = started.state;
      ordersSeen.add(next.turnOrder.join(','));

      // 驗證每位玩家初始金錢與隨機順位嚴格對齊（5 / 6 / 7 / 8）
      const expectedCoins = [5, 6, 7, 8];
      next.turnOrder.forEach((pid, idx) => {
        expect(next.players[pid].resources.coin).toBe(expectedCoins[idx]);
      });

      // 驗證反向順位挑選板塊
      expect(next.setupDraft?.bonusTileOrder).toEqual(
        [...next.turnOrder].reverse()
      );
      expect(
        next.actionLog.some((entry) =>
          entry.message.includes('隨機抽籤決定初始行動順位')
        )
      ).toBe(true);
    }

    // 不同種子必須產生多種不同順位組合，而非永遠固定 0,1,2,3
    expect(ordersSeen.size).toBeGreaterThan(1);
  });

  it('13. 領袖「阿里奧斯托」進入已被佔據的單人格（收成／市集）時，雙方棋子皆完整保留且維持同區有色限制', () => {
    const rng = makeDeterministicRng(77);
    let state = createInitialState({ playerIds: ['0', '1'], rng });
    state.dice = { black: 5, white: 5, orange: 5 };
    state.players['1'].leaders = [
      { leaderId: 'ldr_ludovico_ariosto', status: 'played', usedThisRound: false },
    ];

    // 玩家 0 先佔據收成單人格
    let r = placeWorker(
      state,
      '0',
      { workerColor: 'black', target: { type: 'harvest', isMulti: false }, servantsSpent: 0 },
      rng,
      { autoEndTurn: true }
    );
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.boardSpaces.harvestSingle?.playerId).toBe('0');

    // 玩家 1 憑阿里奧斯托進入同一個收成單人格：不可覆蓋玩家 0 的棋子
    r = placeWorker(
      state,
      '1',
      { workerColor: 'black', target: { type: 'harvest', isMulti: false }, servantsSpent: 0 },
      rng
    );
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.boardSpaces.harvestSingle?.playerId).toBe('0');
    expect(state.boardSpaces.harvestSingleExtra).toHaveLength(1);
    expect(state.boardSpaces.harvestSingleExtra?.[0].playerId).toBe('1');

    // 玩家 0 仍受同區不可放兩枚己方有色成員限制（證明原棋子紀錄未被抹掉）
    const p0SecondColored = validateAction(state, '0', {
      workerColor: 'white',
      target: { type: 'harvest', isMulti: false },
      servantsSpent: 0,
    });
    expect(p0SecondColored.isValid).toBe(false);
  });

  it('14. 領袖邊界規則：羅倫佐不可複製自己領袖、費德里科無有色成員不觸發暫停、聖麗塔與減產絕罰順序正確', () => {
    const rng = makeDeterministicRng(88);
    const state = createInitialState({
      playerIds: ['0', '1'],
      excommunicationTiles: ['ex_1_2', 'ex_2_1', 'ex_3_1'], // ex_1_2: 獲得金錢 -1
      rng,
    });
    state.dice = { black: 5, white: 5, orange: 5 };

    // 1. 羅倫佐不可複製「自己」已打出的巴托洛梅奧
    state.players['0'].resources.vp = 35;
    state.players['0'].leaders = [
      { leaderId: 'ldr_bartolomeo_colleoni', status: 'played', usedThisRound: true },
      { leaderId: 'ldr_lorenzo_de_medici', status: 'in_hand', usedThisRound: false },
    ];
    expect(
      playLeader(state, '0', 'ldr_lorenzo_de_medici', {
        copiedLeaderId: 'ldr_bartolomeo_colleoni',
      }).ok
    ).toBe(false);
    expect(hasPlayableOrActivatableLeader(state, '0')).toBe(false);

    // 2. 費德里科在場上已無可用有色成員（只剩 neutral）時，不可視為可啟動領袖
    state.players['0'].availableWorkers = ['neutral'];
    state.players['0'].leaders = [
      { leaderId: 'ldr_federico_montefeltro', status: 'played', usedThisRound: false },
    ];
    expect(hasPlayableOrActivatableLeader(state, '0')).toBe(false);

    // 3. 聖麗塔 × 第 1 時期金錢減產 (ex_1_2)：拿 t1_8 (#8 城邦，立即 +3 金) → 先減產 (3-1=2) 再翻倍 = +4 金
    state.players['0'].availableWorkers = ['black'];
    state.players['0'].excommunicatedPeriods = [1];
    state.players['0'].leaders = [
      { leaderId: 'ldr_santa_rita', status: 'played', usedThisRound: false },
    ];
    state.towers.territory[0].cardId = 't1_8'; // 立即 +3 金
    const coinBefore = state.players['0'].resources.coin;
    const res = placeWorker(
      state,
      '0',
      {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 1 },
        servantsSpent: 0,
      },
      rng
    );
    expect(res.ok).toBe(true);
    expect(res.state.players['0'].resources.coin).toBe(coinBefore + 4);
  });

  it('15. 啟動會彈窗的領袖（斯福爾扎／達文西／貢扎加）後點擊取消，應還原 usedThisRound 且不中斷回合', () => {
    const rng = makeDeterministicRng(777);
    const state = createInitialState({
      playerIds: ['0', '1'],
      playerNames: { '0': '玩家一', '1': '玩家二' },
      settings: { useAdvancedRules: true },
      rng,
    });
    state.phase = 'ACTION';
    state.turnOrder = ['0', '1'];
    state.currentPlayerIndex = 0;
    state.players['0'].leaders = [
      { leaderId: 'ldr_francesco_sforza', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_leonardo_da_vinci', status: 'played', usedThisRound: false },
      { leaderId: 'ldr_ludovico_iii_gonzaga', status: 'played', usedThisRound: false },
    ];

    // 1. 斯福爾扎（免費收成）啟動 → 取消 → usedThisRound 恢復 false
    const actHarvest = activateLeader(state, '0', 'ldr_francesco_sforza');
    expect(actHarvest.ok).toBe(true);
    expect(actHarvest.state.pendingActions[0].type).toBe('BONUS_HARVEST');
    expect(actHarvest.state.players['0'].leaders[0].usedThisRound).toBe(true);
    const cancelHarvest = declinePendingAction(actHarvest.state, '0', rng);
    expect(cancelHarvest.ok).toBe(true);
    expect(cancelHarvest.state.pendingActions).toHaveLength(0);
    expect(cancelHarvest.state.players['0'].leaders[0].usedThisRound).toBe(false);
    expect(cancelHarvest.state.turnOrder[cancelHarvest.state.currentPlayerIndex]).toBe('0');

    // 2. 達文西（免費生產）啟動 → 取消 → usedThisRound 恢復 false
    const actProd = activateLeader(cancelHarvest.state, '0', 'ldr_leonardo_da_vinci');
    expect(actProd.ok).toBe(true);
    expect(actProd.state.pendingActions[0].type).toBe('BONUS_PRODUCTION');
    const cancelProd = declinePendingAction(actProd.state, '0', rng);
    expect(cancelProd.ok).toBe(true);
    expect(cancelProd.state.players['0'].leaders[1].usedThisRound).toBe(false);

    // 3. 貢扎加（議會特權）啟動 → 取消 → usedThisRound 恢復 false
    const actPriv = activateLeader(cancelProd.state, '0', 'ldr_ludovico_iii_gonzaga');
    expect(actPriv.ok).toBe(true);
    expect(actPriv.state.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');
    const cancelPriv = declinePendingAction(actPriv.state, '0', rng);
    expect(cancelPriv.ok).toBe(true);
    expect(cancelPriv.state.pendingActions).toHaveLength(0);
    expect(cancelPriv.state.players['0'].leaders[2].usedThisRound).toBe(false);
  });
});
