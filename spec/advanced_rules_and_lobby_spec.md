# 《輝煌的羅倫佐》等待大廳、開局輪抽與領袖卡系統規格書

| 文件資訊 | 內容 |
| :--- | :--- |
| **適用範圍** | 多人等待大廳（`LOBBY`）、開局儀式、進階個人獎勵板塊挑選、20 張歷史領袖卡私密輪抽、`playerView` 防作弊資訊隔離與回合內領袖自由行動 |
| **相關規格** | 引擎核心與 FSM 見 [`engine_and_architecture_spec.md`](./engine_and_architecture_spec.md)；防頂號與房主移交見 [`multiplayer_resilience_and_premove_spec.md`](./multiplayer_resilience_and_premove_spec.md)；介面視覺與說明書見 [`visual_board_spec.md`](./visual_board_spec.md) |

## 1. 多人等待大廳（`phase: 'LOBBY'`）

- **建房預設配置**：首頁建立房間預設人數為 **4 人**；電腦對手統一於等待大廳內由房主管理（新增／移除／難度設定），電腦思考速度預設為 **3 秒**。
- **入座與開局防呆**：
  - 線上開房帶入 `startInLobby: true`，初始停在 `phase: 'LOBBY'` 並記錄 `joinedPlayerIds`（房主預設已入座）。
  - 其餘玩家輸入房號或點擊邀請連結（`?join=房號`）加入並同步暱稱時，伺服器自動將其納入 `joinedPlayerIds`。
  - 房主可於大廳切換 **基礎版 / 進階版** 規則；人數未滿（`joinedPlayerIds.length < turnOrder.length`）時鎖定開局按鈕，全員到齊後由房主呼叫 `startMatch` 啟動對局。
- **頂部卷軸保留原則**：`WaitingLobbyOverlay` 與 `SetupDraftOverlay` 皆自頂部列下方（`calc(var(--topbar-h) + ...)`）起始，完整保留房號複製、說明書與離開房間功能，並於大廳內嵌大字房號與一鍵「複製邀請連結」。

## 2. 開局儀式與 `SETUP_DRAFT` 總流程

房主啟動對局後，依序播放可手動繼續／略過的開局儀式動畫，並一路常駐顯示已抽出的行動順位、三時期絕罰板塊與已選個人獎勵板塊：

1. **隨機抽籤行動順位**：決定開局 `turnOrder`，並配發 `5 / 6 / 7 / 8` 初始金錢。
2. **抽取第 1～3 時期教廷絕罰板塊**：從 21 片絕罰池中每時期各抽 1 片公開。
3. **進階個人獎勵板塊挑選**（僅進階版：`draftStage: 'BONUS_TILE'`）：依反向初始順位輪流挑選。
4. **領袖卡私密輪抽**（僅進階版：`draftStage: 'LEADERS'`）：進行 3 輪密選傳牌（4 選 1 → 3 選 1 → 2 選 1 → 最後 1 張自動收進手牌）。
5. **擲三顆公用骰子**（黑／白／橘）。
6. **正式進入第 1 輪 `ACTION`**。

## 3. 進階個人獎勵板塊（Personal Bonus Tiles）

- **資料模組**：`src/engine/personalBonusTiles.ts`。保留基礎模式固定使用的 `basic_tile`，進階模式提供 4 組官方平衡板塊（`adv_tile_1`～`adv_tile_4`），收成與生產數值精準對齊官方說明書附錄。
- **挑選規則（`SETUP_DRAFT` 階段一）**：
  - 依**反向初始順位**（例如 4 人局依序 `#4 → #3 → #2 → #1`）輪流從公開的 4 組板塊中挑選 1 組，立即綁定至 `player.personalBonusTileId`。
  - 全員挑選完畢後自動轉入 `draftStage: 'LEADERS'`。

## 4. 20 張歷史領袖卡系統（資料驅動）

### 4.1 資料驅動 Schema（`src/engine/types.ts` & `src/engine/leaders.ts`）
全數 20 張領袖卡嚴守零單卡硬編碼原則，以 Discriminated Unions 描述打出條件與能力效果：

```typescript
export type LeaderRequirement =
  | { kind: 'resources'; resources: ResourceBundle }             // 僅檢核門檻、不消耗
  | { kind: 'card_count'; color: CardColor; count: number }      // 指定色卡片達 N 張
  | { kind: 'any_color_card_count'; count: number }              // 任一單色卡片達 N 張
  | { kind: 'all_colors_card_count'; countPerColor: number }     // 四色卡片各達 N 張
  | { kind: 'combined_requirements'; items: LeaderRequirement[] }; // 複合條件

export type LeaderEffect =
  // 每輪限啟動一次（啟動後橫置，換輪自動重置）
  | { kind: 'once_gain_resources'; resources: ResourceBundle }
  | { kind: 'once_council_privilege'; count: number; mustBeDifferent: boolean }
  | { kind: 'once_bonus_harvest'; baseValue: number }
  | { kind: 'once_bonus_production'; baseValue: number }
  | { kind: 'once_set_colored_die_to_six' }                      // 選定 1 枚有色成員本輪基礎點數視為 6
  // 永久生效（自動接入 ModifierPipeline / validators / reducers）
  | { kind: 'perm_no_tower_tax' }                                // 進入已有人的高塔免付 3 金錢塔稅
  | { kind: 'perm_ignore_territory_military' }                   // 拿取領地卡免檢核軍事門檻
  | { kind: 'perm_neutral_worker_bonus'; delta: number }         // 中立家族成員點數 +3
  | { kind: 'perm_colored_dice_fixed'; value: number }           // 所有有色成員基礎點數固定為 5
  | { kind: 'perm_colored_dice_bonus'; delta: number }           // 所有有色成員基礎點數 +2
  | { kind: 'perm_allow_occupied_space' }                        // 可將家族成員放入已被佔據之行動格
  | { kind: 'perm_card_coin_discount'; amount: number }          // 買發展卡金錢費用折抵 3 金（不折塔稅）
  | { kind: 'perm_vatican_support_bonus_vp'; vp: number }        // 支持教廷時額外獲得 5 點勝利點數
  | { kind: 'perm_double_card_immediate_resources' }             // 發展卡立即效果獲得之基礎資源翻倍
  | { kind: 'perm_copy_played_leader' };                         // 羅倫佐·德·梅迪奇：複製其他玩家已打出領袖能力

export interface LeaderDefinition {
  id: string;
  name: string;
  timing: 'once_per_round' | 'permanent';
  requirement: LeaderRequirement;
  effect: LeaderEffect;
  description: string; // 統一繁體中文說明書用語
}

export interface LeaderInstance {
  leaderId: string;
  status: 'hand' | 'played' | 'discarded';
  usedThisRound: boolean;
  copiedLeaderId?: string;          // 羅倫佐複製目標領袖 ID
  boostedDieColor?: ColoredDie;     // 本輪暫時設為 6 的有色成員（換輪清除）
}
```

