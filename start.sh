#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "PORT must be between 1 and 65535." >&2; exit 1; }
export PORT PROJECT_DIR

run_timed() {
  /usr/bin/time -p "$@"
}

if [[ -f "$PROJECT_DIR/package.json" ]]; then
  if [[ -f "$PROJECT_DIR/package-lock.json" ]]; then
    run_timed npm ci --no-audit --no-fund
  else
    run_timed npm install --no-audit --no-fund
  fi

  if BUILD_SCRIPT="$(run_timed node -e 'const p=require(process.argv[1]); process.stdout.write(p.scripts?.build || "")' "$PROJECT_DIR/package.json")" && [[ -n "$BUILD_SCRIPT" ]]; then
    run_timed npm run build
  fi
fi

if [[ -f "$PROJECT_DIR/dist/index.html" ]]; then
  STATIC_DIR="$PROJECT_DIR/dist"
elif [[ -f "$PROJECT_DIR/index.html" ]]; then
  STATIC_DIR="$PROJECT_DIR"
else
  echo "No built static app found. Provide index.html or build output at dist/index.html." >&2
  exit 1
fi

STATIC_DIR="$(cd "$STATIC_DIR" && pwd -P)"
case "$STATIC_DIR/" in
  "$PROJECT_DIR/"*) ;;
  *) echo "Static build output must stay inside PROJECT_DIR." >&2; exit 1 ;;
esac
export STATIC_DIR

METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
export METADATA_DIR
run_timed node -e 'const fs=require("node:fs"); fs.mkdirSync(process.env.METADATA_DIR,{recursive:true}); fs.writeFileSync(`${process.env.METADATA_DIR}/deployment-output.json`,JSON.stringify({project:process.env.PROJECT_DIR,directory:process.env.STATIC_DIR}))'

printf 'Serving %s on 0.0.0.0:%s\n' "$STATIC_DIR" "$PORT"
exec /usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$STATIC_DIR"
