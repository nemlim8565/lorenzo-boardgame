# 《輝煌的羅倫佐：文藝復興家族》擴充開發規格書（Houses of Renaissance Spec v1.2）

| 文件資訊 | 內容 |
| :--- | :--- |
| **目標擴充** | 《文藝復興家族》（*Lorenzo il Magnifico: Houses of Renaissance*，原版規則書第 15–20 頁） |
| **規則依據** | [rules/lorenzo_complete_rules.md](./rules/lorenzo_complete_rules.md) 第三部（第 11–16 節）、[rules/houses_of_renaissance_values.md](./rules/houses_of_renaissance_values.md)（完整校準數值表）與 [Lorenzo il Magnifico-Rulebook.pdf](./Lorenzo%20il%20Magnifico-Rulebook.pdf) 第 15–20 頁 |
| **技術與美術基準** | [engine_and_architecture_spec.md](./engine_and_architecture_spec.md)、[visual_board_spec.md](./visual_board_spec.md)（v1.5）、[advanced_rules_and_lobby_spec.md](./advanced_rules_and_lobby_spec.md)、[multiplayer_resilience_and_premove_spec.md](./multiplayer_resilience_and_premove_spec.md)、[ai_bot_spec.md](./ai_bot_spec.md)、[game_over_ceremony_spec.md](./game_over_ceremony_spec.md)、[spectator_mode_spec.md](./spectator_mode_spec.md) |
| **核心目標** | 完整導入 **5 人對局（粉紅玩家）**、**10 大家族板塊與開局拍賣**、**第 5 座特殊高塔與 48 張特殊發展卡（#97–#144）**、**30 個特殊標記**、**適應板塊**、**20 位新歷史領袖（含行動格能力）** 與 **3 片新絕罰板塊**，並 100% 向下相容既有基礎版／進階版 |

---

## 0. 現況盤點與設計約束

### 0.1 既有系統資產（可直接複用）
- **引擎核心（`src/engine/`）**：資料驅動 96 張發展卡、21 片絕罰板塊、20 張基礎領袖卡、5 組個人獎勵板塊、`ModifierPipeline`、LIFO `pendingActions` 連鎖堆疊、生產暫存區、`simulateAction` 沙盒預演、三色高亮掃描與整步 `turnUndoSnapshot` 回溯。
- **2D 實體桌遊視覺（`src/client/`）**：32-bit 文藝復興像素風 ＋ 暖胡桃木 ＋ 奶油羊皮紙 ＋ 原創無框大圖示（`GameIcons.tsx`）、固定設計基準等比例縮放舞台（`useStageScale.ts` ＋ Deadband 防抖動鎖定 ＋ 頂底欄寬度切齊 ＋ 三段高度密度 `useTrayDensity()`）、`@dnd-kit/core` 自由拖曳、`framer-motion` 結算儀式、左側可收合對手面板（`OpponentPanel.tsx`）、內建圖示說明書（`RulebookDrawer.tsx`）與觀戰模式。
- **電腦對手與伺服器（`src/ai/`、`src/server/`）**：Server 託管 `BotManager`（含 Watchdog 防卡死）、eVP 統一估值與 `RoomGarbageCollector`。

### 0.2 不可妥協的架構與美術防線
1. **嚴格向下相容**：房間未啟用擴充（`useHousesOfRenaissance: false`）時，2～4 人基礎／進階局邏輯、UI 布局與既有 57+ 項 Vitest 測試 **100% 零變更、零回歸**。
2. **資料驅動零單卡硬編碼**：新增的 48 張特殊發展卡、20 張新領袖卡、10 片家族板塊、30 個特殊標記、5 片拍賣板塊與 3 片新絕罰板塊，全數以 TypeScript Discriminated Unions 定義於獨立資料檔，禁止於 `reducers.ts` / `validators.ts` 撰寫單卡 ID `if/else`。
3. **防作弊資訊隔離（`playerView`）**：除領袖手牌與輪抽卡包外，**他家持有的特殊標記正面內容**與**特殊標記牌庫順序**一律於伺服器端遮罩，僅暴露持有數量與棄堆內容。
4. **美術與用語一致**：所有新增圖示對照原版規則書第 15–20 頁配色與幾何特徵**原創重繪**（零版權風險、零系統 Emoji、零網頁膠囊外框），介面與說明書一律採用繁體中文說明書用語（勝利點數、軍事點數、信仰點數、遊戲結束時、教廷開示、絕罰）。

---

## 1. 房間設定與開局流程變更

### 1.1 大廳與開房設定擴充（`RoomSettings`）
```typescript
export type LeaderDeckMode = 'base' | 'hor' | 'mixed';

export interface RoomSettings {
  // 既有欄位維持不變...
  useHousesOfRenaissance: boolean; // 開啟《文藝復興家族》擴充（預設 false）
  leaderDeckMode?: LeaderDeckMode; // 僅啟用擴充時生效：基礎 20 / 擴充 20 / 混合 40（預設 'mixed'）
}
```
- **人數支援擴展為 2～5 人**：
  - 未開啟擴充時：人數上限維持 **2～4 人**（紅、藍、綠、黃）。
  - 開啟《文藝復興家族》擴充時：人數支援 **2～5 人**，第 5 席採用 **粉紅色（`pink`）**，並強制啟用進階規則（個人獎勵板塊挑選 ＋ 領袖卡私密輪抽）。
  - 5 人局開放所有行動格（等同 4 人局全開，不放任何遮蓋板塊），並啟用「5 人適應板塊」。

### 1.2 擴充開局設置 7 項變更（對應規則書第 16 頁）
當 `settings.useHousesOfRenaissance === true` 時，開局初始化套用以下變更：

| 步驟 | 變更內容 | 引擎實作要點 |
| :--- | :--- | :--- |
| **1. 特殊高塔與新議會** | 主圖板右側新增 **第 5 座特殊高塔**；議會特權升級為 **6 選 1** | `specialTower` 4 層（1/3/5/7 點；3F `+1 標記`、4F `+2 標記`）；`CouncilPrivilegeOptionId` 新增 `'special_token'` |
| **2. 特殊發展卡牌庫** | 48 張特殊發展卡（`#97–#144`）依時期分類，每時期隨機抽 **8 張** | 組成 `specialDeck: Record<Period, string[]>`（合計 24 張，不限顏色混疊）；從剩餘未選中的 24 張隨機抽 1 張決定適應板塊起始高塔，其餘移除 |
| **3. 混入新絕罰板塊** | 3 片新絕罰板塊混入基礎 21 片（各時期 8 選 1） | 時期 I/II/III 各自從 8 片中抽 1 片公開 |
| **4. 特殊標記供應堆** | 30 個特殊標記洗勻正面朝下置於供應區 | `specialTokenDeck: string[]` ＋ `specialTokenDiscard: string[]`（抽空自動洗回） |
| **5. 適應板塊** | 2–4 人局取「2/3/4 人板塊」，5 人局取「5 人板塊」 | 覆蓋於步驟 2 抽出之剩餘特殊卡對應顏色的基礎高塔行動格上；每輪末向右移 1 座基礎塔（綠→藍→黃→紫→綠），**永不移至第 5 塔** |
| **6. 移除基礎起始建材** | 玩家開局不再領取基礎版之 2 木、2 石、3 僕 | 起始木頭、石頭、僕人與額外金錢改由**家族板塊拍賣列**決定 |
| **7. 調整順位起始金錢** | 第 1～5 順位依序獲得 **0 / 1 / 2 / 3 / 4 金錢** | 取代基礎版 5 / 6 / 7 / 8 金 |

### 1.3 開局儀式與 `SETUP_DRAFT` 四階段流程
開啟擴充後，開局流程依序為：
1. **開局隨機儀式（`OpeningCeremonyOverlay`）**：隨機排定 2～5 人行動順位（配發 `0/1/2/3/4` 金）→ 抽出 3 時期絕罰板塊 → 揭示「適應板塊」起始覆蓋高塔。
2. **`BONUS_TILE`（個人獎勵板塊挑選）**：公開 5 片進階個人獎勵板塊（含擴充新增之第 5 片粉紅玩家板塊），依**反向行動順位**輪流挑選 1 片。
3. **`FAMILY_AUCTION`（家族板塊開局拍賣，新增）**：
   - 依玩家人數隨機抽出 `N` 片家族板塊與 `N` 片拍賣板塊（1 對 1 隨機配對）。
   - 若場上抽中 **斯福爾扎（Sforza）**，拍賣開始前先從領袖牌庫頂端翻開 **2 張領袖卡**正面朝上置於其旁（公開可見，影響競標價值）。
   - 依行動順位進行連鎖出價拍賣，直到每位玩家各佔 1 片拍賣板塊，結算家族板塊、起始資源與開局專屬配件（科隆納棕棋、德拉羅維雷 3 片特殊信仰板塊、斯福爾扎 2 張領袖卡並立即免費打出其中 1 張）。