### 4.2 領袖卡私密輪抽（`SETUP_DRAFT` 階段二：`LEADERS`）
- 開局將 20 張領袖卡洗牌，每人發 4 張至 `leaderDraft.packs[playerId]`。
- **同步密選與兩段式防誤按**：標題顯示 `領袖卡輪抽 第 X / 3 輪`，採「點卡預選 → 按下確認保留」兩段式送出（全場鎖定前可改選）；下方「已保留領袖」完整列出卡片名稱、類型、打出條件圖示與能力文字。
- **同步傳牌**：全場提交後，Server 將所選卡片加入 `player.leaders`（`status: 'hand'`），剩餘卡包順時針傳給下家（4 選 1 → 3 選 1 → 2 選 1 → 最後 1 張自動收進手牌），清空 `leaderDraft` 並轉入第 1 輪。

### 4.3 嚴格防作弊資訊隔離（`boardgame.io` `playerView`）
於 `src/game/lorenzoGame.ts` 的 `playerView({ G, playerID })` 實施伺服器端過濾，徹底杜絕透過 Network / DevTools 偷看：
- **他人未打出的領袖手牌**：過濾 `leaderId`，以 `{ leaderId: '__hidden__', status: 'hand', usedThisRound: false }` 遮罩（僅保留手牌張數供前端顯示）。
- **輪抽中他人卡包與待選項目**：`leaderDraft.packs[otherId]`、`leaderDraft.pendingPicks[otherId]` 與棄置領袖暫存 ID 一律遮罩，僅暴露「是否已鎖定」狀態。
- **觀戰者（`playerID === null`）**：同樣套用完整隱藏遮罩，不洩漏任何玩家未打出的領袖手牌。

## 5. 回合內領袖自由行動與邊界規則

### 5.1 回合節奏定案（方案 A）與 Server 權威 Move
- **回合節奏**：放置棋子前可執行任意次數領袖行動；放完棋子並清空所有 `pendingActions` 後，若玩家**無任何可執行之領袖行動**則自動結束回合換下一家；若**仍有可打出／啟動／棄置之領袖**，於畫面中央浮出無暗底提醒卡片（提供「開啟領袖卡」與「結束回合」鈕），領袖抽屜標題列與底部拉耳亦皆提供「結束回合」按鈕。
- **三大 Server 權威 Move（`client: false`）**：
  - `playLeader(leaderId, options?)`：檢核門檻達標（不消耗資源）；羅倫佐複製時傳入 `copiedLeaderId`。
  - `activateLeader(leaderId, options?)`：檢核已打出且 `!usedThisRound`；執行每輪一次能力（設骰為 6 傳入 `dieColor`；免費收成／生產／特權推入 `pendingActions` 堆疊）。
  - `discardLeader(leaderId)`：棄置手中任一未打出領袖，立即推入 1 個 `COUNCIL_PRIVILEGE`。
- **防誤按與反悔機制**：
  - **棄牌二次確認與取消收回**：棄置領袖前彈出獨立羊皮紙二次確認視窗；進入議會特權選擇時仍支援「隱藏視窗檢視圖板」與「取消棄置收回手牌」。
  - **領袖發動可取消**：斯福爾扎、達文西、貢扎加啟動後於對應連鎖彈窗提供「取消發動」，可安全還原 `usedThisRound`。

### 5.2 關鍵領袖邊界規則
1. **路德維科·阿里奧斯托（可放已佔格）**：進入已被佔據之單人格（收成單人／生產單人／市集／高塔）時，以 `*Extra` 陣列保留所有同格棋子並於前端透過 `PlacedPawnCluster` 錯位並排顯示；仍須遵守同區／同塔不可放置 2 枚己方有色成員之限制。
2. **羅倫佐·德·梅迪奇（複製領袖）**：嚴格限定僅能複製**其他玩家**已打出的領袖能力。
3. **費德里科（設單一有色成員點數為 6）**：本輪手中無剩餘可用有色成員時自動禁按，且不視為「仍有可用領袖」而誤觸回合暫停。
4. **聖麗塔（發展卡立即資源翻倍）**：與第 1 時期減產絕罰並存時，依官方 FAQ 順序**先套用減產絕罰，再將結果翻倍**。
5. **免費收成／生產遇 2:1 僕人絕罰（`ex_2_6`）**：透過領袖或卡片觸發的免費收成／生產，補僕人調整步進自動鎖定為 2 的倍數，避免浪費奇數僕人。
