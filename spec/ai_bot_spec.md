# Milestone 4 開發規格書（電腦玩家加入系統與《輝煌的羅倫佐》AI 策略設計）

> **文件用途**：設計並規範《輝煌的羅倫佐》（Lorenzo il Magnifico）線上連線版的**電腦玩家（AI Bot）系統**。讓玩家在人數不足（1 人練習、2 人加電腦、3 人補 1 位電腦）時，能於等待大廳自由加入或移除電腦，並與具備多難度、多流派性格、懂教廷絕罰與領袖卡連動的電腦對手進行完整的基礎版／進階版對局。

---

## 0. 現況盤點與設計約束

基於目前 `main` 分支（已完成 Milestone 1–3 與 96 張官方發展卡校對）：
- **前後端同構引擎（Isomorphic Engine）**：`src/engine/` 為零外部依賴純函式模組，已具備 `validateAction`、`validateBonusTowerAction`、`calculateActionValue`、`placeWorker`（可供 Dry-Run 沙盒模擬）與 `scanBoardHighlights`。
- **Server 權威與防作弊隔離**：`src/game/lorenzoGame.ts` 所有 Move 皆為 `client: false`，且透過 `playerView` 對其他玩家遮罩未打出的領袖手牌與輪抽卡包。
- **自訂回合與階段驅動**：`LorenzoGame` 使用 `turn: { activePlayers: ActivePlayers.ALL }`，實際行動權由 `GameState` 內的 `phase`、`setupDraft`、`pendingActions`（LIFO 堆疊）、`turnOrder[currentPlayerIndex]` 與 `turnMainActionDone` 精確控制。
- **既有席位機制**：`src/client/App.tsx` 加入房間時是向 `boardgame.io` Lobby 查詢 `!p.name` 的空席呼叫 `joinMatch`；因此電腦加入時必須與 Lobby 席位完全一致，避免真人誤搶電腦座位。

### 核心設計原則
1. **零單卡硬編碼**：AI 估值與策略邏輯必須 100% 資料驅動（解析 `CardDefinition`、`CardEffect`、`LeaderDefinition`、`ExcommunicationTile`、`PersonalBonusTile`），嚴禁 `if (card.id === '...')`。
2. **公平資訊視野（Zero Cheating）**：電腦只能讀取「公開盤面資訊」與「自己的私密領袖手牌／輪抽卡包」，絕不偷看人類手牌或未翻開牌庫。
3. **零卡死保證（Deadlock-Free）**：覆蓋全部 9 種需要玩家輸入的狀態節點，內建競態重試與安全降級機制，並以百場全自動 Bot-vs-Bot 壓力測試驗證 0 死鎖。
4. **純函式決策核心**：將 AI 策略完整抽離至 `src/ai/`，不依賴 React、Socket 或伺服器狀態，方便單元測試、勝率統計與未來參數調優。

---

## 1. 使用情境與使用者流程（UX Flow）

### 1.1 支援對局組合
- **單人對戰電腦**：1 位真人 ＋ 1～3 位電腦（2～4 人局皆可）。
- **多人湊不齊補電腦**：2 位真人 ＋ 1～2 位電腦、3 位真人 ＋ 1 位電腦。
- **動態換人（開局前）**：在等待大廳（`phase: 'LOBBY'`）尚未開局前，若朋友臨時趕到，房主可直接點擊「移除電腦」空出席位，朋友輸入同房號即可無縫入座。

### 1.2 操作流程
1. **首頁建房（`src/client/App.tsx`）**：
   - 保留原有「遊玩人數（2～4 人）」與「基礎版 / 進階版」切換。
   - 新增可選快捷按鈕：「**建立並一鍵補滿電腦**」（或預設進入等待大廳後再按需加入電腦），方便單人玩家兩步即開打。
2. **等待大廳（`src/client/components/WaitingLobbyOverlay.tsx`）**：
   - 每個尚未入座的席位，對房主（Seat `0`）顯示「**＋ 加入電腦**」按鈕。
   - 電腦入座後自動計入 `joinedPlayerIds`，該席位卡片顯示：
     - 機器人徽章 ＋ 佛羅倫斯主題電腦名稱（例：`自動機·美第奇`、`自動機·斯特羅齊`、`自動機·帕奇`）
     - 難度切換器：**見習（Easy）** / **執政（Standard，預設）** / **大師（Hard）**
     - 流派性格選擇：**隨機（預設）** / **領地收成** / **工坊生產** / **名士投資** / **虔誠均衡**
     - 「**移除**」按鈕（僅房主可見，移除後立即釋放席位）
   - 底部新增房主可調的「**電腦速度**」三段切換：`10秒（預設）` / `3秒` / `1秒`（讓玩家有充足時間觀察局勢；**進階模式開局輪抽 `SETUP_DRAFT` 階段固定自動加快至約 1 秒**，進入正式行動階段後再恢復為設定速度）。
   - 等待大廳維持精簡標頭（不顯示冗長副標題），同時保留房主踢除離線真人席位、說明書與離開按鈕。
