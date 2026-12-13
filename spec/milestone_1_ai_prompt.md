# Milestone 1 開發步驟與 AI Prompt 指令集

> **使用方式**：請先將 `SPEC.md` 放在專案根目錄，然後在 AI 編程工具（Cursor / Claude Code / Windsurf）中，依照下方 **Step 1 → Step 5** 的順序貼上 Prompt。每完成一個 Step 確認無報錯後，再進行下一個 Step。

---

## 建議目錄結構（Milestone 1）

```text
lorenzo-online/
├── SPEC.md                        # 完整開發規格書
├── package.json
├── src/
│   ├── engine/                    # 純函式規則引擎（前後端共用，零 React 依賴）
│   │   ├── types.ts               # 核心 TypeScript 型別
│   │   ├── mockCards.ts           # 16 張具代表性的測試用發展卡
│   │   ├── modifiers.ts           # 行動點數修正管線 (calculateActionValue)
│   │   ├── validators.ts          # 行動合法性檢核 (高塔/收成/生產/市場/議會)
│   │   ├── reducers.ts            # 狀態轉換、教會報告與終局計分邏輯
│   │   └── engine.test.ts         # Vitest 核心規則單元測試
│   ├── game/
│   │   └── lorenzoGame.ts         # boardgame.io Game 定義（橋接 engine）
│   ├── server/
│   │   └── index.ts               # boardgame.io Server（支援房間連線）
│   └── client/                    # React + Tailwind 最小可玩測試介面
│       ├── App.tsx
│       ├── Board.tsx
│       └── components/
```

---

## Step 1：專案初始化與核心型別建立

**目標**：建立乾淨的 Vite + React + TypeScript + Tailwind CSS + `boardgame.io` + Vitest 專案，並定義 Milestone 1 所需的型別與 16 張測試卡。

**直接貼給 AI 的 Prompt：**
```text
請閱讀專案根目錄的 SPEC.md。我們現在要開始實作 Milestone 1（核心規則引擎與多人連線骨架 MVP）。

請先完成以下初始化工作：
1. 建立使用 Vite + React + TypeScript + Tailwind CSS + boardgame.io + Vitest 的專案結構（參考 src/engine、src/game、src/server、src/client 分層）。
2. 在 src/engine/types.ts 中，依據 SPEC.md 第 3 節建立乾淨的 TypeScript 型別定義。確保 src/engine 目錄完全不依賴 React 或 boardgame.io。
3. 在 src/engine/mockCards.ts 中，建立 16 張具代表性的繁體中文測試用發展卡（4 種顏色各 4 張，涵蓋基本資源獲取、固定資源費用、領地收成啟動點數、建築生產轉換效果、投資卡終局 VP），用於 Milestone 1 跑完整 6 輪測試。

請先不要寫 UI，完成專案設定、types.ts 與 mockCards.ts 並確保 TypeScript 編譯無誤。
```

---

## Step 2：純函式規則引擎與 6 輪狀態機

**目標**：實作 `ModifierPipeline`、五大行動區域合法性驗證、塔稅、僕人加點、教會報告（Vatican Report）與終局計分。

**直接貼給 AI 的 Prompt：**
```text
請依照 SPEC.md 第 4 節的規則，在 src/engine/ 中實作純函式規則引擎（不可直接 mutate 傳入的 state，或使用 immer 保持不可變性）：

1. src/engine/modifiers.ts：
   - 實作 calculateActionValue(state, playerId, actionContext)，計算「骰子基礎值 + 僕人加點(1:1) - 大格懲罰(-3)」，並回傳詳細拆解（actionValueBreakdown）。

2. src/engine/validators.ts：
   - 實作五大行動區域檢核：
     * 高塔（1~4 樓需求 1/3/5/7、每層限 1 枚、同塔不可有同玩家兩枚有色工人但中立工人不受限、塔內已有他人或自己工人須付 3 元塔稅、每色上限 6 張、領地卡軍事門檻 0/0/3/7/12/18）。
     * 收成與生產（需求 >=1、2 人局關閉右側大格、同區不可兩枚同玩家有色工人、右側大格 -3 點數）。
     * 市場（需求 >=1、未滿 4 人僅開前 2 格）。
     * 議會宮殿（需求 >=1、無上限、獲得 1 金錢 + 1 議會特權）。

3. src/engine/reducers.ts：
   - 實作初始化（依 2~4 人發放初始資源 2 木 2 石 3 僕與 5/6/7/8 金錢）。
   - 實作 ROUND_START（翻牌入塔、擲 3 顆骰子、歸還 4 枚工人）。
   - 實作放置工人結算（含基本議會特權 5 選 1）。
   - 實作 VATICAN_REPORT（第 2/4/6 輪檢查信仰門檻 3/4/5，達標可選支持歸零換 VP 或拒絕吃懲罰，未達標強制吃懲罰）。
   - 實作 ROUND_END（清塔、依議會宮殿首次出現順序重排下輪 turnOrder）。
   - 實作 GAME_OVER 終局計分（綠卡階梯、藍卡階梯、紫卡總和、軍事第 1/2 名與平手取消第 2 名規則、剩餘資源每 5 換 1 VP、同分比順位）。
```

