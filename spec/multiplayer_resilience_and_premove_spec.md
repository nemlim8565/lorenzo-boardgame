# 《輝煌的羅倫佐》多人連線同步、斷線 AI 接管與行動預約規格書

| 文件資訊 | 內容 |
| :--- | :--- |
| **適用範圍** | Server 權威同步、防頂號與席位鎖定、動態房主移交、斷線 3 分鐘 AI 接管與重連取回、閒置房間 GC、行動預約（Pre-move）與開黑輔助 |
| **相關規格** | 系統架構與引擎見 [`engine_and_architecture_spec.md`](./engine_and_architecture_spec.md)；AI Bot 決策引擎見 [`ai_bot_spec.md`](./ai_bot_spec.md)；觀戰模式見 [`spectator_mode_spec.md`](./spectator_mode_spec.md)；視覺與介面見 [`visual_board_spec.md`](./visual_board_spec.md) |

## 1. 多人連線權威同步與開機防幽靈房

1. **全權威伺服器結算（`client: false`）**：`src/game/lorenzoGame.ts` 中所有正式 Move（放棋、議會特權、免費連鎖行動、教廷決定、領袖行動、大廳操作、電腦接管與釋放等）一律設定 `client: false`，徹底杜絕前後端樂觀更新不同步，確保換輪擲骰與翻牌（`random.Number()`）全場一致。
2. **Immer Proxy 深拷貝相容**：引擎 `cloneState` 採用 `JSON.parse(JSON.stringify(state))`，避免 `structuredClone` 對 `boardgame.io` Immer Proxy 拋出 `DataCloneError`。
3. **開機工作階段驗證（防幽靈房搶座）**：`src/client/App.tsx` 啟動讀取 `sessionStorage` 時，先透過 `LobbyClient.getMatch` 驗證房號與座位是否仍有效；若伺服器曾重啟則自動清除舊階段並返回大廳。

## 2. 防頂號機制與席位鎖定

### 2.1 對局狀態查詢與開局鎖座
- **對局狀態 API**：`GET /api/match/:matchID/status` 回傳 `{ phase, hostPlayerId, seats: [{ id, name, isBot, isConnected, isAbandoned }] }`。
- **開局後禁止一般入座**：
  - 玩家輸入房號加入前，先查詢 `/api/match/:matchID/status`。
  - 若 `phase !== 'LOBBY'`：
    - 先檢查本機 `localStorage`（`lorenzo_match_sessions_v1`）是否存有該 `matchID` 的原玩家憑證；若有且有效，直接引導／執行**原席位重連**。
    - 否則拒絕一般入座，提示「對局已開始，無法入座」並提供一鍵切換「**觀戰模式**」。

### 2.2 區分大廳離開與對局放棄
- **`phase === 'LOBBY'` 主動離開**：先呼叫 `leaveLobbySeat` Move（從 `G.joinedPlayerIds` 移除並處理房主移交），再呼叫 `lobbyClient.leaveMatch` 釋放空席。
- **`phase !== 'LOBBY'` 主動離開**：改為呼叫 `POST /api/match/:matchID/abandon`（帶 `playerID` 與 `credentials`），**絕不呼叫 `leaveMatch` 釋放席位**；保留原玩家憑證並立即觸發 AI Bot 接管。

## 3. 動態房主移交（`hostPlayerId`）

- **動態權限驗證**：`GameState.hostPlayerId` 預設為 `'0'`。所有房主權限檢查（`setLobbyAdvancedRules`、`kickLobbyPlayer`、`startMatchFromLobby`、`unregisterBotSeat`、`/bot-api/*`、`/api/lobby/kick`）一律改以 `const hostId = state.hostPlayerId ?? '0'` 驗證，並比對 `metadata.players[Number(hostId)].credentials`。
- **自動移交規則**：當目前房主於 `LOBBY` 主動離開或斷線時，自動將 `hostPlayerId` 移交給 `joinedPlayerIds` 中**下一位非電腦的在線真人玩家**（若暫無其他真人則保留原 `hostPlayerId`）。原房主重新連回時可無縫回到原席位，不中斷已設定好的大廳。

## 4. 斷線偵測、3 分鐘寬限期與 AI Bot 接管／取回

