# 《輝煌的羅倫佐：帕齊陰謀》與 Kickstarter 促銷卡開發規格書（Pazzi Conspiracy & KS Spec v1.0）

| 文件資訊 | 內容 |
| :--- | :--- |
| **目標擴充** | 《帕齊陰謀》（*Lorenzo il Magnifico: The Pazzi Conspiracy*，原版規則書第 21–24 頁）＋ Kickstarter 促銷發展卡包（`KS1`–`KS24`） |
| **規則與數值依據** | [rules/lorenzo_complete_rules.md](./rules/lorenzo_complete_rules.md) 第四部（第 17–19 節）、[rules/pazzi_conspiracy_values.md](./rules/pazzi_conspiracy_values.md)（完整校準數值表）、[rules/lorenzo-developments.csv](./rules/lorenzo-developments.csv) 與 [Lorenzo il Magnifico-Rulebook.pdf](./Lorenzo%20il%20Magnifico-Rulebook.pdf) 第 21–24 頁 |
| **技術與美術基準** | [houses_of_renaissance_spec.md](./houses_of_renaissance_spec.md)（v1.2）、[engine_and_architecture_spec.md](./engine_and_architecture_spec.md)、[visual_board_spec.md](./visual_board_spec.md)（v1.5）、[advanced_rules_and_lobby_spec.md](./advanced_rules_and_lobby_spec.md)、[multiplayer_resilience_and_premove_spec.md](./multiplayer_resilience_and_premove_spec.md)、[ai_bot_spec.md](./ai_bot_spec.md)、[game_over_ceremony_spec.md](./game_over_ceremony_spec.md)、[spectator_mode_spec.md](./spectator_mode_spec.md) |
| **核心目標** | 模組化導入 **24 張《帕齊陰謀》發展卡（`#145–#168`）**、**24 張 Kickstarter 促銷發展卡（`KS1–KS24`）**、**4 位新歷史領袖**、**2 片新家族板塊（德拉·斯卡拉、維斯孔蒂＋5 枚維斯孔蒂代幣）** 與 **跨玩家互動回應佇列**，支援獨立啟用或與《文藝復興家族》v1.2 疊加遊玩，並 100% 向下相容既有基礎／進階／HoR 測試 |

---

## 0. 現況盤點與設計約束

### 0.1 既有系統資產（可直接複用）
- **引擎核心（`src/engine/`）**：資料驅動基礎 96 張發展卡 ＋ HoR 48 張特殊發展卡（`specialCards.ts`）、40 位領袖（基礎 20 ＋ HoR 20）、10 片家族板塊（`familyTiles.ts`）、5 片拍賣板塊、`ModifierPipeline`、LIFO `pendingActions` 連鎖堆疊、生產暫存區、`simulateAction` 沙盒預演與整步 `turnUndoSnapshot` 回溯。
- **2D 實體桌遊視覺（`src/client/`）**：32-bit 文藝復興像素風、原創無框 SVG 圖示（`GameIcons.tsx`）、`ColoredRuleText` 四色關鍵字上色、`useStageScale.ts` 4/5 塔等比例縮放舞台、`FamilyAuctionOverlay.tsx`、`LeaderTray.tsx`、`RulebookDrawer.tsx`（v1.5 四分頁與等高卡片圖鑑）與觀戰模式。
- **AI 與伺服器（`src/ai/`、`src/server/`）**：Server 託管 `BotManager`（含 Watchdog 防卡死）、eVP 統一估值與斷線重連機制。

### 0.2 不可妥協的架構與美術防線
1. **嚴格向下相容與模組獨立性**：
   - 未啟用 `usePazziConspiracy` 且未啟用 `useKickstarterCards` 時，既有基礎／進階／《文藝復興家族》對局邏輯、UI 布局與既有 69+ 項 Vitest 測試 **100% 零變更、零回歸**。
   - 《帕齊陰謀》與 Kickstarter 促銷卡為**兩個獨立布林開關**，可單獨啟用任一模組、同時啟用兩者，或與《文藝復興家族》自由疊加。
2. **資料驅動零單卡硬編碼**：新增的 24 張帕齊發展卡、24 張 KS 發展卡、4 張新領袖與 2 片新家族板塊全數以 TypeScript Discriminated Unions 建置於獨立資料檔，禁止於 `reducers.ts` / `validators.ts` 撰寫單卡 ID `if/else`。
3. **跨玩家互動零卡死防線**：本擴充首度引入「回合中要求所有對手各自做出選擇」機制（如 `#155/#156` 棄卡、`#158/#160` 繳金/僕或 3 分、`#163/#165/#167` 繳資源），必須透過集中式 `OpponentResponseQueue` ＋ `boardgame.io` `activePlayers` 單人依順位授權處理，確保多人連線權限安全、AI 即時自動回應、斷線／Watchdog 不卡死，且觸發跨玩家互動後立即鎖定當前行動者之 `turnUndoSnapshot`。
4. **統一用語與美術風格**：全專案一律沿用繁體中文官方用語（勝利點數、軍事點數、信仰點數、特殊代幣、維斯孔蒂代幣、教廷開示、絕罰），所有新增圖示原創重繪、零系統 Emoji、零網頁膠囊外框。
5. **型別定義先行與建置防線（`types.ts` ↔ `CardVisual.tsx` 同步）**：任何前端元件（尤其是 `CardVisual.tsx`）在引用新增的 `CardEffect`、`CardCost` 或 `CardDefinition` 欄位（如 `lose_resources`、`lose_all_servants`、`choice_gain`、`perm_ignore_large_space_penalty`、`alternativeResourceCosts`、`militaryPerOpponent` 等）之前，**必須先在 `src/engine/types.ts` 補齊對應的 TypeScript 型別定義**，嚴禁在 `types.ts` 未更新前將未定義型別的前端程式碼推上 `main`，以免 `npm run build` 中的 `tsc --noEmit` 型別檢查失敗導致部署中斷。