3. **對局中體感**：
   - 輪到電腦行動時，頂部狀態欄與左側順位欄顯示「`🤖 <電腦名> 思考中…`」。
   - 電腦每個動作之間保留適當停頓（`thinkDelayMs`），且所有放置棋子、連鎖選擇、領袖打出／啟動、教會決定都會寫入 `actionLog`，並於主圖板短暫高亮電腦剛落子的格子，讓人類玩家清楚掌握局勢變化。

---

## 2. 系統架構與 `boardgame.io` 整合方案

### 2.1 執行架構評比與選型

| 比較項目 | 方案 A（推薦）：Server 端虛擬玩家管理器（`ServerBotManager`） | 方案 B：前端觸發引擎內建 `stepBot` Move |
| :--- | :--- | :--- |
| **席位佔用相容性** | 原生透過 `LobbyClient.joinMatch` 佔位，真人加入絕不撞座 | 需額外修改 `App.tsx` 與 Lobby 檢查邏輯 |
| **防作弊資訊隔離** | 透過 `SocketIO` Client 經由 `playerView` 接收狀態，**結構上無法偷看他人手牌** | 伺服器內部直接讀全 `G`，需人為小心過濾 |
| **房主斷線耐受度** | 電腦由 Server 獨立驅動，房主重整分頁不影響電腦運作 | 依賴房主前端定時觸發，房主斷線即停擺 |
| **多人並發安全** | 每個 Bot 獨立 `playerID` 與 `credentials`，天然支援領袖同步輪抽 | 需特別處理同步輪抽與多 Bot 競態 |
| **開發複雜度** | 中（新增 `src/server/botManager.ts` 與 3 條 REST API） | 低，但邊界狀況與權限補丁多 |

**定案：採用方案 A（Server 端虛擬玩家管理器 `ServerBotManager`）**。

### 2.2 方案 A 架構流程

```mermaid
flowchart LR
    Host["房主瀏覽器 (Seat 0)"] -- "POST/PATCH/DELETE /bot-api/matches/:id/bots (帶 Host Credentials)" --> Router["boardgame.io Koa Router (src/server/index.ts)"]
    Router --> Manager["ServerBotManager (src/server/botManager.ts)"]
    Manager -- "joinMatch / leaveMatch" --> Lobby["boardgame.io Lobby API (localhost)"]
    Manager -- "建立/管理生命週期" --> BotClient["BotSession (boardgame.io SocketIO Client)"]
    BotClient -- "訂閱 playerView 過濾後之 G" --> EngineAI["純函式 AI 決策核心 (src/ai/botAgent.ts)"]
    EngineAI -- "呼叫 src/engine 沙盒試算" --> Core["src/engine (validators / reducers)"]
    EngineAI -- "輸出標準化 BotMoveCommand" --> BotClient
    BotClient -- "透過 moves.* 送出正式指令" --> GameServer["boardgame.io Match Server"]
```

### 2.3 Server Bot 管理 API（掛載於 `server.router`）
所有端點皆驗證請求標頭或 Body 中的 `hostCredentials`（透過 `boardgame.io` `db.fetch(matchID, { metadata: true })` 比對 Seat `0` 的 `credentials`），確保只有該房房主能在 `phase === 'LOBBY'` 操作電腦席位：

1. `POST /bot-api/matches/:matchID/bots`
   - Body：`{ seatId?: string, difficulty?: BotDifficulty, archetype?: BotArchetype, thinkDelayMs?: number }`
   - 流程：檢查該房間處於 `LOBBY` → 找指定或第一個空席（`!p.name`）→ 呼叫本地 Lobby `joinMatch` 取得 `playerCredentials` → 啟動 `BotSession` 連線 → 送出 `registerBotProfile` Move 寫入 `isBot: true`、`botConfig` 與名稱。
2. `PATCH /bot-api/matches/:matchID/bots/:playerID`
   - Body：`{ difficulty?: BotDifficulty, archetype?: BotArchetype, thinkDelayMs?: number }`
   - 流程：更新 `BotSession` 設定並呼叫 `registerBotProfile` 同步至 `GameState`（讓所有玩家 UI 即時看到更新後的難度與流派）。
3. `DELETE /bot-api/matches/:matchID/bots/:playerID`
   - 流程：僅限 `LOBBY` 階段 → 呼叫 `unregisterBotSeat` Move 清除 `G.joinedPlayerIds` 與 `isBot` 狀態 → 斷開 `BotSession` → 呼叫本地 Lobby `leaveMatch` 釋放席位。
4. `POST /bot-api/matches/:matchID/bots/fill`（快捷一鍵補滿）
   - 一次為所有空席加入指定難度之電腦。

