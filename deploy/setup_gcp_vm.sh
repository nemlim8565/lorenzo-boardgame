#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# 《輝煌的羅倫佐》GCP Always Free (e2-micro, Ubuntu/Debian) 一鍵部署與更新腳本
# ==============================================================================
REPO_URL="${REPO_URL:-https://github.com/nemlim8565/lorenzo-boardgame.git}"
APP_DIR="/opt/lorenzo-boardgame"

echo "=== [1/6] 檢查並建立 2 GB Swap（防止 1 GB RAM 編譯時 OOM） ==="
if ! swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo "已建立並啟用 2 GB Swap"
else
  echo "Swap 已存在，略過"
fi

echo "=== [2/6] 安裝 Node.js 22 與 Git ==="
sudo apt-get update -y
sudo apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "=== [3/6] 安裝 Caddy（靜態網站 ＋ 反向代理 ＋ 自動 HTTPS） ==="
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y caddy
fi

echo "=== [4/6] 下載或更新專案程式碼 ==="
if [ ! -d "$APP_DIR/.git" ]; then
  sudo mkdir -p "$APP_DIR"
  sudo chown -R "$USER":"$USER" "$APP_DIR"
  git clone "$REPO_URL" "$APP_DIR"
else
  cd "$APP_DIR"
  git fetch origin main
  git reset --hard origin/main
fi

echo "=== [5/6] 暫停背景服務、安裝依賴並建置前端 dist/（略過 tsc） ==="
if systemctl is-active --quiet lorenzo.service; then
  echo "暫停 lorenzo 服務以釋放記憶體..."
  sudo systemctl stop lorenzo.service
fi

cd "$APP_DIR"
npm ci
npx vite build

echo "=== [6/6] 套用 systemd 服務、日誌清理上限與 Caddyfile 並啟動 ==="
sudo mkdir -p /etc/systemd/journald.conf.d
sudo tee /etc/systemd/journald.conf.d/99-lorenzo-limit.conf >/dev/null <<'EOF'
[Journal]
SystemMaxUse=200M
MaxRetentionSec=14day
EOF
sudo systemctl restart systemd-journald

sudo cp "$APP_DIR/deploy/lorenzo.service" /etc/systemd/system/lorenzo.service
sudo systemctl daemon-reload
sudo systemctl enable --now lorenzo.service
sudo systemctl restart lorenzo.service

# 僅在尚未客製化 Caddyfile 時覆蓋，避免蓋掉你設定好的網域
if ! grep -q "/opt/lorenzo-boardgame/dist" /etc/caddy/Caddyfile 2>/dev/null; then
  sudo cp "$APP_DIR/deploy/Caddyfile" /etc/caddy/Caddyfile
fi
sudo systemctl enable --now caddy
sudo systemctl reload caddy

echo ""
echo "🎉 部署完成！"
echo "請在瀏覽器開啟：http://$(curl -s ifconfig.me || echo '<你的VM外部IP>')"
echo "查看後端日誌：sudo journalctl -u lorenzo -f"