---

## 1. 房間設定、牌庫組建與開局流程變更

### 1.1 大廳與開房設定擴充（`RoomSettings`）
```typescript
export type PazziDeckSetupMode = 'random' | 'open_preview' | 'custom';

export interface RoomSettings {
  // 既有欄位維持不變（含 useHousesOfRenaissance、leaderDeckMode）...
  usePazziConspiracy: boolean;         // 啟用《帕齊陰謀》擴充（預設 false）
  useKickstarterCards: boolean;        // 啟用 Kickstarter 24 張促銷發展卡（預設 false）
  pazziDeckSetupMode?: PazziDeckSetupMode; // 僅啟用帕齊或 KS 時生效（預設 'random'）
  customSelectedCardIds?: Record<CardColor, Record<Period, string[]>>; // 僅 'custom' 模式使用，每格嚴格 8 張
}
```
- **領袖牌庫連動**：
  - 啟用 `usePazziConspiracy` 且處於進階規則（或已啟用《文藝復興家族》）時，自動將 4 位帕齊新領袖混入 `leaderDeck`（基礎 20→24、HoR 20→24、混合 40→44）。
- **家族板塊池連動**：
  - 僅在同時啟用 `useHousesOfRenaissance === true` 且 `usePazziConspiracy === true` 時，將「德拉·斯卡拉」與「維斯孔蒂」加入開局拍賣家族池（總池由 10 片擴充為 **12 片**）。
  - 若未啟用《文藝復興家族》而單獨啟用《帕齊陰謀》，則不啟用家族板塊拍賣，僅套用 24 張新發展卡（與進階局之 4 位新領袖）。

### 1.2 12 小疊混洗與組塔演算法（取代基礎設置第 2 步）
當 `usePazziConspiracy || useKickstarterCards` 時，4 座基礎高塔的牌庫建置流程如下：
1. **建置候選池**：針對 4 種顏色（`territory` / `character` / `building` / `venture`）× 3 個時期（`1` / `2` / `3`），共 12 個子池：
   - 必含基礎版對應色＋時期之 **8 張**。
   - 若 `usePazziConspiracy === true`：加入帕齊對應色＋時期之 **2 張**（子池變 10 張）。
   - 若 `useKickstarterCards === true`：加入 KS 對應色＋時期之 **2 張**（子池變 10 張；若兩者皆開則為 **12 張**）。
2. **隨機抽取 8 張**（`'random'` / `'open_preview'`）或驗證自訂 8 張（`'custom'`）：
   - 每子池固定選出 **8 張**，依「第 3 時期在下、第 2 時期在中、第 1 時期在上」組成 4 座基礎高塔牌庫。
   - 未選中的卡牌放入 `excludedDeckCardIds`（移出本局，不進棄牌堆）。
3. **嚴格隔離第 5 座特殊高塔**：
   - 即使同時啟用《文藝復興家族》，帕齊與 KS 發展卡**絕不混入** `specialDeck`（第 5 特殊高塔仍固定由 `#97–#144` 每時期抽 8 張組成）。

### 1.3 官方變體開局儀式
- **公開檢視變體（`open_preview`）**：於開局儀式後、正式進入第 1 輪行動前（或於 `SETUP_DRAFT` 開始前），記錄本局實際入選之 `activeDeckCardIds`（96 張），全體玩家可於「本局牌庫預覽」視窗（及對局中頂部「本局牌庫」按鈕）隨時查閱本局包含哪些帕齊／KS 卡片，但**不揭露抽牌順序**。
- **維斯孔蒂拍賣前翻牌**：若《文藝復興家族》拍賣池抽中「維斯孔蒂（`visconti`）」，比照斯福爾扎於拍賣開始前從領袖牌庫頂端翻開 **2 張領袖卡**正面朝上置於其旁（公開可見）。與斯福爾扎的差異：維斯孔蒂得標後將這 2 張領袖卡**全部加入手牌**（不免費打出），並領取 **5 枚未啟動之維斯孔蒂代幣**。

---

## 2. 核心資料模型擴充（`src/engine/types.ts`）

### 2.1 家族板塊與維斯孔蒂代幣型別
```typescript
export type FamilyTileId =
  // 既有 10 大家族...
  | 'della_scala' // 新增：德拉·斯卡拉
  | 'visconti';   // 新增：維斯孔蒂

export type ViscontiTokenId =
  | 'visconti_coins'      // 2 金錢
  | 'visconti_wood_vp'    // 1 木頭 + 1 勝利點數
  | 'visconti_stone_vp'   // 1 石頭 + 1 勝利點數
  | 'visconti_faith'      // 1 信仰點數
  | 'visconti_mil_serv';  // 1 軍事點數 + 1 僕人

export interface ViscontiTokenState {
  id: ViscontiTokenId;
  activated: boolean;           // false = 未啟動面，true = 勾選啟動面
  reward: ResourceBundle;
}
```

