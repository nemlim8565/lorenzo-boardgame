# Milestone 5 開發規格書（防頂號與 AI 接管、左側對手資訊面板、行動預約機制）

> **文件用途**：規劃《輝煌的羅倫佐》（Lorenzo il Magnifico）線上連線版的三項核心品質升級：
> 1. **P0 — 防頂號機制、動態房主移交與斷線 AI Bot 自動接管**
> 2. **P1 — 左側可收合「對手資訊面板」**
> 3. **P2 — 行動預約（Pre-move / Action Queue）機制**

---

## 0. 實作優先序與已定案決策

| 優先序 | 項目 | 影響範圍 | 預估工作量 |
| :---: | :--- | :--- | :---: |
| **P0** | 防頂號機制 ＋ 動態房主移交 ＋ 斷線 AI Bot 接管 | Server、Lobby 流程、Engine Moves、`botManager` | 約 2–3 天 |
| **P1** | 左側可收合對手資訊面板 | 純 Client（`OpponentPanel`、`Board.tsx`、`TopBar.tsx`） | 約 0.5–1 天 |
| **P2** | 行動預約（Pre-move） | 純 Client（`Board.tsx`、`MainBoard.tsx`） | 約 1–1.5 天 |

### 已確認產品決策
1. **斷線接管時間**：Socket 斷線後等待 **3 分鐘（180 秒）** 未重連即由 AI 自動接管；玩家在對局中**主動點擊「離開」則立即接管**。
2. **斷線重連取回控制權**：**允許**原玩家憑自身憑證重新連線，並即時取回原本由 AI 接管的席位控制權。
3. **接管 AI 預設設定**：難度固定為 **`standard`（執政）**、行動速度沿用該房間設定（預設 10 秒，`SETUP_DRAFT` 固定 1 秒）、流派性格依該席位目前已持有的發展卡動態推斷。
4. **房主於等待大廳（`LOBBY`）離開時**：**將房主權限移交給下一位已入座真人**；原房主（或任何斷線玩家）仍可憑原憑證重新連回，避免因網路問題不小心浪費對局。
5. **行動預約遇到額外成本**：若輪到自己時，預約行動的實際資源成本高於預約當下（例如他人先進塔多出 3 金塔稅，或需額外補僕人），**自動取消預約並提示玩家手動操作**，不自動扣除預期外資源。

---

## 1. P0：防頂號機制、動態房主移交與 AI Bot 自動接管

### 1.1 現況根因盤點
1. **對局中離開會釋放席位**：`src/client/App.tsx` 的 `handleLeave` 未區分 `LOBBY` 與對局中，一律呼叫 `lobbyClient.leaveMatch`，導致 boardgame.io 清空該席位 metadata 的 `name` 與 `credentials`。
2. **加入房間未檢查對局階段**：`handleJoinRoom` 僅查詢 `match.players.find((p) => !p.name)`，新玩家在對局中會直接頂替已離線玩家的 `PlayerState`（卡片、資源、領袖）並覆蓋名稱。
3. **房主綁死 Seat `0`**：目前 `reducers.ts` 與 `server/index.ts` 將房主權限寫死為 `playerId === '0'`，一旦 Seat `0` 離開，新加入者頂號進入 Seat `0` 會連帶奪取房主權限。
4. **等待大廳幽靈席位**：玩家在 `LOBBY` 主動離開時只釋放 Lobby metadata，未從 `G.joinedPlayerIds` 移除。

### 1.2 防頂號與席位鎖定設計
- **對局狀態查詢 API**：新增 `GET /api/match/:matchID/status`，回傳 `{ phase, hostPlayerId, seats: [{ id, name, isBot, isConnected, isAbandoned }] }`。
- **開局後禁止一般入座**：
  - `handleJoinRoom` 加入前先查詢 `/api/match/:matchID/status`。
  - 若 `phase !== 'LOBBY'`：
    - 檢查本機 `localStorage` 是否存有該 `matchID` 的原玩家憑證（`lorenzo_match_sessions_v1`）；若有且有效，直接引導／執行**原席位重連**。
    - 否則拒絕一般入座，提示「對局已開始，無法入座」並提供一鍵切換「**觀戰模式**」。
