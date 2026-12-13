# Milestone 2 開發規格與實作紀錄（完整基礎版資料、連鎖堆疊、沙盒預演與三色高亮）

> **文件用途**：對應 [spec_v2_0.md](./spec_v2_0.md) 第 6 節 Milestone 2 目標，完整記錄本階段的架構分層、資料 Schema、96 張發展卡與 21 片教會懲罰板塊的資料驅動設計、純函式引擎升級、前端預演與高亮規格，以及驗收檢查清單，供 Review 與後續 Milestone 3 銜接參考。

---

## 目錄結構（Milestone 2）

```text
lorenzo/
├── spec_v2_0.md                     # 總開發規格書
├── milestone_1_ai_prompt.md         # Milestone 1 實作步驟與 Prompt
├── milestone_2_spec.md              # 本文件：Milestone 2 規格與實作紀錄
├── src/
│   ├── engine/                      # 零外部依賴純函式引擎（前後端共用）
│   │   ├── types.ts                 # 完整 Discriminated Union 型別（CardEffect / ExcommunicationEffect / SimulationResult）
│   │   ├── cards.ts                 # 基礎版完整 96 張繁體中文發展卡（4 色 × 3 時期 × 8 張）
│   │   ├── excommunications.ts      # 基礎版完整 21 片繁體中文教會懲罰板塊（3 時期 × 7 片）
│   │   ├── mockCards.ts             # 資源/顏色標籤、議會特權清單、個人獎勵板塊與相容匯出
│   │   ├── modifiers.ts             # Modifier Pipeline（點數修正、2:1 僕人、折扣池、資源減產懲罰）
│   │   ├── validators.ts            # 五大行動格、紫卡雙付款、彈性折扣、市場禁令、免費高塔行動檢核
│   │   ├── reducers.ts              # EffectResolver、LIFO Action Stack、Production Buffer、教會報告與終局懲罰
│   │   ├── simulator.ts             # 沙盒預演（simulateAction）與全圖板三色高亮掃描（scanBoardHighlights）
│   │   └── engine.test.ts           # Vitest 18 項核心與 M2 單元測試
│   ├── game/
│   │   ├── lorenzoGame.ts           # boardgame.io Game 橋接（全 Move 採 client: false 權威結算）
│   │   └── lorenzoGame.test.ts      # boardgame.io Client 整合測試（含 Immer Proxy 相容性）
│   ├── server/
│   │   └── index.ts                 # boardgame.io Server（Port 8000）
│   └── client/                      # React + Tailwind 互動介面
│       ├── App.tsx                  # 大廳、舊房號啟動驗證（防幽靈房搶座）、ErrorBoundary
│       ├── Board.tsx                # 遊戲主容器（整合三色高亮掃描與沙盒預演狀態）
│       └── components/
│           ├── TopBar.tsx           # 時期/輪次/骰子/順位/座位與連線狀態徽章
│           ├── MainBoard.tsx        # 3 時期教會懲罰條、三色高亮四高塔與四大行動區
│           ├── DraftPanel.tsx       # 沙盒預演與確認面板（公式拆解/付款/折扣/生產方案/Delta）
│           ├── PlayerPanel.tsx      # 個人資源、工人選擇、已擁有卡片與即時行動紀錄
│           ├── Modals.tsx           # 議會特權、免費高塔/收成/生產連鎖彈窗、教會報告與終局總表
│           └── uiHelpers.ts         # 顏色主題與資源格式化工具
```

---

## Step 1：資料驅動 Schema 與完整基礎版資料建置

### 1.1 零單卡硬編碼原則（Discriminated Unions）
所有 96 張發展卡與 21 片懲罰板塊皆嚴格定義於資料模組，引擎禁止對單卡 ID 撰寫 `if/else`：