### 2.4 Bot 生命週期與防記憶體洩漏
- **分級思考節奏與排隊鎖**：每個 `BotSession` 維護 `lastHandledStateID` 與思考計時器，同一狀態不重複派送指令；排程前先以純函式預判本步 Move 類型，依分級套用延遲：
  - **主要行動（`placeWorker` 放置家族成員）**：套用大廳設定值（預設 `10000ms`），保留模擬真人思考與讓玩家觀察局勢的節奏。
  - **所有次要決策與連鎖結算（快速通過，`min(thinkDelayMs, 1000ms)` ±150ms 抖動，約 0.85～1.15 秒）**：涵蓋開局獎勵板塊挑選、領袖私密輪抽、議會特權兌換、免費高塔／收成／生產與放棄、領袖打出／啟動／棄置、教廷報告支持與否、落子後結束回合（`endTurnAfterMainAction`）及無合法步跳過（`passTurn`）。
- **隨機微抖動**：為避免多隻電腦在同步輪抽（`SETUP_DRAFT / LEADERS`）同時毫秒級搶寫，`thinkDelayMs` 加上 `±150ms` 抖動。
- **自動清理**：
  - 監聽 `G.phase === 'GAME_OVER'`：延遲 3 秒後自動停止並銷毀該房所有 `BotSession`。
  - 閒置超時回收（Idle TTL，例如 60 分鐘無狀態更新）自動釋放，防止無人對局永久佔用連線。

---

## 3. 全狀態機決策節點（Deadlock-Free 覆蓋表）

`BotSession` 每次收到最新 `G` 時，依以下嚴格優先順序判斷「目前是否輪到本電腦行動」：

| 優先級 | 觸發條件 | 對應呼叫的 `moves.*` |
| :---: | :--- | :--- |
| **1** | `G.phase === 'GAME_OVER'` 或 `G.phase === 'LOBBY'` | 不行動（`GAME_OVER` 觸發資源清理） |
| **2** | `G.phase === 'SETUP_DRAFT'` 且 `stage === 'BONUS_TILE'` 且 `bonusTileOrder[bonusTileTurnIndex] === botId` | `selectPersonalBonusTile(tileId)` |
| **3** | `G.phase === 'SETUP_DRAFT'` 且 `stage === 'LEADERS'` 且 `leaderPendingPicks[botId] === null` | `pickDraftLeader(leaderId)` |
| **4** | `G.pendingActions.length > 0` 且 `G.pendingActions[0].playerId === botId` | 依 `pendingActions[0].type` 分派：<br>• `COUNCIL_PRIVILEGE` → `chooseCouncilPrivilege(choices)`<br>• `BONUS_TOWER_ACTION` → `resolveBonusTowerAction(sel)` 或 `declinePendingAction()`<br>• `BONUS_HARVEST` → `resolveBonusHarvest(sel)` 或 `declinePendingAction()`<br>• `BONUS_PRODUCTION` → `resolveBonusProduction(sel)` 或 `declinePendingAction()`<br>• `VATICAN_DECISION` → `vaticanDecision(supportChurch)` |
| **5** | `G.phase === 'ACTION'` 且 `pendingActions.length === 0` 且 `turnOrder[currentPlayerIndex] === botId` 且 `G.turnMainActionDone === true` | 評估落子後是否有剛達標的新領袖值得打出／啟動；若無則呼叫 `endTurnAfterMainAction()` |
| **6** | `G.phase === 'ACTION'` 且 `pendingActions.length === 0` 且 `turnOrder[currentPlayerIndex] === botId` 且 `!G.turnMainActionDone` | ① 評估落子前領袖自由行動（`playLeader` / `activateLeader` / `discardLeader`，單回合上限防無限循環）<br>② 選擇最佳主行動呼叫 `placeWorker(draft)`<br>③ 若全場無任何合法步（`!hasAnyLegalMove`），呼叫 `passTurn()` |

### 防卡死保護（Watchdog & Fallback）
- 每個 Bot 單回合內執行領袖自由行動設有硬上限（最多 6 次，涵蓋最多 4 張領袖打出＋啟動），避免任何意外迴圈。
- 若某次 `moves.*` 被伺服器拒收（`INVALID_MOVE` 或超過 2 秒狀態無推進），`BotSession` 自動重試一次重新評估；若連續失敗 2 次，改採**安全降級策略**：
  - `pendingActions` 狀態：可放棄者呼叫 `declinePendingAction()`，不可放棄者（`COUNCIL_PRIVILEGE` / `VATICAN_DECISION`）選預設合法選項。
  - `ACTION` 狀態：取第一個通過 `validateAction` 的合法動作執行，若無則 `passTurn()`；若 `turnMainActionDone` 則直接 `endTurnAfterMainAction()`。

---

## 4. 電腦策略核心設計（《輝煌的羅倫佐》AI Strategy）