- **區分大廳離開與對局放棄**：
  - `phase === 'LOBBY'` 主動離開：呼叫 `leaveLobbySeat` Move（從 `G.joinedPlayerIds` 移除並處理房主移交）後，再呼叫 `lobbyClient.leaveMatch` 釋放空席。
  - `phase !== 'LOBBY'` 主動離開：改為呼叫 `POST /api/match/:matchID/abandon`（帶 `playerID` 與 `credentials`），**絕不呼叫 `leaveMatch` 釋放席位**，而是保留原玩家憑證並立即觸發 AI Bot 接管。

### 1.3 動態房主移交（`hostPlayerId`）
- **資料模型擴充（`src/engine/types.ts`）**：
  ```typescript
  export interface GameState {
    // ...既有欄位
    hostPlayerId?: string; // 預設 '0'；原房主於 LOBBY 離開或斷線時移交給下一位已入座真人
  }
  ```
- **移交規則**：
  - 所有房主權限檢查（`setLobbyAdvancedRules`、`kickLobbyPlayer`、`startMatchFromLobby`、`unregisterBotSeat`、`/bot-api/*`、`/api/lobby/kick`）全面改以 `const hostId = state.hostPlayerId ?? '0'` 驗證，並比對 `metadata.players[Number(hostId)].credentials`。
  - 當目前房主於 `LOBBY` 主動離開或斷線時，系統自動將 `hostPlayerId` 移交給 `joinedPlayerIds` 中**下一位非電腦的在線真人玩家**（若場上暫無其他真人則保留原 `hostPlayerId`）。
  - 原房主重新連回時可無縫回到原席位（不中斷房間或浪費已設定好的大廳）。

### 1.4 斷線偵測與 3 分鐘寬限期
- **StorageAPI 攔截器**：於 `src/server/index.ts` 包裝 boardgame.io 的 `db`（StorageAPI），攔截 `setMetadata(matchID, metadata)`，偵測真人席位的 `isConnected` 由 `true` 轉為 `false`：
  - 若該對局處於進行中（`phase !== 'LOBBY' && phase !== 'GAME_OVER'`）且該席位目前非 AI 控制，啟動 **180 秒（3 分鐘）寬限計時器**。
  - 若 180 秒內偵測到 `isConnected` 恢復為 `true`，立即取消計時器。
  - 若 180 秒期滿仍未重連，呼叫 `botManager.takeoverSeat(matchID, playerID)` 由 AI 接管。
- **前端連線狀態顯示**：透過 boardgame.io `matchData` 於等待大廳與左側順位欄顯示「離線中（等待重連…）」或「AI 代管中」徽章。

### 1.5 AI Bot 接管與原玩家取回控制權
- **引擎 Move 擴充（`src/engine/reducers.ts` & `src/game/lorenzoGame.ts`）**：
  - `claimBotControl(config: BotConfig)`：允許於**任意非 `GAME_OVER` 階段**將該席位標記為 `isBot = true`、`botTakenOver = true`（保留原玩家名稱並可於 UI 顯示「AI 代管」徽章）。
  - `releaseBotControl()`：原玩家重連時清除 `isBot` 與 `botTakenOver`，恢復為真人控制。
- **動態流派推斷（`src/ai/evaluator.ts`）**：
  - 新增 `inferArchetypeFromPlayerState(player: PlayerState): BotArchetype`：依玩家目前已持有的四色發展卡數量與信仰點數自動推斷最契合的流派（領地多 → `territory`、建築多 → `building`、藍紫多 → `character_venture`、信仰高 → `faith`，否則 `balanced`）。
  - 接管 AI 固定採 `difficulty: 'standard'`，速度沿用該房間設定（`SETUP_DRAFT` 固定 1 秒，正式階段沿用房間速度，預設 10 秒）。
