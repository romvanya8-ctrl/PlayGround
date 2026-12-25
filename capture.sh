#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CAPTURE_URL="${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
CAPTURE_DIR="${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory}"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
export CAPTURE_URL CAPTURE_DIR
/usr/bin/time -p node <<'NODE'
const { createRequire } = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const runtime = path.join(process.env.HOME, '.local/share/omgithub-playwright');
const configPath = path.join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json');
if (!fs.existsSync(configPath)) {
  console.error(`Browser configuration is missing: ${configPath}`);
  process.exit(75);
}
let chromium;
try {
  const require = createRequire(path.join(runtime, 'package.json'));
  ({ chromium } = require('playwright'));
} catch (error) {
  console.error(`Playwright is unavailable: ${error.message}`);
  process.exit(75);
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const url = process.env.CAPTURE_URL;
const out = process.env.CAPTURE_DIR;
const temporary = error => Object.assign(error, { exitCode: 75 });
let browser;
(async () => {
  try {
    if (process.platform === 'linux' && !process.env.DISPLAY) {
      const displayFile = path.join(runtime, 'display');
      if (!fs.existsSync(displayFile)) throw temporary(new Error('X display is not configured'));
      process.env.DISPLAY = ':' + fs.readFileSync(displayFile, 'utf8').trim();
    }
    browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }).catch(error => { throw temporary(error); });
    for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }).catch(error => { throw temporary(error); });
      page.setDefaultTimeout(30000);
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      let response;
      try { response = await page.goto(url, { waitUntil: 'load', timeout: 45000 }); }
      catch (error) { await page.close().catch(() => {}); throw temporary(error); }
      if (!response || !response.ok()) {
        const status = response?.status();
        await page.close().catch(() => {});
        throw Object.assign(new Error(`Preview returned HTTP ${status ?? 'no response'}`), { exitCode: !status || [408, 429, 500, 502, 503, 504].includes(status) ? 75 : 1 });
      }
      try {
        await page.locator('#app canvas').waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForFunction(() => {
          const canvas = document.querySelector('#app canvas');
          const loading = document.querySelector('#loading');
          return canvas && canvas.width > 0 && canvas.height > 0 && (!loading || loading.classList.contains('done'));
        }, null, { timeout: 30000 });
        await page.waitForTimeout(1200);
        if (pageErrors.length) throw new Error(`Page runtime error: ${pageErrors.join('; ')}`);
      } catch (error) {
        await page.close().catch(() => {});
        throw error;
      }
      try {
        await page.screenshot({ path: path.join(out, `final-${name}.png`), timeout: 30000 });
      } catch (error) {
        await page.close().catch(() => {});
        if (error.name === 'TimeoutError' || !browser.isConnected()) throw temporary(error);
        throw error;
      }
      await page.close();
      console.log(`Captured ${name}: ${width}x${height} -> ${path.join(out, `final-${name}.png`)}`);
    }
  } catch (error) {
    console.error(error);
    process.exitCode = error.exitCode || 1;
  } finally {
    if (browser) await browser.close().catch(error => { console.error(error); process.exitCode ||= 75; });
  }
})();
NODE
