#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "PORT must be between 1 and 65535." >&2; exit 1; }
export PORT PROJECT_DIR

run() {
  /usr/bin/time -p "$@"
}

if [[ -f package.json ]]; then
  if [[ ! -d node_modules ]]; then
    if [[ -f package-lock.json ]]; then
      run npm ci --no-audit --no-fund
    elif [[ -f pnpm-lock.yaml ]] && command -v pnpm >/dev/null 2>&1; then
      run pnpm install --frozen-lockfile
    elif [[ -f yarn.lock ]] && command -v yarn >/dev/null 2>&1; then
      run yarn install --frozen-lockfile
    else
      run npm install --no-audit --no-fund
    fi
  fi
  if run node -e 'const p=require("./package.json"); process.exit(p.scripts?.build ? 0 : 1)'; then
    run npm run build
  fi
fi

STATIC_DIR="${STATIC_DIR:-}"
if [[ -z "$STATIC_DIR" ]]; then
  for candidate in dist build out .; do
    if [[ -f "$candidate/index.html" ]]; then STATIC_DIR="$candidate"; break; fi
  done
fi
[[ -n "$STATIC_DIR" ]] || { echo "No static index.html found. Add a root index.html or configure a package build that produces dist/index.html." >&2; exit 1; }
STATIC_DIR="$(cd "$STATIC_DIR" && pwd)"
[[ "$STATIC_DIR" == "$PROJECT_DIR" || "$STATIC_DIR" == "$PROJECT_DIR"/* ]] || { echo "Static output must remain inside PROJECT_DIR ($PROJECT_DIR)." >&2; exit 1; }
[[ -f "$STATIC_DIR/index.html" ]] || { echo "Static output is missing index.html: $STATIC_DIR" >&2; exit 1; }
export STATIC_DIR

DEPLOYMENT_METADATA="/home/runner/work/_temp/omgithub-web/deployment-output.json"
run mkdir -p "$(dirname "$DEPLOYMENT_METADATA")"
PROJECT_DIR="$PROJECT_DIR" STATIC_DIR="$STATIC_DIR" DEPLOYMENT_METADATA="$DEPLOYMENT_METADATA" run node -e 'const fs=require("node:fs");const path=require("node:path");const file=process.env.DEPLOYMENT_METADATA;fs.writeFileSync(file,JSON.stringify({project:process.env.PROJECT_DIR,directory:process.env.STATIC_DIR},null,2)+"\n")'

# Keep the server in the foreground so the controller can supervise its lifecycle.
run node --input-type=module <<'NODE'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep, join } from 'node:path'

const root = resolve(process.env.STATIC_DIR)
const port = Number(process.env.PORT || 3000)
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'], ['.ico', 'image/x-icon'], ['.wasm', 'application/wasm'],
  ['.glb', 'model/gltf-binary'], ['.mp3', 'audio/mpeg'], ['.ogg', 'audio/ogg'],
  ['.mp4', 'video/mp4'], ['.woff', 'font/woff'], ['.woff2', 'font/woff2']
])
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost')
    let pathname = decodeURIComponent(url.pathname)
    let file = resolve(root, `.${pathname}`)
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end('Forbidden')
      return
    }
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
      await stat(file)
    } catch {
      // Support client-side routes without hiding missing asset failures.
      if (extname(pathname)) { res.writeHead(404).end('Not found'); return }
      file = join(root, 'index.html')
    }
    const body = await readFile(file)
    res.writeHead(200, {
      'Content-Type': mime.get(extname(file).toLowerCase()) || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    })
    if (req.method === 'HEAD') res.end()
    else res.end(body)
  } catch (error) {
    console.error(error)
    if (!res.headersSent) res.writeHead(500)
    res.end('Internal server error')
  }
})
server.listen(port, '0.0.0.0', () => console.log(`Serving ${root} on 0.0.0.0:${port}`))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)))
NODE