4. **`LEADERS`（領袖卡私密輪抽）**：依 `leaderDeckMode`（基礎 20 / 擴充 20 / 混合 40）洗牌發每人 4 張進行 3 輪私密輪抽（剩餘領袖牌保留於 `remainingLeaderDeck`，供特殊發展卡與奧爾西尼家族抽取）。

---

## 2. 核心資料模型擴充（`src/engine/types.ts`）

### 2.1 基礎型別擴充
```typescript
export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow' | 'pink'; // 新增粉紅色第 5 玩家
export type DieColor = ColoredDie | 'neutral' | 'brown'; // 新增科隆納棕色固定 3 點成員

export type CouncilPrivilegeOptionId =
  | 'wood_stone'
  | 'servants'
  | 'coins'
  | 'military'
  | 'faith'
  | 'special_token'; // 僅擴充啟用時開放：抽取 1 個特殊標記

export type TowerKey = CardColor | 'special'; // 4 座基礎塔 + 第 5 座特殊高塔

export type ActionTarget =
  | { type: 'tower'; color: TowerKey; floor: FloorNumber }
  | { type: 'harvest'; isMulti: boolean }
  | { type: 'production'; isMulti: boolean }
  | { type: 'market'; slotIndex: 0 | 1 | 2 | 3 }
  | { type: 'council' }
  | { type: 'leader_space'; leaderId: string }; // 新增：領袖專屬行動格
```

### 2.2 家族拍賣、特殊標記與適應板塊型別
```typescript
export type FamilyTileId =
  | 'da_montefeltro'
  | 'aragonesi'
  | 'malatesta'
  | 'este'
  | 'medici'
  | 'sforza'
  | 'gonzaga'
  | 'orsini'
  | 'colonna'
  | 'della_rovere';

export interface AuctionRow {
  rowIndex: 0 | 1 | 2 | 3 | 4 | 5; // 0 = 最底格（資源最多），5 = 最頂格（鎖定格）
  resources: ResourceBundle;       // 含 wood / stone / servant / coin / military / faith 等
  councilPrivileges?: number;      // 若該列含議會特權
  specialTokens?: number;          // 若該列含特殊標記
}

export interface AuctionSlotState {
  auctionTileId: string;
  familyTileId: FamilyTileId;
  sforzaPreviewLeaderIds?: [string, string]; // 僅斯福爾扎：拍賣前翻開的 2 張領袖卡
  bidderPlayerId: string | null;
  bidRowIndex: number | null;                // 0..5，5 即鎖定
}

export interface FamilyAuctionState {
  slots: AuctionSlotState[];
  queueOrder: string[];          // 尚未首次出價的玩家順位佇列
  activeBidderId: string;        // 目前必須出價（或被擠出須重新落位）的玩家
  isDisplacedBid: boolean;       // true 代表因他家加價而被迫立即重標
  lastDisplacedFromSlot?: number;
}

export interface AdaptationTileState {
  mode: '2_4_players' | '5_players';
  currentTower: CardColor;                   // 當前覆蓋的基礎高塔（永不為 'special'）
  floorValues: [number, number, number, number]; // [1F, 2F, 3F, 4F] 覆蓋後最低點數
}

export type SpecialTokenEffect =
  | { kind: 'gain_resources'; resources: ResourceBundle }
  | { kind: 'choice_resources'; options: ResourceBundle[] } // 二選一（對應 PDF 第 17 頁斜線 '/'）
  | { kind: 'council_privilege'; count: number }
  | { kind: 'temp_die_bonus'; delta: number };              // 若含骰點/行動加成標記

export interface SpecialTokenDefinition {
  id: string;
  effect: SpecialTokenEffect;
  description: string;
}

export interface SpecialFaithTileState {
  step: 5 | 10 | 15;
  claimedByPlayerId: string | null;
  reward: {
    resources?: ResourceBundle;
    councilPrivileges?: number;
    specialTokens?: number;
  };
}
```

### 2.3 `GameState` 與 `PlayerState` 擴充欄位
```typescript
// PlayerState 新增（皆為 optional 以確保向下相容）
export interface PlayerStateExtension {
  familyTileId?: FamilyTileId;
  specialTokens?: string[];                 // 持有中之特殊標記 ID（playerView 對他家遮罩為 '__hidden__'）
  slottedSpecialTokens?: Record<string, string>; // 放置於特殊發展卡上的標記 { cardId -> tokenId }（公開可見、不可棄置）
  montefeltroBank?: { wood: number; stone: number }; // 蒙特費爾特羅家族板塊累積木石
  orsiniSetsClaimed?: number;               // 奧爾西尼已領取之四色成套組數（0..4）
}

// GameState 新增（僅擴充啟用時存在）
export interface GameStateExtension {
  specialTower?: TowerFloor[];              // 第 5 座特殊高塔（4 層）
  specialDeck?: Record<Period, string[]>;   // 特殊發展卡牌庫（每時期 8 張）
  discardedBaseCards?: string[];            // 基礎 4 塔棄牌堆（供特殊卡 #免費拿取棄牌 使用）
  adaptationTile?: AdaptationTileState;     // 適應板塊
  specialTokenDeck?: string[];              // 正面朝下供應堆（playerView 隱藏順序）
  specialTokenDiscard?: string[];           // 正面朝上棄堆
  remainingLeaderDeck?: string[];           // 輪抽後剩餘領袖牌庫（供抽領袖卡效果使用）
  specialFaithTiles?: SpecialFaithTileState[]; // 德拉羅維雷 3 片特殊信仰板塊（信仰軌 5 / 10 / 15）
  leaderActionSpaces?: Record<string, PlacedWorker | null>; // 領袖專屬行動格佔用狀態（含 extraWorkers 支援阿里奧斯托）
  leaderActionSpacesExtra?: Record<string, PlacedWorker[]>;
}
```

### 2.4 新增 `PendingActionType`
```typescript
export type HorPendingActionType =
  | 'FREE_PLAY_LEADER'           // 斯福爾扎 / 奧爾西尼第 2 組 / 瓦迪斯瓦夫七世 / 特殊卡 3 標記免費打領袖
  | 'REDEEM_SPECIAL_TOKEN_CHOICE'// 兌換二選一特殊標記（或馬爾西利奧·費奇諾抽 2 留 1）
  | 'MONTEFELTRO_PRIVILEGE_CHOICE'// 蒙特費爾特羅：領取板塊累積木石 vs 正常議會特權
  | 'GONZAGA_ROUND_END_TAKE'     // 貢扎加：輪末花 7 僕免費拿取基礎 4 塔任 1 張剩餘發展卡
  | 'PAY_SPECIAL_TOKENS_SELECT'  // 支付特殊標記作為費用時，由玩家自選要支付哪幾枚標記
  | 'SLOT_SPECIAL_TOKEN'         // 拿取綠框／市集標記卡時，選擇 1 枚手中標記正面置於該卡
  | 'TAKE_DISCARDED_BASE_CARD'   // 免費從基礎 4 塔棄牌堆選取 1 張發展卡
  | 'ACTIVATE_EXTRA_CARD_FREE'   // 額外啟動另 1 張建築／領地卡（無視啟動點數）
  | 'TORQUEMADA_DISCARD_CHAR'    // 托爾克馬達：選擇棄置 1 張己方角色卡得 3 信仰
  | 'BRAMANTE_MODE_CHOICE'       // 布拉曼特：選擇以該成員點數執行收成或生產
  | 'BEATRICE_EXCHANGE_CHOICE';  // 貝阿特麗切：棄 1 特殊標記，選 5 金錢或 5 勝利點數
```

---

## 3. 五大新系統詳細規則與引擎規格

### 3.1 家族板塊開局拍賣（`FAMILY_AUCTION`）
- **資料模組**：`src/engine/auctionTiles.ts`（5 片拍賣板塊，每片 6 列起始資源，依原版實體板塊逐列建置）。
- **出價規則（Move：`placeAuctionBid(slotIndex, rowIndex)`）**：
  1. 檢核 `activeBidderId === playerId`，且 `rowIndex ∈ [0..5]`。
  2. 若目標 `slot.bidderPlayerId === null`：可放入任意列 `0..5`。
  3. 若目標 `slot.bidderPlayerId !== null`：必須滿足 `rowIndex > slot.bidRowIndex`（若已有人在頂格 `5` 則不可再標）。原出價者立刻成為下一位 `activeBidderId`（`isDisplacedBid = true`），可選擇同一板塊更高列或改投其他板塊。
  4. 若目標為空板塊且本動未擠出他人，則從 `queueOrder` 取出下一位尚未出價的玩家；當 `queueOrder` 清空且無人處於 `isDisplacedBid` 狀態，拍賣結束並自動發放各家家族板塊與起始資源。
