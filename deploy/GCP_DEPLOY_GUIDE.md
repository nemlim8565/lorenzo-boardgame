# 《輝煌的羅倫佐》GCP Always Free `e2-micro` 部署指南

單台 GCP 永久免費 `e2-micro` VM（1 GB RAM）同時託管前端靜態檔與 `boardgame.io` 多人伺服器，實測常駐記憶體約 `100～160 MB`，圖片壓縮後全站首次載入僅約 `1.4 MB`。

---

## 一、建立 GCP 免費 VM（確保符合 Always Free 條件）

進入 [Google Cloud Console → Compute Engine → VM Instances](https://console.cloud.google.com/compute/instances) 點擊「建立執行個體」，**務必依下列規格設定才能 $0 / 月**：

1. **區域（Region）**：選 **`us-west1`（奧勒岡）**（連台灣延遲最低，亦可選 `us-central1` 或 `us-east1`；**勿選台灣 `asia-east1`**，該區不在免費額度內）。
2. **機器類型（Machine type）**：`E2` → **`e2-micro`**（2 vCPU 共享 / 1 GB 記憶體）。
3. **開機磁碟（Boot disk）**：
   - 作業系統：**Ubuntu 24.04 LTS**（或 Debian 12）
   - 磁碟類型：**標準永久磁碟（Standard persistent disk）**
   - 大小：**30 GB**（免費上限 30 GB，勿選 SSD）。
4. **防火牆（Firewall）**：勾選 **允許 HTTP 流量** 與 **允許 HTTPS 流量**（不需開放 8000 port，統一由 Caddy 反代）。
5. 點擊「建立」，等待 VM 啟動後記下它的 **外部 IP**。

---

## 二、一鍵安裝與啟動（SSH 進去貼上兩行）

在 VM 列表點擊「**SSH**」開啟瀏覽器終端機，貼上執行：

```bash
curl -fsSL https://raw.githubusercontent.com/nemlim8565/lorenzo-boardgame/main/deploy/setup_gcp_vm.sh -o setup_gcp_vm.sh
bash setup_gcp_vm.sh
```

腳本會自動完成：
1. 建立 **2 GB Swap**（避免 1 GB RAM 編譯前端 OOM）
2. 安裝 **Node.js 22** 與 **Caddy**
3. Clone `lorenzo-boardgame` 並執行 `npm ci && npm run build`
4. 註冊並啟動 `lorenzo.service`（`systemd` 常駐＋當機自動重啟）與 `caddy`（託管 `dist/` ＋ 反代 `/games`、`/socket.io`、`/api` ＋ 1 年圖片快取）

完成後直接把 **`http://<你的VM外部IP>`** 傳給朋友即可開房連線！

---

## 三、後續更新程式碼（10 秒更新）

當你推送新版本到 GitHub `main` 後，SSH 進 VM 執行：

```bash
bash /opt/lorenzo-boardgame/deploy/setup_gcp_vm.sh
```

---

## 四、（選配）掛免費網域自動升級 HTTPS

若希望網址更漂亮且開啟瀏覽器自動複製房號（部分瀏覽器僅在 HTTPS 下開放剪貼簿 API）：
1. 到 [DuckDNS](https://www.duckdns.org/) 免費註冊一個子網域（例如 `my-lorenzo.duckdns.org`）並指向你的 VM 外部 IP。
2. 編輯 `/etc/caddy/Caddyfile`，把第一行的 `:80` 改成 `my-lorenzo.duckdns.org`，再執行：
   ```bash
   sudo systemctl reload caddy
   ```
   Caddy 會在數秒內自動申請免費 Let's Encrypt SSL 憑證並升級為 `https://my-lorenzo.duckdns.org`！

---

## 五、日誌自動清理與記憶體防護

部署腳本 `deploy/setup_gcp_vm.sh` 與 `deploy/lorenzo.service` 已內建長期運行防護，避免 1 GB RAM 與磁碟被塞滿：
- **系統日誌自動輪替**：自動寫入 `/etc/systemd/journald.conf.d/99-lorenzo-limit.conf`，限制 `systemd-journald` 最多佔用 **`200 MB`** 且最長保留 **`14 天`**，超過自動清理；Caddy 預設不寫獨立檔案型 access log。
- **閒置房間自動清理（Room GC）**：後端內建 `RoomGarbageCollector` 每 60 秒掃描一次，全員真人退出（排除電腦連線）或對局已結束（`GAME_OVER`）達 `ROOM_EMPTY_TTL_MS`（預設 **10 分鐘**），或掛機無操作達 `ROOM_IDLE_TTL_MS`（預設 **60 分鐘**）時，自動停止該房電腦並呼叫 `db.wipe(matchID)` 釋放記憶體。
- **後端記憶體安全閥**：`lorenzo.service` 設定 `MemoryMax=400M`，作為最後一道防線避免 `e2-micro` OOM。

---

## 六、常用維運指令

```bash
# 查看後端即時日誌
sudo journalctl -u lorenzo -f

# 查看記憶體與 Swap 使用量
free -h

# 重啟後端服務
sudo systemctl restart lorenzo
```
