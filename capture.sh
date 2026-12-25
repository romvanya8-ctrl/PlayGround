#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL to capture.}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to the evidence output directory.}"
export PROJECT_DIR CAPTURE_URL CAPTURE_DIR

/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
/usr/bin/time -p node --input-type=module <<'NODE'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve, join, relative, isAbsolute } from 'node:path'
import { createRequire } from 'node:module'

const fail = (message, code = 1) => { const error = new Error(message); error.exitCode = code; throw error }
let browser
try {
  const url = process.env.CAPTURE_URL
  const output = resolve(process.env.CAPTURE_DIR)
  const project = resolve(process.env.PROJECT_DIR)
  let parsed
  try { parsed = new URL(url) } catch { fail('CAPTURE_URL must be an absolute HTTP or HTTPS URL.') }
  if (!['http:', 'https:'].includes(parsed.protocol)) fail('CAPTURE_URL must use HTTP or HTTPS.')
  if (output === project || output.startsWith(project + '/')) fail('CAPTURE_DIR must be outside the project source tree.')
  if (!isAbsolute(process.env.CAPTURE_DIR)) fail('CAPTURE_DIR must be an absolute path.')
  mkdirSync(output, { recursive: true })

  const runtime = join(process.env.HOME, '.local/share/omgithub-playwright')
  const require = createRequire(join(runtime, 'package.json'))
  let chromium, config
  try {
    ({ chromium } = require('playwright'))
    config = JSON.parse(readFileSync(join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'))
  } catch (error) { fail(`Browser capture dependencies/configuration are unavailable: ${error.message}`, 75) }
  if (process.platform === 'linux') {
    try { process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim() }
    catch (error) { fail(`Browser display is unavailable: ${error.message}`, 75) }
  }
  try { browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }) }
  catch (error) { fail(`Unable to launch capture browser: ${error.message}`, 75) }

  for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    let page
    try {
      page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: name === 'mobile', hasTouch: name === 'mobile' })
      page.setDefaultTimeout(30000)
      const failures = []
      page.on('pageerror', error => failures.push(`JavaScript error: ${error.message}`))
      page.on('response', response => {
        try {
          if (response.status() >= 400 && new URL(response.url()).origin === parsed.origin) {
            failures.push(`HTTP ${response.status()}: ${response.url()}`)
          }
        } catch {}
      })
      let response
      try { response = await page.goto(url, { waitUntil: 'load', timeout: 45000 }) }
      catch (error) { fail(`Navigation/browser infrastructure failed for ${name}: ${error.message}`, 75) }
      if (!response || response.status() >= 500 || [408, 429].includes(response.status())) {
        fail(`Preview temporarily unavailable (${response?.status() ?? 'no response'}) at ${url}`, 75)
      }
      if (!response.ok()) fail(`Preview returned HTTP ${response.status()} at ${url}`)
      try {
        await page.locator('body').waitFor({ state: 'visible', timeout: 30000 })
        await page.waitForFunction(() => document.fonts.status === 'loaded', { timeout: 30000 })
        // Wait for meaningful visible UI: text, an image, or a drawable game/render canvas.
        await page.waitForFunction(() => {
          const visible = element => {
            const style = getComputedStyle(element)
            const rect = element.getBoundingClientRect()
            return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0
          }
          const text = [...document.querySelectorAll('body *')].some(element => visible(element) && element.children.length === 0 && (element.textContent || '').trim().length > 0)
          const media = [...document.querySelectorAll('canvas, img, video, svg')].some(element => visible(element) && (element.tagName !== 'CANVAS' || (element.width > 100 && element.height > 100)))
          return text || media
        }, { timeout: 20000 })
        await page.waitForTimeout(1200)
      } catch (error) { fail(`Rendered-content check failed for ${name}: ${error.message}`) }
      if (failures.length) fail(`${name} view has rendering/network defects: ${failures.join('; ')}`)
      try { await page.screenshot({ path: join(output, `final-${name}.png`), fullPage: false, timeout: 30000 }) }
      catch (error) { fail(`Screenshot capture failed for ${name}: ${error.message}`, browser.isConnected() ? 1 : 75) }
      console.log(`Saved ${name} screenshot at ${join(output, `final-${name}.png`)} (${width}x${height}).`)
    } finally {
      await page?.close().catch(error => console.error(`Could not close ${name} page: ${error.message}`))
    }
  }
} catch (error) {
  console.error(error)
  process.exitCode = error.exitCode || 1
} finally {
  if (browser) {
    try { await browser.close() }
    catch (error) { console.error(`Could not close capture browser: ${error.message}`); process.exitCode ||= 75 }
  }
}
NODE
