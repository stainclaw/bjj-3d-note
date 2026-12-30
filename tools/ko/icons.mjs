import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire("/workspace/.tmp/domtest/node_modules/");
const { chromium } = require("playwright-core");
const svg = readFileSync("apps/web/public/favicon.svg", "utf8");
const browser = await chromium.launch({
  executablePath: "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  const ctx = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  // Bleed the rounded square to the edges for iOS, which masks corners itself.
  const full = svg.replace('<rect width="128" height="128" rx="28"', '<rect width="128" height="128" rx="0"');
  await page.setContent(`<html><body style="margin:0;background:#0e1726">${size === 180 ? full : svg}</body></html>`);
  const el = await page.evaluateHandle((size) => { const s = document.querySelector("svg"); s.setAttribute("width", size); s.setAttribute("height", size); s.style.display = "block"; return s; }, size);
  await el.asElement().screenshot({ path: `apps/web/public/${name}`, omitBackground: false });
  await ctx.close();
  console.log("wrote", name, size);
}
// maskable 512: navy full bleed with the icon at 80% in the safe zone
{
  const ctx = await browser.newContext({ viewport: { width: 512, height: 512 } });
  const page = await ctx.newPage();
  await page.setContent(`<html><body style="margin:0;background:#0e1726;width:512px;height:512px;display:grid;place-items:center"><div style="width:410px;height:410px">${svg.replace('<rect width="128" height="128" rx="28"','<rect width="128" height="128" rx="0"')}</div></body></html>`);
  await page.evaluate(() => { const s = document.querySelector("svg"); s.setAttribute("width", 410); s.setAttribute("height", 410); });
  await page.screenshot({ path: "apps/web/public/icon-512-maskable.png" });
  await ctx.close();
  console.log("wrote icon-512-maskable.png");
}
await browser.close();