- **反悔與防呆**：拍賣介面高亮所有合法可出價列（空板塊全亮綠、有人板塊僅亮更高列、鎖定板塊亮金鎖）；若出價將把某對手擠出，Hover 預覽顯示「將取代 [玩家名] 並使其重新出價」。

### 3.2 特殊標記系統（Special Tokens）
- **資料模組**：`src/engine/specialTokens.ts`（完整 30 枚特殊標記定義，對齊原版配件分佈：含資源組合、二選一斜線標記、信仰／金錢／木石／僕人／軍事／勝利點數等）。
- **抽牌與循環**：抽取 `N` 個標記時，先套用第 1 時期新絕罰（`ex_hor_1`：每次獲得特殊標記少 1 個）；從 `specialTokenDeck` 頂端抽取加入 `player.specialTokens`。牌庫不足時將 `specialTokenDiscard` 洗勻補回。
- **回合內自由兌換（Move：`redeemSpecialToken(tokenIndex, choiceIndex?)`）**：
  - 於 `ACTION` 階段輪到自己回合（放棋前後皆可，無需消耗主行動）隨時棄置任意數量手中標記並立即領取其獎勵（已置於特殊發展卡上的 `slottedSpecialTokens` 不可棄置）。
  - 若為二選一標記（如 `1 金 / 1 僕`），由前端直接選擇方案送出，無須額外彈窗。
- **支付與條件檢核**：
  - 任何發展卡費用或轉換成本標示需要 `K` 個特殊標記時，不限標記正面內容皆可支付；若玩家持有標記數 `> K` 且正面內容不完全相同，於沙盒預演／彈窗允許勾選欲支付的具體標記（預設自動挑選價值最低者，避免誤付高分標記）。
  - 領袖卡打出條件若含特殊標記（如皮耶羅需 4 個、納爾尼的露西亞最多 2 個），僅檢核 `player.specialTokens.length`（不含已放於卡片上的標記）。
- **第 6 輪終局前強制提醒**：第 6 輪最後一次行動結束按下「結束回合」前，若玩家手中仍有未兌換的特殊標記，跳出友善確認提示（「你尚有 N 枚未兌換的特殊標記，遊戲結束時標記本身不計分，是否現在兌換？」），避免新手忘記兌換白白損失分數。

### 3.3 第 5 座特殊高塔、適應板塊與 48 張特殊發展卡（`#97–#144`）
- **第 5 座特殊高塔（`specialTower`）**：
  - 遵循所有基礎高塔規則：1/2/3/4 樓最低點數 `1 / 3 / 5 / 7`、同塔同色限制（不含無色中立與科隆納棕色成員）、塔內有人須付 **3 金錢塔稅**（除特殊卡「第 5 塔免塔稅」或布魯內萊斯基外）。
  - **樓層立即獎勵**：3 樓 `+1 特殊標記`、4 樓 `+2 特殊標記`（與基礎塔相同：不可用於支付 3 金塔稅，可用於支付該卡費用）。
  - **牌庫與清理**：每輪由 `specialDeck[period]` 抽 4 張由下而上補滿，輪末將剩餘卡片移除（**不進入** `discardedBaseCards`，確保「免費拿取棄牌」效果不可拿取特殊發展卡）。
  - **卡槽歸屬**：拿取後依卡片本身的 `color`（綠／藍／黃／紫）放回個人圖板對應色區，遵循每色 6 張上限（梅迪奇角色卡為 8 張）與軍事門檻規則。
- **適應板塊（`adaptationTile`）**：
  - 僅覆蓋於某座基礎高塔（綠／藍／黃／紫）的 4 個樓層行動格，直接替換該塔 `requiredValue`：
    - **2–4 人局（難度提升）**：覆蓋後樓層門檻高於基礎版（依原版規則書第 15/18 頁：`[2, 5, 8, 11]`，實作建檔前由實物表再次核對）。
    - **5 人局（門檻放寬）**：覆蓋後樓層門檻低於基礎版（依原版規則書第 15/16/18 頁：`[1, 2, 4, 6]`，實作建檔前由實物表再次核對）。
  - **輪末右移**：於 `ROUND_END` 依固定順序 `territory → character → building → venture → territory` 右移 1 座，並記錄於 `actionLog`。
  - **特別說明**：透過卡片「免費高塔行動」前往被適應板塊覆蓋的高塔時，同樣須滿足覆蓋後的樓層點數門檻。
- **48 張特殊發展卡新增效果 Schema（對應規則書第 18 頁 13 種圖示）**：

| # | 效果類別（`CardEffect.kind`） | 規則行為與實作重點 |
| :---: | :--- | :--- |
| 1 | `slot_special_token_on_activate` | 拿取或主動置放 1 枚特殊標記正面於此卡（綠框）；每次啟動此卡時額外獲得該標記正面獎勵 |
| 2 | `gain_per_card_capped_by_value` | 依持有指定色卡片張數獲得資源／點數，上限為 `Math.min(cardCount, actionValue)` |
| 3 | `draw_leader_card` | 從 `remainingLeaderDeck` 頂端抽 1 張領袖卡加入手牌（牌庫空則無效） |
| 4 | `perm_no_special_tower_tax` | 進入已有人的第 5 座特殊高塔時免付 3 金錢塔稅 |
| 5 | `ventureCostMode: 'both'` | 紫卡同時須滿足並消耗軍事點數 **且** 支付資源費用（與基礎版 `'either'` 二選一區隔） |
| 6 | `perm_on_play_leader_gain_token` | 每當打出 1 張領袖卡時，自動抽取 1 個特殊標記 |
| 7 | `convert_up_to_activation_value` | 生產／啟動時可將左側費用換成右側獎勵，次數可選 `0 .. actionValue`（仍遵守生產暫存區原則） |
| 8 | `gain_token_or_pay_tokens_play_leader` | 二選一：獲得 1 個特殊標記 **或** 支付 3 個特殊標記無視所有條件打出 1 張手中領袖卡 |
| 9 | `jump_to_military_first` | 將自身軍事點數提升至 `Math.max(自身, 全場最高軍事點數)`（若已並列第一則不變） |
| 10 | `perm_ignore_one_leader_requirement` | 打出領袖卡時，允許由玩家（或引擎自動判定）任選忽略 `combined` 中的其中 1 項子條件 |
| 11 | `slot_special_token_on_market` | 將 1 枚特殊標記正面置於此卡；每次派家族成員進入市集任一格時，額外獲得該標記獎勵 |
| 12 | `activate_another_card_ignore_value` | 啟動此卡時推入 `ACTIVATE_EXTRA_CARD_FREE`，任選另 1 張己方建築或領地卡啟動（無視啟動點數，不可選本卡避免無窮迴圈） |
| 13 | `take_discarded_base_card_free` | 推入 `TAKE_DISCARDED_BASE_CARD`，從 `discardedBaseCards` 免費拿取 1 張基礎發展卡（不可拿特殊發展卡；領地卡仍須滿足軍事門檻與 6 張上限，並正常結算其立即效果） |

### 3.4 20 張新歷史領袖卡（`src/engine/leadersHor.ts`，對應規則書第 19 頁）

#### 條件系統擴充（支援 MAX 上限條件）
```typescript
export type LeaderRequirement =
  // 既有條件維持不變...
  | { kind: 'max_resource'; resource: ResourceType | 'special_token'; max: number } // 例：0 信仰、最多 1 僕、最多 2 特殊標記
  | { kind: 'max_combined_resources'; resources: ResourceType[]; max: number }       // 例：木頭 + 石頭合計最多 1
  | { kind: 'total_cards'; count: number; maxOfColor?: { color: CardColor; max: number }; maxDistinctColors?: number }
    // 例：6 張發展卡且最多 1 領地；9 張發展卡且最多 3 種顏色
  | { kind: 'max_card_count'; color: CardColor; max: number }                        // 例：最多 1 張建築／投資卡
  | { kind: 'special_token_count'; count: number };                                  // 例：持有 4 個特殊標記
```

#### 能力類型擴充（新增 `action_space` 與 `immediate`）
- **行動格能力（`timing: 'action_space'`）**：領袖打出後，於 `leaderActionSpaces[leaderId]` 啟用 1 個專屬行動格，**僅該領袖持有者可派家族成員進入**（遵循基礎點數門檻與僕人加點，不限制有色／中立／棕色；若同時擁有阿里奧斯托仍可重複進入，每輪末隨棋子回收清空）。
- **全部 20 位新領袖資料對照與邊界規則**：

