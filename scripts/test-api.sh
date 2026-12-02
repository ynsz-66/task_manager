#!/usr/bin/env bash
# Runs every Postman collection in postman/collections/ against the local API.
# The auth collections run on a throwaway account (random password), deleted at the end.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE_URL="${BASE_URL:-http://localhost:3000/api}"
MCP_URL="${MCP_URL:-http://127.0.0.1:8000/mcp}"

TOKEN="${API_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f "$ROOT/.env" ]; then
  TOKEN="$(sed -n 's/^API_TOKEN=//p' "$ROOT/.env" | tail -n 1 | tr -d "\"'\r")"
fi
if [ -z "$TOKEN" ]; then
  echo "No API_TOKEN: export it or set it in .env (repo root)" >&2
  exit 1
fi

# Optional: the MCP server is open when MCP_TOKEN is empty (its token tests are then skipped).
MCP_TOKEN="${MCP_TOKEN:-}"
if [ -z "$MCP_TOKEN" ] && [ -f "$ROOT/.env" ]; then
  MCP_TOKEN="$(sed -n 's/^MCP_TOKEN=//p' "$ROOT/.env" | tail -n 1 | tr -d "\"'\r")"
fi

URI="${MONGODB_URI:-}"
if [ -z "$URI" ] && [ -f "$ROOT/.env" ]; then
  URI="$(sed -n 's/^MONGODB_URI=//p' "$ROOT/.env" | tail -n 1 | tr -d "\"'\r")"
fi
if [ -z "$URI" ]; then
  echo "No MONGODB_URI: export it or set it in .env (repo root)" >&2
  exit 1
fi

# Any HTTP answer (even 401) means the API is up; curl prints 000 when nothing listens.
status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$BASE_URL/tasks" || true)"
if [ "$status" = "000" ]; then
  echo "API not reachable at $BASE_URL: start it with \`make dev\`" >&2
  exit 1
fi

AUTH_USERNAME="postman-test-$(openssl rand -hex 4)"
AUTH_PASSWORD="$(openssl rand -base64 24)"
delete_test_user() {
  MONGODB_URI="$URI" "$ROOT/scripts/delete-user.sh" "$AUTH_USERNAME" || echo "could not delete test user $AUTH_USERNAME" >&2
}
trap delete_test_user EXIT
printf '%s\n' "$AUTH_PASSWORD" | MONGODB_URI="$URI" "$ROOT/scripts/create-user.sh" "$AUTH_USERNAME"

failed=()
passed=()
skipped=()
for dir in "$ROOT"/postman/collections/*/; do
  name="$(basename "$dir")"
  # A collection without requests runs 0 assertions and exits 0: it must not count as a pass.
  if [ -z "$(find "$dir" -name '*.request.yaml' -print -quit)" ]; then
    skipped+=("$name")
    continue
  fi
  echo "=== $name ==="
  # --env-var takes precedence over the collection-level baseUrl variable.
  if postman collection run "$dir" \
      --env-var "apiToken=$TOKEN" \
      --env-var "baseUrl=$BASE_URL" \
      --env-var "mcpUrl=$MCP_URL" \
      --env-var "mcpToken=$MCP_TOKEN" \
      --env-var "authUsername=$AUTH_USERNAME" \
      --env-var "authPassword=$AUTH_PASSWORD"; then
    passed+=("$name")
  else
    failed+=("$name")
  fi
done

echo
echo "Summary: ${#passed[@]} passed, ${#failed[@]} failed, ${#skipped[@]} skipped (no request)"
for n in ${passed[@]+"${passed[@]}"}; do echo "  PASS  $n"; done
for n in ${failed[@]+"${failed[@]}"}; do echo "  FAIL  $n"; done
for n in ${skipped[@]+"${skipped[@]}"}; do echo "  SKIP  $n"; done
[ "${#failed[@]}" -eq 0 ] && [ "${#passed[@]}" -gt 0 ]
