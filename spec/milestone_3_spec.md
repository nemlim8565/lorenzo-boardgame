# Milestone 3 開發規格書（進階規則：個人獎勵板塊、20 張領袖卡私密輪抽、內建圖示說明書與彈窗桌遊化收尾）

> **文件用途**：對應 [spec_v2_0.md](./spec_v2_0.md) 第 6 節 Milestone 3 目標，銜接已完成之 **Milestone 1 + Milestone 2 + Visual Board v1.3**。本規格書涵蓋完整進階規則引擎設計、防作弊資訊隔離（`playerView`）、遊戲內建圖示說明書，以及剩餘彈窗與個人板之視覺最終統一，供 Review 定案後依序實作。

---

## 0. 現況盤點（Milestone 1 + 2 + 2D 視覺升級已完成項目）

- **規則引擎（100% 基礎版）**：96 張發展卡、21 片絕罰板塊、6 輪 FSM、Modifier Pipeline、LIFO 連鎖動作堆疊、生產暫存區、沙盒預演與三色自動高亮（Vitest 19/19 通過）。
- **多人連線**：`boardgame.io` 全 Server 權威結算（`client: false`）、開機舊房號驗證防幽靈房。
- **2D 實體桌遊視覺（方案 A）**：
  - 全套原創對齊原版桌遊配色之底層 Icon（木頭、天然山石、金幣、紫色米寶、深綠交叉雙劍軍事盾、紅金勝利盾、雙側金桂冠勝利盾、教廷聖杯、彎月銀刃伐木斧頭收成、橘黃齒輪生產、彩色發展卡 `+2`、雙卷軸 `≠`）。
  - 四座石砌高塔 4×4 嚴格對齊橫式無字卡面 ＋ 懸停 `250px` 完整中文說明書放大預覽。
  - 左上欄（醒目玩家行動順位 ＋ 勝利點數統計 ＋ 立體三骰盒）、右側深綠銀框軍事軌（含多人同格 2×2／錯位堆疊與領地門檻提示）、下半區五大主題淡彩背景（大教堂彩繪玻璃信仰軌、托斯卡尼收成、工坊生產、皇家紫金議會宮殿含 5 選 1 圖例、紅白布篷市集）、底部雕刻橡木托盤與可半透明透視浮動個人板、桌遊風「勢力與紀錄」抽屜。

---

## 1. Milestone 3 核心交付目標

| 模組 | 交付內容 |
| :--- | :--- |
| **M3-0 等待大廳（Lobby）** | 建房後先進入等待大廳（`phase: 'LOBBY'`），大字顯示房號一鍵複製、2～4 席即時入座狀態、房主可切換基礎／進階規則，待全員入座後才由房主啟動對局 |
| **M3-1 進階個人獎勵板塊** | 新增 4 組官方進階個人獎勵板塊，開局依反向順位輪流挑選，無縫接入既有極細直列拼條與收成／生產結算 |
| **M3-2 20 張歷史領袖卡系統** | 完整資料驅動 20 張領袖卡（零單卡 `if/else`）、開局 4 輪私密輪抽、`playerView` 手牌隱藏、回合內自由打出／啟動每輪一次能力／棄牌換議會特權、方案 A 結束回合節奏 |
| **M3-3 內建圖示字典與說明書** | 不中斷操作之羊皮紙側邊抽屜，含原版 SVG 圖示字典、流程與計分速查、常見爭議 FAQ |
| **M3-4 彈窗與個人板視覺統一** | 將 `DraftPanel`、`Modals` 與「勢力與紀錄」翻新為雕刻木框羊皮紙＋大圖示桌遊風；個人板迷你卡去插畫純數值化；大廳與等待房支援進階模式開關 |

---

## 1.5 Step 0：多人等待大廳（`phase: 'LOBBY'`）

- **狀態與規則**：線上開房時帶入 `startInLobby: true`，初始停在 `phase: 'LOBBY'` 並記錄 `joinedPlayerIds`（房主 Seat 0 預設已入座）。其餘玩家透過房號加入並同步暱稱時，伺服器自動將其納入 `joinedPlayerIds`。
- **開局防呆**：人數未滿（`joinedPlayerIds.length < turnOrder.length`）時鎖定開局；全員到齊後由房主點擊「全員到齊 · 開始遊戲」（`startMatch` Move），依房間設定自動轉入 `SETUP_DRAFT`（進階版）或第 1 輪 `ACTION`（基礎版）。
- **介面不遮擋原則**：`WaitingLobbyOverlay` 與 `SetupDraftOverlay` 皆自 `top-[50px]` 起始，完整保留頂部卷軸（含房號複製、說明書、離開房間），並於開局浮層內嵌醒目「房號一鍵複製」按鈕。