### 2.2 卡牌費用（`CardCost`）擴充
為零硬編碼支援 `#163/#165/#167`、`#168`、`KS4`、`KS7`、`KS9`，擴充既有 `CardCost`：
```typescript
export interface CardCostExtension {
  faith?: number;                               // 例：#162（1 信）、KS4（2 信）、KS14（1 信）
  militaryPerOpponent?: number;                 // 例：#163（1×對手數）、#165（2×對手數）、#167（3×對手數）
  discardOwnedCardColor?: CardColor;            // 例：KS7（棄 1 建築卡）、KS9（棄 1 角色卡，場上須至少有 1 張）
  alternativeResourceCosts?: ResourceBundle[];  // 例：#168（7 木 或 7 石）
}
```

### 2.3 `GameState` 與 `PlayerState` 擴充欄位
```typescript
export interface PlayerStatePazziExtension {
  viscontiTokens?: ViscontiTokenState[]; // 僅維斯孔蒂家族持有（5 枚，公開可見）
  ks11CopiedCardIdsThisTurn?: string[];  // KS11 本回合已複製過的對手角色卡 ID（每回合清空）
  everExcommunicated?: boolean;          // 供 KS16 終局檢核「整局從未被絕罰則得 6 VP」
}

export interface GameStatePazziExtension {
  activeDeckCardIds?: string[];          // 公開檢視變體：本局選入基礎 4 塔之 96 張卡 ID（不含順序）
  /** 跨玩家依順位回應佇列（供 #155/#156/#158/#160/#163/#165/#167） */
  opponentResponseQueue?: OpponentResponseTask[];
}

export interface OpponentResponseTask {
  sourcePlayerId: string;   // 發起效果的玩家
  targetPlayerId: string;   // 當前須回應的對手
  sourceCardId: string;     // 觸發來源卡 ID（供 UI 顯示）
  kind:
    | 'DISCARD_CARD_CHOICE'       // #155（領地/建築）、#156（角色/投資）
    | 'PAY_RESOURCE_OR_VP'        // #158（2 金或 3 勝）、#160（2 僕或 3 勝）
    | 'GIVE_ANY_RESOURCE_BUNDLE'; // #163/#165/#167（給 1/2/3 木/石/金/僕）
  allowedColors?: [CardColor, CardColor];
  resourceOption?: { resource: 'coin' | 'servant'; amount: number };
  vpFallbackAmount?: number;      // 預設 3
  tributeAmount?: number;         // 1 / 2 / 3
}
```

### 2.4 新增 `PendingActionType`
```typescript
export type PazziPendingActionType =
  | 'OPPONENT_INTERACTION_WAIT'     // 頂層哨兵：代表 opponentResponseQueue 尚有對手未回應，暫停原行動者主流程
  | 'BORROW_OPPONENT_ACTION'        // #153（選對手借建築點數 3 生產）、#154（選對手借領地點數 2 收成）
  | 'DISCARD_OWN_CARD_FOR_VP'       // #159（棄 1 己方角色得 7 分）、#162（棄 1 已打出領袖得 6 分）
  | 'EMPTY_MARKET_OR_PRIVILEGE'     // #161（任選 1 個空市集格獎勵 或 1 個議會特權）
  | 'PAZZI_FREE_BASE_TOWER_ACTION'  // #168（點數 7 免費拿取基礎 4 塔任一發展卡，禁第 5 塔）
  | 'COPY_OWN_TERRITORY_HARVEST'    // KS5（選另 1 張己方領地卡複製收成，無視點數）
  | 'KS9_FREE_CHARACTER_FROM_BOARD' // KS9（免費從圖板拿 1 張角色卡，免塔稅）
  | 'COPY_OPPONENT_CHAR_IMMEDIATE'  // KS10 / KS11（選 1 張對手角色卡複製立即效果）
  | 'COPY_OWN_VENTURE_IMMEDIATE'    // KS23（選 1 張己方投資卡複製立即效果）
  | 'VISCONTI_ACTIVATE_TOKEN'       // 維斯孔蒂：打出領袖後自選翻轉 1 枚未啟動代幣並累進領獎
  | 'RAFFAELLO_EXCHANGE_CHOICE';    // 拉斐爾：每輪一次選「1 勝→3 金」或「1 金→3 勝」
```

---

## 3. 五大新系統詳細規則與引擎規格

### 3.1 跨玩家互動與順位回應佇列（`OpponentResponseQueue`）
這是本擴充最核心的引擎升級，涵蓋 7 張高互動卡片（`#155`、`#156`、`#158`、`#160`、`#163`、`#165`、`#167`）：
1. **建立佇列順序**：
   - 依當前輪行動順位（`turnOrder`），由發起玩家之後順時針排列所有其他對手（或直接依 `turnOrder.filter(id => id !== sourcePlayerId)`），依序寫入 `G.opponentResponseQueue`。
   - 同步將 `OPPONENT_INTERACTION_WAIT` 推入 `pendingActions`，並**立即清空 `turnUndoSnapshot`**（防止透過窺探對手選擇再按還原）。
2. **權限切換（`boardgame.io` `activePlayers`）**：
   - 當 `opponentResponseQueue.length > 0` 時，引擎透過 `events.setActivePlayers({ value: { [queue[0].targetPlayerId]: 'opponentResponse' } })` 僅授權隊首對手呼叫 `resolveOpponentResponse(choice)`。
   - 若隊首對手已無任何合法選項（例如 `#155` 對手完全沒有領地卡與建築卡），引擎在入列或推進時**自動跳過**並記錄於 `actionLog`（`[玩家名] 無符合類型卡片，免除棄卡`）。
   - 隊首回應完畢後彈出佇列並推進至下一位對手；全數回應完成後，彈出 `OPPONENT_INTERACTION_WAIT` 並交回原 `currentPlayer` 繼續未完的連鎖行動或結束回合。
