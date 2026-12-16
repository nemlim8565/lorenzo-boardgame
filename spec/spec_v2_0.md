# 《輝煌的羅倫佐》（Lorenzo il Magnifico）線上連線版開發規格書（Spec v2.0）

| 文件資訊 | 內容 |
| :--- | :--- |
| **目標遊戲** | 《輝煌的羅倫佐》（基礎版 ＋ 進階規則：個人獎勵板塊、領袖卡） |
| **使用情境** | 僅限朋友間私密連線遊玩（2～4 人），支援即時語音開黑與跨日中斷續玩 |
| **文件用途** | 作為專案根目錄 `SPEC.md`，直接提供 AI 編程工具進行架構設計、狀態機實作與測試驗證 |

---

## 1. 系統架構與技術選型

### 1.1 推薦技術棧
* **核心遊戲引擎與同步框架**：`boardgame.io`（搭配 React + TypeScript + Vite）
  * 內建 Server 權威狀態驗證（防狀態不同步）、回合切換、房間大廳、Undo 歷史堆疊，以及開局領袖手牌的私密資訊過濾（`playerView`）。
* **樣式與視覺素材**：Tailwind CSS ＋ 免費開源圖示庫（Lucide Icons / Game-icons.net）。卡片與圖板採**高辨識度色塊排版＋向量圖示**，不依賴實體掃描圖。
* **單元測試**：Vitest（確保規則引擎純函式可快速驗證）。
* **持久化儲存**：SQLite（如 `better-sqlite3`）或檔案系統 JSON Snapshot，確保伺服器重啟與隔日續玩不掉檔。

### 1.2 前後端共用引擎原則（Isomorphic Engine）
所有規則檢核、點數計算與效果解析必須抽離為**零外部依賴的純函式模組（`/src/engine`）**：
* **Server 端**：執行正式 Move 並寫入權威 `GameState`。
* **Client 端**：直接呼叫同一套引擎執行「沙盒預演（Dry-Run）」與「可去格子掃描高亮」，確保前端試算結果與後端結算 100% 一致。

### 1.3 私密連線部署方案
* **方案 A（自架免費）**：打包為單一 Docker Container（Node.js 同時託管前端靜態檔與 WebSocket Server），透過 **Cloudflare Tunnel** 或 **Tailscale Funnel** 產出 HTTPS 網址。
* **方案 B（雲端託管）**：部署於 Render / Railway / Fly.io 等 PaaS 平台。
* **私密存取保護**：開房時房主可設定**房間代碼＋通關密碼**，不開放公開房間列表。

---

## 2. 資料驅動架構與資料建置原則

### 2.1 四大核心架構防線（AI 寫程式必守規則）
1. **資料驅動（Data-Driven）**：全遊戲包含 96 張發展卡、21 片懲罰板塊、20 張領袖卡與多組獎勵板塊。**禁止針對單張卡片撰寫硬編碼 `if/else`**；所有卡片統一定義於 JSON 資料檔，由通用的 `EffectResolver` 與 `ModifierPipeline` 解析執行。
2. **連鎖動作堆疊（Action Stack）**：拿卡或啟動能力常觸發連鎖（例如：立即效果觸發「免費執行點數 4 收成」→ 又給予「2 個不同的議會特權」）。引擎必須透過 `pendingActions` 堆疊暫停回合切換，直到堆疊清空才移交行動權。
3. **生產暫存區（Production Buffer）**：執行生產（Production）時，所有符合點數的黃色建築卡視為**同時發動**。從建築 A 產出的資源必須先寫入暫存區，**不可用來支付同一輪建築 B 的轉換費用**，所有建築確認完畢後才統一合併進玩家資源庫。
4. **行動點數修正管線（Modifier Pipeline）**：將行動力計算抽離為獨立純函式 `calculateActionValue(state, playerId, actionContext)`，依序疊加「骰子基礎值 ＋ 僕人加點 ＋ 角色卡永久修正 ＋ 領袖卡效果 － 大格懲罰（-3） － 懲罰板塊扣減」。