---

## 2. Step 1：進階個人獎勵板塊（Personal Bonus Tiles）

### 2.1 資料模組：`src/engine/personalBonusTiles.ts`
保留基礎版 `basic_tile`，進階模式新增 4 組官方平衡板塊（含收成與生產之資源組合）：

| 板塊 ID | 風格定位 | 收成獎勵 | 生產獎勵 |
| :--- | :--- | :--- | :--- |
| `basic_tile` | 基礎均衡（基礎模式固定使用） | 1 木頭、1 石頭、1 僕人 | 2 金錢、1 軍事點數 |
| `adv_tile_1` | 資源與金流導向 | 1 木頭、1 石頭、1 僕人 | 2 金錢、1 軍事點數 |
| `adv_tile_2` | 軍事與僕人擴張 | 1 僕人、1 軍事點數、1 木頭 | 1 金錢、1 石頭、1 軍事點數 |
| `adv_tile_3` | 信仰與金錢修道 | 1 信仰點數、1 木頭、1 石頭 | 2 金錢、1 僕人 |
| `adv_tile_4` | 軍事與雙重收益 | 2 軍事點數、1 僕人 | 1 金錢、1 信仰點數、1 石頭 |

> 註：實際實作 Step 1 時將依《輝煌的羅倫佐》官方說明書附錄精準校對 4 片進階板塊之收成／生產數值。

### 2.2 開局挑選流程（`SETUP_DRAFT` 階段一：`bonus_tile`）
1. 房主於大廳勾選「**啟用進階規則**（個人獎勵板塊 ＋ 領袖卡輪抽）」後開局，狀態機進入 `phase: 'SETUP_DRAFT'`、`draftStage: 'BONUS_TILE'`。
2. 依**反向初始順位**（例如 4 人局依序 `#4 → #3 → #2 → #1`）輪流從公開的 4 塊板塊中挑選 1 塊，選完立即綁定至 `player.personalBonusTileId`。
3. 所有玩家皆挑選完畢後，自動轉入 `draftStage: 'LEADERS'` 進行領袖卡私密輪抽。

---

## 3. Step 2：完整 20 張歷史領袖卡系統（資料驅動）

### 3.1 資料驅動 Schema（`src/engine/types.ts` & `src/engine/leaders.ts`）
嚴守「**零單卡硬編碼 `if/else`**」原則，以 Discriminated Unions 描述全部 20 張領袖卡：

```typescript
export type LeaderRequirement =
  | { kind: 'resources'; resources: ResourceBundle }             // 僅檢核門檻、不消耗（例：18 金、12 軍事、6 木等）
  | { kind: 'card_count'; color: CardColor; count: number }      // 指定色卡片達 N 張（例：4 張領地卡）
  | { kind: 'any_color_card_count'; count: number }              // 任一單色卡片達 N 張（例：5 張或 6 張）
  | { kind: 'all_colors_card_count'; countPerColor: number }     // 四色卡片各達 N 張（例：各 2 張）
  | { kind: 'combined_requirements'; items: LeaderRequirement[] }; // 複合條件（例：2 綠卡＋2 黃卡）

export type LeaderEffect =
  // 一、每輪限啟動一次（點擊橫置，換輪自動重置）
  | { kind: 'once_gain_resources'; resources: ResourceBundle }
  | { kind: 'once_council_privilege'; count: number; mustBeDifferent: boolean }
  | { kind: 'once_bonus_harvest'; baseValue: number }
  | { kind: 'once_bonus_production'; baseValue: number }
  | { kind: 'once_set_colored_die_to_six' }                      // 選定 1 枚有色成員，本輪基礎點數視為 6
  // 二、永久生效（自動接入 ModifierPipeline / validators / reducers）
  | { kind: 'perm_no_tower_tax' }                                // 進入已有人的高塔免付 3 金錢塔稅
  | { kind: 'perm_ignore_territory_military' }                   // 拿取領地卡免檢核軍事門檻
  | { kind: 'perm_neutral_worker_bonus'; delta: number }         // 中立家族成員點數 +3
  | { kind: 'perm_colored_dice_fixed'; value: number }           // 所有有色成員基礎點數固定為 5
  | { kind: 'perm_colored_dice_bonus'; delta: number }           // 所有有色成員基礎點數 +2
  | { kind: 'perm_allow_occupied_space' }                        // 可將家族成員放入已被佔據之行動格
  | { kind: 'perm_card_coin_discount'; amount: number }          // 買發展卡金錢費用折抵 3 金（不折塔稅）
  | { kind: 'perm_vatican_support_bonus_vp'; vp: number }        // 支持教廷時額外獲得 5 點勝利點數
  | { kind: 'perm_double_card_immediate_resources' }             // 發展卡立即效果獲得之基礎資源翻倍
  | { kind: 'perm_no_character_coin_half' }                      // （保留給對應官方規則，實作時逐張核對）
  | { kind: 'perm_copy_played_leader' };                         // 羅倫佐·德·梅迪奇：打出時指定複製場上任一已打出領袖能力

export interface LeaderDefinition {
  id: string;
  name: string;
  timing: 'once_per_round' | 'permanent';
  requirement: LeaderRequirement;
  effect: LeaderEffect;
  description: string; // 統一繁體中文說明書用語（無括號、勝利點數、遊戲結束時）
}

export interface LeaderInstance {
  leaderId: string;
  status: 'hand' | 'played' | 'discarded';
  usedThisRound: boolean;
  copiedLeaderId?: string;          // 僅羅倫佐複製能力時記錄目標領袖 ID
  boostedDieColor?: ColoredDie;     // 本輪暫時設為 6 的有色成員（換輪清除）
}
```

