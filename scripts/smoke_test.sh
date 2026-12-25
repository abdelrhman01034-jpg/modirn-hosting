#!/usr/bin/env bash
# End-to-end smoke test for BODI HOSTING. Requires the backend running on :8000.
set -euo pipefail
BASE=${BASE_URL:-http://127.0.0.1:8000}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

echo "[1/8] Health"
curl -sf "$BASE/api/health" > "$TMP/health" && echo "  OK: $(cat "$TMP/health")"

echo "[2/8] Register test user"
USER="smoke_$(date +%s)"
# Use a unique password that won't collide with existing database users
PASS="bodi${RANDOM}${RANDOM}"
curl -sf -X POST "$BASE/api/auth/register" -H 'Content-Type: application/json' \
  -d "{\"username\":\"$USER\",\"email\":\"$USER@example.com\",\"password\":\"$PASS\"}" > "$TMP/reg"
TOKEN=$(python3 -c "import json;print(json.load(open('$TMP/reg'))['access_token'])")
echo "  OK: token received"

echo "[3/8] Create project"
curl -sf -X POST "$BASE/api/projects" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Smoke Test","runtime":"static"}' > "$TMP/proj"
PID=$(python3 -c "import json;print(json.load(open('$TMP/proj'))['id'])")
SLUG=$(python3 -c "import json;print(json.load(open('$TMP/proj'))['public_slug'])")
echo "  OK: project id=$PID slug=$SLUG"

echo "[4/8] File operations"
curl -sf -X POST "$BASE/api/projects/$PID/files/write" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"path":"index.html","content":"<h1>smoke ok</h1>"}' > /dev/null
echo "  OK: wrote index.html"

echo "[5/8] Environment secret masking"
curl -sf -X POST "$BASE/api/projects/$PID/env" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"key":"SMOKE_SECRET","value":"hello123456","is_secret":true}' > "$TMP/env"
python3 -c "import json;d=json.load(open('$TMP/env'));assert 'hello123456' not in d['value'],d;print('  OK: masked as',d['value'])"

echo "[6/8] Start / status / stop"
curl -sf -X POST "$BASE/api/projects/$PID/start" -H "Authorization: Bearer $TOKEN" > /dev/null
curl -sf "$BASE/api/projects/$PID/status" -H "Authorization: Bearer $TOKEN" > "$TMP/status"
python3 -c "import json;d=json.load(open('$TMP/status'));assert d['running'] or d['status']=='running',d;print('  OK: status',d['status'])"
curl -sf -X POST "$BASE/api/projects/$PID/stop" -H "Authorization: Bearer $TOKEN" > /dev/null
echo "  OK: stopped"

echo "[7/8] Deploy + public access"
curl -sf -X POST "$BASE/api/projects/$PID/deploy" -H "Authorization: Bearer $TOKEN" > /dev/null
curl -sf "$BASE/apps/$SLUG/" > "$TMP/page"
grep -q 'smoke ok' "$TMP/page" && echo "  OK: public URL serves updated content"

echo "[8/8] Admin authorization"
curl -s -o /dev/null -w '%{http_code}' "$BASE/api/admin/stats" -H "Authorization: Bearer $TOKEN" > "$TMP/code"
CODE=$(cat "$TMP/code")
[ "$CODE" = "403" ] && echo "  OK: non-admin receives 403" || { echo "  FAIL: got $CODE"; exit 1; }

echo "ALL SMOKE TESTS PASSED"
