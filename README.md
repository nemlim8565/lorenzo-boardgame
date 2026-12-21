# 輝煌的羅倫佐（Lorenzo il Magnifico）線上多人桌遊

基於 **React 18 + TypeScript 5 + boardgame.io** 打造的文藝復興經典德式策略桌遊《輝煌的羅倫佐》（*Lorenzo il Magnifico*）線上多人對戰版本。支援 **2～4 人**基礎／進階規則、完整 **《文藝復興家族（Houses of Renaissance）》2～5 人擴充**、**四階 AI 電腦對手（含神經網路 MLP 宗師難度）** 與 **即時觀戰模式**。

---

## 主要特色

### 完整原版基礎規則與進階機制
- **完整 96 張發展卡**：涵蓋領地（綠）、建築（黃）、角色（藍）、投資（紫）4 色 × 3 時期 × 每時期 8 張，完整支援立即／永久效果、收成／生產連鎖、雙付款選項與條件折扣。
- **21 片絕罰板塊與教廷開示**：第 1～3 時期各 7 片教會懲罰板塊；每時期末進行教廷開示（Vatican Report），支援宣告支持教會或接受絕罰。
- **進階模式**：
  - **20 張基礎歷史領袖卡**：開局私密輪抽，支援永久效果、每輪主動能力與棄牌換取議會特權。
  - **非對稱個人獎勵板塊**：開局依反向初始順位輪流挑選。
- **完整計分軌與終局結算儀式**：即時追蹤勝利點數（VP）、軍事點數（上限 25）與信仰點數（上限 15），第 6 輪結束後以動畫儀式呈現完整得分明細與名次。

### 《文藝復興家族（Houses of Renaissance）》完整擴充
- **支援 5 人對局（粉紅玩家）**：可於大廳一鍵開啟擴充，並自選領袖牌庫模式（基礎 20 張／擴充 20 張／混合 40 張）。
- **10 大家族板塊與開局連鎖拍賣**：完整實作各大家族專屬能力與起始資源競標（含科隆納棕棋、德拉羅維雷特殊信仰板塊、斯福爾扎公開領袖等機制）。
- **第 5 座特殊高塔與 48 張特殊發展卡（`#97`–`#144`）**：新增特殊標記供應堆（30 個）、議會特權升級為 6 選 1、每輪向右輪替覆蓋基礎高塔的「適應板塊」、20 位擴充新領袖（含領袖行動格）與 3 片新絕罰板塊。

### 四階 AI 電腦對手系統（含神經網路 MLP 引擎）
- **伺服器端託管機器人**：房主可在大廳自由新增／移除單一電腦、一鍵補滿空席，並個別設定難度、流派性格（均衡執政、領地收成、工坊生產、名士投資、虔誠修道）與思考速度。
- **四階校準難度**：提供 **見習（Easy）**、**執政（Standard）**、**大師（Hard）** 與 **宗師（Grandmaster，全流派自適應）**。
- **神經網路宗師 AI**：內建輕量級 TypeScript MLP 推論引擎（`src/ai/ml/`）與預訓練 v7 模型（`adv4.json`、`hor4.json`、`hor5.json`），搭配 `neuralSearch` 與 `smartPending` 處理連鎖行動、卡位策略與多選一決策。

### 流暢的互動體驗與輔助工具
- **自由拖放與即時動作預演（Action Simulator）**：使用 `@dnd-kit/core` 拖曳或點選派遣家族成員，自動掃描全圖板可行格位並高亮提示，即時計算最低僕人補足量與資源變化預估。
- **統一手動結束回合、單回合復原（Undo）與預行動（Pre-move）**：支援整步行動（含領袖棄牌、特殊標記與連鎖觸發）一鍵復原、預先排程行動與自動結束回合開關。
- **個人化版面與卡牌檢視**：支援個人圖板 `2×3` / `1×6` 版面切換、卡牌拖曳互換、跟隨游標懸停預覽（含行動紀錄懸停預覽）與等比例縮放響應式舞台。
- **對戰提示與大廳便利功能**：木質回合提示音、輪到自己時瀏覽器分頁標題閃爍、一鍵邀請連結、最後一手高亮、一鍵再戰（Rematch），以及內建圖文規則書、圖示圖鑑與擴充 FAQ（`RulebookDrawer`）。