### 3.2 私密輪抽流程（`SETUP_DRAFT` 階段二：`LEADERS`）
1. 將 20 張領袖卡洗牌後，發給每位玩家 4 張進入 `leaderDraft.packs[playerId]`。
2. **同步密選機制**：所有玩家同時各自挑選 1 張保留（寫入 `leaderDraft.pendingPicks[playerId]`，可於全場提交前隨時改選；已提交顯示「已鎖定，等待其他玩家」）。
3. **同步揭曉與傳牌**：當全場皆提交後，Server 一次將各家挑選的卡加入 `player.leaders`（`status: 'hand'`），並將剩餘卡包順時針傳給下家：
   - 第 1 輪：4 選 1，傳 3 張；
   - 第 2 輪：3 選 1，傳 2 張；
   - 第 3 輪：2 選 1，傳 1 張；
   - 第 4 輪：剩餘最後 1 張自動收進手牌，清空 `leaderDraft`，正式轉入第 1 輪 `ROUND_START`！

### 3.3 嚴格防作弊資訊隔離（`boardgame.io` `playerView`）
在 [lorenzoGame.ts](../src/game/lorenzoGame.ts) 實作 `playerView({ G, playerID })`：
- **他人未打出的領袖手牌**：過濾掉 `leaderId`，改以 `{ leaderId: '__hidden__', status: 'hand', usedThisRound: false }` 遮罩（僅保留手牌張數供前端顯示牌背）。
- **輪抽中他人的暫存卡包與待提交選擇**：`leaderDraft.packs[otherId]` 與 `leaderDraft.pendingPicks[otherId]` 一律遮罩為僅顯示是否已鎖定，徹底杜絕透過瀏覽器 Network / DevTools 偷看對手領袖卡。

### 3.4 回合內領袖自由行動（不消耗主行動）
於 `ACTION` 階段且輪到該玩家（`pendingActions.length === 0`）時，可於主行動前或後執行任意次數（支援放置棋子前啟動、或放完棋子後再打領袖，不自動搶切回合——註：需明確設計回合結束時機：
- **設計決策（請 Review 確認）**：
  - **方案 A（推薦，流暢不繁瑣）**：放棋子前可任意打出／啟動／棄掉領袖；放完棋子且清空連鎖後，若玩家手上已無「可執行之領袖行動」則自動換下一家；若仍有可執行的領袖行動，彈出輕巧的「結束回合／繼續領袖行動」按鈕（或讓玩家習慣於放棋子前先做領袖行動，放完即結束）。
  - **方案 B（極簡零額外點擊）**：放棋子前可任意執行領袖行動；放下棋子並清空連鎖即自動換下一家（與大多數線上桌遊如 BGA 預設節奏接近，若想在拿完卡當下馬上打出因剛拿卡而達標的領袖，則方案 A 的「仍有可打領袖時才顯示結束回合鈕」最完美兼顧規則與流暢度！）。