| 領袖名稱 | 時機 | 打出條件（支援「忽略 1 項條件」拆解） | 能力效果與關鍵邊界規則 |
| :--- | :---: | :--- | :--- |
| **阿方索五世·德·亞拉岡** | 永久 | `6 軍` ＋ `0 信` | 每當拿取領地卡時，獲得 `1 信` |
| **阿方索一世·德·埃斯特** | 永久 | `10 金` ＋ `≤1 僕` | 每當拿取角色卡時，獲得 `2 僕` |
| **埃爾科萊一世·德·埃斯特** | 永久 | `4 信` ＋ `≤1 金` ＋ `≤1 軍` | 每當拿取建築卡時，獲得 `2 軍` |
| **斐迪南·德·亞拉岡** | 永久 | `8 金` ＋ `8 僕` ＋ `木+石 ≤ 1` | 每當拿取投資卡時，獲得 `1 木 1 石` |
| **馬丁·路德** | 永久 | `四色各 1 張` ＋ `7 軍` | **免疫教會絕罰**：教廷開示時即使信仰不足亦不受絕罰（且不觸發德拉羅維雷 `-5 分`）；若信仰達標仍可自由選擇支持教會領分 |
| **托馬斯·德·托爾克馬達** | 每輪一次 | `3 建築` ＋ `5 木` | 棄掉 1 張己方角色卡，獲得 `3 信`（已打出領袖不受影響，已領獎勵不扣回） |
| **彼得羅·本博** | 行動格 (`3+`) | `3 角色` ＋ `3 信` | 專屬格（點數 ≥3）：獲得 `3 金 3 僕` |
| **帕拉塞爾蘇斯** | 永久 | `3 領地` ＋ `3 石` | **僕人代付費用**：支付任何費用（卡費、塔稅、建築轉換、領袖啟動費用等）時，可用 `僕人` 1:1 代替 `木頭 / 石頭 / 金錢`（於預演面板提供僕人替代分配滑桿） |
| **萊昂·巴蒂斯塔·阿爾伯蒂** | 每輪一次 | `3 投資` ＋ `10 僕` | 執行點數 `3` 的生產行動（可花僕人加點，不受角色卡加值），但本次**僅能啟動 1 張建築卡**（外加個人獎勵板塊） |
| **納爾尼的露西亞** | 每輪一次 | `總 6 卡（≤1 領地）` ＋ `≤2 特殊標記` | 獲得 `1 信 2 勝` |
| **帕拉·斯特羅齊** | 每輪一次 | `4 領地` ＋ `5 信` | 執行點數 `3` 的收成行動（可花僕人加點，不受角色卡加值），但本次**僅能啟動 1 張領地卡**（外加個人獎勵板塊） |
| **瓦迪斯瓦夫七世·雅蓋沃** | 立即 | `10 勝` ＋ `≤1 建築` | 打出當下立即推入 `FREE_PLAY_LEADER`，無視所有條件打出手中另 1 張領袖卡 |
| **馬克西米連一世·哈布斯堡** | 行動格 (`6+`) | `4 領地` ＋ `4 建築` | 專屬格（點數 ≥6）：獲得 `3 特殊標記 ＋ 5 勝` |
| **古列爾莫·德·帕齊** | 行動格 (`4+`) | `4 角色` ＋ `8 金` | 專屬格（點數 ≥4）：獲得 `3 信 2 軍` |
| **皮耶羅·德拉·弗朗切斯卡** | 行動格 (`3+`) | `4 特殊標記` ＋ `10 勝` | 專屬格（點數 ≥3）：獲得 `3 特殊標記` |
| **鹿特丹的伊拉斯謨** | 行動格 (`5+`) | `4 投資` ＋ `3 角色` | 專屬格（點數 ≥5）：獲得 `3 木 3 石 3 勝` |
| **馬爾西利奧·費奇諾** | 每輪一次 | `4 信` ＋ `5 石` ＋ `≤1 投資` | 抽 2 個特殊標記（秘密檢視），選 1 個保留並棄置另 1 個 |
| **貝阿特麗切·德·埃斯特** | 每輪一次 | `總 5 卡（≤1 角色）` ＋ `≤1 金` | 棄置 1 個特殊標記，獲得 `5 金` **或** `5 勝` |
| **教宗儒略二世** | 每輪一次 | `總 9 卡（≤3 種顏色）` | 棄掉 `1 木 1 石 1 金`，獲得 `3 信` |
| **布拉曼特** | 行動格 (`1+`) | `4 投資` ＋ `4 僕 4 木 4 金` | 專屬格（點數 ≥1）：依放置成員最終點數（可花僕人並套用角色卡收成／生產加值）選擇執行 1 次生產或收成行動 |

> **羅倫佐·德·梅迪奇（基礎領袖）與新領袖互動邊界**：若複製擁有「行動格能力」的新領袖，羅倫佐本身即成為該專屬行動格供羅倫佐持有者使用；若複製「瓦迪斯瓦夫七世」則立即觸發一次免費打領袖。

### 3.5 10 片家族板塊（`src/engine/familyTiles.ts`，對應規則書第 20 頁）

| 家族名稱 | ID | 核心引擎掛鉤與邊界細節 |
| :--- | :--- | :--- |
| **蒙特費爾特羅** (`Da Montefeltro`) | `da_montefeltro` | 支付建築卡費用消耗之木頭與石頭寫入 `montefeltroBank`（帕拉塞爾蘇斯以僕人代付的部分不計入木石）。每當獲得議會特權時（逐個結算），若 `wood + stone > 0`，於特權彈窗多出「改領取家族板塊全部木石（取代此 1 個議會特權）」按鈕 |
| **亞拉岡** (`Aragonesi`) | `aragonesi` | 任何途徑拿取領地卡後，推入 `BONUS_HARVEST`（`baseValue = Math.max(0, card.activationValue - 1)`，`allowServants: false`, `allowCardModifiers: false`）；若結果 `≤ 0` 仍會觸發個人獎勵板塊？注意：收成點數須 `≥ 1` 才會啟動點數 1 的個人獎勵與領地卡，因此若該領地卡啟動點數為 `1`（`1 - 1 = 0`）則不觸發收成 |
| **馬拉泰斯塔** (`Malatesta`) | `malatesta` | 拿取消耗軍事點數的投資卡時，仍須檢核 `militaryRequirement`，但實際扣除之 `militaryCost` 強制為 `0` |
| **埃斯特** (`Este`) | `este` | 新增回合內自由 Move：`useFamilyAbility('este_exchange')`，消耗 `1 軍` 獲得 `2 金`，輪到自己回合時可不限次數執行（放棋前後皆可） |
| **梅迪奇** (`Medici`) | `medici` | ① 每次拿取角色卡自動抽 `1 特殊標記`；② 角色卡持有上限由 `6` 放寬至 `8`；③ 終局計分表 `CHARACTER_ENDGAME_VP` 擴充索引 7 → **28 VP**、索引 8 → **36 VP** |
| **斯福爾扎** (`Sforza`) | `sforza` | 拍賣前先抽 2 張領袖置於此板塊旁公開；得標後收入手牌並立即推入 `FREE_PLAY_LEADER`（限定從這 2 張中任選 1 張無視條件打出，另 1 張保留於手牌） |
| **貢扎加** (`Gonzaga`) | `gonzaga` | 每輪最後 1 枚家族成員放置完畢、進入 `VATICAN_REPORT` / `ROUND_END` 之前，若貢扎加持有 `≥ 7 僕` 且基礎 4 座高塔尚有可拿取之發展卡，推入 `GONZAGA_ROUND_END_TAKE`（可選擇放棄，或花 7 僕任選 1 張基礎塔卡免費拿取，不含第 5 塔、免卡費、領地免軍事門檻，但仍須遵守每色上限 6 張並結算立即效果） |
| **奧爾西尼** (`Orsini`) | `orsini` | 每次拿取發展卡後重新計算 `sets = Math.min(綠, 藍, 黃, 紫)`；若 `sets > orsiniSetsClaimed`，依序遞增領獎：① 第 1 組抽 2 張剩餘領袖卡；② 第 2 組推入 `FREE_PLAY_LEADER`；③ 第 3 組 `+10 VP`；④ 第 4 組 `+15 VP` |
| **科隆納** (`Colonna`) | `colonna` | 開局 `availableWorkers` 為 `['black', 'white', 'orange', 'neutral', 'brown']`（每輪 5 枚棋子！）。`'brown'` 基礎點數固定為 `3`，不屬於己方有色亦不屬於無色中立：不觸發同塔／同區己方有色衝突，不受有色骰加減（絕罰 `ex_1_7`、伊爾莫羅、盧克雷齊亞）與中立加減（西吉斯蒙多）影響，但可花僕人與套用角色卡行動加值。**注意**：科隆納因多 1 枚棋子，輪末其餘玩家放完 4 枚後仍須繼續輪到科隆納放完第 5 枚才結束行動階段 |
| **德拉羅維雷** (`Della Rovere`) | `della_rovere` | 開局於信仰軌 `5 / 10 / 15` 格放置 3 片特殊信仰板塊；每當德拉羅維雷的信仰點數跨過或抵達尚未領取的格位（例如從 4 跳到 6 即觸發第 5 格），立刻取走並領取該板塊獎勵（每片整局僅可領一次）。每當德拉羅維雷承受教會絕罰時，立即扣除 **5 勝利點數**（最低扣至 0） |