### 2.2 資料建置策略（Clean ETL）
* **先獨立設計 Schema**：完全依照本規格書設計現代 TypeScript 型別（如 Discriminated Unions 定義 `CardEffect`），不沿用任何外部舊專案的程式結構或命名。
* **一次性數據轉譯**：於 Milestone 2 導入完整卡牌時，僅擷取客觀遊戲數值並翻譯為繁體中文填入自有 Schema，經型別驗證與單元測試校對後即完成資料建置。

---

## 3. 核心資料模型（TypeScript Interfaces）

```typescript
export type ResourceType = 'wood' | 'stone' | 'servant' | 'coin' | 'vp' | 'military' | 'faith';
export type CardColor = 'territory' | 'character' | 'building' | 'venture'; // 綠、藍、黃、紫
export type DieColor = 'black' | 'white' | 'orange' | 'neutral';

export type GamePhase =
  | 'LOBBY'
  | 'SETUP_DRAFT'     // 進階模式：個人獎勵板塊挑選 ＋ 領袖卡輪抽
  | 'ROUND_START'     // 翻開新卡、擲三顆骰子、回收工人
  | 'ACTION'          // 玩家輪流放置工人與執行領袖行動
  | 'VATICAN_REPORT'  // 第 2、4、6 輪結束：檢查信仰門檻
  | 'ROUND_END'       // 清塔、依議會宮殿重排下輪順位
  | 'GAME_OVER';      // 終局計分與結算

export interface RoomSettings {
  useAdvancedRules: boolean;          // 開啟進階獎勵板塊與領袖卡輪抽
  timerMode: 'NONE' | 'TURN_BANK';    // 無計時（純累計提示）或 回合制＋時間銀行
  baseTurnSeconds: number;            // 預設 90 秒
  initialTimeBankSeconds: number;     // 預設 600 秒（10 分鐘）
  periodTimeBankBonusSeconds: number; // 每進入新時期補充 180 秒
  extendSeconds: number;              // 延長按鈕單次增加 60 秒
  maxExtendsPerTurn: number | null;   // 預設 2 次，null 代表無上限
  showLiveEstimatedScore: boolean;    // 建房可選：是否顯示即時預估終局分數
  passcode?: string;                  // 私密房間密碼
}

export interface PlacedWorker {
  playerId: string;
  workerColor: DieColor;
  actionValue: number;
}

export interface TowerFloor {
  floor: 1 | 2 | 3 | 4;
  requiredValue: 1 | 3 | 5 | 7;
  cardId: string | null;
  worker: PlacedWorker | null;
  floorBonus?: Partial<Record<ResourceType, number>>;
}

export interface GameState {
  matchId: string;
  settings: RoomSettings;
  period: 1 | 2 | 3;
  round: 1 | 2 | 3 | 4 | 5 | 6;
  phase: GamePhase;
  turnOrder: string[];                // 玩家 ID 陣列（同時作為平手判定依據）
  currentPlayerIndex: number;
  dice: Record<'black' | 'white' | 'orange', number>;
  towers: Record<CardColor, TowerFloor[]>; // 索引 0 (1樓) 至 3 (4樓)
  boardSpaces: {
    harvestSingle: PlacedWorker | null;
    harvestMulti: PlacedWorker[];          // 2人局停用，套用 -3 點數懲罰
    productionSingle: PlacedWorker | null;
    productionMulti: PlacedWorker[];       // 2人局停用，套用 -3 點數懲罰
    councilPalace: PlacedWorker[];         // 依放置先後排序，決定下輪順位
    market: (PlacedWorker | null)[];       // 長度 4；2～3 人局僅開放索引 0, 1
  };
  excommunicationTiles: [string, string, string]; // 時期 1, 2, 3 板塊 ID
  pendingActions: PendingAction[];    // 連鎖獎勵、議會特權、生產確認堆疊
  players: Record<string, PlayerState>;
  actionLog: ActionLogEntry[];
}

export interface PlayerState {
  id: string;
  name: string;
  color: 'red' | 'blue' | 'green' | 'yellow';
  resources: Record<ResourceType, number>;
  availableWorkers: DieColor[];
  cards: Record<CardColor, string[]>; // 存放 cardId，每色上限 6 張
  excommunicatedPeriods: (1 | 2 | 3)[];
  personalBonusTileId: string;
  leaders: LeaderInstance[];          // 進階模式：手牌對他家隱藏
  timeBankRemaining: number;
}

export interface PendingAction {
  id: string;
  playerId: string;
  type:
    | 'COUNCIL_PRIVILEGE'   // 選擇 N 個不重複議會特權
    | 'BONUS_TOWER_ACTION'  // 免費拿取指定顏色／任意顏色高塔卡
    | 'BONUS_HARVEST'       // 免費執行指定點數收成
    | 'BONUS_PRODUCTION'    // 免費執行指定點數生產
    | 'PRODUCTION_CHOICE'   // 選擇各建築卡的資源轉換方案
    | 'VATICAN_DECISION';   // 信仰達標時選擇支持教會或承受懲罰
  payload: Record<string, unknown>;
}

export interface ActionDraft {
  workerColor: DieColor;
  target: ActionTarget;
  servantsSpent: number;
  ventureCostChoice?: 'resource' | 'military';
  discountAllocations?: Partial<Record<ResourceType, number>>;
  productionChoices?: Record<string, number | null>;
}

export interface SimulationResult {
  isValid: boolean;
  blockingReasons: string[];
  minServantsNeeded: number | null;
  actionValueBreakdown: {
    baseDie: number;
    servants: number;
    modifiers: { source: string; delta: number }[];
    finalValue: number;
    requiredValue: number;
  };
  resourceDelta: Partial<Record<ResourceType, number>>;
  triggeredCardIds: string[];
  willTriggerPendingActions: string[];
}
```