* **`CardEffect` 聯集型別（`src/engine/types.ts`）**：
  * `gain_resources`：獲得指定資源包（自動套用第 1 時期減產懲罰）
  * `council_privilege`：推入 `COUNCIL_PRIVILEGE`（支援 1～3 個不重複特權）
  * `convert`：黃色建築卡轉換方案陣列 `options: ConvertOption[]`（支援單選或雙方案二選一，且可產出資源或議會特權）
  * `gain_per_card`：依玩家已持有特定顏色卡片張數倍增給予資源／VP（例：大總督、徵稅所、凱旋門）
  * `gain_per_resource`：依資源門檻步進給分（例：共和國將軍每 2 點軍事 +1 VP）
  * `permanent_action_modifier`：角色卡永久行動點數修正（`+2`）與可選卡費折扣（固定折扣 `fixed` 或彈性選擇折扣 `choice`，如石匠大師「木或石擇一折 1」）
  * `no_tower_floor_bonus`：苦行傳教士永久限制（無法領取高塔 3、4 樓圖板格獎勵）
  * `bonus_tower_action`：觸發 `BONUS_TOWER_ACTION`（指定顏色／任意色、基礎點數、可選折扣）
  * `bonus_harvest` / `bonus_production`：觸發 `BONUS_HARVEST` / `BONUS_PRODUCTION`（指定基礎點數）

* **`ExcommunicationEffect` 聯集型別（`src/engine/types.ts`）**：
  * **第 1 時期（7 片）**：
    * `ex_1_1` 軍備裁減（獲軍事 `-1`）、`ex_1_2` 教會什一稅（獲金錢 `-1`）、`ex_1_3` 僕役流失（獲僕人 `-1`）、`ex_1_4` 建材短缺（獲木／石各 `-1`）
    * `ex_1_5` 農事歉收（收成點數 `-3`）、`ex_1_6` 工坊怠工（生產點數 `-3`）
    * `ex_1_7` 神恩消退（有色骰黑／白／橘基礎點數 `-1`，中立成員與免費連鎖行動不受影響）
  * **第 2 時期（7 片）**：
    * `ex_2_1`～`ex_2_4` 四色高塔各對應拿卡點數 `-4`
    * `ex_2_5` 逐出市集（禁止進入市場區）
    * `ex_2_6` 僕役加價（僕人加點改為 `2:1`）
    * `ex_2_7` 遲緩受罰（每輪跳過首次行動，於本輪其他玩家行動完後補行）
  * **第 3 時期（7 片，終局計分懲罰）**：
    * `ex_3_1` 抹除名望（藍卡不計分）、`ex_3_2` 沒收投資（紫卡不計分）、`ex_3_3` 收回封地（綠卡不計分）
    * `ex_3_4` 榮耀課稅（既有每 5 VP 扣 1 VP）、`ex_3_5` 反戰譴責（每 1 軍事扣 1 VP）
    * `ex_3_6` 奢華建築罰金（每張建築卡費用中每 1 木／1 石各扣 1 VP）、`ex_3_7` 財富沒收（每 1 剩餘基礎資源扣 1 VP）

### 1.2 牌庫與分時期發牌規則
* `decks` 結構升級為 `Record<CardColor, Record<Period, string[]>>`：開局將四色 × 三時期（各 8 張）分別獨立洗牌。
* 第 1～2 輪由時期 1 牌庫各翻 4 張；第 3～4 輪由時期 2 牌庫各翻 4 張；第 5～6 輪由時期 3 牌庫各翻 4 張。**整局 6 輪共翻開全部 96 張，零重複**。
* 開局由 21 片懲罰板塊池中，第 1、2、3 時期各隨機抽出 1 片公開於主圖板上方。

---

## Step 2：純函式引擎升級（ModifierPipeline / Action Stack / Production Buffer）

### 2.1 `src/engine/modifiers.ts`
* `calculateActionValue(state, playerId, actionContext)` 同時支援「一般派工人」與「連鎖免費行動（`overrideBaseValue`）」：
  * 依序疊加：`基礎骰值/連鎖基礎值` ＋ `Math.floor(花費僕人 / servantRatio)` ＋ `所有角色卡永久修正` － `大行動格 (-3)` － `有色骰懲罰 (-1)` － `收成/生產/特定高塔懲罰 (-3 / -4)`。
* `getTowerCardDiscounts` 彙整永久角色卡與連鎖獎勵提供的固定折扣及彈性折扣池（**折扣僅折抵卡費，不可折抵 3 元塔稅**）。
* `applyResourceGainPenalties` 於每次資源入帳事件套用第 1 時期減產懲罰（最低扣至 0）。

