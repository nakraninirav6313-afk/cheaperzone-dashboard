#!/usr/bin/env bash
# Broker Message server setup - Hostinger VPS / AWS Lightsail (Ubuntu 22.04 / 24.04)
# Chalavo:  curl -fsSL https://nakraninirav6313-afk.github.io/cheaperzone-dashboard/setup/broker.sh -o broker.sh && sudo bash broker.sh
# Domain sathe:  sudo bash broker.sh api.holidaywholesale.in
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Aa command 'sudo bash broker.sh' thi chalavo."; exit 1; }

REPO="git@github.com:nakraninirav6313-afk/broker-sender.git"
APP_USER="${SUDO_USER:-root}"
# Hostinger jeva server ma root thi login thay: tyare alag 'broker' user banavi tema chalavvu
if [ "$APP_USER" = "root" ]; then
  APP_USER="broker"
  id "$APP_USER" >/dev/null 2>&1 || useradd -m -s /bin/bash "$APP_USER"
fi
APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
APP_DIR="$APP_HOME/broker-sender"
DOMAIN="${1:-}"

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\n\033[1;33m!!  %s\033[0m\n' "$*"; }
asme() { sudo -u "$APP_USER" -H "$@"; }


if [ -z "$DOMAIN" ] && [ -t 0 ]; then
  echo
  echo "Quotation app mate tamara domain nu sub-address (jem ke api.holidaywholesale.in)."
  echo "Haju DNS set na karyu hoy to khali rakhi Enter dabavo (pachhi farithi chalavi shakay)."
  read -r -p "Sub-address: " DOMAIN || true
fi
DOMAIN="$(echo "$DOMAIN" | tr -d '[:space:]' | sed 's#^https\?://##; s#/.*##')"

say "1/7 Memory mate 1 GB swap"
if ! swapon --show | grep -q .; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "2/7 Jaruri software (Node 22, git, Caddy)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https nano >/dev/null
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi
echo "Node $(node -v), Caddy $(caddy version | cut -d' ' -f1)"

say "3/7 GitHub thi code levani chavi (deploy key)"
KEY="$APP_HOME/.ssh/broker_deploy"
asme mkdir -p "$APP_HOME/.ssh" && chmod 700 "$APP_HOME/.ssh"
[ -f "$KEY" ] || asme ssh-keygen -q -t ed25519 -N "" -C "lightsail-broker" -f "$KEY"
if ! grep -q broker_deploy "$APP_HOME/.ssh/config" 2>/dev/null; then
  printf 'Host github.com\n  IdentityFile %s\n  IdentitiesOnly yes\n' "$KEY" | asme tee -a "$APP_HOME/.ssh/config" >/dev/null
  chmod 600 "$APP_HOME/.ssh/config"
fi
asme sh -c "ssh-keyscan -t ed25519 github.com >> '$APP_HOME/.ssh/known_hosts' 2>/dev/null"
until asme git ls-remote "$REPO" >/dev/null 2>&1; do
  echo
  echo "Niche ni AAKHI line copy karo:"
  echo "--------------------------------------------------------------"
  cat "$KEY.pub"
  echo "--------------------------------------------------------------"
  echo "GitHub ma: broker-sender > Settings > Deploy keys > Add deploy key"
  echo "Title: lightsail, Key ma upar ni line paste karo, 'Allow write access' KHALI rakho, Add key dabavo."
  read -r -p "Thai jay pachhi ahiya Enter dabavo... " _ || true
done
echo "GitHub sathe jodan barabar chhe."

say "4/7 Code download ane install"
if [ -d "$APP_DIR/.git" ]; then asme git -C "$APP_DIR" pull -q --ff-only; else asme git clone -q "$REPO" "$APP_DIR"; fi
asme bash -c "cd '$APP_DIR' && npm ci --omit=dev --no-audit --no-fund --loglevel=error"

say "5/7 Settings (.env)"
ENVF="$APP_DIR/.env"
if [ ! -f "$ENVF" ]; then
  asme tee "$ENVF" >/dev/null <<'TPL'
# Render > broker-sender > Environment ma je NAME=value chhe te ahiya lakho.
# RENDER_EXTERNAL_URL lakhvanu nathi. Save: Ctrl+O pachhi Enter, bahar: Ctrl+X
MONGODB_URI=
PANEL_PASSWORD=
TG_BOT_TOKEN=
TG_CHANNEL=
TG_WA_ACC=
TG_WA_TARGETS=
TG_WA_CHANNELS=
CZ_KEY=
CZ_WA_ACC=
QUOTE_INVITE=
QUOTE_ORIGINS=
KATARGAM_WH=
PRODUCTS_URL=
TPL
  chmod 600 "$ENVF"
fi
setkv() { if grep -q "^$1=" "$ENVF"; then sed -i "s#^$1=.*#$1=$2#" "$ENVF"; else echo "$1=$2" >> "$ENVF"; fi; }
setkv PORT 3000
setkv KEEP_AWAKE always
sed -i '/^RENDER_EXTERNAL_URL=/d; /^MOCK=/d' "$ENVF"
[ -n "$DOMAIN" ] && setkv PUBLIC_URL "https://$DOMAIN"
while ! grep -Eq '^(MONGODB_URI|MONGODB_USER)=.+' "$ENVF"; do
  if [ -t 0 ]; then
    echo "Have settings ni file khulshe. Render ni Environment mathi values paste karo."
    read -r -p "Enter dabavo... " _ || true
    nano "$ENVF"
  else
    warn "MONGODB_URI khali chhe. 'nano $ENVF' thi bharo, pachhi farithi chalavo."; exit 1
  fi
done
chown "$APP_USER": "$ENVF"; chmod 600 "$ENVF"

say "6/7 Server hamesha chalu rahe te mate (restart pachhi pan)"
NODE_BIN="$(command -v node)"
cat > /etc/systemd/system/broker-sender.service <<UNIT
[Unit]
Description=Broker Message server
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=$NODE_BIN --env-file=$ENVF server.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
UNIT

# GitHub ma navo sudharo aave to 5 minute ma jate update (1 PM moklvana samaye restart nahi)
cat > /usr/local/bin/broker-update <<UPD
#!/usr/bin/env bash
set -e
cd "$APP_DIR"
sudo -u "$APP_USER" -H git fetch -q origin main
[ "\$(sudo -u "$APP_USER" -H git rev-parse HEAD)" = "\$(sudo -u "$APP_USER" -H git rev-parse origin/main)" ] && exit 0
H=\$(TZ=Asia/Kolkata date +%H%M); D=\$(TZ=Asia/Kolkata date +%u)
if [ "\$D" -le 6 ] && [ "\$H" -ge 1240 ] && [ "\$H" -le 1600 ]; then exit 0; fi
OLD=\$(sha1sum package-lock.json | cut -c1-40)
sudo -u "$APP_USER" -H git pull -q --ff-only
[ "\$OLD" = "\$(sha1sum package-lock.json | cut -c1-40)" ] || sudo -u "$APP_USER" -H npm ci --omit=dev --no-audit --no-fund --loglevel=error
systemctl restart broker-sender
echo "updated to \$(sudo -u "$APP_USER" -H git log --oneline -1)"
UPD
chmod 755 /usr/local/bin/broker-update
cat > /etc/systemd/system/broker-update.service <<'U1'
[Unit]
Description=Broker Message auto update
[Service]
Type=oneshot
ExecStart=/usr/local/bin/broker-update
U1
cat > /etc/systemd/system/broker-update.timer <<'U2'
[Unit]
Description=Broker Message auto update every 5 minutes
[Timer]
OnBootSec=3min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
U2
systemctl daemon-reload
systemctl enable -q --now broker-sender broker-update.timer
systemctl restart broker-sender

say "7/7 Web address (Caddy)"
if [ -n "$DOMAIN" ]; then
  # Domain par HTTPS (quotation app mate), ane IP thi http pan chalu rahe
  cat > /etc/caddy/Caddyfile <<CAD
$DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
:80 {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
CAD
else
  cat > /etc/caddy/Caddyfile <<'CAD'
:80 {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
CAD
fi
systemctl reload caddy 2>/dev/null || systemctl restart caddy

sleep 8
IP="$(curl -fsS -4 --max-time 5 https://checkip.amazonaws.com 2>/dev/null || hostname -I | cut -d' ' -f1)"
echo
if systemctl is-active -q broker-sender && curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:3000/; then
  say "THAI GAYU. Server chalu chhe."
else
  warn "Server haju chalu nathi thayu. Niche na log ni chhelli lines Claude ne moklo:"
  journalctl -u broker-sender -n 25 --no-pager || true
fi
echo "Server IP: $IP"
if [ -n "$DOMAIN" ]; then echo "Panel: https://$DOMAIN   (DNS ma $DOMAIN -> $IP hovu joie)"; else echo "Panel: http://$IP"; fi
echo "Log jova:  sudo journalctl -u broker-sender -f     |  Restart:  sudo systemctl restart broker-sender"