### 多人連線韌性、觀戰模式與防作弊隔離
- **伺服器端權威驗證與資訊隔離**：核心行動由伺服器權威執行，並透過 `boardgame.io` 的 `playerView` 嚴格遮罩他家未打出的領袖手牌、輪抽卡包、棄置領袖與特殊標記正面內容。
- **斷線 AI 自動接管與雙憑證無縫重連**：對局中玩家斷線超過寬限期（預設 3 分鐘）或主動暫離時，自動鎖定席位防頂號並交由 AI 暫代操作；原玩家隨時可憑原憑證重連取回控制權。
- **即時觀戰與資源自動回收**：支援無席位觀戰並即時顯示觀戰人數；背景執行 `RoomGarbageCollector` 自動清理閒置無人房間與 Bot 實例。

---

## 技術架構

| 類別 | 技術棧 |
| --- | --- |
| **前端框架** | React 18、TypeScript 5、Vite 6 |
| **樣式與動畫** | Tailwind CSS 3、Framer Motion、Lucide React、自繪無框 SVG 圖示 |
| **拖放互動** | `@dnd-kit/core` |
| **多人連線與伺服器** | `boardgame.io`（Socket.IO Multiplayer + Lobby API）、`tsx` |
| **AI 決策與推論** | 啟發式前瞻評估 + 輕量級 TypeScript MLP 神經網路（`src/ai/ml/`） |
| **單元與整合測試** | Vitest |
| **部署架構** | Caddy（靜態資源託管、反向代理與自動 HTTPS）+ `systemd` |

---

## 專案結構

```text
lorenzo-boardgame/
├── src/
│   ├── engine/                   # 純函式核心規則引擎（與框架解耦）
│   │   ├── types.ts              # 遊戲狀態、卡牌、擴充與 AI 型別定義
│   │   ├── cards.ts              # 原版 96 張發展卡定義
│   │   ├── specialCards.ts       # 擴充 48 張特殊發展卡（#97–#144）
│   │   ├── leaders.ts            # 20 張基礎歷史領袖卡
│   │   ├── leadersHor.ts         # 20 張《文藝復興家族》擴充領袖卡
│   │   ├── familyTiles.ts        # 10 大家族板塊定義
│   │   ├── auctionTiles.ts       # 開局拍賣板塊定義
│   │   ├── adaptationTiles.ts    # 2–4 人與 5 人適應板塊定義
│   │   ├── specialTokens.ts      # 30 個特殊標記定義
│   │   ├── excommunications.ts   # 21 + 3 片絕罰板塊定義
│   │   ├── personalBonusTiles.ts # 基礎與進階個人獎勵板塊
│   │   ├── modifiers.ts          # 行動點數、折扣與懲罰修飾器管線
│   │   ├── validators.ts         # 行動合法性驗證器
│   │   ├── reducers.ts           # 狀態轉移、連鎖堆疊、復原與結算邏輯
│   │   ├── simulator.ts          # 前端即時高亮與資源變化預演引擎
│   │   └── *.test.ts             # 核心引擎、基礎／進階與 HoR 擴充測試
│   ├── game/
│   │   ├── lorenzoGame.ts        # boardgame.io 遊戲定義、Moves 與 playerView 遮罩
│   │   └── lorenzoGame.test.ts   # boardgame.io 整合測試
│   ├── ai/
│   │   ├── botAgent.ts           # AI 決策代理與動作調度
│   │   ├── actionGenerator.ts    # 合法候選行動產生器
│   │   ├── evaluator.ts          # eVP 局面估值器
│   │   ├── weights.ts            # 四階難度參數與五種流派權重
│   │   ├── ml/                   # 宗師級 MLP 推論引擎（特徵提取、搜尋、smartPending）
│   │   ├── models/               # 預訓練神經網路權重（adv4 / hor4 / hor5）
│   │   └── ai.test.ts            # AI 系統測試
│   ├── server/
│   │   ├── index.ts              # boardgame.io 伺服器、觀戰統計、接管與 Bot REST API
│   │   ├── botManager.ts         # 伺服器端電腦管理、Watchdog 與斷線接管／重連取回
│   │   ├── roomGc.ts             # 閒置房間自動垃圾回收
│   │   └── *.test.ts             # 伺服器與 GC 單元測試
│   └── client/
│       ├── App.tsx               # 大廳入口、開房設定、邀請連結與重連／觀戰管理
│       ├── Board.tsx             # 遊戲主畫面、拖放控制、預行動與音效通知
│       ├── preMove.ts            # 預行動排程與取消邏輯
│       ├── sound.ts              # Web Audio 回合音效
│       ├── hooks/                # 等比例縮放舞台（useStageScale）
│       └── components/           # 主圖板、個人圖板、拍賣／輪抽覆蓋層、規則書與結算儀式
├── public/assets/                # 首頁背景與壓縮發展卡插畫資源
├── deploy/                       # GCP Always Free 部署腳本、Caddyfile 與 systemd 設定
├── spec/                         # 各模組開發規格書與原版規則資料
├── CHANGELOG.md                  # 變更紀錄
├── index.html
├── package.json
└── vite.config.ts
```