---

## 4. 完整遊戲規則與狀態機（FSM）

### 4.1 基本參數、初始設置與人數差異

| 項目 | 規則規格 |
| :--- | :--- |
| **玩家人數與長度** | 2～4 人；共 **3 個時期（Periods）**，每時期 **2 輪（Rounds）**，合計 **6 輪** |
| **家族成員（工人）** | 每位玩家每輪擁有 4 枚：黑、白、橘各 1 枚（數值對應當輪三顆公用骰），以及無色中立成員 1 枚（基礎數值恆為 0） |
| **初始資源** | 每位玩家固定獲得：**2 木頭、2 石頭、3 僕人**；金錢依隨機開局順位發放：**第 1 順位 5 元、第 2 順位 6 元、第 3 順位 7 元、第 4 順位 8 元** |
| **初始軌道** | 勝利點數（VP）、軍事點數（MP）、信仰點數（FP）皆位於 0 |
| **懲罰板塊設置** | 開局從第 1、2、3 時期懲罰板塊池各隨機抽出 1 片公開放置於教會軌對應位置 |
| **人數差異規則** | **2 人局**：關閉收成與生產右側「大行動格」；市場僅開放前 2 格。<br>**3 人局**：開放大行動格；市場僅開放前 2 格。<br>**4 人局**：全面開放所有行動格與全部 4 格市場。 |

### 4.2 主迴圈狀態機（FSM）

1. **`SETUP_DRAFT`（僅進階模式執行）**
   * **個人獎勵板塊**：依反向初始順位輪流挑選 1 塊。
   * **領袖卡輪抽**：每人發 4 張領袖卡（僅本人可見），同步挑選 1 張保留並將剩餘傳給下家，重複至每人持有 4 張。
2. **`ROUND_START`（每輪開始）**
   * 依當前時期（1／2／3），由四色發展卡庫頂端各翻開 4 張卡，由 1 樓至 4 樓填入對應高塔。
   * 擲黑、白、橘三顆六面骰，更新全場對應有色成員的基礎點數。
   * 歸還所有玩家 4 枚家族成員，並重置「每輪限用一次」的已打出領袖卡狀態。
   * 若為第 3、5 輪且啟用時間銀行，補充時間銀行秒數；同時清除上一輪的 Undo 歷史。
3. **`ACTION`（玩家輪流行動）**
   * 依 `turnOrder` 循環行動，直至全場所有玩家的 4 枚成員皆放置完畢（共 `玩家人數 × 4` 次主行動）。
   * 單回合內可執行：**1 次主行動**（放置 1 枚成員並清空所有 `pendingActions`）＋ **任意次數領袖行動**。
   * 放置成員前可支付任意數量僕人，預設以 **1:1** 提升本次行動點數。
