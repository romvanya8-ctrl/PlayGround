#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
export PORT
: "${OPENCODE_WEB_DIR:=/home/runner/work/_temp/omgithub-web}"
mkdir -p "$OPENCODE_WEB_DIR"

/usr/bin/time -p npm ci
needs_build=false
if [[ ! -f "$PROJECT_DIR/dist/index.html" || "$PROJECT_DIR/package.json" -nt "$PROJECT_DIR/dist/index.html" || "$PROJECT_DIR/package-lock.json" -nt "$PROJECT_DIR/dist/index.html" ]]; then
  needs_build=true
elif find "$PROJECT_DIR/src" "$PROJECT_DIR/public" -type f -newer "$PROJECT_DIR/dist/index.html" -print -quit 2>/dev/null | grep -q .; then
  needs_build=true
elif [[ -f "$PROJECT_DIR/index.html" && "$PROJECT_DIR/index.html" -nt "$PROJECT_DIR/dist/index.html" ]]; then
  needs_build=true
fi
if [[ "$needs_build" == true ]]; then
  /usr/bin/time -p npm run build
fi
/usr/bin/time -p node - "$PROJECT_DIR" "$PROJECT_DIR/dist" "$OPENCODE_WEB_DIR/deployment-output.json" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [project, directory, output] = process.argv.slice(2).map(p => path.resolve(p));
if (!directory.startsWith(project + path.sep)) throw new Error('Built directory must be inside PROJECT_DIR');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify({ project, directory }, null, 2) + '\n');
NODE
/usr/bin/time -p npm run preview -- --host 0.0.0.0 --port "$PORT" --strictPort