---

## Step 3：撰寫核心規則單元測試（驗證邏輯零 Bug）

**目標**：在接上畫面之前，先用 Vitest 跑過所有關鍵邊界條件，避免後續 UI 除錯困難。

**直接貼給 AI 的 Prompt：**
```text
請在 src/engine/engine.test.ts 使用 Vitest 撰寫完整的單元測試，涵蓋以下情境並執行測試直到全部通過：
1. 初始設置：2/3/4 人局的初始金錢（5/6/7/8）與行動格開放狀態（2 人局禁用收成/生產大格、未滿 4 人關閉市場格 3/4）。
2. 高塔規則：1~4 樓點數檢核、3 元塔稅觸發條件、同塔不可放兩枚同玩家有色工人、中立工人可無視同塔限制、領地卡第 3 張起需 3 軍事點數。
3. 議會宮殿與順位重排：多名玩家與同一玩家放多次議會宮殿時，下一輪 turnOrder 正確排序。
4. 教會報告：第 2/4/6 輪信仰達標（支持歸零拿分 vs 拒絕）與未達標強制懲罰。
5. 終局計分：軍事點數第 1 名平手時，兩人皆得 5 分且取消第 2 名獎勵；總分平手時由第 6 輪順位較前者獲勝。
6. 完整模擬測試：用程式自動跑完一場 2 人局的 6 輪流程，確認能正確進入 GAME_OVER 並產出最終排名。
```

---

## Step 4：串接 `boardgame.io` 多人連線 Server

**目標**：將純函式引擎包進 `boardgame.io` 的 `Game` 物件，並啟動本機多人連線 Server。

**直接貼給 AI 的 Prompt：**
```text
單元測試已通過。現在請建立多人連線層：
1. 在 src/game/lorenzoGame.ts 中定義 boardgame.io 的 Game 物件，將 setup、moves（placeWorker、chooseCouncilPrivilege、vaticanDecision 等）與階段切換橋接到 src/engine/。
2. 在 src/server/index.ts 建立 boardgame.io Server，支援建立與加入 2~4 人房間（先提供簡單的房間 ID 加入即可，密碼與持久化留待後續 Milestone）。
3. 在 package.json 中設定同時啟動前端 Vite 與後端 Server 的 dev 指令。
```

---

## Step 5：建立最小可玩測試介面（Minimal Playable UI）

**目標**：做出乾淨、資訊清楚的測試版前端，讓你開 2～4 個瀏覽器分頁就能實際點選玩完 6 輪，確認整體節奏與引擎運作正常。

**直接貼給 AI 的 Prompt：**
```text
請在 src/client/ 使用 React + Tailwind CSS 建立 Milestone 1 的最小可玩測試介面（先求清楚好操作，精緻美術與預演高亮留到 Milestone 2）：
1. 簡易大廳畫面：輸入玩家名稱、選擇建立房間（2~4 人）或輸入房間代碼加入。
2. 主遊戲畫面：
   - 頂部狀態列：顯示目前時期/輪次、當前行動玩家、三顆骰子點數、回合順位。
   - 中央主圖板：四座高塔（顯示卡片名稱、費用、效果與佔格工人）、收成區、生產區、議會宮殿、市場。
   - 個人面板：顯示自己資源（木/石/僕/金/VP/MP/FP）、可用工人（黑/白/橘/中立）點擊選取、僕人花費數量加減按鈕、已擁有的發展卡列表。
   - 互動彈窗：觸發議會特權 5 選 1、教會報告二選一，以及終局計分總表。
3. 確認當玩家點選無效格子時，能直接顯示來自 src/engine/validators.ts 的繁體中文錯誤原因。
```

---

## Milestone 1 驗收檢查清單（完成後再進 Milestone 2）

- [ ] `npm run test` 所有 Vitest 核心規則測試 100% 通過。
- [ ] 可開啟 2 個（或 3～4 個）瀏覽器分頁加入同一個房間，同步看到彼此動作與擲骰結果。
- [ ] 能實際從第 1 輪順暢操作到第 6 輪結束，途中第 2、4、6 輪正確彈出教會報告。
- [ ] 終局計分畫面正確顯示各項得分與最終勝者。

> 完成 Milestone 1 試玩後，我們再根據你實際遊玩的體感與現有程式碼架構，微調並產出 Milestone 2（96 張完整卡牌資料、連鎖堆疊與沙盒預演高亮）的詳細 Prompt！