4. **`VATICAN_REPORT`（僅第 2、4、6 輪結束後觸發）**
   * 信仰門檻：**第 1 時期 3 FP、第 2 時期 4 FP、第 3 時期 5 FP**。
   * **FP 未達門檻**：強制承受當時期懲罰板塊，FP 保持不變。
   * **FP 已達門檻**：推入 `VATICAN_DECISION`，選擇「支持教會」（FP 歸零並依對照表領取 VP）或「拒絕支持」（保留 FP 但承受懲罰）。
5. **`ROUND_END`（輪次結束）**
   * 移除四座高塔上所有未被拿取的卡片。
   * **重排回合順位**：掃描 `councilPalace`，由左至右取每位玩家「首次出現」順序作為新順位前段；未進入議會宮殿者維持原本相對順位排在後方。
   * 若 `round === 6` 轉入 `GAME_OVER`，否則 `round += 1` 回到 `ROUND_START`。

### 4.3 行動區域與檢核表

| 行動區域 | 需求點數 | 容量限制 | 同色家族限制 | 費用與結算規則 |
| :--- | :--- | :--- | :--- | :--- |
| **高塔（1～4 樓）** | 1 樓：1<br>2 樓：3<br>3 樓：5<br>4 樓：7 | 每層限 1 枚 | 同座高塔內**不可**放 2 枚同玩家的「有色」成員（中立成員不受限） | 1. 若該塔已有任一玩家成員，須額外支付 **3 金錢（塔稅）**。<br>2. 3 樓與 4 樓提供圖板格立即資源獎勵。<br>3. 檢查該色個人槽位是否小於 6 張；拿取**領地卡**須檢核軍事門檻（第 1～6 張依序為 **0 / 0 / 3 / 7 / 12 / 18**，達標即可、不消耗軍事點數）。<br>4. 支付卡費並立即結算卡片上方效果。 |
| **收成（Harvest）** | 至少 1 | 左格限 1 枚；右大格無限（2 人局關閉） | 同區**不可**放 2 枚同玩家的「有色」成員 | 1. 放右側大格套用 **-3 點數懲罰**（扣減後須至少為 1）。<br>2. 觸發個人獎勵板塊收成效果 ＋ 所有啟動點數小於等於最終點數的綠色領地卡。 |
| **生產（Production）** | 至少 1 | 左格限 1 枚；右大格無限（2 人局關閉） | 同區**不可**放 2 枚同玩家的「有色」成員 | 1. 放右側大格套用 **-3 點數懲罰**（扣減後須至少為 1）。<br>2. 觸發個人獎勵板塊生產效果 ＋ 所有符合點數的黃色建築卡（轉換型由玩家自選，產出入暫存區不可當次消耗）。 |
| **市場（Market）** | 至少 1 | 每格限 1 枚（未滿 4 人僅開前 2 格） | 無限制 | 格 1：5 金錢<br>格 2：5 僕人<br>格 3（4 人）：3 軍事點數 ＋ 2 金錢<br>格 4（4 人）：2 個**不同種類**的議會特權 |
| **議會宮殿（Council）** | 至少 1 | 無上限（依序排隊） | 無限制 | 獲得 **1 金錢 ＋ 1 個議會特權**，並影響下輪順位 |

**議會特權（Council Privilege）5 選 1 清單**：
① 1 木頭 ＋ 1 石頭 ｜ ② 2 僕人 ｜ ③ 2 金錢 ｜ ④ 2 軍事點數 ｜ ⑤ 1 信仰點數。

### 4.4 終局計分規則（`GAME_OVER`）

| 計分項目 | 計算公式 |
| :--- | :--- |
| **領地卡（綠）** | 0～2 張：0 VP；3 / 4 / 5 / 6 張分別得 **1 / 4 / 10 / 20 VP** |
| **角色卡（藍）** | 1 / 2 / 3 / 4 / 5 / 6 張分別得 **1 / 3 / 6 / 10 / 15 / 21 VP** |
| **投資卡（紫）** | 加總所有已拿取紫色投資卡下方的終局 VP |
| **軍事排名** | 第 1 名 **+5 VP**，第 2 名 **+2 VP**。若第 1 名平手，平手者皆得 5 VP 且**取消第 2 名獎勵**；若第 2 名平手，平手者皆得 2 VP |
| **剩餘資源** | `Math.floor((木頭 + 石頭 + 僕人 + 金錢) / 5)` |
| **總分平手判定** | 總分相同時，第 6 輪結束時**回合順位較前者**獲勝 |