---

## 快速開始（本機開發）

### 環境需求
- **Node.js**：建議 20.x 或 22.x 以上
- **npm**：隨 Node.js 內建

### 1. 安裝相依套件

```bash
npm install
```

### 2. 啟動開發伺服器

同時啟動 `boardgame.io` 後端伺服器（Port `8000`）與 Vite 前端開發伺服器（Port `5173`）：

```bash
npm run dev
```

啟動完成後，開啟瀏覽器前往：
- 本機連線：`http://localhost:5173`
- 區網連線：`http://<你的區網 IP>:5173`（Vite 已啟用 `host: true`，後端預設允許 `localhost`、`127.0.0.1` 與 `192.168.x.x` 來源）

> 提示：在同一台電腦測試多人對戰時，可開啟多個無痕視窗或不同分頁加入同一房號（連線工作階段存於 `sessionStorage`），或直接於等待大廳一鍵加入 AI 電腦對手測試。

---

## 常用指令

| 指令 | 說明 |
| --- | --- |
| `npm run dev` | 同時啟動後端伺服器（`8000`）與前端 Vite（`5173`） |
| `npm run dev:server` | 僅以 `tsx watch` 啟動後端伺服器 |
| `npm run dev:client` | 僅啟動前端 Vite 開發伺服器 |
| `npm run build` | 執行 TypeScript 型別檢查並建置正式版前端至 `dist/` |
| `npm run typecheck` | 僅執行 `tsc --noEmit` 型別檢查 |
| `npm test` | 執行 Vitest 單元與整合測試（單次） |
| `npm run test:watch` | 以監聽模式執行 Vitest 測試 |

---

## 環境變數與伺服器端點

### 環境變數
- **後端（`src/server/index.ts`）**
  - `PORT`：伺服器監聽埠號，預設為 `8000`。
  - `ALLOWED_ORIGINS`：額外允許的 CORS 來源，以逗號分隔（例如 `https://lorenzo.example.com`）；於反向代理同源部署時可設為 `*`。
- **前端（`src/client/App.tsx`）**
  - `VITE_SERVER_URL`：自訂後端 API 與 WebSocket 位址。
    - 開發模式未設定時，預設連線至 `http://<目前主機>:8000`。
    - 正式建置（`PROD`）未設定時，預設採用 `window.location.origin`（由 Caddy / Nginx 同源反向代理 `/games`、`/socket.io`、`/api` 與 `/bot-api` 至本機 `8000`）。

### 主要自訂伺服器 API
- `GET /api/matches/:matchID/status`：查詢房間階段、房主與各席位連線／AI 狀態（防頂號檢查）。
- `GET /api/matches/:matchID/spectators`：查詢即時觀戰人數。
- `POST /api/lobby/kick`：房主於等待大廳踢除離線或幽靈席位。
- `POST /api/matches/:matchID/abandon`：對局中主動離開並交由 AI 暫代接管。
- `POST /bot-api/matches/:matchID/bots`、`.../bots/fill`、`PATCH/DELETE .../bots/:playerID`：大廳電腦對手管理端點。

---

## 正式環境部署

本專案內附針對 **GCP Always Free `e2-micro`（Ubuntu 24.04 + Node.js 22 + Caddy + systemd）** 調校的一鍵部署與低記憶體建置腳本：

- 部署指南：[deploy/GCP_DEPLOY_GUIDE.md](deploy/GCP_DEPLOY_GUIDE.md)
- 自動安裝與更新腳本：[deploy/setup_gcp_vm.sh](deploy/setup_gcp_vm.sh)
- Caddy 反向代理設定：[deploy/Caddyfile](deploy/Caddyfile)
- Systemd 常駐服務設定：[deploy/lorenzo.service](deploy/lorenzo.service)

---

## 相關文件

- 變更紀錄：[CHANGELOG.md](CHANGELOG.md)
- 系統與規則規格書：[spec/](spec/)

---

## 免責聲明

本專案為經典桌遊《輝煌的羅倫佐》（*Lorenzo il Magnifico*）及其擴充《文藝復興家族》（*Houses of Renaissance*）之非商業開源技術實作與學習專案，原桌遊之遊戲機制、美術與商標版權均歸原設計師與出版商所有。若喜歡本作，請支持購買正版實體桌遊。