### 4.1 斷線偵測與寬限計時器
- 於 `src/server/index.ts` 包裝 `boardgame.io` 的 `db`（StorageAPI），攔截 `setMetadata(matchID, metadata)` 偵測真人席位 `isConnected` 由 `true` 轉為 `false`：
  - 若對局處於進行中（`phase !== 'LOBBY' && phase !== 'GAME_OVER'`）且該席位非 AI 控制，啟動 **180 秒（3 分鐘）寬限計時器**。
  - 若 180 秒內恢復連線，立即取消計時器；期滿未重連則呼叫 `botManager.takeoverSeat(matchID, playerID)` 由 AI 接管。
  - 對局中**主動點擊「離開」則立即由 AI 接管**（不等待 3 分鐘）。
- 前端透過 `matchData` 於等待大廳、左側順位欄與對手資訊面板即時顯示「離線中（等待重連…）」或「AI 代管中」徽章。

### 4.2 AI 接管策略與動態流派推斷
- **引擎 Move**：
  - `claimBotControl(config)`：允許於任意非 `GAME_OVER` 階段將席位標記為 `isBot = true`、`botTakenOver = true`（保留原玩家名稱）。
  - `releaseBotControl()`：原玩家重連時清除 `isBot` 與 `botTakenOver`，恢復真人控制。
- **預設設定與流派推斷**：
  - 接管 AI 難度固定為 **`standard`（執政）**，速度沿用該房間設定（`SETUP_DRAFT` 固定 1 秒，正式階段沿用房間速度）。
  - 透過 `src/ai/evaluator.ts` 的 `inferArchetypeFromPlayerState(player)` 依已持有四色發展卡與信仰點數自動推斷流派（`territory` / `building` / `character_venture` / `faith` / `balanced`）。

### 4.3 雙憑證驗證與原玩家無縫取回控制權
- 於 `Server({ authenticateCredentials })` 實作雙憑證機制：
  - 接管時將原玩家憑證備份於 `metadata.players[i].data.humanCredentials`，並為接管的 `BotSession` 簽發獨立 `botCredentials` 存於 `data.botCredentials`。
  - AI 接管期間同一席位同時承認 `humanCredentials` 與 `botCredentials`。
- 當原玩家以瀏覽器 `localStorage` 備份之 `humanCredentials` 重新連線時，Server 立即停止並銷毀該席位的 `BotSession`，並觸發 `releaseBotControl()` 無縫交還真人控制權，杜絕雙重送出衝突。

## 5. 房間生命週期與自動清理（Room GC）

- 後端 `src/server/roomGc.ts`（`RoomGarbageCollector`）每 `ROOM_GC_INTERVAL_MS`（預設 **60 秒**）掃描記憶體中的房間實例：
  - **全員離線／已結束回收**：當房間內無任何真人連線（排除伺服器託管電腦 Socket）或對局已進入 `GAME_OVER`，超過 `ROOM_EMPTY_TTL_MS`（預設 **10 分鐘**）即自動停止電腦並呼叫 `db.wipe(matchID)` 銷毀房間釋放記憶體；緩衝期內若有真人重連則自動重置計時。
  - **掛機無操作上限**：即使瀏覽器分頁保持開啟，完全無任何狀態更新超過 `ROOM_IDLE_TTL_MS`（預設 **60 分鐘**）仍強制回收，避免長期佔用伺服器記憶體。

## 6. 行動預約（Pre-move / Action Queue）機制

### 6.1 純前端單步預約架構（零 Server 改動）
- **單步預約**：每次僅保留 **1 個**預約行動（新預約直接覆蓋舊預約，可隨時點擊取消）。
- **意圖與成本快照模型**：
  ```typescript
  export interface PreMoveIntent {
    workerColor: DieColor;
    target: ActionTarget;
    ventureCostChoice?: 'resource' | 'military';
    discountAllocations?: ResourceBundle;
    // 預約當下的基準成本快照，用於輪到自己時偵測預期外漲價
    expectedServantsSpent: number;
    expectedTowerTax: number;
    expectedTotalCost: ResourceBundle;
    expectedCouncilCount?: number;
  }
  ```