- **新增 3 個 Server 權威 Move（`client: false`）**：
  - `playLeader(leaderId, options?)`：檢核門檻達標（若為羅倫佐複製能力，傳入 `copiedLeaderId`）。
  - `activateLeader(leaderId, options?)`：檢核已打出且 `!usedThisRound`；結算每輪一次效果（若為設骰為 6 則傳入 `dieColor`，若觸發免費收成／生產／特權直接推入既有 `pendingActions` 堆疊）。
  - `discardLeader(leaderId)`：棄置手中任一未打出領袖，立即推入 1 個 `COUNCIL_PRIVILEGE`。

### 3.5 領袖卡視覺融入現有版面
- **不破壞單屏主圖板**：於底部橡木托盤的中央拉耳旁增加精巧「**領袖卡（手牌數 / 已打出數）**」按鈕（或直接整合於個人板最下方／右側專屬領袖列），平時收合不佔主圖板空間。
- **領袖卡面設計**：延續我們定案的文藝復興奶油羊皮紙＋金色紋章框，上方標示門檻圖示、下方標示每輪一次／永久效果大圖示，已打出且本輪已啟動者呈現優雅半透明橫置印章；懸停一樣於右側 `250px` 放大預覽顯示完整繁中條件與說明。

---

## 4. Step 3：遊戲內建「文藝復興圖示字典與說明書」抽屜

- **入口**：頂部卷軸新增一顆純圖示 `?` 按鈕（與「勢力與紀錄」並列），開啟後以雕刻胡桃木框羊皮紙側邊抽屜呈現，**開啟時完全不中斷目前的沙盒預演或拖曳狀態**。
- **三大分頁**：
  1. **圖示字典（Icon Glossary）**：
     - 直接渲染正式遊戲中的 `GameIcons.tsx` 大號原創 SVG（木頭、石頭、金幣、僕人、軍事點數、勝利點數、遊戲結束勝利點數、信仰點數、收成斧頭、生產齒輪、彩色發展卡加點、議會特權卷軸、雙卷軸 `≠`），逐一配上一句清楚白話中文說明。
  2. **規則與計分速查**：
     - 6 輪流程、塔稅 3 金、收成／生產大拱門 `-3`、教廷開示門檻（時期 1 需 3 / 時期 2 需 4 / 時期 3 需 5）與信仰分數表、遊戲結束 5 大計分項目與平手判定。
  3. **常見爭議 FAQ**：
     - 生產暫存區為何不能同一輪互轉、中立家族成員限制、紫卡雙付款與領地軍事門檻差異、折扣為何不能折抵塔稅、領袖卡何時可打與棄牌。

---

## 5. Step 4：剩餘介面視覺統一與個人板純數值化收尾

### 5.1 個人板迷你卡純數值化（呼應剛才討論）
- 移除個人板內 `CardVisual (variant="mini")` 的小插畫區，改為超緊湊 **`h-[60px]` 純大圖示數值卡**（頂部細四色條 ＋ 放大版斧頭／齒輪／資源／轉換／終局勝利盾），讓展開個人板總高度再壓低約 30%，懸停一樣可在右側放大預覽看完整插畫、卡名與說明。

### 5.2 `DraftPanel.tsx` 與 `Modals.tsx` 全面桌遊化
目前這兩個元件仍殘留 Milestone 2 時期的深色網頁風格（`bg-stone-900`、`border-stone-700`）與舊簡稱，於 Milestone 3 一次升級至與主圖板 100% 一致的風格：
- **雕刻胡桃木外框 ＋ 奶油羊皮紙內頁 ＋ 放大版一體化原創 Icon**（木／石／金／僕／軍事盾／勝利盾／聖杯／卷軸）。
- **用語全面對齊中文說明書**：移除殘留的 `VP`、`FP`、`終局`、多餘括號，統一為「勝利點數」「信仰點數」「遊戲結束時」「市集」「教廷開示」。
- **終局計分結算大畫面（`GameOverModal`）**：升級為文藝復興榮耀結算羊皮紙總表，以大圖示分欄列出各家遊戲中分數、領地、角色、投資、軍事排名、剩餘資源與絕罰扣分，並加冕勝者皇冠。

