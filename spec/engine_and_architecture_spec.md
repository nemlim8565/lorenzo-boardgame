# 《輝煌的羅倫佐》系統架構、資料驅動 Schema 與純函式引擎規格書

| 文件資訊 | 內容 |
| :--- | :--- |
| **適用範圍** | 技術選型、前後端共用純函式引擎（`src/engine/`）、資料驅動 Schema（96 張發展卡與 21 片絕罰板塊）、核心狀態機（FSM）與沙盒預演 |
| **相關規格** | 原始桌遊規則見 [`rules/lorenzo_complete_rules.md`](./rules/lorenzo_complete_rules.md)；等待大廳與領袖卡見 [`advanced_rules_and_lobby_spec.md`](./advanced_rules_and_lobby_spec.md)；連線容錯與行動預約見 [`multiplayer_resilience_and_premove_spec.md`](./multiplayer_resilience_and_premove_spec.md)；視覺與互動見 [`visual_board_spec.md`](./visual_board_spec.md) |

## 1. 系統架構與技術選型

### 1.1 核心技術棧
- **遊戲引擎與連線框架**：`boardgame.io`（搭配 React + TypeScript + Vite），提供 Server 權威狀態驗證、回合與階段控制、房間大廳、`playerView` 私密資訊過濾與 WebSocket 同步。
- **樣式與動效**：Tailwind CSS ＋ `@dnd-kit/core` ＋ `framer-motion` ＋ 自製原創像素／向量 SVG 圖示（`src/client/components/icons/`）。
- **單元與整合測試**：Vitest，涵蓋純函式引擎、96 卡全場 6 輪模擬、`boardgame.io` 權威結算、AI Bot 壓力測試與連線容錯。

### 1.2 前後端共用純函式引擎（Isomorphic Engine）
所有規則檢核、點數計算、效果解析與預演必須抽離為**零外部依賴的純函式模組（`src/engine/`）**：
- **Server 端**：執行正式 Move 並寫入權威 `GameState`。
- **Client 端**：直接呼叫同一套引擎執行「沙盒預演（Dry-Run）」與「全圖板三色可去格掃描」，確保前端試算與後端結算 100% 一致。

### 1.3 私密連線部署方案
- **自架方案**：打包為單一 Docker Container（Node.js 同時託管前端靜態檔與 WebSocket Server），透過 Cloudflare Tunnel 或 Tailscale Funnel 提供 HTTPS 存取。
- **雲端託管**：可部署於輕量雲端主機（如 `e2-micro`）或 Render / Railway / Fly.io 等 PaaS 平台。
- **私密房間保護**：不開放公開房間列表，透過房號與邀請連結（`?join=房號`）進入。

## 2. 資料驅動架構與四大核心防線

### 2.1 四大核心架構防線
1. **零單卡硬編碼（Data-Driven）**：全遊戲 96 張發展卡、21 片絕罰板塊、20 張領袖卡與 5 組個人獎勵板塊皆以 TypeScript Discriminated Unions 定義於資料模組，禁止針對單卡 ID 撰寫 `if/else`；所有效果統一由 `EffectResolver` 與 `ModifierPipeline` 解析。
2. **LIFO 連鎖動作堆疊（Action Stack）**：拿卡或啟動能力觸發的連鎖（如免費收成、免費高塔、議會特權）以 `unshift` 推入 `pendingActions` 堆疊頂端，暫停回合移交直到堆疊清空。
3. **生產暫存區（Production Buffer）**：執行生產（Production）時，個人獎勵板塊與所有符合點數的黃色建築卡視為**同時發動**。產出的資源先寫入暫存區，**不可用來支付同一輪其他建築的轉換費用**，所有建築確認完畢後才統一合併進 `player.resources`。
4. **行動點數修正管線（Modifier Pipeline）**：所有行動點數計算抽離為獨立純函式 `calculateActionValue(state, playerId, actionContext)`，依序疊加基礎值、僕人加點、角色卡永久修正、領袖卡修正、大行動格 `-3` 懲罰與絕罰板塊扣減。