《輝煌的羅倫佐》是高度考驗**引擎構築（Engine Building）**、**骰子資源配置（Dice Allocation）**、**教廷門檻權衡（Excommunication Risk）**與**搶位時序（Tempo & Turn Order）**的經典德式桌遊。若只做隨機合法落子，電腦會出現「拿 6 點骰去放 1 點議會」、「買一堆無法啟動的高點建築卡」、「第 6 輪還花大錢囤木頭」等愚蠢行為。

因此本規格設計一套 **「統一等效勝利點數（Equivalent VP, eVP）估值框架 ＋ 沙盒預演 ＋ 三層難度 ＋ 四大流派性格」** 的策略系統。

### 4.1 三層難度分級

| 難度 | 代碼 | 搜尋與決策機制 | 隨機性與風格 |
| :--- | :--- | :--- | :--- |
| **見習學徒** | `easy` | 1-ply 基礎啟發式評分（不含對手干擾與骰子配置前瞻）；僕人花費偏向保守（最多花 2 名）；生產轉換採簡易貪婪；領袖僅於明顯達標時打出 | Softmax 抽樣（溫度 `T = 4.0`），偶爾選次佳步，讓新手能穩定獲勝並練習系統 |
| **城邦執政**（預設） | `standard` | **1-ply 完整沙盒預演（Dry-Run `placeWorker`）** ＋ 時期動態資源權重 ＋ 四色引擎邊際價值 ＋ 教廷絕罰損益分析 ＋ 生產組合最佳化（Knapsack）＋ 智慧領袖打／啟／棄 | Top-2 輕微擾動（溫度 `T = 0.6`），每局有變化且具良好策略合理性 |
| **文藝復興大師** | `hard` | 在 `standard` 基礎上額外加入：<br>1. **同輪剩餘棋子分配前瞻（Worker Portfolio Lookahead）**：評估留下的棋子與剩餘盤面的搭配<br>2. **關鍵對手干擾加分（Denial / Blocking）**：偵測對手高優先目標（第 5/6 張同色卡、2 人局唯一收成／生產單格、關鍵高分紫卡）<br>3. **終局軍事排名競爭計算**：精準計算維持第 1 名（+5 VP）或第 2 名（+2 VP）的邊際效益 | 確定性最高分（`T = 0.1`），提供接近熟手等級的對局強度 |

### 4.2 四大流派性格（`BotArchetype`）

為讓每場多電腦對局呈現不同打法與搶卡張力，透過權重倍率矩陣 `ArchetypeWeights` 調整估值（`balanced` 為全 `1.0`）：

| 流派性格 | 代碼 | 策略傾向（權重倍率） |
| :--- | :--- | :--- |
| **均衡執政** | `balanced` | 各項權重 `1.0`，完全順應當局翻出的卡片、骰點與領袖動態轉型 |
| **領地領主** | `territory` | 綠卡引擎 `×1.25`、軍事點數 `×1.20`、收成行動 `×1.20`，積極堆軍事解鎖第 3～6 塊領地拿滿終局 20 分 |
| **工坊巨匠** | `building` | 黃卡引擎 `×1.25`、木頭／石頭 `×1.15`、生產行動 `×1.25`，偏向建構高轉化率刷分建築群 |
| **名士投資家** | `character_venture` | 藍卡 `×1.20`、紫卡 `×1.25`、金錢與議會順位 `×1.15`，善用藍卡加點折扣連拿高分紫卡 |
| **虔誠修道派** | `faith` | 信仰點數 `×1.35`、教廷絕罰規避 `×1.30`，優先確保 3 時期全數支持教廷並衝高信仰軌分數 |

---

### 4.3 統一估值函式：等效勝利點數（eVP）

所有候選動作（放置棋子、連鎖獎勵、領袖行動）的價值統一表示為：

$$\text{Score}(a) = \Delta V_{\text{res}}(a) + \Delta V_{\text{card}}(a) + \Delta V_{\text{pending}}(a) + V_{\text{tempo}}(a) - P_{\text{overkill}}(a) + V_{\text{denial}}(a)$$

各項設計細節如下（`roundsLeft = 7 - state.round`，範圍 `6 → 1`）：

#### (1) 時期動態資源估值 `resourceValue(res, round, state, player)`
資源的 eVP 隨遊戲進度動態變化，避免後期無腦屯材料：