3. **資源不足的確定性防呆規則**：
   - **`#158`（2 金或 3 勝）與 `#160`（2 僕或 3 勝）**：對齊規則書第 23 頁註記——若對手金錢 `< 2`（或僕人 `< 2`），**禁止**選擇資源選項，系統強制僅開放「支付 3 勝利點數」（由系統將其勝利點數扣至最低 `0`，並將實際扣除額轉交給發起玩家，或依規則給予發起玩家完整 3 分？規則書原文為 `each opponent must give you 2 Coins OR 3 Victory Points`——實作採：**對手扣除 `min(對手VP, 3)`，發起玩家獲得等額或固定 3 VP**；為貼合實體規則「給予」，對手至少扣除至 0，若對手原本 `< 3 VP` 則扣至 0 且發起玩家獲得 3 VP，避免雙方分數憑空蒸發或卡死）。
   - **`#163 / #165 / #167`（給 `K` 木／石／金／僕）**：對手必須優先從「持有量 `≥ K`」的資源中任選 1 種交給發起玩家；若對手 4 種資源皆 `< K`，則允許從持有量最高的資源中交出全部存量（若 4 種皆為 0 則自動跳過），確保絕不卡死。
   - **觸發者全額付費檢核（`#158` / `#160`）**：啟動 `#158` 生產前須檢核發起者 `vp >= opponentCount`；啟動 `#160` 生產前須檢核 `military >= opponentCount`。不足時禁止啟動該卡生產效果（不可只付一半）。

### 3.2 《帕齊陰謀》24 張新發展卡（`src/engine/pazziCards.ts`）效果 Schema 與邊界

| 效果類別（`CardEffect.kind`） | 適用卡片 | 引擎規則與邊界細節 |
| :--- | :---: | :--- |
| `mandatory_lose_vp` | `#145`、`#146` | 收成點數達標時**強制扣除** 1 或 2 勝利點數（最低扣至 0），不可勾選略過；於 `HarvestProductionPanel` 標示紅色「強制」徽章 |
| `harvest_choice_gain` | `#147`、`#148`、`#149` | 收成啟動時於 `HarvestProductionPanel` 內直接提供二選一按鈕（3 木/3 僕、2 軍/1 信、3 木/3 石），零額外彈窗 |
| `perm_ignore_large_space_penalty` | `#151`、`#152` | 進駐生產（`#151`）或收成（`#152`）右側多人大格時，將原本 `-3` 懲罰改為 `0`（納入 `ModifierPipeline` 並同步顯示於沙盒預演） |
| `borrow_opponent_production_or_harvest` | `#153`、`#154` | 推入 `BORROW_OPPONENT_ACTION`：先選 1 位對手（若所有對手皆無對應卡片則提示無法借用並結束），再以 `baseValue = 3`（生產）或 `2`（收成）套用**該對手的建築／領地卡清單**，但消耗**自己**的資源與僕人（可花僕人加點，**不觸發**對手的個人獎勵板塊，也不觸發自己的個人獎勵板塊；`#153/#154` 自身永久 `+1` 僅於拿取結算後對後續行動生效） |
| `opponents_discard_card` | `#155`、`#156` | 先發放發起者立即獎勵（3 勝／2 議會特權），再將對手推入 `OPPONENT_INTERACTION_WAIT` 自選棄卡。被棄卡片移出遊戲（不進棄牌堆）；已打出領袖即使不再滿足條件亦**保留於場上**，已領獎勵不扣回 |
| `convert_vp_to_privilege` | `#157` | 生產點數 ≥2：於生產暫存區可選擇支付 1 勝利點數換 1 個議會特權 |
| `extort_opponents_on_production` | `#158`、`#160` | 生產啟動先檢核並全額扣除發起者 `1 × 對手數` 的 VP（`#158`）或軍事（`#160`），再推入跨玩家佇列由各對手擇一繳納 |
| `discard_own_card_for_vp` | `#159`、`#162` | `#159` 棄 1 張己方角色卡得 7 分；`#162` 棄 1 張**已打出**的領袖卡（不可棄手牌；若該領袖帶有專屬行動格則同時停用）得 6 分 |
| `empty_market_reward_or_privilege` | `#161` | 生產點數 ≥2：掃描當前 `marketSpaces` 中尚未被佔用（且該人數局有開放）的市集格，讓玩家任選 1 格直接領取其獎勵，或改領 1 個議會特權（若全滿則直接給 1 個議會特權；不視為放置家族成員，不觸發市集放棋類效果） |
| `tribute_from_opponents` | `#163`、`#165`、`#167` | 拿取費用為 `1/2/3 軍事 × 對手數`（僅須滿足並支付該軍事點數，適用馬拉泰斯塔家族免消耗軍事能力！）；立即效果推入跨玩家佇列要求各對手繳納資源 |
| `endgame_vp_per_entity` | `#164`、`#166` | `#164` 終局每張已打出領袖 `+2 VP`；`#166` 終局每張建築卡 `+2 VP`（納入 `game_over_ceremony_spec.md` 紫卡計分階段） |
| `free_base_tower_action` | `#168` | 費用二選一（7 木 或 7 石）；立即推入點數 7 之免費高塔行動，**嚴格限定 `color !== 'special'`**（不可拿第 5 特殊高塔），其餘比照基礎免費高塔行動（塔稅 3 元照付、3/4 樓獎勵可領） |

