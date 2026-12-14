# 《輝煌的羅倫佐》觀戰模式與即時觀戰人數規格書（Spectator Mode Spec v1.0）

| 文件資訊 | 內容 |
| :--- | :--- |
| **文件版本** | Spectator Mode Spec v1.0 |
| **實作狀態** | 已實作並合併至 `main`（`feat/spectator-mode` → `0f9f0a0`） |
| **對應範圍** | 房間滿員／未滿員旁觀加入流程、後端即時觀戰人數統計、防作弊資訊隔離、唯讀對局視角切換 |
| **相關檔案** | `src/server/index.ts`、`src/client/App.tsx`、`src/client/Board.tsx`、`src/client/components/TopBar.tsx`、`src/client/components/WaitingLobbyOverlay.tsx`、`src/client/components/PersonalBoard.tsx`、`src/client/components/LeaderTray.tsx`、`src/client/components/SetupDraftOverlay.tsx`、`src/client/components/Modals.tsx`、`src/game/lorenzoGame.test.ts` |

---

## 1. 需求背景與設計目標

### 1.1 使用情境
- 房間人數已滿（2～4 人）或對局進行中時，持有房號的朋友仍希望能即時旁觀戰況。
- 即使房間尚未滿員，使用者也能主動選擇以「觀戰」身分進入，而不佔用玩家席位。
- 房主、玩家與觀戰者皆可在等待大廳與對局頂部列即時看到目前的觀戰人數。

### 1.2 核心設計目標
1. **不佔玩家席位、零操作權限**：觀戰者不註冊 `playerID` 與 `credentials`，伺服器拒絕其任何行動請求。
2. **嚴格防作弊資訊隔離**：觀戰者無法看到任何玩家未打出的領袖手牌、開局輪抽卡包與棄置領袖內容。
3. **無干擾觀戰體驗**：觀戰者可自由切換檢視任一家族的資源、個人獎勵板塊、發展卡與已打出領袖，並支援「自動跟隨當前行動者」；他家處理連鎖選擇時不彈出全屏遮罩干擾看盤。
4. **即時觀戰人數同步**：依據伺服器端實際 Socket.IO 線上連線計算，觀眾離線或關閉分頁即刻遞減，無幽靈計數。

---

## 2. 系統架構與防作弊隔離

### 2.1 `boardgame.io` 原生觀戰機制
- 前端進入觀戰模式時**不呼叫 `lobbyClient.joinMatch`**，並在掛載 `<GameClient />` 時將 `playerID` 與 `credentials` 設為 `undefined`（由 `boardgame.io/react` 轉為 `null`）。
- 伺服器端 `Master` 會持續推送即時狀態更新，並自動忽略／拒絕無 `playerID` 連線的任何 move 請求。

### 2.2 `playerView` 防作弊遮罩（`src/game/lorenzoGame.ts`）
- `LorenzoGame.playerView` 既有的私密資訊判斷條件為 `pid === playerID`。
- 當觀戰者連線時 `playerID` 為 `null`，所有玩家皆不滿足 `pid === null`，因此自動套用完整遮罩：
  - 未打出的領袖手牌（`status !== 'played'`）→ `leaderId: '__hidden__'`；已打出的領袖保持公開。
  - 進階開局輪抽（`SETUP_DRAFT`）的 `leaderPacks` → `'__hidden__'`、`leaderPendingPicks` → `'__locked__' | null`。
  - 棄置領袖觸發的 `COUNCIL_PRIVILEGE` 待辦動作中之 `discardedLeaderId` → `'__hidden__'`。

---

## 3. 後端 API 規格（`src/server/index.ts`）

### 3.1 `SpectatorAwareSocketIO`
- 繼承 `boardgame.io/server` 的 `SocketIO` 傳輸層，透過受保護屬性 `this.roomInfo` 與 `this.clientInfo` 即時計算指定房間內 `playerID` 為 `null`、`undefined` 或空字串的連線數：
  - `getSpectatorCount(matchID: string): number`
- 該實例透過 `Server({ games: [LorenzoGame], transport, ... })` 注入，確保斷線時 `removeClient` 立即同步清除計數。

### 3.2 查詢觀戰人數端點
- **路徑**：`GET /api/matches/:matchID/spectators`（已涵蓋於 `deploy/Caddyfile` 的 `/api/*` 反向代理規則）
- **成功回應（200）**：
  ```json
  { "ok": true, "matchID": "abc12345", "count": 2 }
  ```
