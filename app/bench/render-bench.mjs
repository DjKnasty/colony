// Render/turn benchmark (headless Chromium, SwiftShader/CPU raster, iPhone 15 viewport).
// Serve a web export first: npx expo export --platform web && (cd dist && python3 -m http.server 8099)
// Usage: node bench/render-bench.mjs <colonies 2-5>   (URL=... to point elsewhere)
// Headless web (Chromium + SwiftShader CPU raster, iPhone 15 viewport) render/turn benchmark.
import { chromium, devices } from 'playwright';
const COLONIES = Number(process.argv[2] ?? 4);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 2 });
const page = await ctx.newPage(); page.setDefaultTimeout(120000);
const perf = [];
page.on('console', (m) => { if (m.text().startsWith('perf') && !m.text().startsWith('perf overlay') && !m.text().startsWith('perf step')) perf.push(m.text()); });
await page.addInitScript(() => { window.__debugTaps = true; });
await page.goto(process.env.URL ?? 'http://localhost:8099/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
await page.getByText('New game', { exact: true }).click();
await page.waitForTimeout(800);
await page.getByText(COLONIES === 2 ? 'duel' : `${COLONIES - 1} rivals`).click();
await page.waitForTimeout(300);
let t = Date.now();
await page.getByText('Start as', { exact: false }).click();
await page.waitForFunction(() => !!window.__hexToScreen, null, { polling: 50 });
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const mapReady = Date.now() - t;
if (!process.env.NOTILES) await page.waitForFunction(() => window.__tilesDone0, null, { polling: 100 }).catch(() => {});
const tilesDone = Date.now() - t;
const turns = [];
for (let i = 0; i < 3; i++) {
  const before = await page.evaluate(() => window.__colony.world.turn);
  t = Date.now();
  await page.getByText('End Turn').click();
  await page.waitForFunction((b) => window.__colony.world.turn > b && !window.__colony.resolving, before, { polling: 16 });
  turns.push(Date.now() - t);
  await page.getByText('Continue', { exact: true }).click().catch(() => {});
  await page.waitForTimeout(300);
}
t = Date.now();
await page.getByText('⬇ Nest', { exact: true }).click();
await page.waitForFunction(() => document.body.innerText.includes('⬆ Surface'), null, { polling: 16 });
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const under = Date.now() - t;
console.log(JSON.stringify({ colonies: COLONIES, mapReadyMs: mapReady, fullResDoneMs: tilesDone, endTurnMs: turns, undergroundFirstMs: under, perf }));
await browser.close();