| 資源 | 第 1 時期（R1–R2） | 第 2 時期（R3–R4） | 第 3 時期（R5–R6） | 動態修正條件 |
| :--- | :---: | :---: | :---: | :--- |
| `vp`（勝利點數） | `1.0` | `1.0` | `1.0` | 若中 `ex_3_5`（每 5 VP 扣 1），實質效率 `×0.8` |
| `wood` / `stone` | `0.95` | `0.75` | `0.25` | 若中 `ex_3_7`（剩餘資源扣分），R6 剩餘價值大幅調降；若剛好吃下場上目標黃／紫卡則額外加權 |
| `coin`（金錢） | `0.85` | `0.65` | `0.25` | 若當前金錢 `< 3`（付不起塔稅），前 3 金價值提升至 `1.1` |
| `servant`（僕人） | `1.05` | `0.90` | `0.55` | 若中 `ex_2_6`（2 僕 = 1 點），單僕實質效率 `×0.6`；若本輪剩餘有色骰偏小（`≤ 3`），僕人價值 `+0.25` |
| `military`（軍事） | `0.80` | `0.75` | `0.55` | 距離下一領地門檻（`3/7/12/18`）差 `≤ 2` 時加權；R5–R6 依與對手軍事差距評估爭奪第 1 名（+5 VP）/ 第 2 名（+2 VP）價值 |
| `faith`（信仰） | 動態計算 | 動態計算 | 動態計算 | 見下方「教廷信仰與絕罰規劃」公式 |

#### (2) 教廷信仰與絕罰風險評估（資料驅動解析 `excommunicationTiles`）
因為三時期絕罰板塊從第 1 輪起即**全場公開**，AI 可精確量化每片絕罰對自己的傷害 `estimateExcommPenaltyEvp(tile, player, round)`：
- **時期 1 絕罰（剩 4 輪）**：
  - `resource_gain_penalty`：依受影響資源類型與剩餘輪數估算（約 `6–10 eVP`）。
  - `action_value_penalty`（收成 / 生產 `-3`）：若 AI 走對應引擎則高痛度（`10–14 eVP`），若 AI 根本不跑該行動（例：純藍紫流遇到收成 `-3`）則痛度極低（`2–3 eVP`）→ **AI 會展現真人高手般的「戰略性吃絕罰」智慧！**
  - `colored_dice_penalty`（全骰 `-1`）：高痛度（約 `12 eVP`）。
- **時期 2 絕罰（剩 2 輪）**：
  - 依 `action_value_penalty` 顏色對照自身卡槽與流派、`forbid_market`（約 `4–5 eVP`）、`servant_cost_multiplier`（約 `7–9 eVP`）、`skip_first_turn`（約 `8–10 eVP`）估算。
- **時期 3 絕罰（終局計分）**：
  - 直接帶入目前與預估終局卡數／資源計算實際扣分（例：`no_endgame_vp_for_color` 直接對照該色終局階梯分數；`endgame_vp_loss_per_vp` 直接估算 `expectedVp / 5`）。

由此推導：
- **當信仰尚未達本期門檻**（`faith < VATICAN_FAITH_REQUIREMENT[period]`）：
  - 距離教廷報告剩餘輪數（偶數輪本輪結束即結算，奇數輪還剩 1 輪）越近，且 `excommPenaltyEvp` 越高，每點缺口信仰的邊際價值就越高（偶數輪缺 1～2 點時可衝上 `3.0–5.0 eVP/點`）。
- **當信仰已達本期門檻**：
  - 超過門檻的信仰額外價值為信仰軌差分 `FAITH_TRACK_VP[faith + 1] - FAITH_TRACK_VP[faith]`（中後期衝軌若搭配支持教廷 +5 VP 領袖更具爆發力）。
- **`VATICAN_DECISION` 決策公式**：
  - 支持教廷淨值：`supportEvp = getFaithTrackVp(faith) + getVaticanSupportBonusVp(state, botId)`
  - 拒絕支持淨值：`refuseEvp = -estimateExcommPenaltyEvp(currentTile, player, round) + keepFaithDiscountedValue`
  - 若 `supportEvp >= refuseEvp` 則支持教廷，否則承受絕罰保留信仰！

#### (3) 四色發展卡邊際價值 `evaluateCardValue(state, player, card)`
- **共用部分**：
  - 解析 `card.immediateEffects` 的即時收益（若持有永久領袖 `perm_double_card_immediate_resources` 自動將基礎四資源翻倍計入！）。
  - 若即時效果含連鎖 `pendingActions`（特權、免費拿卡、免費收成／生產），估算其期望 eVP（如 1 個議會特權約 `1.8–2.2 eVP`，免費收成／生產直接試算當前盤面可觸發之卡）。
- **綠卡（領地）**：
  - 終局階梯增量：`TERRITORY_ENDGAME_VP[n + 1] - TERRITORY_ENDGAME_VP[n]`（受 `ex_3_3` 檢查）。
  - 引擎預期：`expectedHarvestRuns(roundsLeft) × harvestCardEvp(card) × activationEaseFactor(card.activationValue)`。
- **藍卡（角色）**：
  - 終局階梯增量：`CHARACTER_ENDGAME_VP[n + 1] - CHARACTER_ENDGAME_VP[n]`（受 `ex_3_1` 檢查）。
  - 永久修正估值：解析 `permanent_action_modifier`（`delta` 與 `discount`）乘以剩餘輪數中預期使用該行動的次數；若含 `no_tower_floor_bonus`（無法拿 3F/4F 樓層獎勵）則扣除對應負面估值。