### 2.2 核心模組分層
```text
src/
├── engine/                   # 零外部依賴純函式引擎（前後端共用）
│   ├── types.ts              # GameState、Discriminated Union 型別（CardEffect / ExcommunicationEffect / LeaderEffect）
│   ├── cards.ts              # 基礎版完整 96 張繁體中文發展卡（4 色 × 3 時期 × 8 張，對齊官方 #1～#96）
│   ├── excommunications.ts   # 基礎版完整 21 片繁體中文教廷絕罰板塊（3 時期 × 7 片）
│   ├── personalBonusTiles.ts # 基礎與 4 組進階個人獎勵板塊
│   ├── leaders.ts            # 20 張歷史領袖卡資料驅動定義
│   ├── modifiers.ts          # ModifierPipeline（點數修正、2:1 僕人、折扣池、第 1 時期減產懲罰）
│   ├── validators.ts         # 五大行動格、紫卡雙付款、彈性折扣、市場禁令、免費高塔行動檢核
│   ├── reducers.ts           # EffectResolver、LIFO Action Stack、Production Buffer、教廷報告與終局計分
│   └── simulator.ts          # 沙盒預演（simulateAction）與全圖板三色高亮掃描（scanBoardHighlights）
├── game/
│   └── lorenzoGame.ts        # boardgame.io Game 橋接（全 Move client: false、playerView 遮罩）
└── server/
    ├── index.ts              # boardgame.io Server、HTTP API、斷線攔截器與雙憑證驗證
    ├── botManager.ts         # AI Bot 生命週期與斷線接管管理
    └── roomGc.ts             # 閒置／空房自動垃圾回收（Room GC）
```

## 3. 核心資料模型（TypeScript Interfaces）

### 3.1 遊戲狀態與基礎型別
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
  hostPlayerId?: string;              // 預設 '0'；原房主於 LOBBY 離開或斷線時動態移交
  joinedPlayerIds: string[];
  settings: RoomSettings;
  period: 1 | 2 | 3;
  round: 1 | 2 | 3 | 4 | 5 | 6;
  phase: GamePhase;
  turnOrder: string[];                // 玩家 ID 陣列（同時作為終局平手判定依據）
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