### 3.3 Kickstarter 24 張促銷卡（`src/engine/ksCards.ts`）效果 Schema 與邊界

| 效果類別（`CardEffect.kind`） | 適用卡片 | 引擎規則與邊界細節 |
| :--- | :---: | :--- |
| `mandatory_lose_military` / `lose_all_servants_for_vp` | `KS1`、`KS2`、`KS21` | `KS1` 收成 2+ 強制扣 1 軍（最低 0）；`KS2` 立即失去所有僕人；`KS21` 收成 3+ 可選（或強制）失去全部僕人以換取 6 VP（即便僕人為 0 仍可觸發？為符合「失去全部僕人換 6 分」轉換語意，於收成面板作為強制效果執行：清空僕人並得 6 VP） |
| `perm_double_tower_bonuses` | `KS2` | 領取高塔 3F / 4F 樓層立即獎勵時（含基礎 4 塔與第 5 特殊高塔之特殊代幣），數量 **×2**（先加倍再套用絕罰扣減，例如 3F 特殊塔 `1×2 = 2` 代幣，若有 `ex_hor_1` 則實得 `1`） |
| `copy_own_territory_harvest` | `KS5` | 收成 4+ 推入 `COPY_OWN_TERRITORY_HARVEST`，任選另 1 張己方領地卡（不可選 `KS5` 本身避免無窮迴圈）執行其收成效果，無視其啟動點數 |
| `opponents_lose_resource` | `KS6`、`KS16` | `KS6` 所有對手立即各扣 2 軍事（最低 0）；`KS16` 所有對手立即各扣 1 信仰（最低 0），無需對手回應、直接結算 |
| `discard_card_as_cost` | `KS7`、`KS9` | 拿取時除了支付資源外，須指定棄掉 1 張已持有的建築卡（`KS7`）或角色卡（`KS9`）；若場上無對應顏色卡片則不可拿取此卡（於 `DraftPanel` 提供棄卡選擇器） |
| `ks9_free_character_from_board` | `KS9` | *(勘誤校準)* 收成 7+ 推入 `KS9_FREE_CHARACTER_FROM_BOARD`，免費從角色高塔任一層拿取 1 張角色卡（免卡費、即使塔內有人亦免付 3 金塔稅，仍可領 3/4 樓獎勵並結算該角色卡立即效果；若角色塔已空或己方角色卡已達上限則跳過） |
| `copy_opponent_character_immediate` | `KS10`、`KS11` | 推入 `COPY_OPPONENT_CHAR_IMMEDIATE`，列出所有對手已持有且**具有非空立即效果**的角色卡（排除 `KS10` 自身防遞迴；`KS11` 另排除本回合 `ks11CopiedCardIdsThisTurn` 已選過之 ID），複製並立即結算該效果 |
| `perm_on_excommunicated_gain_vp` | `KS14` | 教廷開示時，若該玩家承受絕罰（無論自願或信仰不足），立即獲得 **+5 勝利點數**（若同時為德拉羅維雷家族，兩者抵銷為 `0`） |
| `convert_servant_to_leader` | `KS15` | 生產 3+：支付 1 僕人，從 `remainingLeaderDeck` 抽 1 張領袖卡（若牌庫已空則不可兌換） |
| `endgame_vp_if_never_excommunicated` | `KS16` | 終局計分檢核 `!player.everExcommunicated`，成立則獲得 **+6 勝利點數**（馬丁·路德免疫絕罰不觸發 `everExcommunicated = true`） |
| `perm_opponents_production_penalty` | `KS18` | 持有者以外的所有對手，其所有生產行動點數受 **-1 懲罰**（多人持有不同來源可疊加；納入 `ModifierPipeline` 與沙盒預演） |
| `gain_vp_per_four_vp` | `KS22` | *(勘誤校準)* 立即獲得 `Math.floor(player.vp / 4)` 勝利點數（結算時以當前 VP 計算，若持有馬基維利再額外 +1 VP） |
| `copy_own_venture_immediate` | `KS23` | 生產 6+ 推入 `COPY_OWN_VENTURE_IMMEDIATE`，從己方已持有且具立即效果的投資卡中任選 1 張複製結算其立即效果 |
| `endgame_vp_per_card_color` | `KS8`、`KS20` | `KS8` 終局每張領地卡 `+2 VP`；`KS20` 終局每張角色卡 `+2 VP` |

### 3.4 4 位新歷史領袖卡（`src/engine/leadersPazzi.ts`，第 24 頁）