- **雙憑證驗證與無縫取回（`authenticateCredentials`）**：
  - 於 `Server({ authenticateCredentials })` 實作自訂驗證：
    - 接管時，將原玩家憑證備份於 `metadata.players[i].data.humanCredentials`，同時為接管的 `BotSession` 簽發獨立 `botCredentials` 存於 `data.botCredentials`。
    - 同一席位在 AI 接管期間同時承認 `humanCredentials` 與 `botCredentials`。
  - 當原玩家透過瀏覽器 `localStorage` 備份之 `humanCredentials` 重新連線（`sync`）時：
    - Server 立即停止並銷毀該席位的 `BotSession`。
    - 觸發 `releaseBotControl()` 將控制權無縫交還給原玩家，確保不會發生雙重送出或狀態衝突。

---

## 2. P1：左側可收合「對手資訊面板」

### 2.1 設計目標
解決目前對局中無法查看其他 1～3 位玩家已購買發展卡與已打出領袖卡的痛點，同時不擠壓中央四座高塔主圖板空間。

### 2.2 版面與互動設計
- **元件位置**：新增 `src/client/components/OpponentPanel.tsx`，採**左側滑出式抽屜／面板**（寬度 `300px–340px`，窄螢幕採覆蓋式，展開狀態記錄於 `localStorage`）。
- **開啟入口**：
  - 左側 `TurnOrderPanel` 標頭新增「對手詳情」收合切換鈕。
  - `TopBar` 新增對應快捷按鈕（方便窄螢幕開啟）。
- **內容結構（每位對手一個可展開／收合手風琴卡片，沿用羊皮紙與雕刻木框風格）**：
  1. **表頭**：玩家木質圓盤、名稱、順位、`AI`／`AI 代管`／`離線` 徽章、目前 VP 與本輪剩餘棋子點數。
  2. **當前 7 項資源列**：沿用現有 `ResourceIcon`（木頭、石頭、僕人、金錢、勝利點數、軍事點數、信仰點數）。
  3. **四色發展卡明細（綠／藍／黃／紫）**：以緊湊卡片標籤／縮圖列出已持有的所有卡片名稱與啟動點數；滑鼠懸停直接連動現有右下角放大鏡（`onHoverCard`）查看完整卡片資訊。
  4. **領袖卡狀態（進階模式）**：
     - 完整顯示所有**已打出（`status === 'played'`）**的領袖名稱、效果類型（永久／每輪一次）與本輪是否已使用。
     - 未打出的領袖僅顯示「手牌剩餘 N 張」（嚴格遵守 `playerView` 資訊隔離，不洩漏內容）。
  5. **其他公開資訊**：個人獎勵板塊名稱與已承受之教會絕罰紅蠟印。
- **資訊去重**：既有右側「勢力與紀錄」抽屜可精簡或聚焦於「行動紀錄」，避免左右兩側重複呈現相同資源總覽。

---

## 3. P2：行動預約（Pre-move / Action Queue）機制

### 3.1 設計目標
在等待其他玩家或電腦思考期間，允許玩家先在圖板上預選下一個想執行的行動，輪到自己時自動驗證並執行，減少等待焦躁感。

### 3.2 核心規則與架構（純前端實作，零 Server 改動）
- **單步預約（Single-Slot Pre-move）**：每次僅保留 **1 個**預約行動（新預約直接覆蓋舊預約，並可隨時點擊取消），避免多步佇列因他人搶格頻繁失效。
- **預約資料結構（存「意圖」而非死板草稿）**：
  ```typescript
  export interface PreMoveIntent {
    workerColor: DieColor;
    target: ActionTarget;
    ventureCostChoice?: 'resource' | 'military';
    discountAllocations?: ResourceBundle;
    // 預約當下的基準成本快照，用於輪到自己時偵測是否出現預期外漲價
    expectedServantsSpent: number;
    expectedTowerTax: number;
    expectedTotalCost: ResourceBundle;
  }
  ```