### 2.2 `src/engine/validators.ts`
* **紫色投資卡雙付款檢核**：若卡片同時具 `cost` 與 `militaryRequirement / militaryCost`（如 `v1_5`、`v2_5`、`v3_4`），依 `draft.ventureCostChoice`（`'resource' | 'military'`）分別檢核資源或軍事門檻＋軍事消耗；僅具軍事門檻之卡片（如 `v1_3`、`v2_2`、`v3_2`）自動採軍事付款檢核。
* **彈性折扣分配檢核**：支援手動傳入 `discountAllocations`（驗證資源類別合法與總量不超額），未傳入時自動貪婪套用至卡片所需資源。
* **市場禁令檢核**：具 `ex_2_5` 懲罰時於市場格回傳明確繁中原因。
* **連鎖免費高塔檢核 (`validateBonusTowerAction`)**：不需放置工人、不受樓層佔格與同塔有色工人限制；但仍需檢查顏色允許、卡片尚存、點數達標、槽位上限、領地軍事門檻、卡費，以及**若該塔已有任一工人仍需支付 3 元塔稅**。

### 2.3 `src/engine/reducers.ts`
* **LIFO 連鎖動作堆疊（Action Stack）**：
  * `resolveImmediateEffects` 產生的新待辦項目會以 `unshift` 推至 `state.pendingActions` 堆疊頂端，確保子連鎖（例如「城防司令 → 免費領地高塔 → 拿繁華大城 → 議會特權」）完全清空後才移交回合權。
  * 新增純函式 Reducer：`resolveBonusTowerAction`、`resolveBonusHarvest`、`resolveBonusProduction`、`declinePendingAction`（免費高塔／收成／生產允許放棄；議會特權與教會報告不可放棄）。
* **生產暫存區（Production Buffer）**：
  * `executeProductionEffects` 統一服務「一般生產」與「連鎖免費生產」。
  * 個人板塊產出與所有建築卡產出先累積至 `productionBuffer`，轉換型建築只能消耗生產前的 `player.resources`，待全部建築確認完畢後才統一併入 `player.resources`。
  * 支援透過 `productionChoices` 對每張轉換建築選擇「不啟動 (`null`)」、「方案 1 (`0`)」或「方案 2 (`1`)」。
* **教會懲罰 `ex_2_7`（遲緩受罰）**：在 `startRound` 與 `advanceTurnOrPhase` 偵測 `skippedFirstTurnThisRound`，自動跳過該玩家該輪首動並記錄日誌，使其最後一枚成員留待本輪末補行。
* **終局計分升級 (`calculateFinalScores`)**：資料驅動結算全部 7 種第 3 時期懲罰，新增 `excommunicationPenaltyVp` 欄位並計入 `totalVp`。

### 2.4 `src/engine/simulator.ts`
* **`simulateAction(state, playerId, draft)`**：
  * 直接對純函式 `placeWorker` 執行不可變沙盒預演（Dry-Run），保證前端顯示的 `resourceDelta`、`triggeredCardIds`、`willTriggerPendingActions`、`actionValueBreakdown`、`minServantsNeeded` 與後端正式結算 **100% 一致**。
* **`scanBoardHighlights(state, playerId, workerColor)`**：
  * 掃描全圖板所有行動格（4 座高塔 16 層 ＋ 收成 2 格 ＋ 生產 2 格 ＋ 議會宮殿 ＋ 市場 4 格），對投資卡自動同時評估資源與軍事兩種付款方式，輸出：
    * `green`：直接可去（`minServantsNeeded === 0`）
    * `yellow`：補僕人可去（回傳確切 `minServantsNeeded`，自動考量 2:1 僕人懲罰）
    * `gray`：不可去（附 `reasons` 繁中原因列表）

---

## Step 3：多人連線層同步強化（`src/game/lorenzoGame.ts` & `App.tsx`）