| 領袖名稱 | 時機 | 打出條件 | 核心引擎實作與邊界規則 |
| :--- | :---: | :--- | :--- |
| **拉斐爾·桑齊奧** (`Raffaello Sanzio`) | 每輪一次 | `3 角色` ＋ `6 木` ＋ `4 僕` | 推入 `RAFFAELLO_EXCHANGE_CHOICE`：支付 `1 勝 → 3 金`（需 `vp >= 1`），**或**支付 `1 金 → 3 勝`（需 `coin >= 1`） |
| **查理八世** (`Carlo VIII`) | 永久 | `6 僕` ＋ `5 軍` ＋ `5 信` | 於 `ModifierPipeline.getServantActionValue()` 將每名僕人提供之點數由 `1` 改為 **`2`**（若同時承受第 2 時期絕罰 `ex_2_5`「每 2 僕 +1」，兩者結算規則明確定義為：原本每 2 僕 +1 變為每 2 僕 +2，即淨值每僕 `+1`，避免小數點與曖昧） |
| **尼可洛·馬基維利** (`Niccolò Macchiavelli`) | 永久 | `3 領地` ＋ `20 勝` ＋ `1 已打領袖` | 透過統一輔助函式 `grantVictoryPoints(G, playerId, amount, source)`：每當 `amount > 0` 時，自動額外給予 **`+1 VP`**（防遞迴旗標，絕不觸發自身；終局計分階段各獨立計分項目——領地／角色／投資／軍事排行／剩餘資源——各自為獨立來源，每筆 `> 0` 皆適用 `+1 VP`） |
| **雅各布·薩爾維亞蒂** (`Jacopo Salviati`) | 永久 | `3 建築` ＋ `8 軍` | 每當觸發「獲得 `N` 個議會特權」事件時，將本次批次數由 `N` 擴增為 **`N + 1` 個不同種類**（與單一來源之不可重複規則整合；若同時觸發德拉·斯卡拉，則本次 `N + 1` 個皆不可選信仰且每個各額外 `+1 信仰`；單次上限不超過可選種類總數，基礎 5 種／HoR 6 種／德拉·斯卡拉基礎 4 種／HoR 5 種） |

### 3.5 2 片新家族板塊與 5 枚維斯孔蒂代幣（擴充 `src/engine/familyTiles.ts`）
- **德拉·斯卡拉（`della_scala`）**：
  1. **議會特權改寫**：每當獲得議會特權時，特權彈窗禁用 `'faith'` 選項，且每結算 1 個議會特權（含薩爾維亞蒂額外給予者），自動額外獲得 **`+1 信仰點數`**。
  2. **回合內自由兌換**：擴充 `useFamilyAbility('della_scala_exchange')`，於自己回合中隨時消耗 `1 信仰點數` 換取 `1 金錢 ＋ 1 僕人 ＋ 1 軍事點數`，次數不限（放棋前後皆可）。
- **維斯孔蒂（`visconti`）**：
  1. **開局拍賣**：比照斯福爾扎於拍賣前翻開 2 張領袖置於此板塊旁公開；得標後收入手牌（不免費打出），並初始化 5 枚 `viscontiTokens`（`activated: false`）。
  2. **打出領袖累進觸發**：每當維斯孔蒂玩家打出 1 張領袖卡（無論一般打出或免費打出）：
     - 若仍有 `activated === false` 的代幣：推入 `VISCONTI_ACTIVATE_TOKEN`，由玩家自選 1 枚翻轉為 `activated = true`，並**立即領取所有 `activated === true` 代幣之獎勵總和**（第 1 張領 1 枚、第 2 張領 2 枚……第 5 張領 5 枚）。
     - 若 5 枚皆已啟動（打出第 6 張以上領袖卡）：免彈窗，直接自動領取全部 5 枚代幣獎勵總和（`2 金、1 木、1 石、2 勝、1 信、1 軍、1 僕`）。

---

## 4. 美術、圖示與 2D 實體桌遊介面規格（對齊 Visual Spec v1.5 & HoR v1.2）

### 4.1 全新原創圖示與視覺元件（擴充 `GameIcons.tsx`）
| 元件／圖示 | 參考依據 | 原創視覺設計規範 |
| :--- | :---: | :--- |
| **德拉·斯卡拉紋章旗幟** | PDF 第 21、24 頁 | 紅底金色階梯徽章（歷史 Scala 家族階梯紋）＋ 雙燕尾盾旗，整合至 `FamilyTileBadge.tsx` 與拍賣介面，附快捷 `1 信→1 金 1 僕 1 軍` 兌換鈕 |
| **維斯孔蒂紋章旗幟** | PDF 第 21、24 頁 | 銀底天藍邊＋經典維斯孔蒂藍蛇徽章雙燕尾盾旗；拉耳與對手面板旁直接並排顯示 5 枚小圓代幣進度（灰暗未啟動／天藍金勾已啟動） |
| **5 枚維斯孔蒂代幣** | PDF 第 21 頁 | 天藍底（`#38BDF8`）深藍金框圓幣：未啟動面繪清晰獎勵大圖示（`2金`、`1木1勝`、`1石1勝`、`1信`、`1軍1僕`）；啟動面加上醒目金色打勾印記（`✓`） |
| **帕齊／KS 卡片來源角標** | 新增識別 | 卡面編號旁以極簡細緻徽章區分來源：帕齊卡標示深紅蠟印 `P`、KS 卡標示古銅星印 `KS`（不佔卡面空間、不破壞 `getMiniCardScale()` 等高切齊） |
| **對手互動圖示** | PDF 第 22–23 頁 | 針對 `#155/#156/#158/#160/#163/#165/#167` 之「每位對手」圖示，以原創雙人剪影＋箭頭無框 SVG 呈現；`#151/#152` 顯示大格 `-3` 紅斜線消除標章；`#145/#146/KS1` 強制扣分以紅底警示箭頭標示 |