- **非自己回合的預選操作**：
  - 僅限非觀戰者、且 `phase === 'ACTION'`、`!isMyActionTurn`、尚有可用棋子時開放。
  - 前端以「將 `currentPlayerIndex` 暫時替換為自己」的淺拷貝狀態呼叫 `scanBoardHighlights` / `validateAction`，讓玩家在等待時也能看到可預約格並透過點擊／拖曳設定預約。
- **視覺標記**：
  - 主圖板預約格顯示半透明預演棋子（Ghost Pawn）＋ 醒目「**已預約**」徽章。
  - 底部個人托盤顯示「已預約：<目標格>」提示條與一鍵「**取消預約**」按鈕。
- **輪到自己時的自動驗證與執行邏輯**：
  - 監聽 `G` 變更，當滿足 `phase === 'ACTION' && pendingActions.length === 0 && !turnMainActionDone && currentPlayer === myPlayerID` 時（以 `_stateID` ref 防重送）：
    1. **領袖自由行動保護**：若玩家手上有可打出或可啟動的領袖卡，**暫停自動執行**並提示「你有可用領袖行動，請確認是否直接執行預約或先操作領袖」。
    2. **合法性與成本膨脹檢查**：
       - 重新執行 `validateAction` 並計算當前實際所需 `servantsSpent`、`towerTax` 與 `totalCost`。
       - 若**不合法**（目標格已被佔領、卡片被買走、骰子／資源不足），**自動取消預約**並彈出明確原因提示（例如：「預約取消：領地高塔 3F 已被其他玩家搶先佔領」）。
       - 若**成本高於預約當下**（例如 `actualTowerTax > expectedTowerTax` 或 `actualServantsSpent > expectedServantsSpent` 或任一資源費用增加），**自動取消預約並提示**（例如：「預約取消：此高塔已產生 3 金塔稅，請重新確認是否放置」）。
    3. **執行與結算**：若完全合法且未漲價，針對生產格可自動帶入最佳轉換建議（或開啟確認）；一般格直接呼叫 `moves.placeWorker(draft)` 並清除預約。若觸發議會特權或連鎖獎勵（`pendingActions`），照常由玩家手動選擇。
- **自動清除時機**：換輪（`G.round` 變更）、進入教廷報告或遊戲結束時自動清除殘留預約。

---

## 4. 驗收檢查清單（Acceptance Criteria）

- [x] **防頂號驗證**：對局中玩家點擊離開或關閉分頁，該席位不會被釋放；新玩家輸入同房號無法頂替該席位，僅能選擇觀戰。
- [x] **動態房主移交**：房主於 `LOBBY` 離開時，房主權限自動移交給下一位已入座真人，且原房主仍可重連回房。
- [x] **斷線 3 分鐘自動接管 & 主動離開立即接管**：對局中主動離開立即由 `standard` 難度 AI 接管；Socket 斷線滿 180 秒自動由 AI 接管，且流派依現有卡片推斷。
- [x] **原玩家重連取回控制權**：原玩家重新開啟頁面或重連後，系統自動停止接管中的 `BotSession` 並無縫交還真人控制權。
- [ ] **左側可收合對手資訊面板**：可自由展開／收合，完整顯示每位對手的 7 項資源、四色發展卡明細（含 Hover 放大鏡）、已打出領袖卡與手牌剩餘張數。
- [ ] **行動預約機制**：非自己回合可預約／更改／取消行動；輪到自己時合法且無額外成本則自動執行，若遭搶格或產生額外塔稅／僕人成本則自動取消並明確提示。
- [ ] **編譯與測試全綠**：`npm run build` 零錯誤，新增防頂號／移交／接管／取回之端對端整合測試與既有測試全數通過。