### 3.6 3 片新增教會絕罰板塊（`src/engine/excommunications.ts`，對應規則書第 20 頁）
- **`ex_hor_1`（第 1 時期）**：`{ kind: 'special_token_gain_penalty', delta: -1 }` — 每當你從行動格、卡牌或能力獲得特殊標記時，少獲得 1 個（最低 0）。
- **`ex_hor_2`（第 2 時期）**：`{ kind: 'forbid_special_tower' }` — 禁止從第 5 座特殊高塔拿取特殊發展卡（含派棋與免費高塔行動）。
- **`ex_hor_3`（第 3 時期）**：`{ kind: 'endgame_vp_loss_per_card_over_four', penaltyPerCard: 5 }` — 遊戲結束時，每種顏色發展卡超過第 4 張的部分（第 5、6 張，梅迪奇含第 7、8 張），每張扣除 **5 勝利點數**（併入終局結算儀式「絕罰扣分」階段）。

---

## 4. 美術、圖示與 2D 實體桌遊版面規格（對齊 PDF 第 15–20 頁 & Visual Spec v1.5）

> 延續專案定案風格：**「文藝復興暖木桌布 ＋ 羊皮紙實體板框 ＋ 32-bit 精緻像素風與無框原創 SVG 圖示 ＋ 清晰銳利繁體中文」**，全面禁絕系統 Emoji 與網頁膠囊外框。

### 4.1 全新原創圖示與配件視覺清單（擴充 `GameIcons.tsx`）

| 元件／圖示 | 參考 PDF 頁碼 | 原創視覺設計規範 |
| :--- | :---: | :--- |
| **第 5 玩家粉紅色（`pink`）** | 第 15 頁 | 主色票 `#D9468F`（梅迪奇玫瑰粉，高辨識度、與紅 `#DC2626` 及紫卡明顯區隔），套用於 `FamilyPawn`（3 粉＋1 粉腰帶中立）、`WoodenTrackDisc`、絕罰圓片與玩家順位框 |
| **科隆納棕色成員（`brown`）** | 第 15、20 頁 | 獨立立體木質圓柱棋子：暖栗棕柱身 `#8B5A2B` ＋ 頂面深棕金框圓盤直接刻金字 **`3`**（不顯示骰子色點），標示為獨立點數 3 成員 |
| **特殊標記（`SpecialTokenIcon`）** | 第 15、17 頁 | **背面／通稱圖示**：深炭灰金屬圓幣（`#2C2A29`）＋ 銀灰浮雕文藝復興鑰匙孔紋章輪廓（對齊第 15/17 頁造型），數量直接壓印於右下角；**正面預覽**：深金邊黑底圓幣內繪對應資源大圖示，二選一以斜向金線 `/` 分隔 |
| **第 5 座特殊高塔** | 第 15、16、18 頁 | 象牙白大理石浮雕石柱外框（與四色塔明顯區隔），頂部刻「特殊高塔」徽飾，3F / 4F 右側落子台上方嵌 **金色閃電 ＋ 1／2 枚特殊標記圖示**；塔內有人同樣亮起紅蠟 `塔稅 3` |
| **適應板塊（`AdaptationOverlay`）** | 第 15、16、18 頁 | 半透明疊覆於對應基礎高塔右側 4 個落子槽之細長石板條：**2–4 人局**採深海藍灰石板＋頂部 `2·3·4` 黑色剪影標章，點數以警示琥珀紅字強調升高；**5 人局**採暖沙金石板＋頂部 `5` 標章，點數以翠綠字強調放寬；換輪右移時附 `framer-motion` 滑動提示 |
| **新議會板塊（6 選 1）** | 第 15、16 頁 | 議會宮殿底部羊皮紙兌換列由 5 格擴展為 **6 格**：`1木1石｜2僕｜2金｜2軍｜1信｜1特殊標記`，無須開彈窗即一眼看懂 |
| **10 大家族紋章旗幟** | 第 20 頁 | 依 PDF 第 20 頁各家族歷史紋章配色原創繪製 10 面 SVG 雙燕尾紋章盾旗（蒙特費爾特羅藍金斜紋、亞拉岡紅金直條、馬拉泰斯塔黑白格紋、埃斯特藍金鷹徽、梅迪奇金底紅球、斯福爾扎藍金花紋、貢扎加紅十字四鷹、奧爾西尼紅白斜紋玫瑰、科隆納紅底銀柱、德拉羅維雷藍底金橡樹），作為個人板旁家族徽章與拍賣主視覺 |
| **3 片特殊信仰板塊** | 第 15、20 頁 | 深紅金邊階梯小旗直接嵌掛於信仰軌 **5 / 10 / 15** 格正上方，清晰繪出對應獎勵大圖示；被德拉羅維雷領取後變為半透明已領取印記 |
| **13 種特殊卡效果圖示** | 第 18 頁 | 全數以無框原創 SVG 整合進 `CardVisual.tsx`：綠框標記凹槽、卡形＋`max ?`、抽領袖牌背 `1`、`5°` 紅叉塔稅、紫卡雙費 `+` 連接符、領袖牌→標記、雙箭頭 `?` 倍數轉換、標記 `/ 3→領袖`、軍事軌 `→1°`、領袖條件 `−1` 紅斜線、市集布篷＋標記槽、雙卡免費啟動、棄牌堆 `0` 費＋禁 `5°` |
| **新領袖上限條件與行動格** | 第 15、19 頁 | 上限條件以**紅框 `≤ N`（或 `MAX N`）** 徽章標示（如 `0 信` 顯示紅叉聖杯 `0`）；擁有行動格能力的 6 位領袖卡面右側直接內嵌**圓形點數落子槽**，支援直接拖曳棋子落子 |
| **3 片新絕罰圓弧板塊** | 第 15、20 頁 | 沿用大教堂圓弧拱頂羊皮紙底＋紅十字：① 時期 I：特殊標記 `-1`；② 時期 II：`5°` 高塔紅叉；③ 時期 III：四色卡扇 `5·6` 紅叉 `-5` 勝利盾 |

### 4.2 主圖板 5 座高塔等比例縮放舞台與小螢幕適配（對齊 Visual Spec v1.5）
既有主圖板為 `4 座高塔` 並排；開啟擴充後變為 **`5 座高塔（領地、角色、建築、投資、特殊）`** 並排，全面沿用 v1.5 的**固定基準等比例縮放舞台（`useStageScale.ts`）**，取消任何 `2xl:` 斷點覆寫，確保 13.6"–14" 筆電（100%–150% 縮放）與 24" 桌機皆一頁呈現、無水平捲軸、無底緣裁切：

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [極簡頂部卷軸] 時期/輪次 · 教廷提醒 · 擴充標記          [對手資訊] [說明書] [紀錄] [房號] [離開] │
├──────────────────┬─────────────────────────────────────────────────────────┬───────────┤
│ [左上儀表欄 216px] │                  2D 實體主遊戲圖板（5 座高塔並排）        │ [右側軍事軌]│
│ 本輪三骰          │ ┌────────┬────────┬────────┬────────┬────────┐          │ 深綠銀框  │
│ 行動順位(5人)     │ │領地高塔 │角色高塔 │建築高塔 │投資高塔 │特殊高塔 │          │ self-     │
│ 勝利點數(5人)     │ │(適應條) │        │        │        │(5°標記)│          │ stretch   │
│                  │ │ 4F..1F │ 4F..1F │ 4F..1F │ 4F..1F │ 4F..1F │          │ (支援5人  │
│                  │ └────────┴────────┴────────┴────────┴────────┘          │ 同格堆疊) │
│                  │ ┌────────────────────────────────────────────┐          │           │
│                  │ │ 信仰軌與教廷開示（含 5/10/15 特殊信仰板塊）   │          │           │
│                  │ └────────────────────────────────────────────┘          │           │
│                  │ ┌──────────┬──────────┬──────────┬───────────┐          │           │
│                  │ │收成      │生產      │議會(6選1)│市集       │          │           │
│                  │ └──────────┴──────────┴──────────┴───────────┘          │           │
├──────────────────┴─────────────────────────────────────────────────────────┴───────────┤
│              [純圖示拉耳：四色持卡數 ⌃] [🛡️ 家族紋章] [👑 領袖] [結束回合]                   │
│ [底部雕刻橡木托盤] [木/石/僕/金/標記凹槽] | [勝/軍/信大圖示] | [4~5 枚立體家族棋子（含棕棋）]  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