### 4.2 跨玩家互動與借用行動專屬 UI 流程
1. **對手回應彈窗（`OpponentResponseModal.tsx`）**：
   - 當輪到某位玩家回應 `opponentResponseQueue` 時，僅在該玩家畫面中央彈出醒目但簡潔的回應面板（顯示發起者名稱、來源卡卡面縮圖、可選方案按鈕），**其他玩家**（包含發起者與觀戰者）於頂部狀態條看到「等待 [對手名] 回應 [卡名] 效果…」的即時進度提示，不干擾瀏覽版圖。
   - 若對手在 `#158/#160` 資源不足，資源鈕自動反灰並顯示「金錢／僕人不足」，僅亮起「支付 3 勝利點數」。
2. **借用對手建築／領地預覽面板（`#153` / `#154`）**：
   - 第一步選擇目標對手時，直接於選單卡片內列出每位對手的對應建築／領地卡縮圖與啟動點數，讓玩家一眼判斷借誰最划算；選定後直接複用既有 `HarvestProductionPanel`（標頭顯示「借用 [對手名] 的建築／領地進行生產／收成」）。
3. **大廳與開房設定面板（`WaitingLobbyOverlay.tsx`）**：
   - 新增兩個獨立開關：「**《帕齊陰謀》擴充（24 新卡＋4 領袖＋2 家族）**」與「**Kickstarter 促銷卡包（24 張發展卡）**」，並於任一開關啟用時展開「牌庫組建模式：隨機混洗／開局公開預覽／自訂牌組」。
   - 支援與《文藝復興家族》自由勾選組合；若單開帕齊未開 HoR，於提示文字標明「2 片新家族板塊僅於啟用《文藝復興家族》時加入拍賣」。

---

## 5. AI Bot、觀戰模式、行動預約與內建說明書整合

### 5.1 AI Bot 擴充（對齊 `ai_bot_spec.md`）
- **跨玩家互動即時回應（防卡死核心）**：
  - `BotManager` 偵測 `G.opponentResponseQueue?.[0]?.targetPlayerId` 為 AI 玩家時，**立即**依 eVP 最小損失策略自動呼叫 `resolveOpponentResponse`：
    - `#155/#156` 棄卡：評估每張可棄卡片剩餘輪數價值（終局計分＋剩餘啟動期望值），棄掉 eVP 最低者。
    - `#158/#160` 繳納：比較 `2 金 / 2 僕` 與 `3 VP` 之 eVP（能付資源時通常選付資源，除非極缺資源或終局）。
    - `#163/#165/#167` 繳資源：依當前存量與 eVP 權重繳交最不緊缺的資源。
- **新行動與新家族估值**：
  - 擴充 `actionGenerator` 支援：德拉·斯卡拉免費 `1 信→1 金 1 僕 1 軍` 兌換、維斯孔蒂選擇最佳代幣啟動（早期優先資源／信仰、後期優先 VP）、拉斐爾每輪一次換金／換分、`#153/#154` 自動挑選期望 eVP 最高之對手借用、`#161` 挑選最高價值空市集格、`KS5`/`KS9`/`KS10`/`KS11`/`KS23` 複製目標選擇。
  - **壓力測試**：新增 **4 人（基礎＋帕齊＋KS）** 與 **5 人（HoR＋帕齊＋KS 全開）各 100 場全 AI 隨機壓力測試**，確保跨玩家互動佇列與所有複製效果 0 例外、0 卡死。

### 5.2 觀戰模式、行動預約、結算儀式與說明書
- **觀戰模式（`spectator_mode_spec.md`）**：公開顯示所有玩家的維斯孔蒂代幣啟用狀態、本局公開檢視牌庫清單，以及跨玩家回應進度提示。
- **行動預約（`preMove.ts`）**：若發起對手互動造成預約目標卡被棄或資源變動，輪到執行前自動驗證並於不足時安全取消預約。
- **終局結算儀式（`game_over_ceremony_spec.md`）**：紫卡計分納入 `#164`（已打領袖×2）、`#166`（建築×2）、`KS8`（領地×2）、`KS20`（角色×2）、`KS16`（無絕罰 +6 VP）；若玩家持有馬基維利，終局各項得分明細清楚標註 `+1（馬基維利）`。
- **內建說明書抽屜（`RulebookDrawer.tsx`，對齊 v1.5 字階規範）**：
  - 規則分頁新增「《帕齊陰謀》與 Kickstarter 促銷卡」章節。
  - 卡片圖鑑新增篩選標籤：「帕齊發展卡（`#145–#168`）」「KS 促銷卡（`KS1–KS24`）」「帕齊領袖（4 張）」「帕齊家族（2 片）」，全數套用 `compactInspector` 等高對齊。

---

## 6. 建議檔案目錄與分階段實作路線圖

### 6.1 預計新增與修改檔案
- **新增引擎資料與測試檔**：
  - `src/engine/pazziCards.ts`（24 張《帕齊陰謀》發展卡 `#145–#168`）
  - `src/engine/ksCards.ts`（24 張 Kickstarter 促銷發展卡 `KS1–KS24`）
  - `src/engine/leadersPazzi.ts`（4 張帕齊新領袖卡）
  - `src/engine/pazzi.test.ts`（帕齊、KS、跨玩家互動佇列與 HoR 疊加整合測試）
