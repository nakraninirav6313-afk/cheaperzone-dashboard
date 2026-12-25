#!/usr/bin/env bash
# Broker Message panel ne lock (https) valu sarnamu apo - Hostinger VPS
# Chalavo (Browser terminal, root):
#   curl -fsSL https://nakraninirav6313-afk.github.io/cheaperzone-dashboard/setup/https.sh | bash -s HOSTNAME
# HOSTNAME = Hostinger ni mail "Get started with your new VPS" ma "VPS hostname" (srvNNNN.hstgr.cloud)
# Kai badlatu nathi: WhatsApp login, .env, code, http://IP thi chalta API. Fakt Caddy (web address) badlay.
set -euo pipefail
say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\n\033[1;33m!!  %s\033[0m\n' "$*"; }
[ "$(id -u)" -eq 0 ] || { warn "Aa command root thi chalavo (sudo bash ...)."; exit 1; }

HOST="${1:-$(hostname -f 2>/dev/null || hostname)}"
HOST="$(echo "$HOST" | tr -d '[:space:]' | sed 's#^https\?://##; s#/.*##' | tr 'A-Z' 'a-z')"
case "$HOST" in *.*) ;; *) warn "Hostname malyu nahi. Command na chhede srvNNNN.hstgr.cloud lakho."; exit 1;; esac

CF=/etc/caddy/Caddyfile
say "1/4 Taiyari ($HOST)"
if ! command -v caddy >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq && apt-get install -y -qq curl gnupg debian-keyring debian-archive-keyring apt-transport-https >/dev/null
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi
UP="$(grep -oE 'reverse_proxy[[:space:]]+[^[:space:]{]+' "$CF" 2>/dev/null | head -1 | awk '{print $2}' || true)"
UP="${UP:-127.0.0.1:3000}"
if ! curl -fsS --max-time 8 -o /dev/null "http://$UP/"; then
  warn "Broker server ($UP) jawab nathi aaptu. Kai badlyu nathi. Aa lakhan Claude ne moklo."; exit 1
fi
OTHER="$(ss -ltnpH 2>/dev/null | grep -E ':(80|443)[[:space:]]' | grep -v caddy || true)"
if [ -n "$OTHER" ]; then
  warn "Port 80/443 par biju program chale chhe. Kai badlyu nathi. Aa lakhan Claude ne moklo:"; echo "$OTHER"; exit 1
fi
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q 'Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
BAK="$CF.bak-$(date +%Y%m%d-%H%M%S)"; [ -f "$CF" ] && cp "$CF" "$BAK"

write_cf() { # $1 = redirect (yes/no)
  {
    printf '%s {\n\tencode gzip\n\treverse_proxy %s\n}\n' "$HOST" "$UP"
    printf ':80 {\n\tencode gzip\n'
    if [ "$1" = yes ]; then
      # Browser ma http://IP kholo to panel https par jay; app/API (POST, fetch) http par j chalta rahe
      printf '\t@page {\n\t\tmethod GET\n\t\theader Accept *text/html*\n\t}\n\tredir @page https://%s{uri} 302\n' "$HOST"
    fi
    printf '\treverse_proxy %s\n}\n' "$UP"
  } > "$CF"
  if ! caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1; then
    warn "Settings ma bhul. Juni settings pachhi mukine bahar."; [ -f "$BAK" ] && cp "$BAK" "$CF"; systemctl reload caddy || true; exit 1
  fi
  systemctl reload caddy 2>/dev/null || systemctl restart caddy
}

say "2/4 Lock valu certificate (1-2 minute)"
write_cf no
OK=no
for i in $(seq 1 40); do
  if curl -fsS --max-time 6 -o /dev/null "https://$HOST/"; then OK=yes; break; fi
  sleep 4
done
if [ "$OK" != yes ]; then
  warn "Certificate haju aavyu nathi. Panel juna http://IP sarname chalu j chhe."
  journalctl -u caddy -n 15 --no-pager | grep -iE 'error|challenge|obtain' | tail -5 || true
  echo "Aa lakhan Claude ne moklo."; exit 1
fi

say "3/4 Juna http://IP sarnamathi panel kholo to navu lock valu sarnamu khule"
write_cf yes

say "4/4 THAI GAYU"
echo "Navu panel sarnamu:  https://$HOST"
echo "Juna http://IP link pan chale chhe (te have aapo-aap https par lai jase)."
echo "Juni settings: $BAK"