### 5.3 大廳建房升級（`App.tsx`）
- 新增「**遊戲模式**」切換：**基礎版**（直接開局） / **進階版**（開局進行個人獎勵板塊挑選 ＋ 20 張領袖卡私密輪抽）。
- 大廳外框與按鈕同步微調為暖胡桃木＋羊皮紙風格，從進房那刻就進入《輝煌的羅倫佐》桌遊氛圍。

---

## 6. 建議實作順序與驗收檢查清單

### 建議分四階段依序實作
1. **Phase 3A（引擎資料與核心測試）**：建置 `personalBonusTiles.ts`（4 組進階板塊）與 `leaders.ts`（完整 20 張領袖卡），擴充 `types.ts`、`modifiers.ts`、`validators.ts`、`reducers.ts`、`simulator.ts`、`lorenzoGame.ts`（含 `playerView` 防偷看遮罩），補齊 Vitest 測試並全部通過。
2. **Phase 3B（開局輪抽與領袖互動介面）**：實作 `SetupDraftOverlay.tsx`（進階板塊挑選 ＋ 4 輪領袖私密輪抽）與 `LeaderTray.tsx`（領袖手牌、已打出列、打出／啟動／棄牌互動），大廳新增進階模式開關。
3. **Phase 3C（內建圖示說明書與彈窗視覺統一）**：實作 `RulebookDrawer.tsx`（圖示字典／速查／FAQ），將 `DraftPanel.tsx`、`Modals.tsx` 與 `App.tsx` 全面升級為桌遊羊皮紙大圖示風，並完成個人板迷你卡純數值化。
4. **Phase 3D（整合驗證與雙開實測）**：`npm run build` 零錯誤、Vitest 全數通過，實際雙開兩組視窗驗證「進階模式開局輪抽（確認雙方互看不到對方手牌）→ 打出／啟動／棄置領袖 → 內建圖示字典 → 完整結算」。

### Milestone 3 驗收檢查清單
- [x] **等待大廳與隨機抽籤順位**：開房先進入 `LOBBY` 顯示大字房號一鍵複製、精簡「基礎版 / 進階版」切換與即時入座席位；全員到齊由房主啟動對局時，引擎自動**隨機抽籤決定初始行動順位**，依新順位重新配發 `5 / 6 / 7 / 8` 初始金錢，並於進階板塊挑選階段公開抽籤順位且依反向順位挑選。
- [x] **資料完整度**：Vitest 驗證 4 組進階個人獎勵板塊與完整 20 張領袖卡皆為資料驅動，引擎無任何單卡 ID 硬編碼。
- [x] **開局輪抽防誤按與防偷看**：標題精簡為 `領袖卡輪抽 第 X / 3 輪`；選牌採「**點卡預選 → 按下確認保留**」兩段式防誤按機制，且下方「已保留領袖」完整列出卡片名稱、類型、打出條件圖示與能力文字方便搭配評估；`playerView` 單元測試驗證 Player 0 無法讀取 Player 1 的輪抽卡包與未打出領袖手牌。
- [x] **領袖能力全覆蓋測試與棄牌再確認**：涵蓋免塔稅、無視領地軍事門檻、中立棋子 +3、有色骰固定 5、可放已佔格、卡費折抵 3 金、支持教廷 +5 分、立即資源翻倍、設單骰為 6、免費收成／生產、棄牌換 1 個議會特權（含獨立羊皮紙**棄置再確認視窗**防誤觸、精簡移除「私密手牌（僅自己可見）」多餘標題）、以及羅倫佐複製能力，且與沙盒預演／三色高亮完全同步。
- [x] **內建說明書抽屜與首頁入口**：首頁（大廳）與對局中皆可開啟說明書抽屜，內含四大頁籤：**圖示字典**（直接渲染正式 SVG 含閃電符號與新棋子圖示）、**規則與模式**（含基礎版 vs 進階版完整對照說明）、**完整卡片圖鑑**（96 張發展卡＋20 張領袖卡＋21 片絕罰板塊＋5 組個人獎勵板塊，支援顏色／時期／類型篩選與搜尋）、**常見問題**；對局中開啟不中斷當前沙盒預演。
- [x] **全介面美術與用語一致**：`DraftPanel`、`Modals`、`App`、「勢力與紀錄」、個人板純數值迷你卡全面對齊文藝復興羊皮紙大圖示風格與統一中文說明書用語。
- [x] **編譯與測試全綠**：`tsc --noEmit && vite build` 零錯誤、Vitest **31 / 31 全部通過**（既有 19 項 ＋ M3 新增 12 項完整情境與隨機順位測試）。
