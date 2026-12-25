#!/usr/bin/env bash
set -euo pipefail

: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL.}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory outside the project.}"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
CAPTURE_DIR="$(cd "$CAPTURE_DIR" && pwd -P)"
case "$CAPTURE_DIR/" in
  "$PROJECT_DIR/"*) echo "CAPTURE_DIR must be outside the project source." >&2; exit 1 ;;
esac
export CAPTURE_URL CAPTURE_DIR

/usr/bin/time -p node --input-type=module <<'NODE'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const stamp = () => process.hrtime.bigint()
async function timed(label, task) {
  const start = stamp()
  try { return await task() }
  finally { console.log(`${label}: ${(Number(stamp() - start) / 1e9).toFixed(3)}s`) }
}
const fail = (message, code = 1) => Object.assign(new Error(message), { exitCode: code })
const output = process.env.CAPTURE_DIR
const url = process.env.CAPTURE_URL
let browser
let exitCode = 0

try {
  new URL(url)
  mkdirSync(output, { recursive: true })
  const runtime = join(process.env.HOME, '.local/share/omgithub-playwright')
  const require = createRequire(join(runtime, 'package.json'))
  const { chromium } = require('playwright')
  const config = JSON.parse(readFileSync(join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'))
  if (process.platform === 'linux') process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim()

  browser = await timed('browser launch', () => chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }).catch(error => { throw fail(`Browser launch failed: ${error.message}`, 75) }))
  for (const [name, width, height] of [['desktop', 1280, 900], ['mobile', 390, 844]]) {
    const page = await timed(`${name} page creation`, () => browser.newPage({ viewport: { width, height } }).catch(error => { throw fail(`Browser page creation failed: ${error.message}`, 75) }))
    page.setDefaultTimeout(30000)
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))

    let response
    try {
      response = await timed(`${name} navigation`, () => page.goto(url, { waitUntil: 'load', timeout: 45000 }))
    } catch (error) {
      throw fail(`Navigation failed for ${url}: ${error.message}`, 75)
    }
    if (!response?.ok()) {
      const status = response?.status()
      throw fail(`Preview returned HTTP ${status ?? 'no response'} for ${url}`, !status || [408, 429, 500, 502, 503, 504].includes(status) ? 75 : 1)
    }

    await timed(`${name} render wait`, async () => {
      await page.locator('body').waitFor({ state: 'visible' })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForFunction(() => {
        const body = document.body
        if (!body || body.getBoundingClientRect().width === 0 || body.getBoundingClientRect().height === 0) return false
        const text = (body.innerText || '').trim()
        const visual = body.querySelector('canvas, svg, img, video')
        return Boolean(text || visual)
      }, null, { timeout: 30000 }).catch(error => { throw fail(`Page rendered no visible app content: ${error.message}`) })
    })
    if (pageErrors.length) throw fail(`${name} page errors: ${pageErrors.join('; ')}`)

    await timed(`${name} screenshot`, () => page.screenshot({ path: join(output, `final-${name}.png`), fullPage: false, animations: 'disabled', timeout: 30000 }).catch(error => { throw fail(`Screenshot failed: ${error.message}`, browser?.isConnected() ? 1 : 75) }))
    await timed(`${name} page close`, () => page.close())
  }
} catch (error) {
  console.error(error)
  exitCode = error.exitCode || 1
} finally {
  if (browser) {
    try { await timed('browser close', () => browser.close()) }
    catch (error) { console.error(error); exitCode ||= 75 }
  }
}
process.exitCode = exitCode
NODE
