#!/usr/bin/env bash
set -euo pipefail
export DB_PASSWORD=$(openssl rand -hex 24)
export FOOTBALL_ADMIN_PASSWORD=$(openssl rand -hex 16)
export WEB_PORT=18648
export COMPOSE_PROJECT_NAME="football-test-$(openssl rand -hex 6)"
trap 'docker compose down --volumes' EXIT
docker compose up --wait --build
python3 tests/http_smoke.py "http://127.0.0.1:$WEB_PORT/" "$FOOTBALL_ADMIN_PASSWORD"
docker compose up --wait --force-recreate web
curl -fsS "http://127.0.0.1:$WEB_PORT/api.php?route=/api/history" |
  python3 -c 'import json,sys; assert len(json.load(sys.stdin)["matches"]) == 1'
echo "PASS saved match survived web container recreation"