1. **全權威伺服器結算（`client: false`）**：
   * `placeWorker`、`chooseCouncilPrivilege`、`resolveBonusTowerAction`、`resolveBonusHarvest`、`resolveBonusProduction`、`declinePendingAction`、`vaticanDecision`、`passTurn`、`syncPlayerName` 全部設定 `client: false`，徹底杜絕前後端樂觀更新不同步，並確保換輪擲骰與翻牌（`random.Number()`）前後端完全一致。
2. **Immer Proxy 深拷貝相容**：
   * `cloneState` 使用 `JSON.parse(JSON.stringify(state))`，避免 `structuredClone` 對 `boardgame.io` Immer Proxy 拋出 `DataCloneError`。
3. **開機工作階段驗證（防幽靈房間搶座）**：
   * [App.tsx](./src/client/App.tsx) 啟動讀取 `sessionStorage` 時，先向 `LobbyClient.getMatch` 確認房號與座位仍有效；若伺服器曾重啟則自動清除舊階段並返回大廳。

---

## Step 4：前端 UX 升級（三色高亮、沙盒預演面板與連鎖彈窗）

1. **三色自動高亮與教會懲罰條（[MainBoard.tsx](./src/client/components/MainBoard.tsx)）**：
   * 輪到自己且選取工人時，圖板所有行動格即時套用綠框（可去）、黃框（附 `+N 僕` 徽章）與灰暗（懸停顯示阻塞原因）。
   * 頂部新增「本場教會懲罰板塊」三時期卡片條，即時標示每時期門檻、懲罰內容與已受罰玩家。
2. **沙盒預演與確認面板（[DraftPanel.tsx](./src/client/components/DraftPanel.tsx)）**：
   * 點擊任意格子即展開本地預演面板（點擊黃框會自動帶入剛好所需的僕人數量）。
   * 內含點數拆解公式、僕人加減與「補到剛好」快捷鍵、紫卡資源／軍事付款切換、角色卡彈性折扣按鈕、黃色建築逐卡轉換方案切換、即時資源 Delta 徽章、預期連鎖提示、阻塞原因清單與條件全通過才亮起的「確認執行」鍵。
3. **完整連鎖動作彈窗（[Modals.tsx](./src/client/components/Modals.tsx)）**：
   * 支援 `COUNCIL_PRIVILEGE`（顯示來源與連鎖佇列剩餘數）、`BONUS_TOWER_ACTION`（挑選高塔卡、補僕人、切付款方式或放棄）、`BONUS_HARVEST`、`BONUS_PRODUCTION`（含每張建築轉換方案選擇）、`VATICAN_DECISION`（顯示當時期實際抽中懲罰板塊），以及含「教會扣分」欄位的終局計分總表。

---

## Milestone 2 驗收檢查清單

- [x] **完整資料校對**：Vitest 驗證精確 **96 張發展卡**（4 色 × 3 時期 × 8 張、ID 唯一）與 **21 片懲罰板塊**（3 時期 × 7 片、ID 唯一）。
- [x] **全 96 卡 6 輪模擬**：自動模擬完整 6 輪 2 人局，確認 6 輪共翻出全部 96 張且零重複，順利完成 3 次教會報告與終局結算。
- [x] **核心進階規則測試**：通過投資卡雙付款、角色卡永久修正與彈性折扣、苦行傳教士禁 3/4 樓格獎、生產暫存區與多選項轉換、多層連鎖動作堆疊（城防司令 → 領地高塔 → 議會特權）、免費收成／生產與放棄、3 時期代表性教會懲罰（含 2:1 僕人、逐出市集、遲緩受罰、終局扣分）、沙盒預演與三色掃描測試（`npm run test` **19 / 19 通過**）。
- [x] **編譯與雙人實機同步**：`npm run build`（`tsc --noEmit && vite build`）零錯誤通過；實機雙 Client 連線 `localhost:8000` 驗證開房、加入、改名與多輪操作紀錄即時同步無誤。
- [ ] **人工雙開實玩檢驗（待 Review）**：開啟 2 個瀏覽器分頁實際試玩，確認三色高亮、沙盒預演面板、連鎖彈窗與 96 卡／21 懲罰體感皆符合預期後，即可進入 **Milestone 3（進階規則：個人獎勵板塊挑選、20 張領袖卡私密輪抽與遊戲內建說明書抽屜）**。