- **非自己回合預選**：僅限非觀戰者、且 `phase === 'ACTION'`、`!isMyActionTurn`、尚有可用棋子時開放。前端以「將 `currentPlayerIndex` 暫時替換為自己」的淺拷貝狀態呼叫 `scanBoardHighlights` / `validateAction`，支援點擊或拖曳設定預約。
- **視覺標記**：主圖板目標格顯示半透明幽靈棋與「已預約」徽章；底部個人托盤中央整合顯示預約目標與「取消預約」拉耳鈕。

### 6.2 輪到自己時的自動驗證與防呆
監聽 `G` 變更，當滿足 `phase === 'ACTION' && pendingActions.length === 0 && !turnMainActionDone && currentPlayer === myPlayerID` 時（以 `_stateID` ref 防重送）：
1. **領袖自由行動保護**：若玩家手上有可打出或可啟動的領袖卡，**暫停自動執行**並提示玩家確認直接執行預約或先操作領袖。
2. **合法性與成本膨脹檢查**：
   - 重新執行 `validateAction` 並計算當前實際 `servantsSpent`、`towerTax` 與 `totalCost`。
   - 若目標格已遭搶佔、卡片被買走或資源不足，**自動取消預約**並於下方托盤訊息列明確提示原因。
   - 若**實際成本高於預約當下**（例如他人先進塔多出 3 金塔稅，或需多補僕人），**自動取消預約並提示手動確認**，絕不自動扣除預期外資源。
   - **議會宮殿搶順位取消**：若預約目標為「議會宮殿」，且在輪到自己前有其他玩家先進入議會宮殿（`boardSpaces.councilPalace.length > expectedCouncilCount`，導致下輪順位已變動），**一律自動取消預約**並提示玩家重新確認。
3. **執行與自動清除**：完全合法且未漲價時直接送出 `moves.placeWorker(draft)`（連鎖動作照常由玩家手動選擇）；換輪（`G.round` 變更）、進入教廷報告或遊戲結束時自動清除殘留預約。

## 7. 開黑輔助體驗與跨局續戰

- **輪到自己提醒**：播放 Web Audio 木棋落子聲（`sound.ts`，峰值增益 `WOOD_TAP_PEAK_GAIN = 0.1`，頂部列附靜音鈕），並於輪到自己行動時每 `850ms` 閃爍切換瀏覽器分頁標題（`🔔【輪到你！】輝煌的羅倫佐` ↔ `⚡【請行動！】輝煌的羅倫佐`）。
- **一鍵邀請連結**：等待大廳與頂部列提供「複製邀請連結（`?join=房號`）」，好友點開自動帶入房號。
- **上一動落子高亮**：主圖板五區以柔和金圈標示上一動落子位置。
- **原班人馬再戰一局**：結算畫面支援房主一鍵建立新房，同房隊友即時出現「跟隨進入新局」按鈕。
- **不採納功能紀錄**：JSON 存檔匯出／匯入續玩、圖板 `Alt + 點擊` Ping 標記、即時預估終局總分表已明確定案不實作。


## 8. 統一手動結束回合、反悔與預先行動自動結束（2026-12-19 更新）

1. **統一手動結束回合（`endTurnAfterMainAction`）**：
   - 人類玩家（包含本輪最後一位玩家）在放置家族成員並結算完所有連鎖行動後，統一停留在等待點擊底部「結束回合」按鈕的狀態，期間可操作領袖卡、兌換特殊代幣或點擊「反悔」重放。
   - 閒置 10 秒未按結束回合時，於畫面中央顯示無暗底提醒卡片（依情境提供「開啟領袖卡」、「反悔重放」、「結束回合」）。
   - Bot 與貢扎加輪末拿卡連鎖清空後（全場 0 棋子）自動推進回合／輪次。
2. **預先行動 `⚡自動結束` 情境開關**：
   - 僅於建立預先行動後出現的紫色 `已預約` 狀態條內提供 `⚡自動結束` 切換鈕（以 `localStorage` 記住偏好，預設開啟）。
   - 開啟時若預先行動無連鎖且無可操作領袖，執行後直接結束回合；若觸發連鎖行動或手上有可操作領袖，仍維持暫停機制不無腦跳過。