- **動態 `STAGE_W` 等比例縮放與防抖動鎖定（`useStageScale.ts`）**：
  - 基礎 4 塔維持 `STAGE_W = 1636px`；開啟擴充（5 塔並排）時動態切換為 **`STAGE_W_HOR`（約 `1880–1940px`，依單塔固定寬度精算）**，完整保留 `LeftHudColumn` **`216px`**（不截斷 8 字元 AI 名稱）與既有卡面插畫比例，再由 `transform: scale()` 等比縮放進 `100dvh` 並套用 Deadband 防抖動鎖定（忽略 `16px` 內微小高度變化與 `< 1.5%` 比例浮動）。
  - `TopBar` 與 `PersonalBoard` 同步接收 `stageWidthPx = Math.round(STAGE_W * stageScale)`（`maxWidth: Math.max(stageWidthPx, 860)`）三層切齊；第 5 塔與基礎 4 塔嚴格 4×4 等高鎖定，使 `MilitaryTrack`（`self-stretch`）切齊主棋盤底部；下方四大行動格維持 `col-span-3`、三張絕罰卡維持 `grid-cols-3` 不提前塌陷。
- **5 人同格堆疊（`StackedTrackTokens`）**：擴充既有 2～4 人堆疊元件，5 人同格採「上 2 下 3」或「十字梅花 5 枚」緊湊排列，Hover 浮窗完整顯示全部 5 家。
- **底部橡木托盤、三段密度（`useTrayDensity`）與拉耳列精簡**：
  - **托盤資源凹槽整合特殊標記**：特殊標記直接納入底部木托盤資源區（顯示持有張數；點擊展開 `SpecialTokenTray` 私密檢視與一鍵兌換），**不再於拉耳列重複放置「特殊標記」按鈕**，避免窄螢幕擠壓。
  - **統一拉耳高度與貼齊**：拉耳列維持 `items-end` 貼齊木托盤上緣，新增的 **家族紋章拉耳** 與既有的四色卡片／領袖／結束回合／無法進議會／已預約拉耳統一鎖定三段動態高度（`comfortable: 30px`／`compact: 26px`／`ultra: 24px`）；`ultra` 密度下家族拉耳僅顯示紋章＋關鍵角標（如蒙特費爾特羅累積木石數、奧爾西尼 `X/4` 進度），懸停預覽完整能力，埃斯特附快捷 `1 軍→2 金` 兌換鈕。
  - **科隆納 5 枚棋子托盤適配**：當玩家持有 5 枚棋子（含棕色固定 3 點棋）時，於 `compact` / `ultra` 密度下自動略收棋子直徑與間距，避免擠壓中央 `勝/軍/信` 大圖示或底部統一訊息列。
  - **領袖專屬行動格整合**：玩家已打出的「行動格領袖」於拖起棋子（Drag Start）時，若領袖抽屜收合，自動於底部拉耳上方（對齊 `--tray-h` 安全區）浮出輕巧的「已打出領袖行動格快捷條」，讓玩家可**直接把棋子拖曳放上領袖卡**，無須先手動開抽屜。
- **全新增覆蓋層與浮窗安全區定位（`--topbar-h` / `--tray-h`）**：
  - 所有擴充新增之覆蓋層與浮窗（`FamilyAuctionOverlay`、`SpecialTokenTray`、`FamilyTileBadge` 懸停面板、領袖行動格快捷條與 11 種新 `PendingAction` 彈窗）全面採用標準 inline `style` 的 `calc(var(--topbar-h, 44px) + ...)` 與 `--tray-h` 定位，搭配 `100dvh` 與內部 `max-h` 捲動保護，確保 13.6" 筆電（`ultra` 密度）零裁切。
- **左側可收合對手資訊面板（`OpponentPanel.tsx`）擴充適配**：
  - **收合態**：常駐新增「家族紋章小徽章」與「特殊標記持有數量」（僅張數，遵守 `playerView` 隱藏正面內容）。
  - **展開態**：顯示完整家族板塊摘要（含蒙特費爾特羅累積木石數／奧爾西尼成套數）、已置於特殊發展卡上的公開標記（`slottedSpecialTokens`），以及科隆納剩餘棋子中的棕色 `3` 點棋；5 人局（4 位對手）於抽屜內受 `max-h` 安全區捲動保護。

### 4.3 48 張特殊發展卡插畫與卡面細節規範（對齊 Visual Spec v1.5）
- **省流主題插畫**：延續 `visual_board_spec.md` 第 9 節「精簡省流主題插畫策略」，先透過既有 23 張原創 32-bit 像素主題圖依語意對應 48 張特殊發展卡（零額外下載負擔），後續可視需求再補增 8～12 張專屬文藝復興主題圖（如大議會、秘密金庫、修道院圖書館、僱傭兵團等）。
- **迷你卡自動縮放（`getMiniCardScale()`）**：48 張特殊發展卡進入個人板與對手面板時，自動套用 v1.5 的 `getMiniCardScale()`（可用寬度基準 `114px`、最小縮放 `0.52`、雙排轉換上限 `0.78`），並將第 18 頁新增的 13 種效果圖示納入寬度估算函式，避免高密度特殊卡裁切。
- **特殊投資卡遊戲結束分數置中**：無永久效果但具 `endGameVp` 的特殊投資卡，對齊 v1.5 第 10.3 節將紅金桂冠勝利盾置中於「遊戲結束得分」欄，插畫保持乾淨無遮擋。
- **開局／換輪儀式倒數穩定性**：`OpeningCeremonyOverlay.tsx` 新增「揭示適應板塊起始高塔」與 `FAMILY_AUCTION` 銜接步驟時，須沿用 v1.5 第 10.5 節之 `useRef` ＋ `useCallback` 穩定回呼機制，避免背景 AI 狀態更新重置倒數與擲骰動畫。

---

## 5. AI Bot、觀戰模式與內建說明書整合

### 5.1 AI Bot 擴充（對齊 `ai_bot_spec.md`）
- **新增 AI 決策節點（確保 Deadlock-Free）**：
  1. `FAMILY_AUCTION`：依各家族強度評分 ＋ 拍賣列資源等效勝利點數（eVP）計算最佳出價列，避免無限拉抬或空過。
  2. `redeemSpecialToken`：AI 於回合開始時評估是否立即兌換特殊標記（資源缺口補強、或第 6 輪末強制全數兌換）。
  3. `actionGenerator` 擴充：納入第 5 座特殊高塔（4 層）、已打出之領袖專屬行動格、科隆納第 5 枚棕色棋子、埃斯特軍事換金、帕拉塞爾蘇斯僕人代付，以及全部新增 `PendingAction`（斯福爾扎／奧爾西尼免費打領袖、貢扎加輪末 7 僕拿卡、蒙特費爾特羅木石 vs 議會特權、棄牌堆選卡、托爾克馬達／費奇諾／貝阿特麗切／布拉曼特）。
- **Watchdog 與壓力測試**：新增 **5 人全 AI（含啟用《文藝復興家族》擴充）100 場隨機壓力測試**，確保各種家族組合、適應板塊與連鎖堆疊下零例外、零卡死。

### 5.2 觀戰模式、行動預約與終局結算儀式適配
- **觀戰模式（`spectator_mode_spec.md`）**：
  - `playerView` 於 `playerID === null`（觀戰者）時，同步遮罩所有玩家的**手中特殊標記正面內容**（僅見張數），但公開已放置於卡片上的 `slottedSpecialTokens`、所有家族板塊、拍賣進度、第 5 高塔與適應板塊。
- **行動預約（`multiplayer_resilience_and_premove_spec.md` & `preMove.ts`）**：
  - 預約目標擴充支援 **第 5 座特殊高塔** 與 **領袖專屬行動格**；輪到自己執行前若目標因適應板塊門檻變動、塔內卡已被拿走或特殊標記不足而失效，自動取消預約並於底部托盤統一訊息列提示。