- **參數缺失（400）**：
  ```json
  { "ok": false, "count": 0, "error": "缺少房間代碼" }
  ```

---

## 4. 前端流程與 UI/UX 規格

### 4.1 首頁加入區與工作階段管理（`src/client/App.tsx`）
- **雙入口按鈕**：於「加入現有房間」卡片底部並列提供 **「加入房間」** 與 **「觀戰」** 按鈕，未滿房與滿房皆可直接點擊「觀戰」旁觀。
- **房號存在性驗證**：點擊「觀戰」前先呼叫 `lobbyClient.getMatch(LORENZO_GAME_NAME, targetId)` 確認房間存在，避免連入不存在房號時被 `boardgame.io` 自動建立空白對局。
- **滿房自動引導**：點擊「加入房間」遇到滿房時，錯誤提示列附上 **「立即觀戰」** 一鍵切換按鈕。
- **`ActiveSession` 擴充**：
  - `playerID?: string`、`credentials?: string`、`isSpectator?: boolean`。
  - 頁面重整驗證時，若 `isSpectator === true`，僅驗證房間存在即恢復觀戰；離開房間時跳過 `lobbyClient.leaveMatch`，卸載 `<GameClient />` 即中斷 Socket 連線並遞減人數。

### 4.2 `Board.tsx` 狀態隔離與人數輪詢
- 以 `const isSpectator = Boolean(isSpectatorProp) || playerID == null;` 明確區分觀戰者，並使用 `myPlayerID = isSpectator ? '__spectator__' : playerID` 避免誤判為 `'0'` 號房主（同時自然消除全介面「你」標記）。
- 觀戰模式下停用 `moves.syncPlayerName`、大廳踢除偵測、`isMyActionTurn`、棋子拖曳、點擊落子與 `DraftPanel`。
- 每 4 秒（及掛載後 800ms 初次補查）輪詢 `GET /api/matches/:matchID/spectators` 更新 `spectatorCount`，觀戰者連線時以 `Math.max(count, 1)` 避免初次同步短暫顯示 0。

### 4.3 各介面元件觀戰適配
| 元件 | 觀戰模式行為 |
| :--- | :--- |
| **`TopBar.tsx`** | 顯示紫色 **「觀戰模式」** 徽章；只要 `spectatorCount > 0 || isSpectator`，對全體成員顯示 **「觀戰 N」** 即時人數標籤。保留說明書、勢力與紀錄、複製房號與離開按鈕。 |
| **`WaitingLobbyOverlay.tsx`** | 標題列顯示「觀戰模式」徽章；「家族席位」旁顯示 **「目前觀戰 N 人」**；底部顯示「觀戰中 · 等待玩家加入／等待房主開始遊戲」，隱藏所有房主控制項。 |
| **`PersonalBoard.tsx`** | 以 `readOnly` 模式呈現，頂部拉耳區新增 **玩家視角切換列**（可點選任一家族檢視其資源、個人獎勵板塊、四色發展卡與剩餘成員）與 **「自動跟隨」** 開關；切換玩家時重置資源 Delta 基準避免誤閃動畫；停用棋子拖曳與結束／跳過回合按鈕。 |
| **`LeaderTray.tsx`** | 以 `readOnly` 模式顯示所選玩家的已打出領袖（隱藏啟動／打出／棄置按鈕），未打出領袖手牌統一顯示為「未公開領袖手牌 × N 張」。 |
| **`SetupDraftOverlay.tsx`** | 頂部顯示觀戰徽章、觀戰人數與離開按鈕；`BONUS_TILE` 階段為唯讀等待，`LEADERS` 階段改以各家族鎖定進度卡呈現並說明手牌私密隱藏。 |
| **`Modals.tsx`** | 他家處理議會特權、免費高塔／收成／生產或教廷開示時，觀戰者改於頂部顯示**非遮擋浮動狀態條**（不擋住主圖板且不執行玩家專屬試算）；`GAME_OVER` 時完整呈現 `GameOverCeremony`。 |

---

## 5. 驗證與測試

- **單元測試**（`src/game/lorenzoGame.test.ts`）：驗證 `playerID: null` 透過 `LorenzoGame.playerView` 時，所有玩家未打出領袖手牌與輪抽卡包均遮罩為 `'__hidden__'`，已打出領袖維持可見。
- **建置檢查**：`npm run typecheck`（`tsc --noEmit`）與 `npm run build`（`vite build`）全數通過。
