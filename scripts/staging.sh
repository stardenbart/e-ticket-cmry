#!/usr/bin/env bash
# Staging di server untuk uji sebelum deploy produksi:
#   - image dibangun dari commit HEAD (sama seperti deploy.sh)
#   - database terpisah "eticket_staging" + Redis db 1 (data produksi tidak tersentuh)
#   - tanpa worker → tidak ada email yang terkirim
#   - hanya di localhost server: http://127.0.0.1:${STG_PORT} (akses lewat ssh -L ${STG_PORT}:127.0.0.1:${STG_PORT})
#
#   bash scripts/staging.sh          # bangun & jalankan (seed data demo), hanya localhost server
#   bash scripts/staging.sh prod     # bangun & jalankan dengan SALINAN data produksi (akun sama),
#                                    # terbuka di http://<ip-server>:${STG_PORT}; perubahan di staging
#                                    # (skor game, event, peserta) tidak menyentuh database produksi
#   bash scripts/staging.sh down     # hapus container + database staging
#
# Staging kedua berdampingan (container, database, Redis db dan port sendiri):
#   STG_NAME=dave STG_PORT=3127 bash scripts/staging.sh        # → eticket_staging_dave, Redis db 2 (3126 is taken on the server)
#   STG_NAME=dave bash scripts/staging.sh down                  # hapus hanya staging "dave"
# Tanpa STG_NAME: staging utama (eticket_staging, port 3125, Redis db 1) seperti biasa.
set -euo pipefail
STG_NAME="${STG_NAME:-}"
if [ -n "$STG_NAME" ] && ! [[ "$STG_NAME" =~ ^[a-z0-9]+$ ]]; then echo "STG_NAME hanya huruf kecil/angka" >&2; exit 1; fi
STG="eticket_staging${STG_NAME:+_$STG_NAME}"
if [ -n "$STG_NAME" ]; then
  STG_PORT="${STG_PORT:-3127}"; STG_REDIS_DB="${STG_REDIS_DB:-2}"
  [ "$STG_PORT" = "3125" ] && { echo "Port 3125 dipakai staging utama; pilih port lain (mis. STG_PORT=3127)" >&2; exit 1; }
  [ "$STG_REDIS_DB" = "1" ] && { echo "Redis db 1 dipakai staging utama; pilih db lain" >&2; exit 1; }
fi
STG_PORT="${STG_PORT:-3125}"
STG_REDIS_DB="${STG_REDIS_DB:-1}"

HOST="${DEPLOY_HOST:-usersentul01@172.20.240.61}"
DIR="${DEPLOY_DIR:-eticket}"
SHA="$(git rev-parse --short HEAD)"
MODE="${1:-demo}"

if [ "${1:-}" = "down" ]; then
  ssh "$HOST" "podman rm -f $STG >/dev/null 2>&1 || true
    podman exec eticket_postgres dropdb -U eticket --if-exists $STG
    podman exec eticket_redis redis-cli -n $STG_REDIS_DB FLUSHDB >/dev/null; echo 'staging $STG dihapus'"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git archive --format=tar.gz -o "$TMP/release.tar.gz" HEAD
ssh "$HOST" "mkdir -p ~/$DIR/releases"
scp -q "$TMP/release.tar.gz" "$HOST:$DIR/releases/$SHA.tar.gz"

ssh "$HOST" "DIR=$DIR SHA=$SHA STG_PORT=$STG_PORT MODE=$MODE STG=$STG STG_REDIS_DB=$STG_REDIS_DB bash -s" <<'REMOTE'
set -euo pipefail
STG_PORT="${STG_PORT:-3125}"
cd ~/"$DIR"
rm -rf "src-$SHA" && mkdir "src-$SHA" && tar -xzf "releases/$SHA.tar.gz" -C "src-$SHA"
echo "→ build image eticket-app:$SHA"
podman build -q -t "eticket-app:$SHA" "src-$SHA" >/dev/null

PG_PW="$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"
podman rm -f "$STG" >/dev/null 2>&1 || true
podman exec eticket_postgres dropdb -U eticket --if-exists "$STG"
podman exec eticket_postgres createdb -U eticket "$STG"
podman exec eticket_redis redis-cli -n "$STG_REDIS_DB" FLUSHDB >/dev/null
BIND=127.0.0.1
APP_URL="http://localhost:${STG_PORT}"
if [ "$MODE" = "prod" ]; then
  # Salin database produksi (snapshot sekali, satu arah) ke eticket_staging.
  podman exec eticket_postgres sh -c 'pg_dump -U eticket --no-owner eticket | psql -q -U eticket -d '"$STG"' -v ON_ERROR_STOP=1' >/dev/null
  BIND=0.0.0.0
  APP_URL="http://$(hostname -I | cut -d' ' -f1):${STG_PORT}"
fi

podman run -d --name "$STG" --network eticket_network --env-file .env \
  -e DATABASE_URL="postgres://eticket:${PG_PW}@eticket_postgres:5432/${STG}" \
  -e REDIS_URL="redis://eticket_redis:6379/${STG_REDIS_DB}" \
  -e APP_URL="$APP_URL" -e COOKIE_SECURE=false -e TUNNEL_TOKEN= \
  -e GOOGLE_CLIENT_ID= -e GOOGLE_CLIENT_SECRET= -e SMTP_HOST=127.0.0.1 -e SMTP_USER= -e SMTP_PASS= \
  -p ${BIND}:${STG_PORT}:3000 --memory 768m "eticket-app:$SHA" >/dev/null

for i in $(seq 1 40); do curl -fs -o /dev/null http://127.0.0.1:${STG_PORT}/api/time && break; sleep 2; done
if [ "$MODE" = "prod" ]; then
  echo "✓ $STG $SHA (salinan data produksi) di $APP_URL"
  exit 0
fi
podman exec -e SEED_ADMIN_PASSWORD=Admin12345! -e SEED_STAFF_PASSWORD=Staf12345! -e SEED_ATTENDEE_PASSWORD=Peserta123! \
  "$STG" node --import tsx scripts/seed.ts | tail -3
echo "✓ $STG $SHA di http://127.0.0.1:${STG_PORT} (server). Tunnel: ssh -L ${STG_PORT}:127.0.0.1:${STG_PORT} $USER@$(hostname -I | cut -d' ' -f1)"
REMOTE