- **終局結算儀式（`game_over_ceremony_spec.md`）**：
  - 支援 **5 人並排計分舞台**（微調卡片欄寬與響應式格線，並套用 `100dvh` 捲動保護）。
  - 角色卡計分階段正確顯示梅迪奇 7/8 張（`28 / 36 VP`）。
  - 絕罰扣分階段完整呈現第 3 時期新絕罰 `ex_hor_3`（各色超額第 5 張起每張 `-5 VP`）之逐類扣分明細。

### 5.3 內建說明書抽屜擴充（`RulebookDrawer.tsx`，對齊 Visual Spec v1.5 §10.4）
- **固定外框與統一字階**：沿用 `width: 50vw`（`480px–740px`）與 `--topbar-h` 安全定位，四分頁嚴守統一字階：**標題／章節／卡名／問題標題 `14px`（`text-sm`）**、**內文／表格／按鈕／說明欄 `12px`（`text-xs`）**、**極小角標 `10px`**，且不使用中文句號（`。`）與中文分號（`；`）。
- **圖示字典**：新增「《文藝復興家族》擴充圖示」區塊，直接渲染特殊標記、第 5 高塔、適應板塊、棕色棋子、13 種特殊卡圖示與 MAX 上限徽章，統一套用 `58×44px` ＋ `scale(0.74)` 防裁切規範。
- **規則與模式**：新增第 6 節快速導覽「文藝復興家族擴充」，統整 5 人局、開局拍賣、特殊標記、第 5 高塔、適應板塊與 10 大家族速查。
- **卡片圖鑑**：新增篩選標籤「特殊發展卡（#97–#144）」「擴充領袖（20 張）」「家族板塊（10 片）」「新絕罰（3 片）」；48 張特殊發展卡全面套用 `compactInspector`（固定寬 `212px`、5 區塊等高 `48 / 108 / 44 / 58 / 102px`），與基礎 96 張完全水平切齊。

---

## 6. 建議檔案目錄與分階段實作路線圖

### 6.1 預計新增與修改檔案
- **新增引擎資料檔**：
  - `src/engine/specialCards.ts`（48 張特殊發展卡 `#97–#144`）
  - `src/engine/leadersHor.ts`（20 張新領袖卡）
  - `src/engine/familyTiles.ts`（10 片家族板塊定義與能力解析）
  - `src/engine/auctionTiles.ts`（5 片拍賣板塊 6 列資料）
  - `src/engine/specialTokens.ts`（30 個特殊標記定義與洗牌工具）
  - `src/engine/hor.test.ts`（擴充專屬單元與整合測試）
- **修改核心引擎與遊戲**：`types.ts`、`personalBonusTiles.ts`（新增第 5 片進階板塊）、`excommunications.ts`（新增 3 片）、`modifiers.ts`、`validators.ts`、`reducers.ts`、`simulator.ts`、`lorenzoGame.ts`（含 `playerView` 與新 Moves）。
- **新增前端元件**：
  - `src/client/components/FamilyAuctionOverlay.tsx`（家族板塊連鎖拍賣介面）
  - `src/client/components/SpecialTokenTray.tsx`（特殊標記私密檢視與兌換浮窗）
  - `src/client/components/FamilyTileBadge.tsx`（家族紋章旗幟、能力懸停預覽與快捷能力鈕）
- **修改前端與 AI**：`useStageScale.ts`、`Board.tsx`、`TopBar.tsx`、`GameIcons.tsx`、`CardVisual.tsx`、`MainBoard.tsx`、`PersonalBoard.tsx`、`OpponentPanel.tsx`、`LeaderTray.tsx`、`ScoreTracks.tsx`、`Modals.tsx`、`DraftPanel.tsx`、`OpeningCeremonyOverlay.tsx`、`SetupDraftOverlay.tsx`、`WaitingLobbyOverlay.tsx`、`GameOverCeremony.tsx`、`RulebookDrawer.tsx`、`preMove.ts`、`App.tsx`、以及 `src/ai/` 全模組。

### 6.2 分階段實作路線圖（Phase H1–H5）

| 階段 | 交付內容 | 驗證目標 |
| :--- | :--- | :--- |
| **Phase H1：引擎基礎、5 人局、適應板塊與特殊標記** | 擴充 `types.ts`（粉紅第 5 人、棕色棋、6 選 1 議會、第 5 塔、適應板塊、3 片新絕罰）；建置 `specialTokens.ts`、`auctionTiles.ts` 與第 5 片個人獎勵板塊；完成 `playerView` 標記遮罩 | 既有 57 項測試全綠 ＋ 新增 H1 單元測試通過 |
| **Phase H2：10 大家族板塊與開局連鎖拍賣** | 建置 `familyTiles.ts` 與 `FAMILY_AUCTION` 狀態機；完整串接 10 大家族（含科隆納 5 棋、貢扎加輪末拿卡、德拉羅維雷 3 信仰板塊、斯福爾扎／奧爾西尼／蒙特費爾特羅／亞拉岡／馬拉泰斯塔／埃斯特／梅迪奇） | 10 大家族逐一單元測試與拍賣連鎖擠出測試全綠 |
| **Phase H3：48 張特殊發展卡與 20 位新領袖** | 建置 `specialCards.ts`（13 種新效果全支援）與 `leadersHor.ts`（MAX 條件、6 位行動格領袖、帕拉塞爾蘇斯僕人代付、馬丁·路德免疫絕罰、阿爾伯蒂／斯特羅齊單卡收成生產等） | 48 張卡與 20 位領袖全覆蓋測試通過 |
| **Phase H4：2D 實體桌遊 UI、原創圖示與 5 塔等比縮放舞台** | 擴充 `GameIcons.tsx`、`CardVisual.tsx`（含 `getMiniCardScale` 估算）、`useStageScale.ts` 動態 `STAGE_W_HOR` 5 塔縮放、三段密度托盤／拉耳與 `--topbar-h`/`--tray-h` 安全區、適應板塊動畫、5 人軌道堆疊、`OpponentPanel`、`FamilyAuctionOverlay`、`SpecialTokenTray`、領袖行動格直接拖曳落子與 `RulebookDrawer` v1.5 更新 | `tsc --noEmit && vite build` 零錯誤；13.6" 筆電（100%–150% 縮放）與 24" 桌機 5 塔一頁呈現無跑版、無抖動 |
| **Phase H5：AI Bot 全面適配、結算儀式與壓力測試** | 擴充 `src/ai/` 覆蓋所有擴充決策節點；適配 5 人結算儀式、行動預約與觀戰模式；執行 **5 人全 AI（啟用擴充）100 場壓力測試** | 100 場壓力測試 0 錯誤、0 卡死；雙開多人實測全流程驗收 |

---

## 7. 驗收檢查清單（Acceptance Criteria）

- [ ] **向下相容**：關閉擴充開關時，2～4 人基礎／進階局介面與邏輯無任何變更，既有 Vitest 測試 100% 通過。
- [ ] **5 人完整對局**：大廳可開 5 人房（含粉紅玩家），5 片個人獎勵板塊與 5 人適應板塊正確運作，軍事／信仰／順位軌 5 人同格堆疊清晰可讀。
- [ ] **開局拍賣連鎖正確**：多人加價擠出引發多段連鎖移動能正確切換 `activeBidderId`，頂格鎖定不可再標，斯福爾扎拍賣前翻開 2 張領袖卡且得標後立即免費打出 1 張。
- [ ] **第 5 高塔與適應板塊**：每輪補 4 張特殊卡、3F/4F 給 1/2 標記、輪末清空不進基礎棄牌堆；適應板塊每輪末右移（綠→藍→黃→紫→綠）永不移至第 5 塔。
- [ ] **特殊標記與防作弊**：`playerView` 單元測試確認對手與觀戰者無法讀取他人手中特殊標記正面內容；供應堆抽空自動洗回棄堆；第 6 輪末提供未兌換標記防呆提醒。
- [ ] **10 大家族與 20 位新領袖邊界無漏**：科隆納第 5 枚棕棋不與己方衝突且每輪完成第 5 動；貢扎加輪末 7 僕拿基礎卡；梅迪奇 8 藍卡 `28/36` 分；德拉羅維雷 3 信仰板塊與絕罰 `-5 分`；6 位領袖專屬行動格支援直接拖曳落子；帕拉塞爾蘇斯僕人代付與馬丁·路德免疫絕罰正確結算。
- [ ] **美術與多螢幕縮放驗收（Visual Spec v1.5）**：所有新增圖示零 Emoji、無網頁膠囊外框、對齊 PDF 第 15–20 頁特徵；13.6" 筆電（100%–150% 縮放）與 24" 桌機下 `useStageScale` 5 塔等比縮放一頁呈現、頂底欄切齊、防抖動無跳動、所有浮窗遵守 `--topbar-h`/`--tray-h` 安全區無裁切；說明書與 48 張圖鑑符合 v1.5 字階與等高對齊。
- [ ] **AI 壓力測試**：5 人全 AI 啟用擴充跑滿 100 場完整 6 輪對局，零例外、零卡死。


