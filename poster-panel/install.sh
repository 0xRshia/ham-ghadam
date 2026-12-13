#!/bin/bash
# Run from an unpacked, versioned poster-panel directory on the data host.
set -euo pipefail
cd "$(dirname "$0")"
root=/opt/hmghadam-poster-panel
shared=$root/shared
stage=ham-ghadam-stage-app-1
vhost=/etc/nginx/sites-available/data.hmghadam.com
test -f client.mjs
test -f index.html
test -x /usr/local/sbin/hamghadam-event-catalog
test "$(docker exec "$stage" printenv APP_ORIGIN)" = https://stage.hmghadam.app
docker exec "$stage" grep -q -- --keep-unlisted /app/scripts/import-event-catalog.mjs
install -d -m 700 "$shared"
install -d -o 1000 -g 1000 -m 700 "$shared/queue"
# The data host never copies the general catalogue credential into this service.
(
  umask 077
  docker exec "$stage" node -e '
    const { CATALOG_IMPORT_SECRET: key, APP_ORIGIN: origin } = process.env;
    if (!key || key.length < 32) process.exit(1);
    const token = require("node:crypto").createHmac("sha256",key).update("event-posters:v1:" + origin).digest("hex");
    fetch("http://127.0.0.1:3000/api/jobs/event-posters",{headers:{authorization:"Bearer "+token},redirect:"error"}).then(async r=>{
      if (!r.ok || !Array.isArray((await r.json()).posters)) process.exit(1);
      console.log("POSTER_KEY="+token);
    });
  ' > "$shared/panel.env.next"
  grep -Eq '^POSTER_KEY=[a-f0-9]{64}$' "$shared/panel.env.next"
  mv "$shared/panel.env.next" "$shared/panel.env"
)
# Reuse the immutable local Node 22 runtime. No pull and no app data mounts.
runtime=$(docker inspect "$stage" -f '{{.Image}}')
docker image tag "$runtime" "hmghadam-poster-runtime:$(basename "$PWD")"
printf 'NODE_RUNTIME=hmghadam-poster-runtime:%s\n' "$(basename "$PWD")" > runtime.env
docker compose --env-file runtime.env up --no-build --pull never -d --wait --wait-timeout 75
test "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:4320/posters/api/jobs)" = 401
cp -p "$vhost" "$shared/$(date -u +%Y%m%dT%H%M%SZ).nginx"
if ! grep -q 'location \^~ /posters/' "$vhost"; then
  cp -p "$vhost" "$shared/previous.nginx"
  python3 - "$vhost" <<'PY'
from pathlib import Path
import sys
p = Path(sys.argv[1])
old = p.read_text()
anchor = "    location / {\n        proxy_pass http://127.0.0.1:4318;"
if old.count(anchor) != 1:
    raise SystemExit("Data host configuration changed. Check its catalogue proxy first.")
addition = """    location = /posters { return 302 /posters/; }
    location ^~ /posters/ {
        client_max_body_size 6m;
        proxy_pass http://127.0.0.1:4320;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 100s;
    }

    location / {
        proxy_pass http://127.0.0.1:4318;
        proxy_set_header Accept-Encoding "";
        sub_filter '<a data-admin-nav href="/crawlers"' '<a data-admin-nav href="/posters/">پوسترها</a><a data-admin-nav href="/crawlers"';
        sub_filter '<a href="/crawlers" data-admin-nav' '<a data-admin-nav href="/posters/">پوسترها</a><a href="/crawlers" data-admin-nav';"""
p.write_text(old.replace(anchor, addition))
PY
  if ! nginx -t || ! systemctl reload nginx; then
    cp -p "$shared/previous.nginx" "$vhost"
    nginx -t && systemctl reload nginx
    exit 1
  fi
fi
ln -sfn "$PWD" "$root/current"
install -m 644 hamghadam-poster-catalog.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now hamghadam-poster-catalog.timer
systemctl is-active hamghadam-poster-catalog.timer