export interface PendingAction {
  id: string;
  playerId: string;
  type:
    | 'COUNCIL_PRIVILEGE'   // 選擇 N 個不重複議會特權
    | 'BONUS_TOWER_ACTION'  // 免費拿取指定顏色／任意顏色高塔卡
    | 'BONUS_HARVEST'       // 免費執行指定點數收成
    | 'BONUS_PRODUCTION'    // 免費執行指定點數生產
    | 'PRODUCTION_CHOICE'   // 選擇各建築卡的資源轉換方案
    | 'VATICAN_DECISION';   // 信仰達標時選擇支持教會或承受絕罰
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

### 3.2 發展卡與絕罰板塊資料驅動 Schema
- **`CardEffect` 聯集型別（涵蓋官方 `#1`～`#96` 全部 96 張發展卡）**：
  - `gain_resources`：獲得指定資源包（自動套用第 1 時期減產懲罰）。
  - `council_privilege`：推入 `COUNCIL_PRIVILEGE`（支援 1～3 個不重複特權）。
  - `convert`：黃色建築卡轉換方案陣列 `options: ConvertOption[]`（支援單選或雙方案二選一，可產出資源或議會特權）。
  - `gain_per_card`：依持有特定顏色卡片張數倍增給予資源／勝利點數。
  - `gain_per_resource`：依資源門檻步進給分（如每 2 點軍事 +1 勝利點數）。
  - `permanent_action_modifier`：角色卡永久行動點數修正與可選卡費折扣（固定折扣 `fixed` 或彈性選擇折扣 `choice`）。
  - `no_tower_floor_bonus`：永久無法領取高塔 3、4 樓圖板格獎勵。
  - `bonus_tower_action`：觸發 `BONUS_TOWER_ACTION`（指定顏色／任意色、基礎點數、可選折扣）。
  - `bonus_harvest` / `bonus_production`：觸發 `BONUS_HARVEST` / `BONUS_PRODUCTION`（指定基礎點數）。
- **`ExcommunicationEffect` 聯集型別（21 片教廷絕罰板塊）**：
  - **第 1 時期（7 片）**：`ex_1_1` 軍備裁減（獲軍事 `-1`）、`ex_1_2` 教會什一稅（獲金錢 `-1`）、`ex_1_3` 僕役流失（獲僕人 `-1`）、`ex_1_4` 建材短缺（獲木／石各 `-1`）、`ex_1_5` 農事歉收（收成 `-3`）、`ex_1_6` 工坊怠工（生產 `-3`）、`ex_1_7` 神恩消退（有色骰黑／白／橘基礎點數 `-1`，中立成員與免費連鎖不受影響）。
  - **第 2 時期（7 片）**：`ex_2_1`～`ex_2_4` 四色高塔各對應拿卡點數 `-4`、`ex_2_5` 逐出市集（禁止進入市集）、`ex_2_6` 僕役加價（僕人加點改為 `2:1`）、`ex_2_7` 遲緩受罰（每輪跳過首次行動，於本輪其他玩家行動完後補行）。
  - **第 3 時期（7 片，遊戲結束時扣分）**：`ex_3_1` 抹除名望（藍卡不計分）、`ex_3_2` 沒收投資（紫卡不計分）、`ex_3_3` 收回封地（綠卡不計分）、`ex_3_4` 榮耀課稅（既有每 5 勝利點數扣 1）、`ex_3_5` 反戰譴責（每 1 軍事點數扣 1）、`ex_3_6` 奢華建築罰金（每張建築卡費用中每 1 木／1 石各扣 1）、`ex_3_7` 財富沒收（每 1 剩餘基礎資源扣 1）。

## 4. 主迴圈狀態機（FSM）與引擎檢核規則

### 4.1 初始設置、人數差異與分時期發牌
- **基本參數**：2～4 人；共 3 時期 × 2 輪（合計 6 輪）；每位玩家每輪 4 枚家族成員（黑、白、橘對應公用骰，中立恆為 0）。
- **初始資源**：固定 2 木頭、2 石頭、3 僕人；金錢依隨機開局順位發放 `5 / 6 / 7 / 8` 金錢；勝利／軍事／信仰點數歸零。
- **人數差異**：2 人局關閉收成／生產大行動格且市集僅開前 2 格；3 人局開放大行動格但市集僅開前 2 格；4 人局全面開放。
- **分時期牌庫（`decks: Record<CardColor, Record<Period, string[]>>`）**：四色 × 三時期各 8 張獨立洗牌；第 1–2 輪翻時期 1、第 3–4 輪翻時期 2、第 5–6 輪翻時期 3，整局 6 輪共翻開全部 96 張零重複。

### 4.2 狀態機主迴圈
1. **`LOBBY` → `SETUP_DRAFT`**：等待全員入座開局；進階模式依序執行反向順位挑選個人獎勵板塊與 4 輪領袖私密輪抽（詳見 `advanced_rules_and_lobby_spec.md`）。
2. **`ROUND_START`**：翻開當時期 16 張發展卡填入四座高塔、擲黑／白／橘三骰、歸還全部家族成員、重置每輪限用一次的領袖狀態。
3. **`ACTION`**：依 `turnOrder` 循環行動至全場成員放置完畢。單回合內包含 1 次主行動（放棋並清空 `pendingActions`）＋ 任意次數領袖自由行動。
4. **`VATICAN_REPORT`（第 2、4、6 輪結束）**：
   - 信仰門檻：第 1 時期 `3`、第 2 時期 `4`、第 3 時期 `5`。
   - 未達門檻者強制承受當時期絕罰；達標者推入 `VATICAN_DECISION`，可選「支持教會」（信仰歸零並依官方對照表領取勝利點數）或「拒絕支持」（承受絕罰）。
   - **第 6 輪（時期 3）邊界規則**：依官方英文規則書（`Lorenzo_Rules_EN_v3` p.10），第 3 時期承受絕罰後，仍須結算剩餘信仰軌對應勝利點數並將信仰歸零（但不觸發西斯都四世支持加分）。
5. **`ROUND_END`**：清空高塔剩餘卡片；依 `councilPalace` 由左至右首次出現順序重排下一輪 `turnOrder`（未進議會者維持原相對順位）；第 6 輪結束轉入 `GAME_OVER`。

### 4.3 五大行動區檢核與關鍵官方校對規則
| 行動區域 | 需求點數 | 容量與同色限制 | 費用與結算重點 |
| :--- | :--- | :--- | :--- |
| **高塔（1～4 樓）** | `1 / 3 / 5 / 7` | 每層限 1 枚；同塔不可放 2 枚同玩家有色成員 | 塔內已有任一成員（含中立進入）須先付 **3 金錢塔稅**；扣款順序嚴格為「**先扣塔稅 → 領 3/4 樓格獎 → 再扣卡費**」（格獎不可付塔稅，但可用於付卡費或領地／投資軍事門檻）；每色上限 6 張；領地卡檢核軍事門檻 `0/0/3/7/12/18`（不消耗） |
| **收成（Harvest）** | 至少 `1` | 左格限 1、右大格無限（2 人局關閉）；同區不可 2 枚同玩家有色成員 | 大格套用 `-3` 點數懲罰；觸發個人獎勵板塊 ＋ 所有達標領地卡 |
| **生產（Production）** | 至少 `1` | 同收成 | 大格套用 `-3` 點數懲罰；觸發個人獎勵板塊 ＋ 所有達標建築卡（套用 Production Buffer） |
| **市集（Market）** | 至少 `1` | 每格限 1（未滿 4 人僅開前 2 格）；無同色限制 | 格 1：`5 金`；格 2：`5 僕`；格 3：`3 軍 + 2 金`；格 4：`2 個不同議會特權` |
| **議會宮殿（Council）** | 至少 `1` | 無上限；無同色限制 | 獲得 `1 金 + 1 議會特權`（5 選 1：`1木1石｜2僕｜2金｜2軍｜1信`），決定下輪順位 |

### 4.4 遊戲結束計分（`GAME_OVER`）
- **領地卡（綠）**：3 / 4 / 5 / 6 張得 `1 / 4 / 10 / 20` 分。
- **角色卡（藍）**：1 / 2 / 3 / 4 / 5 / 6 張得 `1 / 3 / 6 / 10 / 15 / 21` 分。
- **投資卡（紫）**：加總所有紫色卡之遊戲結束分數。
- **軍事排名**：第 1 名 `+5`、第 2 名 `+2`；第 1 名平手皆得 `+5` 且取消第 2 名獎勵；第 2 名平手皆得 `+2`。
- **剩餘資源**：`Math.floor((木頭 + 石頭 + 僕人 + 金錢) / 5)`。
- **第 3 時期絕罰扣分**：資料驅動結算 `excommunicationPenaltyVp`。
- **總分平手判定**：依第 6 輪結束後之回合順位較前者獲勝（不並列）。

## 5. 純函式引擎模組詳規

1. **`modifiers.ts`**：
   - `calculateActionValue` 同時支援一般派棋與免費連鎖行動（`overrideBaseValue`）。
   - `getTowerCardDiscounts` 彙整固定折扣與彈性折扣池（**僅折抵卡費，不可折抵 3 金塔稅**）。
   - `applyResourceGainPenalties` 於每次資源入帳套用第 1 時期減產絕罰（最低扣至 0）。
2. **`validators.ts`**：
   - 支援投資卡雙付款（`ventureCostChoice: 'resource' | 'military'`）、彈性折扣分配檢核、市集禁令（`ex_2_5`）與免費高塔行動檢核（`validateBonusTowerAction`：不派棋、不受佔格與同塔有色限制，但塔內有人仍須付 3 金塔稅）。
3. **`reducers.ts`**：
   - **連鎖結算排序**：`resolveImmediateEffects` 先完整入帳立即資源，再將待辦連鎖排序使 `COUNCIL_PRIVILEGE` 優先於 `BONUS_TOWER_ACTION` / `BONUS_HARVEST` / `BONUS_PRODUCTION`。
   - **整步快照回溯（`turnUndoSnapshot`）**：`placeWorker` 觸發連鎖時於伺服器端保存該步前快照（`playerView` 隱藏快照內容，僅回傳 `canUndoMainAction`），免費高塔／收成／生產彈窗可直接呼叫 `Undo` 完整回溯卡牌、資源、塔稅、僕人與棋子。
   - **主動跳過回合（`passTurnWhenStuck`）**：當玩家所有可用成員（含投入全部僕人）皆無法進入議會宮殿時，允許主動棄置 1 枚成員（優先中立、其次骰點最低）跳過本回合，不自動跳過以保留先棄領袖卡救場空間。
   - **遲緩受罰（`ex_2_7`）**：於 `startRound` 與 `advanceTurnOrPhase` 偵測 `skippedFirstTurnThisRound`，跳過該輪首動並於輪末補行。
4. **`simulator.ts`**：
   - `simulateAction(state, playerId, draft)`：直接對 `placeWorker` 執行不可變沙盒預演。
   - `scanBoardHighlights(state, playerId, workerColor)`：掃描全圖板所有行動格（對投資卡同時評估雙付款），輸出 `green`（直接可去）、`yellow`（含精確 `minServantsNeeded`，自動考量 2:1 僕人絕罰）、`gray`（附繁中 `reasons`）。