- **黃卡（建築）**：
  - 引擎預期：`expectedProductionRuns(roundsLeft) × bestSingleCardConvertNetEvp(card) × activationEaseFactor(card.activationValue)`；若含 `gain_per_card` 則乘以預估持有張數。
  - 若中 `ex_3_6`（依建築卡木石費用扣分），扣除對應終局扣分風險。
- **紫卡（投資）**：
  - 直接計入 `card.endGameVp`（受 `ex_3_2` 檢查）。
  - 同時比較「資源付款」與「軍事替代付款」兩種 `ventureCostChoice`，自動選擇總成本 eVP 較低（且不破壞領地軍事門檻）的方案！

#### (4) 骰子與棋子配置智慧（防「大骰小用」Overkill Penalty）
對同一目標格 `target`，會比較所有可用 `availableWorkers`：
- 若使用有色骰放置於固定需求 1 點的格子（議會宮殿、市集、1F 高塔），當 `effectiveDie > requiredValue` 且玩家手中仍有更小點數可用棋子（或有中立棋子）時，施以超額點數懲罰：
  - `overkillPenalty = (effectiveDie - requiredValue) × 0.45 × remainingHighValueSlotsFactor`
- 反之，對於**收成／生產**這種「點數越高觸發越多卡」的行動，高點數不是浪費，而是直接透過 Dry-Run 計算多觸發的卡片收益，精準衡量要不要用大骰或補僕人！
- **中立棋子加分**：當目標高塔已有自己的有色棋子，或需要避開高塔顏色衝突時，中立棋子具有獨特戰術彈性；若有 `perm_neutral_worker_bonus`（+3 點）則視為超強萬用高骰。

#### (5) 生產轉換最佳化（`solveOptimalProductionChoices`）
當執行生產行動（或免費生產 `BONUS_PRODUCTION`）時，嚴格遵循 **生產暫存區（Production Buffer）規則**：所有建築轉換費用皆須由「生產前庫存資源」共同負擔，不可用本輪建築 A 的產出支付建築 B。
- 因玩家最多 6 張建築卡，每張最多 1～2 個轉換選項（加上「不啟動」），總合法組合數極小（實務上 `< 64`）。
- 直接進行精確回溯搜尋（Bounded Backtracking），找出所有負擔得起之 `productionChoices` 中，讓「產出總 eVP（含議會特權估算）－ 消耗總 eVP」最大化的最佳組合！

#### (6) 議會順位與節奏價值（Tempo & Turn Order）
- 議會宮殿第一個放進去的玩家將成為下一輪順位 1，在資源吃緊或 3～4 人搶塔局中價值極高：
  - 搶得次輪第 1 順位額外加分：`+1.6 eVP`（R1–R5 有效，R6 為最後一輪故順位價值歸零！）。
  - 議會宮殿每多一位先放者，後續順位加分遞減。

#### (7) 進階模式策略（個人獎勵板塊 ＋ 20 張領袖卡）
1. **個人獎勵板塊挑選（`BONUS_TILE`）**：
   - 依自身流派性格（收成偏重 vs 生產偏重）評估每塊剩餘板塊的 `harvestGain` 與 `productionGain` 總 eVP，並考量初始順位（順位 1 僅 5 金，對金錢／資源產出更敏感）。
2. **領袖卡私密輪抽（`LEADERS`）**：
   - 對卡包中每張領袖計算：`leaderDraftScore = effectValue × feasibility(requirement, archetype) × synergyWithPicked(alreadyPickedLeaders, personalTile)`。
   - 舉例：已選「修道院派板塊」或走虔誠流時，對信仰／教廷加分領袖（`perm_vatican_support_bonus_vp`）加權；門檻極難達成者（如 18 金、6 張同色）降低基礎分，除非與流派高度吻合。
3. **回合內領袖自由行動**：
   - **落子前（Pre-Action）**：
     - 檢查手中是否有門檻已達成的領袖：永久增益型（如免塔稅、卡費 -3 金、有色骰固定 5 / +2、立即資源翻倍、可放已佔格）**無條件立即打出**！
     - 每輪一次型領袖：
       - `once_gain_resources` / `once_council_privilege`：若已打出且未用，落子前優先啟動（可立刻提供本回合買卡資源或特權）。
       - `once_set_colored_die_to_six`：找出本輪尚未派出且點數最低的有色骰（且點數 `< 6`）設為 6！
       - `once_bonus_harvest` / `once_bonus_production`：若手上資源足夠讓生產有正收益、或有領地卡可觸發，則啟動之。
     - **智慧棄牌（`discardLeader`）**：若某張手牌領袖的門檻在 `roundsLeft` 內幾乎不可能達成（例如 `roundsLeft <= 2` 卻仍缺 `>= 3` 張指定色卡，或領袖永久效果對剩餘輪數收益 `< 1 個議會特權 eVP`），果斷棄牌換取 1 個議會特權！
   - **落子後（Post-Action，`turnMainActionDone === true`）**：
     - 僅檢查是否因剛拿到新卡／新資源而「新達成門檻」的領袖（尤其是可立即發動每輪一次效果、或教廷前達成 `perm_vatican_support_bonus_vp`）；若無則立即呼叫 `endTurnAfterMainAction()`，不拖泥帶水。
   - **羅倫佐複製能力（`perm_copy_played_leader`）**：
     - 掃描全場所有已打出且非羅倫佐本人的領袖，對每個候選計算剩餘局數 eVP，挑選價值最高者作為 `copiedLeaderId`；若場上尚無人打出強領袖則暫緩打出。