---

## 7. v1.2 實作校準與 UI／UX 規格定案

> 本節記錄實作階段對齊 [rules/houses_of_renaissance_values.md](./rules/houses_of_renaissance_values.md) 與實機體驗後定案的最終規則、用語與互動規範，皆已於程式碼中實作並通過 `npm run build` 與 69/69 項 Vitest 測試。

### 7.1 統一用語與資料校準
1. **統一稱呼「特殊代幣」**：全專案 UI、卡面、領袖、家族、絕罰、圖示字典、規則書與日誌一律稱呼為「**特殊代幣**」（取代原「特殊標記」）。
2. **起始資源與金幣**：
   - 移除基礎 2 木 2 石，**保留基礎 3 僕人**（`wood: 0, stone: 0, servant: 3`）。
   - 依順位配發 `0 / 1 / 2 / 3 / 4` 基礎起始金幣（開局抽順位儀式 `OpeningCeremonyOverlay`、拍賣頂列與「再來一局 Rematch」皆同步套用）。
3. **第 5 號個人獎勵板塊（`adv_tile_5`）與正反面翻轉**：
   - `adv_tile_5` 校準為收成 `1木 1石 1金`、生產 `2僕 1軍`。
   - 所有個人獎勵板塊支援正反面翻轉（進階面 ↔ 基礎面 `收成 1木1石1僕 / 生產 2金1軍`）；開局挑選畫面於「選擇此板塊」旁提供附迴轉圖示的「**翻面**」按鈕，選定後鎖定 `player.personalBonusTileSide`。
4. **適應板塊（2–4 人面 `5 / 6 / 7 / 8`、5 人面 `1 / 2 / 4 / 6`）**：
   - 被覆蓋的基礎高塔 3F/4F 樓層立即獎勵同步遮蔽失效（引擎與主圖板 UI 一致）。
   - 標示移至「XX 高塔」標題後方（如 `領地高塔 [適應 5/6/7/8]`），不遮擋城垛。
   - 新增第 1 輪開局前翻牌揭曉儀式（`AdaptationRevealModal`），展示抽出的剩餘特殊發展卡（本局不會出現在第 5 特殊高塔）、起始覆蓋高塔、1F～4F 點數、副作用與每輪末右移輪換機制。
5. **5 片拍賣板塊 A–E、德拉羅維雷信仰板塊（5/10/15）、30 枚特殊代幣與 `#114`/`#134`**：
   - 拍賣板塊 A–E 與德拉羅維雷 3 片信仰板塊（5 格含抽 2 領袖、10 格含免費打 1 領袖、15 格 `+10 VP`）全數對齊 `houses_of_renaissance_values.md`。
   - 30 枚特殊代幣含「收成 3（2 枚）」「生產 3（2 枚）」「0 點四色高塔行動（各 1 枚）」，且棄置代幣入棄置池，供應池抽空時自動洗勻重組回供應池。
   - `#114` 支援額外啟動建築或領地卡；`#134` 為 `1 僕 + 1 金` 且 `2 軍` 雙必付；`#140`/`#144` 連續啟動 2 張卡自動排除已選卡片。
6. **斯福爾扎開局時機**：拍賣結算完成後，立刻彈出 `FREE_PLAY_LEADER` 由斯福爾扎玩家從公開 2 張中選打 1 張，打出後才進入 `LEADERS` 私密輪抽（AI 同步支援）。

### 7.2 介面、圖示與防誤觸規範
1. **5 座高塔像素級對齊**：第 5 座特殊高塔與前 4 座基礎高塔採用完全相同的城垛高度（`h-3`/`h-2.5`）、橫樑內距與 `w-6 h-6` 紋章框。
2. **玩家 Bar 與左側代幣供應池**：
   - 底部玩家 Bar 將「特殊代幣」凹槽移至金幣右側，並與木／石／僕／金採用完全一致的寬高與字體。
   - 左側儀表欄於勝利點數下方新增 `SpecialTokenPoolPanel`，即時顯示剩餘可拿數量與棄置數量。
3. **領袖抽屜專屬行動格（方案 A）與拖曳碰撞隔離**：
   - 已打出的行動格領袖直接於 `LeaderTray` 內顯示可拖曳／可點擊的 `LeaderActionSpaceSlot`。
   - `Board.tsx` 實作 `customCollisionDetection`：領袖抽屜展開時，拖曳碰撞偵測強制僅感應 `leader:` 專屬行動格，完全屏蔽背後高塔與主圖板。
4. **特殊卡面與互動面板升級**：
   - 48 張特殊發展卡移除卡名尾端重複 `#NNN`、`#99/#100/#107/#111/#112` 啟動值顯示 **`N`**（搭配 `上限 N`／`×N` 徽章）、`#132` 使用紫色專屬棄牌拿卡圖示、`#133–#135` 上限 `≤12` 緊鄰勝利點數盾並統一標籤為「遊戲結束得分」、`#139/#141` 深色卡頭費用 `/` 提高對比。
   - `DraftPanel` 支援 `#141` 雙費擇一與支付代幣自選；`HarvestProductionPanel` 支援 `#99/#100/#107` 動態試算、`#111/#112` 次數步進器、`#110` 二選一；貝阿特麗切彈窗支援自選棄置代幣。
   - 新增 `slotSpecialTokenToCard` 事後鑲嵌行動、`SLOTTED_TOKEN_CHOICE` 鑲嵌二選一彈窗、`SpecialTokenTray` 精簡待鑲嵌提示，以及個人板 `CardVisual` 已鑲嵌代幣角標。
5. **關鍵字對應上色與防誤觸**：
   - 新增 `ColoredRuleText`，將卡面、領袖、家族、圖鑑與彈窗中「領地（綠）、建築（黃）、角色（藍）、投資（紫）」字眼自動對應上色。
   - 拍賣畫面新增斯福爾扎領袖底線預覽與 10 大家族板塊底線預覽（含奧爾西尼四階段大獎明細），並比照主棋盤採智慧貼近游標定位（優先顯示於游標右側，右側空間不足時自動翻轉至左側並垂直夾緊）。
   - 等待大廳啟用擴充時鎖定為「文藝復興家族擴充（固定含進階規則）」，不提供基礎／進階切換；各擴充彈窗移除「放棄／略過」，統一改為安全的「**取消（復原）**／**取消**」。

### 7.3 v1.2.1 實戰體驗與防套娃補強
1. **對手資訊面板與開局家族延續**：
   - `OpponentPanel` 於每位對手標頭補上「家族紋章＋家族名稱」徽章，並於常駐資源列右側顯示特殊代幣持有數量（收合態亦常駐可見）。
   - `SetupDraftOverlay` 於家族拍賣結束後，在「本局行動順位」與「我的家族」區塊持續帶出各玩家競標到的家族，避免領袖輪抽時忘記。
2. **第 5 座特殊高塔牌色強化與 `#123` 防截斷**：
   - 第 5 座特殊高塔卡面啟用 `emphasizeColor`：加寬左側四色條（`w-2.5`）、加上 `2px` 內框，並於插畫左上角標示卡色徽章（`領地`／`角色`／`建築`／`投資`）。
   - `CardVisual` 調整 `permanent_action_modifier` 寬度估算並改為 `flex-nowrap`＋縮放字級，確保 `#123` 雙永久效果「生產 +1 / 收成 +1」完整呈現不截斷。
3. **防套娃無限迴圈保護（`excludeCardIds`）**：
   - `#98` 鑲嵌「收成 3」代幣觸發 `BONUS_HARVEST` 時自動排除來源卡本身，僅額外觸發 1 次免費收成不再自我遞迴。
   - `#113` ↔ `#114` 連鎖免費啟動（`ACTIVATE_EXTRA_CARD_FREE`）累積傳遞 `excludeCardIds`，已啟動過的卡片不可在同一連鎖中互點重複啟動。
4. **輪到你提示音與標題閃爍**：`sound.ts` 峰值增益提高至 `0.1`（`WOOD_TAP_PEAK_GAIN`），`Board.tsx` 於輪到自己行動時每 `850ms` 閃爍切換分頁標題（`🔔【輪到你！】` / `⚡【請行動！】`）。