---

## 5. 核心互動與體驗優化（UX 規格）

1. **沙盒預演與確認鍵（Draft & Dry-Run）**：點擊工人與目標格後進入本地預演面板，可調整僕人數量、付款方案與生產選項，即時顯示點數拆解公式、資源增減（Delta）與阻塞原因，條件全數通過才亮起「確認執行」。
2. **選工人三色自動高亮**：選取工人時自動掃描全圖板，以綠框（直接可去）、黃框（補僕人可去，附 `+N 僕` 徽章）、灰暗（不可去，懸停顯示原因）標示。
3. **遊戲內建說明書（Side Drawer）**：不中斷當前預演狀態的側邊抽屜，含速查分頁、圖示字典（兼全卡片 Hover Tooltip）、常見爭議 FAQ，以及圖板各區 `?` 情境跳轉按鈕。
4. **計時、防閒置與延長機制**：支援「無計時」或「回合 90 秒 ＋ 10 分鐘時間銀行」；提供 `+60 秒` 延長按鈕、倒數 20 秒兩段式提醒、全域暫停；**逾時嚴禁自動亂放工人**，改由房主決定延長、暫停或強制跳過。
5. **安全悔棋（Safe Undo）**：未跨越隨機揭露點（新輪翻牌擲骰／輪抽傳牌）前，允許單人即時回溯或跨回合請求下家同意回溯。
6. **存檔續玩與開黑輔助**：支援自動持久化存檔、房主匯出／匯入 JSON 存檔開房、第 2/4/6 輪教會預警徽章、`Alt + 點擊` 圖板 Ping 標記、可開關預估終局總分表，以及結構化戰報。
7. **觀戰模式與即時觀戰人數**：首頁加入區提供「觀戰」入口（滿房亦提供「立即觀戰」引導），透過 `boardgame.io` 無 `playerID` 連線實現唯讀旁觀與 `playerView` 防作弊遮罩；大廳與頂部列即時顯示觀戰人數，並支援觀戰者切換任意玩家個人板視角與自動跟隨（詳見 [spectator_mode_spec.md](./spectator_mode_spec.md)）。

---

## 6. 分階段開發里程碑總覽

* **Milestone 1（核心引擎與連線骨架 MVP）**：建立專案、6 輪 FSM、四大行動格驗證、塔稅、僕人加點、教會報告、終局計分、單元測試與 16 張 Mock 卡可完整跑完 2～4 人連線局。
* **Milestone 2（完整基礎版資料、連鎖堆疊與預演高亮）**：導入 96 張發展卡與 21 片懲罰板塊、實作 `PendingAction` 堆疊、生產暫存區、沙盒預演面板與三色自動高亮。
* **Milestone 3（進階規則與內建說明書）**：實作個人獎勵板塊挑選、20 張領袖卡私密輪抽與特殊覆蓋、側邊說明書抽屜與 Tooltip。
* **Milestone 4（開黑打磨與結案定案）**：
  * 已具備或替代完成：離線／超時 AI 代管機制、連鎖階段整步快照 `Undo`、教廷報告門檻與絕罰提示、可點擊預覽卡片之行動紀錄。
  * 明確不採納／暫不提供：JSON 存檔續玩、圖板 Ping、預估終局總分表。
  * **新增開黑體驗打磨（已實作）**：① 輪到自己時播放極輕柔 Web Audio 木棋落子聲（低音量防驚嚇，頂部列可一鍵靜音）＋ 瀏覽器分頁標題切換為 `【輪到你！】輝煌的羅倫佐`；② 等待大廳與頂部列一鍵「複製邀請連結（`?join=房號`）」，首頁自動帶入房號；③ 主圖板以柔和金圈高亮「上一動落子」位置；④ 結算畫面房主可一鍵「原班人馬再戰一局」，同房玩家即時出現「跟隨進入新局」按鈕。