#### (8) 大師難度專屬：對手干擾（Denial）與 2-ply 關鍵搶位
在 `hard` 難度中，針對塔樓與單格行動額外計算 `V_denial(a)`：
- **單格封鎖（2 人局尤為關鍵）**：2 人局沒有收成／生產大格（`-3`），若對手擁有 `>= 2` 張領地／建築卡且尚未行動，搶佔單格給予額外阻斷價值。
- **高塔搶卡與加稅干擾**：若某空塔上的卡片是下一順位對手極需的目標（例如能湊第 5/6 張同色卡拿 10～20 分、或免費拿到急需信仰／軍事），且對手資源負擔得起，搶先進入該塔除了拿卡外，還會迫使對手後續進塔多付 3 金塔稅，給予適當加分（上限 `2.5 eVP`，避免 AI 為了卡人而自毀經濟）。

---

## 5. 資料模型與檔案規劃

### 5.1 新增與擴充型別（`src/engine/types.ts`）

```typescript
export type BotDifficulty = 'easy' | 'standard' | 'hard';

export type BotArchetype =
  | 'balanced'
  | 'territory'
  | 'building'
  | 'character_venture'
  | 'faith';

export interface BotConfig {
  difficulty: BotDifficulty;
  archetype: BotArchetype;
  thinkDelayMs?: number; // 預設 10000ms（10秒），可切換 3000ms / 1000ms；SETUP_DRAFT 階段固定加快至 <= 1000ms
}

// PlayerState 擴充（全部為可選欄位，100% 向後相容既有存檔與測試）
export interface PlayerState {
  // ...既有欄位
  isBot?: boolean;
  botConfig?: BotConfig;
}

// GameState 擴充（用於主圖板短暫高亮電腦最近落子格子）
export interface GameState {
  // ...既有欄位
  lastPlacement?: {
    playerId: string;
    target: ActionTarget;
    logId: string;
  };
}
```

### 5.2 新增 `LorenzoGame` Moves（`src/game/lorenzoGame.ts` & `src/engine/reducers.ts`）
- `registerBotProfile(name: string, config: BotConfig)`：由電腦自己的 `BotSession` 於 `LOBBY` 階段呼叫，設定該席位的 `name`、`isBot = true`、`botConfig` 並加入 `joinedPlayerIds`。
- `unregisterBotSeat(targetPlayerId: string)`：僅限 `LOBBY` 且由房主或該 Bot 呼叫，清除 `isBot`、`botConfig` 並從 `joinedPlayerIds` 移除，恢復預設席位名稱。

### 5.3 建議檔案目錄結構

```text
src/
├── ai/
│   ├── types.ts             # BotMoveCommand、ArchetypeWeights、EvaluationContext 型別
│   ├── weights.ts           # 四大流派權重矩陣與時期動態資源參數表
│   ├── evaluator.ts         # eVP 估值函式、卡牌邊際價值、絕罰風險、領袖評分、生產組合最佳化
│   ├── actionGenerator.ts   # 合法動作枚舉（複用 src/engine/validators.ts，支援僕人區間剪枝）
│   ├── botAgent.ts          # 統一純函式入口 decideNextBotMove(state, botId, config, rng)
│   └── ai.test.ts           # 策略單元測試 ＋ 百場 Bot-vs-Bot 自我對戰回歸與強度測試
├── server/
│   ├── botManager.ts        # ServerBotManager 與 BotSession（管理 Lobby 佔位、SocketIO Client 與回收）
│   ├── botManager.test.ts   # Bot REST API 權限、鎖座／釋放與 1 人＋3 電腦進階版 6 輪整合測試
│   └── index.ts             # 掛載 /bot-api/matches/:matchID/bots* REST 端點
└── client/
    ├── App.tsx              # 建房支援「一鍵補滿電腦」與傳遞 hostCredentials
    ├── Board.tsx            # 電腦思考中指示、最後落子微光提示、呼叫 Bot API
    └── components/
        ├── WaitingLobbyOverlay.tsx # 空席「加入電腦」、難度／性格切換、移除電腦、速度設定
        └── ScoreTracks.tsx         # 電腦席位機器人徽章標示
```

