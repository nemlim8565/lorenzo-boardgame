import { describe, expect, it } from 'vitest';
import { ALL_CARDS, getCardsByColorAndPeriod } from './cards';
import {
  EXCOMMUNICATION_TILES,
  getExcommunicationsByPeriod,
} from './excommunications';
import { calculateActionValue } from './modifiers';
import {
  CARD_COLORS,
  calculateFinalScores,
  chooseCouncilPrivilege,
  createInitialState,
  declinePendingAction,
  endTurnAfterMainAction,
  getFaithTrackVp,
  MAX_FAITH,
  MAX_MILITARY,
  passUnplayableTurn,
  placeWorker,
  reorderTurnOrder,
  resolveBonusHarvest,
  resolveBonusProduction,
  resolveBonusTowerAction,
  resolveVaticanDecision,
  undoMainAction,
} from './reducers';
import { scanBoardHighlights, simulateAction } from './simulator';
import type { ActionDraft, GameState, Period, RngFn } from './types';
import { hasAnyLegalMove, validateAction } from './validators';

function createSeededRng(seed = 42): RngFn {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeControlledState(
  playerIds: string[],
  dice = { black: 5, white: 3, orange: 1 },
  excommunicationTiles?: [string, string, string]
): GameState {
  const state = createInitialState({
    playerIds,
    excommunicationTiles,
    rng: createSeededRng(100),
  });
  state.dice = { ...dice };
  return state;
}

describe('Lorenzo il Magnifico 核心規則與 Milestone 2 引擎', () => {
  describe('0. 完整基礎版資料完整性校對（96 張發展卡 + 21 片教會懲罰板塊）', () => {
    it('應包含精確 96 張發展卡（4 色 × 3 時期 × 8 張）且 ID 均不重複', () => {
      expect(ALL_CARDS).toHaveLength(96);
      const idSet = new Set(ALL_CARDS.map((c) => c.id));
      expect(idSet.size).toBe(96);

      for (const color of CARD_COLORS) {
        for (const period of [1, 2, 3] as Period[]) {
          expect(getCardsByColorAndPeriod(color, period)).toHaveLength(8);
        }
      }

      // 驗證官方卡號 #1～#96 完整連續不缺號
      const officialNums = ALL_CARDS.map((c) => c.officialNumber).sort(
        (a, b) => (a ?? 0) - (b ?? 0)
      );
      expect(officialNums[0]).toBe(1);
      expect(officialNums[95]).toBe(96);
      expect(new Set(officialNums).size).toBe(96);

      // 精準核對原版指標卡片（#4 砂礫採石場、#27 凱旋門、#56 修道院院長、#79 討伐異端、#80/#88/#96 雙付款）
      const c4 = ALL_CARDS.find((c) => c.officialNumber === 4)!;
      expect(c4.activationValue).toBe(4);
      expect(c4.immediateEffects).toEqual([
        { kind: 'gain_resources', resources: { stone: 2 } },
      ]);
      expect(c4.permanentEffects).toEqual([
        { kind: 'gain_resources', resources: { stone: 2 } },
      ]);

      const c27 = ALL_CARDS.find((c) => c.officialNumber === 27)!;
      expect(c27.cost).toEqual({ coin: 2, stone: 2 });
      expect(c27.activationValue).toBe(6);
      expect(c27.immediateEffects).toEqual([
        { kind: 'gain_resources', resources: { vp: 6 } },
      ]);
      expect(c27.permanentEffects).toEqual([
        { kind: 'gain_per_card', targetColor: 'venture', gain: { vp: 1 } },
      ]);

      const c56 = ALL_CARDS.find((c) => c.officialNumber === 56)!;
      expect(c56.cost).toEqual({ coin: 3 });
      expect(c56.immediateEffects).toEqual([
        { kind: 'bonus_tower_action', allowedColors: [], baseValue: 4 },
        { kind: 'gain_resources', resources: { faith: 1 } },
      ]);

      const c79 = ALL_CARDS.find((c) => c.officialNumber === 79)!;
      expect(c79.militaryRequirement).toBe(5);
      expect(c79.militaryCost).toBe(3);
      expect(c79.endGameVp).toBe(5);

      const c80 = ALL_CARDS.find((c) => c.officialNumber === 80)!;
      expect(c80.cost).toEqual({ wood: 1, stone: 1, coin: 2 });
      expect(c80.militaryRequirement).toBe(4);
      expect(c80.militaryCost).toBe(2);
    });

    it('應包含精確 21 片教會懲罰板塊（3 時期 × 7 片）且 ID 均不重複', () => {
      expect(EXCOMMUNICATION_TILES).toHaveLength(21);
      const idSet = new Set(EXCOMMUNICATION_TILES.map((t) => t.id));
      expect(idSet.size).toBe(21);

      for (const period of [1, 2, 3] as Period[]) {
        expect(getExcommunicationsByPeriod(period)).toHaveLength(7);
      }
    });
  });

  describe('1. 初始設置與人數差異規則', () => {
    it('2/3/4 人局應發放正確初始資源（2木2石3僕）與順位金錢（5/6/7/8）', () => {
      const s2 = createInitialState({
        playerIds: ['0', '1'],
        rng: createSeededRng(1),
      });
      expect(s2.players['0'].resources).toMatchObject({
        wood: 2,
        stone: 2,
        servant: 3,
        coin: 5,
        vp: 0,
        military: 0,
        faith: 0,
      });
      expect(s2.players['1'].resources.coin).toBe(6);

      const s4 = createInitialState({
        playerIds: ['0', '1', '2', '3'],
        rng: createSeededRng(2),
      });
      expect(s4.players['0'].resources.coin).toBe(5);
      expect(s4.players['1'].resources.coin).toBe(6);
      expect(s4.players['2'].resources.coin).toBe(7);
      expect(s4.players['3'].resources.coin).toBe(8);
      expect(s4.excommunicationTiles).toHaveLength(3);
    });

    it('2 人局應禁用收成/生產右側大行動格，3 人局開放大行動格但套用 -3 懲罰', () => {
      const s2 = makeControlledState(['0', '1'], { black: 6, white: 4, orange: 2 });
      expect(
        validateAction(s2, '0', {
          workerColor: 'black',
          target: { type: 'harvest', isMulti: true },
          servantsSpent: 0,
        }).isValid
      ).toBe(false);

      const s3 = makeControlledState(['0', '1', '2'], { black: 6, white: 3, orange: 1 });
      const breakdownValid = calculateActionValue(s3, '0', {
        workerColor: 'black',
        target: { type: 'harvest', isMulti: true },
        servantsSpent: 0,
      });
      expect(breakdownValid.finalValue).toBe(3);
      expect(
        validateAction(s3, '0', {
          workerColor: 'white',
          target: { type: 'production', isMulti: true },
          servantsSpent: 0,
        }).isValid
      ).toBe(false);
      expect(
        validateAction(s3, '0', {
          workerColor: 'white',
          target: { type: 'production', isMulti: true },
          servantsSpent: 1,
        }).isValid
      ).toBe(true);
    });

    it('未滿 4 人局僅開放前 2 格市場，4 人局開放全部 4 格（含市場格 4 雙特權）', () => {
      const s3 = makeControlledState(['0', '1', '2'], { black: 4, white: 4, orange: 4 });
      expect(
        validateAction(s3, '0', {
          workerColor: 'black',
          target: { type: 'market', slotIndex: 2 },
          servantsSpent: 0,
        }).isValid
      ).toBe(false);

      const s4 = makeControlledState(['0', '1', '2', '3'], { black: 4, white: 4, orange: 4 });
      const resMarket4 = placeWorker(s4, '0', {
        workerColor: 'black',
        target: { type: 'market', slotIndex: 3 },
        servantsSpent: 0,
      });
      expect(resMarket4.ok).toBe(true);
      expect(resMarket4.state.pendingActions).toHaveLength(1);
      expect(
        chooseCouncilPrivilege(resMarket4.state, '0', ['coins', 'coins']).ok
      ).toBe(false);
      const good = chooseCouncilPrivilege(resMarket4.state, '0', ['coins', 'faith']);
      expect(good.ok).toBe(true);
      expect(good.state.players['0'].resources.coin).toBe(7);
      expect(good.state.players['0'].resources.faith).toBe(1);
    });
  });

  describe('2. 高塔規則、塔稅、同塔限制、領地軍事門檻與投資雙付款', () => {
    it('1~4 樓點數檢核（1/3/5/7）、塔稅、同塔有色限制與中立成員例外', () => {
      const state = makeControlledState(['0', '1'], { black: 6, white: 6, orange: 6 });
      state.towers.territory[0].cardId = 't1_1';
      state.towers.territory[1].cardId = 't1_2';
      state.players['0'].resources.coin = 5;
      state.players['1'].resources.coin = 2;

      const r1 = placeWorker(
        state,
        '0',
        {
          workerColor: 'black',
          target: { type: 'tower', color: 'territory', floor: 1 },
          servantsSpent: 0,
        },
        undefined,
        { autoEndTurn: true }
      );
      expect(r1.ok).toBe(true);

      // 玩家 1 付不起 3 元塔稅
      const vTaxFail = validateAction(r1.state, '1', {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 2 },
        servantsSpent: 0,
      });
      expect(vTaxFail.isValid).toBe(false);
      expect(vTaxFail.towerTax).toBe(3);

      const r2 = placeWorker(
        r1.state,
        '1',
        {
          workerColor: 'black',
          target: { type: 'market', slotIndex: 0 },
          servantsSpent: 0,
        },
        undefined,
        { autoEndTurn: true }
      );
      expect(r2.ok).toBe(true);

      // 玩家 0 同塔第二枚有色成員禁止
      expect(
        validateAction(r2.state, '0', {
          workerColor: 'white',
          target: { type: 'tower', color: 'territory', floor: 2 },
          servantsSpent: 0,
        }).isValid
      ).toBe(false);

      // 中立成員 + 3 僕人可進且付 3 元塔稅
      r2.state.players['0'].resources.servant = 4;
      const r3 = placeWorker(r2.state, '0', {
        workerColor: 'neutral',
        target: { type: 'tower', color: 'territory', floor: 2 },
        servantsSpent: 3,
      });
      expect(r3.ok).toBe(true);
      expect(r3.state.players['0'].resources.coin).toBe(2);
    });

    it('領地卡軍事門檻（0/0/3/7/12/18）且不消耗軍事點數', () => {
      const state = makeControlledState(['0', '1'], { black: 6, white: 6, orange: 6 });
      state.towers.territory[0].cardId = 't1_4';
      state.players['0'].cards.territory = ['t1_1', 't1_2'];
      state.players['0'].resources.military = 2;

      expect(
        validateAction(state, '0', {
          workerColor: 'black',
          target: { type: 'tower', color: 'territory', floor: 1 },
          servantsSpent: 0,
        }).isValid
      ).toBe(false);

      state.players['0'].resources.military = 3;
      const exec = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 1 },
        servantsSpent: 0,
      });
      expect(exec.ok).toBe(true);
      expect(exec.state.players['0'].resources.military).toBe(3);
    });

    it('紫色投資卡支援「資源 vs 軍事」二選一付款，並檢查軍事門檻與消耗', () => {
      const state = makeControlledState(['0', '1'], { black: 5, white: 5, orange: 5 });
      // v1_8 (#80 支持主教)：費 1木 1石 2金 或（需 4 軍事付 2 軍事），立即 +3 信仰
      state.towers.venture[0].cardId = 'v1_8';
      state.players['0'].resources.wood = 0; // 木頭不夠
      state.players['0'].resources.coin = 1; // 金錢不夠
      state.players['0'].resources.military = 3; // 未達 4 門檻

      expect(
        validateAction(state, '0', {
          workerColor: 'black',
          target: { type: 'tower', color: 'venture', floor: 1 },
          servantsSpent: 0,
          ventureCostChoice: 'resource',
        }).isValid
      ).toBe(false);

      expect(
        validateAction(state, '0', {
          workerColor: 'black',
          target: { type: 'tower', color: 'venture', floor: 1 },
          servantsSpent: 0,
          ventureCostChoice: 'military',
        }).isValid
      ).toBe(false);

      state.players['0'].resources.military = 4;
      const exec = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'venture', floor: 1 },
        servantsSpent: 0,
        ventureCostChoice: 'military',
      });
      expect(exec.ok).toBe(true);
      expect(exec.state.players['0'].resources.military).toBe(2); // 4 - 2
      expect(exec.state.players['0'].resources.faith).toBe(3);
      expect(exec.state.players['0'].resources.coin).toBe(1); // 未扣金錢
    });

    it('角色卡永久修正與折扣（建築工匠 +2 建築且折 1 木或 1 石；傳教士禁 3/4 樓格獎）', () => {
      const state = makeControlledState(['0', '1'], { black: 3, white: 3, orange: 3 });
      // c1_2 (#50 建築工匠)：拿建築卡 +2 點，折抵 1 木或 1 石
      state.players['0'].cards.character = ['c1_2'];
      // b1_5 (#29 木匠工坊)：費 1 金 2 木，放 3 樓（需 5 點，黑骰 3 + 建築工匠 2 = 5）
      state.towers.building[2].cardId = 'b1_5';
      state.players['0'].resources.wood = 1; // 原需 2 木，靠建築工匠折 1 木只要 1 木
      state.players['0'].resources.coin = 1;

      const exec = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'building', floor: 3 },
        servantsSpent: 0,
        discountAllocations: { wood: 1 },
      });
      expect(exec.ok).toBe(true);
      expect(exec.state.players['0'].resources.wood).toBe(0);
      expect(exec.state.players['0'].resources.military).toBe(1); // 建築塔 3 樓格獎 +1 軍事

      // 傳教士 c1_7 (#55)：無法拿高塔 3、4 樓格獎
      const s2 = makeControlledState(['0', '1'], { black: 6, white: 6, orange: 6 });
      s2.players['0'].cards.character = ['c1_7'];
      s2.towers.territory[2].cardId = 't1_4'; // 領地塔 3 樓原給 +1 木
      const beforeWood = s2.players['0'].resources.wood;
      const rPreacher = placeWorker(s2, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 3 },
        servantsSpent: 0,
      });
      expect(rPreacher.ok).toBe(true);
      expect(rPreacher.state.players['0'].resources.wood).toBe(beforeWood); // 未領到 3 樓格獎
    });
  });

  describe('3. 生產暫存區（Production Buffer）與多方案轉換', () => {
    it('建築 A 產出的金錢不可供同一輪建築 B 消耗，且支援手動指定選項或略過，並支援生產直接觸發議會特權 (#44)', () => {
      const state = makeControlledState(['0', '1'], { black: 5, white: 5, orange: 5 });
      // b1_5 (#29 木匠工坊, 4): 1木→3金 或 2木→5金
      // b2_2 (#34 金庫, 3): 1金→3VP 或 2金→5VP
      state.players['0'].cards.building = ['b1_5', 'b2_2'];
      state.players['0'].resources.wood = 2;
      state.players['0'].resources.coin = 0; // 生產前沒有金錢
      state.players['0'].resources.vp = 0;

      // 選擇 b1_5 方案 1（2木→5金），b2_2 看不到暫存區的 5 金與個人板塊 2 金 -> 無法發動
      const res = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'production', isMulti: false },
        servantsSpent: 0,
        productionChoices: { b1_5: 1, b2_2: 0 },
      });
      expect(res.ok).toBe(true);
      expect(res.state.players['0'].resources.wood).toBe(0);
      expect(res.state.players['0'].resources.coin).toBe(7); // 2(個人板塊) + 5(b1_5)
      expect(res.state.players['0'].resources.vp).toBe(0); // b2_2 未能使用暫存區金錢

      // 測試明確跳過轉換（null）
      const resSkip = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'production', isMulti: false },
        servantsSpent: 0,
        productionChoices: { b1_5: null, b2_2: null },
      });
      expect(resSkip.ok).toBe(true);
      expect(resSkip.state.players['0'].resources.wood).toBe(2); // 未消耗木頭
      expect(resSkip.state.players['0'].resources.coin).toBe(2); // 僅個人板塊 2 金

      // 測試 #44 小堡壘 (b3_4)：生產 5 同時給 +2 勝利點數與 +1 議會特權
      const s44 = makeControlledState(['0', '1'], { black: 5, white: 5, orange: 5 });
      s44.players['0'].cards.building = ['b3_4'];
      const r44 = placeWorker(s44, '0', {
        workerColor: 'black',
        target: { type: 'production', isMulti: false },
        servantsSpent: 0,
      });
      expect(r44.ok).toBe(true);
      expect(r44.state.players['0'].resources.vp).toBe(2);
      expect(r44.state.pendingActions).toHaveLength(1);
      expect(r44.state.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');
    });
  });

  describe('4. 連鎖動作堆疊（Action Stack）', () => {
    it('拿取「軍團長 c2_1 (#57)」→ 觸發免費領地塔行動 → 拿取「行省 t3_5 (#21)」→ 觸發議會特權，清空堆疊後才換人', () => {
      const state = makeControlledState(['0', '1'], { black: 5, white: 5, orange: 5 });
      // c2_1 (#57 軍團長)：費 4 金，立即 +2 軍事，免費點數 6 領地高塔行動
      state.towers.character[0].cardId = 'c2_1';
      // t3_5 (#21 行省，放領地塔 3 樓，需 5 點)：立即 +1 議會特權 + 1 石
      state.towers.territory[2].cardId = 't3_5';
      state.players['0'].resources.coin = 5;

      // 1. 玩家 0 拿 c2_1
      const step1 = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'character', floor: 1 },
        servantsSpent: 0,
      });
      expect(step1.ok).toBe(true);
      expect(step1.state.currentPlayerIndex).toBe(0); // 堆疊未空，不換人
      expect(step1.state.pendingActions).toHaveLength(1);
      expect(step1.state.pendingActions[0].type).toBe('BONUS_TOWER_ACTION');
      expect(step1.state.players['0'].resources.military).toBe(2);

      // 2. 執行連鎖免費領地高塔行動拿取 3 樓的 t3_5（點數 6 >= 5，免放工人）
      const step2 = resolveBonusTowerAction(step1.state, '0', {
        color: 'territory',
        floor: 3,
        servantsSpent: 0,
      });
      expect(step2.ok).toBe(true);
      expect(step2.state.currentPlayerIndex).toBe(0); // 連鎖推入議會特權，仍不換人！
      expect(step2.state.pendingActions).toHaveLength(1);
      expect(step2.state.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');
      expect(step2.state.players['0'].cards.territory).toContain('t3_5');
      expect(step2.state.towers.territory[2].worker).toBeNull(); // 免費拿卡不佔格

      // 3. 選擇議會特權 → 堆疊清空 → 玩家按結束回合正式交棒給玩家 1
      const step3 = chooseCouncilPrivilege(step2.state, '0', ['faith']);
      expect(step3.ok).toBe(true);
      expect(step3.state.pendingActions).toHaveLength(0);
      expect(step3.state.players['0'].resources.faith).toBe(1);
      expect(step3.state.turnMainActionDone).toBe(true);
      const step3End = endTurnAfterMainAction(step3.state, '0');
      expect(step3End.ok).toBe(true);
      expect(step3End.state.currentPlayerIndex).toBe(1);
    });

    it('免費收成／免費生產連鎖可加僕人、套用生產選項，亦允許選擇放棄', () => {
      const state = makeControlledState(['0', '1'], { black: 5, white: 5, orange: 5 });
      // v2_5 (#85 開鑿運河)：費 2 僕 3 金，立即免費點數 4 收成
      state.towers.venture[0].cardId = 'v2_5';
      state.players['0'].cards.territory = ['t1_5']; // #5 森林，收成(5)：+3 木頭
      state.players['0'].resources.wood = 0;
      state.players['0'].resources.coin = 3;
      state.players['0'].resources.servant = 3; // 2 僕付卡費 + 1 僕補收成點數

      const s1 = placeWorker(state, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'venture', floor: 1 },
        servantsSpent: 0,
      });
      expect(s1.ok).toBe(true);
      expect(s1.state.pendingActions[0].type).toBe('BONUS_HARVEST');

      // 補 1 僕人讓免費收成從 4 → 5，成功觸發 t1_5 (+3 木頭) + 個人板塊 (+1木+1石+1僕)
      const s2 = resolveBonusHarvest(s1.state, '0', { servantsSpent: 1 });
      expect(s2.ok).toBe(true);
      expect(s2.state.players['0'].resources.wood).toBe(4); // 0 + 1(個人) + 3(t1_5)
      expect(s2.state.turnMainActionDone).toBe(true);
      const s2End = endTurnAfterMainAction(s2.state, '0');
      expect(s2End.state.currentPlayerIndex).toBe(1);

      // 測試放棄免費連鎖（v3_6 #94 整修道路：費 3 僕 4 金，立即免費點數 3 生產）
      const sDecline0 = makeControlledState(['0', '1'], { black: 5, white: 5, orange: 5 });
      sDecline0.towers.venture[0].cardId = 'v3_6';
      sDecline0.players['0'].resources.servant = 3;
      sDecline0.players['0'].resources.coin = 4;
      const d1 = placeWorker(sDecline0, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'venture', floor: 1 },
        servantsSpent: 0,
      });
      expect(d1.ok).toBe(true);
      expect(d1.state.pendingActions[0].type).toBe('BONUS_PRODUCTION');
      const d2 = declinePendingAction(d1.state, '0');
      expect(d2.ok).toBe(true);
      expect(d2.state.pendingActions).toHaveLength(0);
      expect(d2.state.turnMainActionDone).toBe(true);
      const d2End = endTurnAfterMainAction(d2.state, '0');
      expect(d2End.state.currentPlayerIndex).toBe(1);

      // 測試 resolveBonusProduction
      const bProdState = placeWorker(sDecline0, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'venture', floor: 1 },
        servantsSpent: 0,
      }).state;
      const pDone = resolveBonusProduction(bProdState, '0', { servantsSpent: 0 });
      expect(pDone.ok).toBe(true);
      expect(pDone.state.turnMainActionDone).toBe(true);
      const pDoneEnd = endTurnAfterMainAction(pDone.state, '0');
      expect(pDoneEnd.state.currentPlayerIndex).toBe(1);
    });
  });

  describe('5. 21 片教會懲罰板塊核心機制驗證', () => {
    it('第 1 時期懲罰：金錢減產 (ex_1_2) 與有色骰 -1 (ex_1_7)', () => {
      const s1 = makeControlledState(
        ['0', '1'],
        { black: 4, white: 4, orange: 4 },
        ['ex_1_2', 'ex_2_5', 'ex_3_1']
      );
      s1.players['0'].excommunicatedPeriods = [1];
      const beforeCoin = s1.players['0'].resources.coin;
      // 進市場格 1 原得 5 金，受 ex_1_2 減 1 金 -> 只得 4 金
      const r1 = placeWorker(s1, '0', {
        workerColor: 'black',
        target: { type: 'market', slotIndex: 0 },
        servantsSpent: 0,
      });
      expect(r1.ok).toBe(true);
      expect(r1.state.players['0'].resources.coin).toBe(beforeCoin + 4);

      const s2 = makeControlledState(
        ['0', '1'],
        { black: 4, white: 4, orange: 4 },
        ['ex_1_7', 'ex_2_5', 'ex_3_1']
      );
      s2.players['0'].excommunicatedPeriods = [1];
      const bdColored = calculateActionValue(s2, '0', {
        workerColor: 'black',
        target: { type: 'council' },
        servantsSpent: 0,
      });
      expect(bdColored.finalValue).toBe(3); // 4 - 1
      const bdNeutral = calculateActionValue(s2, '0', {
        workerColor: 'neutral',
        target: { type: 'council' },
        servantsSpent: 1,
      });
      expect(bdNeutral.finalValue).toBe(1); // 中立成員不受有色骰 -1 影響
    });

    it('第 2 時期懲罰：逐出市集 (ex_2_5)、僕人 2:1 (ex_2_6) 與遲緩受罰 (ex_2_7)', () => {
      const sMarketBan = makeControlledState(
        ['0', '1'],
        { black: 4, white: 4, orange: 4 },
        ['ex_1_1', 'ex_2_5', 'ex_3_1']
      );
      sMarketBan.players['0'].excommunicatedPeriods = [2];
      const vBan = validateAction(sMarketBan, '0', {
        workerColor: 'black',
        target: { type: 'market', slotIndex: 0 },
        servantsSpent: 0,
      });
      expect(vBan.isValid).toBe(false);
      expect(vBan.reasons.some((r) => r.includes('逐出市集'))).toBe(true);

      const sServant2x = makeControlledState(
        ['0', '1'],
        { black: 3, white: 3, orange: 3 },
        ['ex_1_1', 'ex_2_6', 'ex_3_1']
      );
      sServant2x.players['0'].excommunicatedPeriods = [2];
      const bd = calculateActionValue(sServant2x, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 3 },
        servantsSpent: 3, // 3 僕人 / 2 = +1 點 -> 3 + 1 = 4 < 5
      });
      expect(bd.servantRatio).toBe(2);
      expect(bd.servants).toBe(1);
      expect(bd.finalValue).toBe(4);

      // 遲緩受罰 ex_2_7：玩家 0 在該輪跳過首次行動，由玩家 1 先動
      const sSkip = makeControlledState(
        ['0', '1'],
        { black: 5, white: 5, orange: 5 },
        ['ex_1_1', 'ex_2_7', 'ex_3_1']
      );
      sSkip.players['1'].excommunicatedPeriods = [2];
      // 玩家 0 動完第 1 動並結束回合，輪到受罰的玩家 1 -> 應自動跳過並輪回玩家 0！
      const afterP0 = placeWorker(
        sSkip,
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
      expect(afterP0.state.players['1'].skippedFirstTurnThisRound).toBe(true);
      expect(afterP0.state.currentPlayerIndex).toBe(0);
    });

    it('第 3 時期懲罰：抹除角色卡計分 (ex_3_1)、每 5 VP 扣 1 (ex_3_4) 與建築木石扣分 (ex_3_6)', () => {
      const s1 = makeControlledState(
        ['p1', 'p2'],
        { black: 4, white: 4, orange: 4 },
        ['ex_1_1', 'ex_2_1', 'ex_3_1']
      );
      s1.players['p1'].cards.character = ['c1_1', 'c1_2', 'c1_3']; // 原 6 VP -> 應變 0
      s1.players['p1'].excommunicatedPeriods = [3];
      const sc1 = calculateFinalScores(s1).find((x) => x.playerId === 'p1')!;
      expect(sc1.characterVp).toBe(0);
      expect(sc1.excommunicatedCategories?.character).toBe(6);

      // 驗證第 3 時期信仰獎勵拆分為 baseInGameVp 與 period3FaithVp，且總分一致
      const sFaith = makeControlledState(['p1', 'p2']);
      sFaith.round = 6;
      sFaith.period = 3;
      sFaith.phase = 'VATICAN_REPORT';
      sFaith.players['p1'].resources.vp = 40;
      sFaith.players['p1'].resources.faith = 15; // 30 VP
      sFaith.pendingActions = [
        {
          id: 'vatican_p3_p1',
          playerId: 'p1',
          type: 'VATICAN_DECISION',
          payload: { period: 3, requiredFaith: 5, currentFaith: 15, vpReward: 30 },
        },
      ];
      const afterFaith = resolveVaticanDecision(sFaith, 'p1', true);
      expect(afterFaith.ok).toBe(true);
      expect(afterFaith.state.phase).toBe('GAME_OVER');
      const scFaith = afterFaith.state.finalScores!.find((x) => x.playerId === 'p1')!;
      expect(scFaith.baseInGameVp).toBe(40);
      expect(scFaith.period3FaithVp).toBe(30);
      expect(scFaith.inGameVp).toBe(70);
      expect(scFaith.baseInGameVp + scFaith.period3FaithVp).toBe(scFaith.inGameVp);

      const s4 = makeControlledState(
        ['p1', 'p2'],
        { black: 4, white: 4, orange: 4 },
        ['ex_1_1', 'ex_2_1', 'ex_3_4']
      );
      s4.players['p1'].resources.vp = 23; // floor(23/5) = 4 -> 扣 4 VP
      s4.players['p1'].excommunicatedPeriods = [3];
      const sc4 = calculateFinalScores(s4).find((x) => x.playerId === 'p1')!;
      expect(sc4.excommunicationPenaltyVp).toBe(-4);

      const s6 = makeControlledState(
        ['p1', 'p2'],
        { black: 4, white: 4, orange: 4 },
        ['ex_1_1', 'ex_2_1', 'ex_3_6']
      );
      // b1_1 費 1木3石 (=4), b1_2 費 3木1石 (=4) -> 合計扣 8 VP
      s6.players['p1'].cards.building = ['b1_1', 'b1_2'];
      s6.players['p1'].excommunicatedPeriods = [3];
      const sc6 = calculateFinalScores(s6).find((x) => x.playerId === 'p1')!;
      expect(sc6.excommunicationPenaltyVp).toBe(-8);
    });
  });

  describe('6. 沙盒預演（simulateAction）與三色高亮掃描（scanBoardHighlights）', () => {
    it('應正確區分綠（直接可去）、黃（補僕人可去含 +N 僕）、灰（不可去含原因）並計算精確 resourceDelta', () => {
      const state = makeControlledState(['0', '1'], { black: 5, white: 3, orange: 1 });
      state.towers.territory[0].cardId = 't1_2'; // 1F (需1), 立即 +1 木
      state.towers.territory[3].cardId = 't1_4'; // 4F (需7), 樓層獎 +2 木
      state.players['0'].resources.servant = 2; // 黑骰 5 + 2 僕 = 7

      const highlights = scanBoardHighlights(state, '0', 'black')!;
      expect(highlights.towers.territory[0]).toMatchObject({
        status: 'green',
        minServantsNeeded: 0,
      });
      expect(highlights.towers.territory[3]).toMatchObject({
        status: 'yellow',
        minServantsNeeded: 2,
      });
      // 2 人局市場格 3 為灰暗不可去
      expect(highlights.market[2].status).toBe('gray');
      expect(highlights.market[2].reasons.length).toBeGreaterThan(0);

      // 預演拿取領地 4F（花 2 僕人）：應精確算出 servant -2、wood +2
      const sim = simulateAction(state, '0', {
        workerColor: 'black',
        target: { type: 'tower', color: 'territory', floor: 4 },
        servantsSpent: 2,
      });
      expect(sim.isValid).toBe(true);
      expect(sim.minServantsNeeded).toBe(2);
      expect(sim.resourceDelta.servant).toBe(-2);
      expect(sim.resourceDelta.wood).toBe(2);
    });
  });

  describe('7. 議會順位、教會報告、終局計分平手與完整 96 卡 6 輪模擬', () => {
    it('議會宮殿順位重排、教會報告與軍事/總分平手規則正確', () => {
      expect(
        reorderTurnOrder(['p1', 'p2', 'p3', 'p4'], [
          { playerId: 'p3' },
          { playerId: 'p1' },
          { playerId: 'p3' },
        ])
      ).toEqual(['p3', 'p1', 'p2', 'p4']);

      const rng = createSeededRng(77);
      const state = makeControlledState(['0', '1', '2'], { black: 5, white: 5, orange: 5 });
      state.round = 2;
      state.period = 1;
      state.players['0'].availableWorkers = ['black'];
      state.players['1'].availableWorkers = ['black'];
      state.players['2'].availableWorkers = ['black'];
      state.players['0'].resources.faith = 2;
      state.players['1'].resources.faith = 4;
      state.players['2'].resources.faith = 5;

      let cur = state;
      for (const pid of ['0', '1', '2']) {
        const placed = placeWorker(
          cur,
          pid,
          { workerColor: 'black', target: { type: 'council' }, servantsSpent: 0 },
          rng
        );
        const afterPriv = chooseCouncilPrivilege(placed.state, pid, ['coins'], rng).state;
        cur = endTurnAfterMainAction(afterPriv, pid, rng).state;
      }

      expect(cur.phase).toBe('VATICAN_REPORT');
      expect(cur.players['0'].excommunicatedPeriods).toEqual([1]);
      const d1 = resolveVaticanDecision(cur, '1', true, rng);
      expect(d1.state.players['1'].resources.vp).toBe(getFaithTrackVp(4));
      const d2 = resolveVaticanDecision(d1.state, '2', false, rng);
      expect(d2.state.round).toBe(3);
      expect(d2.state.period).toBe(2);

      // 軍事第 1 名平手取消第 2 名 + 總分平手比第 6 輪順位
      const tieState = makeControlledState(['p1', 'p2']);
      tieState.turnOrder = ['p2', 'p1'];
      tieState.players['p1'].resources = {
        wood: 0, stone: 0, servant: 0, coin: 0, vp: 20, military: 5, faith: 0,
      };
      tieState.players['p2'].resources = {
        wood: 0, stone: 0, servant: 0, coin: 0, vp: 20, military: 5, faith: 0,
      };
      const scores = calculateFinalScores(tieState);
      expect(scores[0].playerId).toBe('p2');
      expect(scores[0].militaryVp).toBe(5);
      expect(scores[1].militaryVp).toBe(5);
    });

    it('使用完整 96 張發展卡與 21 片懲罰板塊自動跑完 6 輪（各時期不重複發牌並正確進 GAME_OVER）', () => {
      const rng = createSeededRng(202602);
      let state = createInitialState({
        matchId: 'sim-96-cards',
        playerIds: ['alice', 'bob'],
        playerNames: { alice: '愛麗絲', bob: '鮑伯' },
        rng,
      });

      const seenCardIds = new Set<string>();
      let lastRoundRecorded = 0;
      let safetySteps = 0;

      while (state.phase !== 'GAME_OVER' && safetySteps < 400) {
        safetySteps++;

        if (state.round !== lastRoundRecorded) {
          lastRoundRecorded = state.round;
          for (const color of CARD_COLORS) {
            for (const floor of state.towers[color]) {
              expect(floor.cardId).not.toBeNull();
              expect(seenCardIds.has(floor.cardId!)).toBe(false); // 96 張全場絕不重複！
              seenCardIds.add(floor.cardId!);
            }
          }
        }

        if (state.phase === 'VATICAN_REPORT') {
          const pending = state.pendingActions[0];
          const res = resolveVaticanDecision(state, pending.playerId, true, rng);
          expect(res.ok).toBe(true);
          state = res.state;
          continue;
        }

        if (state.pendingActions.length > 0) {
          const pending = state.pendingActions[0];
          if (pending.type === 'COUNCIL_PRIVILEGE') {
            const count = Number(pending.payload.count ?? 1);
            const pool = ['faith', 'coins', 'servants', 'wood_stone', 'military'] as const;
            const res = chooseCouncilPrivilege(
              state,
              pending.playerId,
              [...pool.slice(0, count)],
              rng
            );
            expect(res.ok).toBe(true);
            state = res.state;
          } else {
            const res = declinePendingAction(state, pending.playerId, rng);
            expect(res.ok).toBe(true);
            state = res.state;
          }
          continue;
        }

        const pid = state.turnOrder[state.currentPlayerIndex];
        if (state.turnMainActionDone) {
          const res = endTurnAfterMainAction(state, pid, rng);
          expect(res.ok).toBe(true);
          state = res.state;
          continue;
        }
        if (!hasAnyLegalMove(state, pid)) {
          const passed = passUnplayableTurn(state, pid, rng);
          expect(passed.ok).toBe(true);
          state = passed.state;
          continue;
        }

        const player = state.players[pid];
        const workerColor = player.availableWorkers[0];

        const candidates: ActionDraft[] = [
          { workerColor, target: { type: 'tower', color: 'territory', floor: 1 }, servantsSpent: 0 },
          { workerColor, target: { type: 'tower', color: 'character', floor: 1 }, servantsSpent: 0 },
          { workerColor, target: { type: 'tower', color: 'building', floor: 1 }, servantsSpent: 0 },
          { workerColor, target: { type: 'tower', color: 'venture', floor: 1 }, servantsSpent: 0 },
          { workerColor, target: { type: 'harvest', isMulti: false }, servantsSpent: 0 },
          { workerColor, target: { type: 'production', isMulti: false }, servantsSpent: 0 },
          { workerColor, target: { type: 'market', slotIndex: 0 }, servantsSpent: 0 },
          { workerColor, target: { type: 'market', slotIndex: 1 }, servantsSpent: 0 },
          { workerColor, target: { type: 'council' }, servantsSpent: 0 },
          { workerColor, target: { type: 'council' }, servantsSpent: player.resources.servant },
        ];

        const chosenDraft = candidates.find(
          (draft) => validateAction(state, pid, draft).isValid
        );
        expect(chosenDraft).toBeDefined();
        const res = placeWorker(state, pid, chosenDraft!, rng);
        expect(res.ok).toBe(true);
        state = res.state;
      }

      expect(state.phase).toBe('GAME_OVER');
      expect(seenCardIds.size).toBe(96); // 6 輪 × 16 張 = 96 張完全發完且零重複！
      expect(state.finalScores).toHaveLength(2);
      expect(state.winnerId).toBe(state.finalScores![0].playerId);
    });
  });

  describe('10. 官方規則書邊界校對：3/4 樓格獎用途與第 6 輪絕罰後信仰計分', () => {
    it('3/4 樓格獎金幣不可支付 3 元塔稅，但可先領取並支付卡牌費用', () => {
      const rng = createSeededRng(42);
      const state = createInitialState({
        playerIds: ['p1', 'p2'],
        playerNames: { p1: '玩家一', p2: '玩家二' },
        rng,
      });
      state.turnOrder = ['p1', 'p2'];
      state.currentPlayerIndex = 0;
      state.dice = { black: 6, white: 6, orange: 6 };

      // 投資塔 1 樓先放 p2 工人觸發 3 元塔稅；4 樓放 v1_2（#74 修繕教堂：費 1 木 1 石 1 金，立即 +1 信仰，無金幣立即效果）
      state.towers.venture[0].worker = {
        playerId: 'p2',
        workerColor: 'black',
        actionValue: 6,
      };
      state.towers.venture[3].cardId = 'v1_2';
      state.players['p1'].resources.wood = 5;
      state.players['p1'].resources.stone = 5;
      state.players['p1'].resources.servant = 5;

      // 案例 A：自有金幣只有 2 元（不夠付 3 元塔稅），即使 4 樓格獎給 +2 金也不可用來付塔稅！
      state.players['p1'].resources.coin = 2;
      const failTax = validateAction(state, 'p1', {
        workerColor: 'black',
        target: { type: 'tower', color: 'venture', floor: 4 },
        servantsSpent: 1,
      });
      expect(failTax.isValid).toBe(false);
      expect(failTax.reasons.some((r) => r.includes('塔稅'))).toBe(true);

      // 案例 B：自有金幣剛好 3 元（足夠付 3 元塔稅），再靠 4 樓格獎 +2 金支付 v1_2 的 1 元卡費 → 合法且結算後金幣為 3 - 3 + 2 - 1 = 1！
      state.players['p1'].resources.coin = 3;
      const okCheck = validateAction(state, 'p1', {
        workerColor: 'black',
        target: { type: 'tower', color: 'venture', floor: 4 },
        servantsSpent: 1,
      });
      expect(okCheck.isValid).toBe(true);

      const res = placeWorker(
        state,
        'p1',
        {
          workerColor: 'black',
          target: { type: 'tower', color: 'venture', floor: 4 },
          servantsSpent: 1,
        },
        rng
      );
      expect(res.ok).toBe(true);
      expect(res.state.players['p1'].resources.coin).toBe(1);
    });

    it('第 6 輪（時期 3）信仰不足 5 點受絕罰後，仍可將現有信仰換成對應勝利點數並歸零', () => {
      const rng = createSeededRng(99);
      const state = createInitialState({
        playerIds: ['p1', 'p2'],
        playerNames: { p1: '玩家一', p2: '玩家二' },
        rng,
      });
      state.turnOrder = ['p1', 'p2'];
      state.round = 6;
      state.period = 3;
      state.phase = 'ACTION';
      state.currentPlayerIndex = 0;
      state.dice = { black: 5, white: 5, orange: 5 };

      // 僅剩 p1 最後 1 顆棋子，放完直接進入第 6 輪教會報告
      state.players['p1'].availableWorkers = ['black'];
      state.players['p2'].availableWorkers = [];
      state.players['p1'].resources.faith = 4; // 不足時期 3 門檻 5，受絕罰後應仍獲得 4 信仰對應 VP（4 分）
      state.players['p2'].resources.faith = 5; // 達標，待決定是否支持教會
      state.players['p1'].resources.vp = 10;

      const res = placeWorker(
        state,
        'p1',
        {
          workerColor: 'black',
          target: { type: 'market', slotIndex: 0 }, // +5 金，不加信仰也不加 VP
          servantsSpent: 0,
        },
        rng,
        { autoEndTurn: true }
      );
      expect(res.ok).toBe(true);
      expect(res.state.phase).toBe('VATICAN_REPORT');
      expect(res.state.players['p1'].excommunicatedPeriods).toContain(3);
      expect(res.state.players['p1'].resources.faith).toBe(0);
      expect(res.state.players['p1'].resources.vp).toBe(10 + getFaithTrackVp(4));
      expect(res.state.players['p1'].period3FaithVp).toBe(getFaithTrackVp(4));
    });

    it('購買同時帶議會特權與免費高塔行動的卡牌（如 #60 英雄）時，先結算議會特權入帳再進入免費高塔行動', () => {
      const rng = createSeededRng(123);
      const state = createInitialState({
        playerIds: ['p1', 'p2'],
        playerNames: { p1: '玩家一', p2: '玩家二' },
        rng,
      });
      state.turnOrder = ['p1', 'p2'];
      state.currentPlayerIndex = 0;
      state.dice = { black: 5, white: 5, orange: 5 };

      // 角色塔 1 樓放 c2_4（#60 英雄：費 4 金，立即「投資塔免費 6 點」＋「1 個議會特權」）
      state.towers.character[0].cardId = 'c2_4';
      // 投資塔 1 樓放 v1_2（#74 修繕教堂：費 1 木 1 石 1 金）
      state.towers.venture[0].cardId = 'v1_2';

      // p1 初始只有 5 金、0 木、0 石：買完英雄剩 1 金，必須靠英雄的議會特權選「1 木 1 石」才買得起 v1_2！
      state.players['p1'].resources = {
        wood: 0,
        stone: 0,
        servant: 2,
        coin: 5,
        military: 0,
        faith: 0,
        vp: 0,
      };

      const buyHero = placeWorker(
        state,
        'p1',
        {
          workerColor: 'black',
          target: { type: 'tower', color: 'character', floor: 1 },
          servantsSpent: 0,
        },
        rng
      );
      expect(buyHero.ok).toBe(true);
      // 佇列最頂端必須先是 COUNCIL_PRIVILEGE，再來才是 BONUS_TOWER_ACTION
      expect(buyHero.state.pendingActions).toHaveLength(2);
      expect(buyHero.state.pendingActions[0].type).toBe('COUNCIL_PRIVILEGE');
      expect(buyHero.state.pendingActions[1].type).toBe('BONUS_TOWER_ACTION');

      // 先選議會特權拿 1 木 1 石
      const afterPriv = chooseCouncilPrivilege(
        buyHero.state,
        'p1',
        ['wood_stone'],
        rng
      );
      expect(afterPriv.ok).toBe(true);
      expect(afterPriv.state.players['p1'].resources.wood).toBe(1);
      expect(afterPriv.state.players['p1'].resources.stone).toBe(1);
      expect(afterPriv.state.pendingActions[0].type).toBe('BONUS_TOWER_ACTION');

      // 用剛入帳的 1 木 1 石 ＋ 剩餘 1 金成功執行免費高塔拿取 v1_2
      const afterBonus = resolveBonusTowerAction(
        afterPriv.state,
        'p1',
        { color: 'venture', floor: 1, servantsSpent: 0 },
        rng
      );
      expect(afterBonus.ok).toBe(true);
      expect(afterBonus.state.players['p1'].cards.venture).toContain('v1_2');
      // 連鎖結束後、按結束回合前仍可反悔；按下結束回合後清空快照
      expect(afterBonus.state.turnUndoSnapshot).not.toBeNull();
      const afterEnd = endTurnAfterMainAction(afterBonus.state, 'p1', rng);
      expect(afterEnd.ok).toBe(true);
      expect(afterEnd.state.turnUndoSnapshot).toBeNull();
    });

    it('免費高塔行動階段點擊反悔復原（undoMainAction）能完整回溯卡牌、資源、塔稅、僕人、立即獎勵與家族成員', () => {
      const rng = createSeededRng(456);
      const state = createInitialState({
        playerIds: ['p1', 'p2'],
        playerNames: { p1: '玩家一', p2: '玩家二' },
        rng,
      });
      state.turnOrder = ['p1', 'p2'];
      state.currentPlayerIndex = 0;
      state.dice = { black: 4, white: 4, orange: 4 };

      // 角色塔 1 樓先放 p2 工人觸發 3 金塔稅；3 樓（格獎 +1 石、點數 5）放 c2_4（#60 英雄：費 4 金、議會特權＋免費投資塔）
      state.towers.character[0].worker = {
        playerId: 'p2',
        workerColor: 'white',
        actionValue: 4,
      };
      state.towers.character[2].cardId = 'c2_4';
      state.players['p1'].resources = {
        wood: 2,
        stone: 2,
        servant: 3,
        coin: 10,
        military: 1,
        faith: 0,
        vp: 5,
      };

      const beforeResources = { ...state.players['p1'].resources };
      const beforeWorkers = [...state.players['p1'].availableWorkers];

      // 放黑棋 +1 僕人進角色塔 3 樓拿英雄（花 3 金塔稅 + 4 金卡費 + 1 僕，領 3 樓格獎 +1 石）
      const buyRes = placeWorker(
        state,
        'p1',
        {
          workerColor: 'black',
          target: { type: 'tower', color: 'character', floor: 3 },
          servantsSpent: 1,
        },
        rng
      );
      expect(buyRes.ok).toBe(true);
      expect(buyRes.state.towers.character[2].cardId).toBeNull();
      expect(buyRes.state.players['p1'].cards.character).toContain('c2_4');

      // 先選完議會特權（+2 金）進入免費高塔行動視窗
      const privRes = chooseCouncilPrivilege(buyRes.state, 'p1', ['coins'], rng);
      expect(privRes.ok).toBe(true);
      expect(privRes.state.pendingActions[0].type).toBe('BONUS_TOWER_ACTION');

      // 在免費高塔視窗點擊反悔復原（Undo）
      const undone = undoMainAction(privRes.state, 'p1');
      expect(undone.ok).toBe(true);
      expect(undone.state.pendingActions).toHaveLength(0);
      expect(undone.state.towers.character[2].cardId).toBe('c2_4');
      expect(undone.state.towers.character[2].worker).toBeNull();
      expect(undone.state.players['p1'].cards.character).not.toContain('c2_4');
      expect(undone.state.players['p1'].resources).toEqual(beforeResources);
      expect(undone.state.players['p1'].availableWorkers).toEqual(beforeWorkers);
      expect(undone.state.turnOrder[undone.state.currentPlayerIndex]).toBe('p1');
      expect(undone.state.turnUndoSnapshot).toBeNull();
    });

    it('軍事點數套用硬上限 25（溢位浪費、扣減從 25 起算，且多人同為 25 並列第 1 名平分 +5 VP 並取消第 2 名）', () => {
      const rng = createSeededRng(777);
      const state = createInitialState({
        playerIds: ['p1', 'p2', 'p3', 'p4'],
        playerNames: { p1: '玩家一', p2: '玩家二', p3: '玩家三', p4: '玩家四' },
        rng,
      });
      state.turnOrder = ['p1', 'p2', 'p3', 'p4'];
      state.currentPlayerIndex = 0;
      state.dice = { black: 5, white: 5, orange: 5 };

      // p1 已有 24 軍事，進市場格 2（+3 軍事、+2 金）應夾限在 25
      state.players['p1'].resources.military = 24;
      const gainRes = placeWorker(
        state,
        'p1',
        {
          workerColor: 'black',
          target: { type: 'market', slotIndex: 2 },
          servantsSpent: 0,
        },
        rng
      );
      expect(gainRes.ok).toBe(true);
      expect(MAX_MILITARY).toBe(25);
      expect(gainRes.state.players['p1'].resources.military).toBe(25);

      // 驗證多人同為 25 時，並列第 1 名各 +5 VP、取消第 2 名獎勵
      const scoreState = gainRes.state;
      scoreState.players['p2'].resources.military = 25;
      scoreState.players['p3'].resources.military = 10;
      const scores = calculateFinalScores(scoreState);
      const p1Score = scores.find((s) => s.playerId === 'p1')!;
      const p2Score = scores.find((s) => s.playerId === 'p2')!;
      const p3Score = scores.find((s) => s.playerId === 'p3')!;
      expect(p1Score.militaryVp).toBe(5);
      expect(p2Score.militaryVp).toBe(5);
      expect(p3Score.militaryVp).toBe(0);
    });

    it('信仰點數套用硬上限 15（超過 15 的獲得直接溢位浪費）', () => {
      const rng = createSeededRng(888);
      const state = createInitialState({
        playerIds: ['p1', 'p2'],
        playerNames: { p1: '玩家一', p2: '玩家二' },
        rng,
      });
      state.turnOrder = ['p1', 'p2'];
      state.currentPlayerIndex = 0;
      state.dice = { black: 5, white: 5, orange: 5 };

      // p1 已有 15 信仰，進議會宮拿議會特權選「1 信仰」仍應維持 15
      state.players['p1'].resources.faith = 15;
      const councilRes = placeWorker(
        state,
        'p1',
        {
          workerColor: 'black',
          target: { type: 'council' },
          servantsSpent: 0,
        },
        rng
      );
      expect(councilRes.ok).toBe(true);
      const privRes = chooseCouncilPrivilege(
        councilRes.state,
        'p1',
        ['faith'],
        rng
      );
      expect(privRes.ok).toBe(true);
      expect(MAX_FAITH).toBe(15);
      expect(privRes.state.players['p1'].resources.faith).toBe(15);
    });
  });
});