- **修改核心引擎**：`types.ts`、`familyTiles.ts`（新增德拉·斯卡拉、維斯孔蒂與 5 枚維斯孔蒂代幣）、`modifiers.ts`（查理八世、馬基維利、薩爾維亞蒂、`#151/#152`、`KS2`、`KS18`）、`validators.ts`、`reducers.ts`、`simulator.ts`、`lorenzoGame.ts`（`activePlayers` 跨玩家回應階段與 `resolveOpponentResponse` Move）。
- **新增與修改前端元件**：
  - 新增 `src/client/components/OpponentResponseModal.tsx`、`src/client/components/DeckPreviewModal.tsx`
  - 修改 `GameIcons.tsx`、`CardVisual.tsx`、`FamilyTileBadge.tsx`、`FamilyAuctionOverlay.tsx`、`DraftPanel.tsx`、`HarvestProductionPanel.tsx`、`Modals.tsx`、`WaitingLobbyOverlay.tsx`、`TopBar.tsx`、`OpponentPanel.tsx`、`GameOverCeremony.tsx`、`RulebookDrawer.tsx` 與 `src/ai/` 全模組。

### 6.2 分階段實作路線圖（Phase P1–P5）

| 階段 | 交付內容 | 驗證目標 |
| :--- | :--- | :--- |
| **Phase P1：牌庫混洗、跨玩家互動佇列與型別擴充** | 擴充 `types.ts`、`RoomSettings`、12 小疊抽 8 張混洗演算法（嚴格隔離第 5 塔）；實作 `opponentResponseQueue` ＋ `boardgame.io` `activePlayers` 單人順位授權與 `resolveOpponentResponse` | 既有 69+ 項測試全綠 ＋ 跨玩家依順位回應與資源不足自動降級單元測試通過 |
| **Phase P2：2 片新家族板塊（含維斯孔蒂代幣）與 4 位新領袖** | 擴充 `familyTiles.ts`（德拉·斯卡拉、維斯孔蒂＋5 枚代幣累進觸發）與 `leadersPazzi.ts`（拉斐爾、查理八世、馬基維利、薩爾維亞蒂）；處理與 HoR 家族拍賣及斯福爾扎／蒙特費爾特羅互動邊界 | 2 家族＋4 領袖邊界單元測試全綠 |
| **Phase P3：24 張《帕齊陰謀》發展卡與 24 張 KS 促銷卡** | 建置 `pazziCards.ts`（`#145–#168`）與 `ksCards.ts`（`KS1–KS24`，含 `KS9`/`KS22` 校準與 `KS11` 每回合冷卻）；實作借用對手生產／收成、棄卡付費、複製效果防遞迴與雙倍高塔獎勵 | 48 張新卡全覆蓋單元測試通過 |
| **Phase P4：2D 實體桌遊 UI、對手互動彈窗與大廳設定** | 實作 `OpponentResponseModal`、`DeckPreviewModal`、2 面新家族紋章與 5 枚維斯孔蒂代幣圖示、大廳模組開關與自訂／預覽牌組、卡面 `P`/`KS` 角標與 `RulebookDrawer` v1.5 圖鑑更新 | `tsc --noEmit && vite build` 零錯誤；多人雙開實測跨玩家互動流暢無遮擋 |
| **Phase P5：AI Bot 全覆蓋、結算儀式與 200 場壓力測試** | 擴充 `src/ai/` 與 `BotManager` 即時處理對手回應佇列；更新終局結算儀式與觀戰模式；跑滿 4 人（帕齊＋KS）與 5 人（HoR＋帕齊＋KS 全開）各 100 場 AI 壓力測試 | 200 場壓力測試 0 例外、0 卡死，全量測試通過 |

---

## 7. 驗收檢查清單（Acceptance Criteria）

- [ ] **向下相容與獨立開關**：關閉帕齊與 KS 開關時，既有基礎／進階／HoR 測試 100% 通過；帕齊、KS、HoR 三大開關任意 8 種組合皆可正常開局與完賽。
- [ ] **牌庫混洗與第 5 塔隔離**：每色每時期嚴格為 8 張；同時啟用 HoR 時，帕齊與 KS 卡絕不出現在第 5 座特殊高塔；`#168` 免費行動不可選第 5 高塔。
- [ ] **跨玩家互動零卡死**：`#155/#156` 對手無對應卡自動跳過、棄卡不撤銷已打領袖；`#158/#160` 資源不足強制付 3 VP；`#163/#165/#167` 資源不足自動降級；觸發跨玩家互動後鎖定 Undo。
- [ ] **特殊機制與勘誤校準**：`#153/#154` 借用對手建築／領地消耗己方資源且不觸發對手個人板塊；`KS2` 高塔 3F/4F 獎勵加倍；`KS9` 免費拿角色卡免塔稅；`KS11` 同回合不可重複複製同張角色卡；`KS22` 依 `⌊VP / 4⌋` 得分；`KS14`/`KS16` 絕罰互動正確。
- [ ] **4 領袖與 2 家族無漏**：查理八世僕人 `+2`、馬基維利防遞迴每來源 `+1 VP`、薩爾維亞蒂＋德拉·斯卡拉議會特權疊加正確；維斯孔蒂 5 枚代幣累進觸發且第 6 張起全觸發。
- [ ] **AI 壓力測試**：4 人（帕齊＋KS）與 5 人（HoR＋帕齊＋KS 全開）各 100 場完整 6 輪對局，零例外、零卡死。
- [ ] **型別檢查與建置通過**：`src/engine/types.ts` 已完整涵蓋 `CardVisual.tsx` 等前端元件所引用的全部新效果與費用欄位，執行 `npm run typecheck`（`tsc --noEmit`）與 `npm run build` 均零錯誤通過。