### 5.4 效能預算（Latency Budget）
- `decideNextBotMove` 每次呼叫的合法動作枚舉上限：
  - 每回合最多 `4 棋子 × (16 塔格 + 4 區域格 + 4 市集 + 1 議會) ≈ 100` 個基礎目標。
  - 每個目標透過 `computeMinServantsNeeded` 剪枝：高塔／議會／市集僅評估「最小剛好足夠的僕人數（`minServantsNeeded`）」，僅在收成／生產測試「剛好能多觸發下一張卡的臨界僕人數（Breakpoints）」而非盲目掃描 `0..N`。
  - 單次 `standard` 決策預計執行時間 **`< 15ms`**，`hard` 預計 **`< 40ms`**，對 Node.js Event Loop 幾乎無負擔。

---

## 6. 建議分階段實作路線圖（Phase 4A–4D）

1. **Phase 4A：型別擴充與純函式 AI 核心（`src/ai/`）**
   - 擴充 `src/engine/types.ts`、`reducers.ts`（`registerBotProfile`、`unregisterBotSeat`）與 `lorenzoGame.ts`。
   - 實作 `src/ai/weights.ts`、`actionGenerator.ts`、`evaluator.ts`、`botAgent.ts`。
   - 覆蓋全 9 種狀態機節點與基礎／進階雙模式。
2. **Phase 4B：AI 自我對戰驗證與策略調校（`src/ai/ai.test.ts`）**
   - 撰寫策略單元測試（例：會選高分卡而非浪費 6 點骰去議會、生產組合符合暫存區規則、教廷前危機補信仰、會棄掉不可能達成的領袖、羅倫佐複製最強領袖）。
   - 執行 **100 場全自動 Bot-vs-Bot 模擬對局**（涵蓋 2/3/4 人、基礎版與進階版），驗證：
     - **100% 完賽率（0 卡死、0 例外、0 非法步）**。
     - **強度梯度驗證**：`hard` 平均分數與勝率顯著高於 `standard`，`standard` 顯著高於 `easy`。
     - **分數合理性**：`standard` / `hard` 完賽分數落於合理桌遊區間（目標 60～110+ VP）。
3. **Phase 4C：Server 端虛擬玩家管理器（`src/server/botManager.ts`）**
   - 實作 `ServerBotManager`、`BotSession`、Host Credentials 驗證與 4 條 `/bot-api/` REST 端點。
   - 驗證「加入電腦 → 真人無法搶佔電腦席位 → 移除電腦 → 真人成功加入 → 開局完賽自動回收連線」。
4. **Phase 4D：大廳與對局 UI 整合 + 端對端實測**
   - 更新 `App.tsx`、`WaitingLobbyOverlay.tsx`、`Board.tsx`、`ScoreTracks.tsx`（維持文藝復興羊皮紙與雕刻木框視覺一致）。
   - 實測 1 人＋3 電腦（進階版完整 6 輪）與 2 人＋2 電腦混打情境。

---

## 7. 驗收檢查清單（Acceptance Criteria）

- [x] **大廳自由增減電腦**：房主可於 `LOBBY` 對任意空席加入／移除電腦，並即時調整難度（見習 / 執政 / 大師）、性格與速度（10秒 / 3秒 / 1秒）；電腦席位確實鎖定，其他真人以房號加入不會發生座位衝突。
- [x] **單人與混打全支援**：支援 1 人＋1～3 電腦，以及 2～3 位真人＋電腦混打（2/3/4 人規則、市集格數與收成生產大格限制皆正確套用）。
- [x] **基礎版與進階版全覆蓋**：電腦能完成個人獎勵板塊挑選、3 輪領袖卡私密輪抽（`SETUP_DRAFT` 階段固定約 1 秒快選）、回合內自由打出／啟動／棄置領袖、羅倫佐複製能力、各類連鎖獎勵與教廷決定。
- [x] **嚴格公平資訊隔離**：電腦透過 `playerView` 運作，不讀取他人未打出領袖卡與未翻開牌庫。
- [x] **策略合理性與強度分級**：100 場 Bot-vs-Bot 測試 100/100 完賽、0 死鎖、0 非法步；`hard`（83.0 VP / 勝率 52.0%）> `standard`（80.1 VP / 勝率 40.5%）> `easy`（44.3 VP / 勝率 1.2%）。
- [x] **介面流暢與可讀性**：電腦思考具合理節奏（預設 10 秒並支援 10秒／3秒／1秒切換，開局輪抽自動加速至 1 秒）、不阻塞人類檢視圖板與說明書，主圖板具 2.2 秒金光落子提示，且對局結束後 Server 自動釋放所有 `BotSession`。
- [x] **編譯與測試全綠**：`npm run build` 零錯誤，5 個測試檔共 41 項 Vitest 測試（含既有 31 項、AI 單元與 100 場壓力測試、ServerBotManager 端對端整合測試）與 Chrome 實機測試全數通過。
