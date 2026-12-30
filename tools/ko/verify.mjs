// 주짓수 3D 노트(웹앱) 검증 스크립트 — 데스크톱 1440×900 · 모바일 390×844
// 실행: LD_LIBRARY_PATH=/workspace/sysroot/usr/lib/x86_64-linux-gnu node tools/ko/verify.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const require = createRequire("/workspace/.tmp/domtest/node_modules/");
const { chromium } = require("playwright-core");

const DIST = "/workspace/work/bjj-3d-note/apps/web/dist";
const DL = "/workspace/downloads";
const TMP = "/workspace/work/bjj-3d-note/tools/ko/.verify";
mkdirSync(DL, { recursive: true });
mkdirSync(TMP, { recursive: true });
const PORT = 8766;
const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "--directory", DIST], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 900));

const report = { checks: [], errors: [], screenshots: [] };
const ok = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail }); console.log(pass ? "PASS" : "FAIL", name, detail ?? ""); };
const shot = async (page, file) => {
  for (let i = 0; i < 4; i++) {
    try { await page.screenshot({ path: `${DL}/${file}`, timeout: 20000 }); report.screenshots.push(`${DL}/${file}`); return; }
    catch (e) { console.log("shot retry", i, file, String(e.message).slice(0, 80)); await page.waitForTimeout(1200); }
  }
  report.errors.push("screenshot failed: " + file);
};

const launch = () => chromium.launch({
  executablePath: "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
let browser = await launch();

async function openPanel(page) {
  if (!(await page.evaluate(() => document.body.classList.contains("open")))) await page.click("#menu");
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#panel")).transform === "none", null, { timeout: 15000 });
  await page.waitForTimeout(600);
}
async function closePanel(page) {
  if (await page.evaluate(() => document.body.classList.contains("open"))) await page.click("#panel-close");
  await page.waitForTimeout(400);
}
const waitReady = async (page) => {
  await page.waitForFunction(() => !!document.querySelector("#title") && document.querySelector("#title").textContent.length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  if (await page.isVisible("#help")) { await page.click("#help-ok"); await page.waitForTimeout(500); }
};

try {
  // ============================ DESKTOP 1440×900 ============================
  const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "ko-KR", acceptDownloads: true });
  const page = await dctx.newPage();
  page.on("pageerror", (e) => report.errors.push("desktop pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") report.errors.push("desktop console: " + m.text()); });

  await page.goto(`http://127.0.0.1:${PORT}/?frame=6`, { waitUntil: "load" });
  await waitReady(page);
  await page.waitForTimeout(1500);

  // 1) 한국어 UI + 3D 캔버스
  const base = await page.evaluate(() => {
    const c = document.querySelector("#view");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    return {
      lang: document.documentElement.lang,
      title: document.querySelector("#title")?.textContent,
      sub: document.querySelector("#title-en")?.textContent,
      ends: document.querySelector("#ends")?.textContent,
      menu: document.querySelector("#menu")?.textContent,
      caption: document.querySelector("#caption")?.textContent,
      glVersion: gl ? gl.getParameter(gl.VERSION) : null,
      canvasSize: [c.width, c.height],
      look: JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").look ?? "default(gi)",
      fighters: JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").fighters ?? [],
    };
  });
  ok("한국어 UI (lang=ko, 제목·메뉴 한글)", base.lang === "ko" && /클로즈드 가드에서 암바/.test(base.title) && /둘러보기/.test(base.menu), base);
  ok("3D WebGL 캔버스 렌더링", !!base.glVersion && base.canvasSize[0] > 0, base.glVersion + " " + base.canvasSize.join("x"));
  ok("도복 룩·기본 프리셋(파랑·흰) 적용", base.look === "gi" && base.fighters[0]?.color === "#2457b8" && base.fighters[1]?.color === "#eef0ea", { look: base.look, fighters: base.fighters.map((f) => f?.color) });
  await shot(page, "bjj-3d-note-desktop-main.png");

  // 2) 패널 + 추천 칩
  await openPanel(page);
  const panel = await page.evaluate(() => ({
    nowTitle: document.querySelector(".now h2")?.textContent,
    nowEn: document.querySelector(".now .orig")?.textContent,
    rec: [...document.querySelectorAll("#rec-chips button")].map((b) => b.textContent),
    recCount: document.querySelectorAll("#rec-chips button").length,
    tabs: [...document.querySelectorAll("#panel-body .tabs button")].map((b) => b.textContent),
  }));
  ok("패널: 한국어 제목 + 영문 원문 병기", /클로즈드 가드에서 암바/.test(panel.nowTitle ?? "") && /Armbar setup from closed guard/.test(panel.nowEn ?? ""), panel.nowTitle + " / " + panel.nowEn);
  ok("클로즈드 가드 추천 칩", panel.recCount === 10 && panel.rec.includes("클로즈드 가드") && panel.rec.includes("암 드래그") && panel.rec.includes("힙 이스케이프") && panel.rec.includes("암바") && panel.rec.includes("트라이앵글"), panel.rec);

  // 3) 클로즈드 가드 검색
  await page.fill("#search", "클로즈드 가드");
  await page.waitForTimeout(500);
  const search = await page.evaluate(() => ({
    rows: [...document.querySelectorAll("#panel-body .rows a")].slice(0, 8).map((a) => ({ main: a.querySelector(".main .name-text")?.textContent, orig: a.querySelector(".orig")?.textContent })),
    total: document.querySelectorAll("#panel-body .rows a").length,
  }));
  ok("검색 '클로즈드 가드' → 한국어 결과", search.total > 10 && search.rows.some((r) => /클로즈드 가드/.test(r.main ?? "")), { total: search.total, first: search.rows.slice(0, 3) });
  await shot(page, "bjj-3d-note-desktop-search.png");
  await page.fill("#search", "");
  await page.waitForTimeout(400);

  // 4) 북마크 + 개인 메모 (현재 기술 t) → 새로고침 유지
  await page.click("#bm-btn");
  await page.waitForTimeout(500);
  await page.fill("#note-input", "관장님: 팔을 몸 가까이 붙이고 힙을 확실히 돌리기");
  await page.waitForTimeout(400);
  const afterNote = await page.evaluate(() => ({
    bm: document.querySelector("#bm-btn")?.textContent,
    pressed: document.querySelector("#bm-btn")?.getAttribute("aria-pressed"),
    star: document.querySelector("#star-btn")?.textContent,
    store: JSON.parse(localStorage.getItem("bjj3d.bookmarks.v1") ?? "{}"),
  }));
  ok("북마크 원클릭 저장 + 메모 저장", afterNote.pressed === "true" && /저장됨/.test(afterNote.bm ?? "") && afterNote.star === "★" && Object.values(afterNote.store).some((v) => /관장님/.test(v.note)), afterNote.bm + " | " + JSON.stringify(Object.keys(afterNote.store)));

  // 두 번째 북마크: 제목 카드 ☆ 로 니 온 벨리에서 암바를 저장하고, 클로즈드 가드 포지션도 하나
  await page.evaluate(() => { location.hash = "#p/110"; });
  await page.waitForTimeout(1500);
  await page.click("#star-btn");
  await page.waitForTimeout(600);
  await page.fill("#note-input", "클로즈드 가드에서 힙 브레이크 → 포스처 브레이크 확인");
  await page.waitForTimeout(400);

  // 새로고침 후 유지 확인
  await page.reload({ waitUntil: "load" });
  await waitReady(page);
  await page.waitForTimeout(1200);
  const persisted = await page.evaluate(() => ({
    hash: location.hash,
    star: document.querySelector("#star-btn")?.textContent,
    store: JSON.parse(localStorage.getItem("bjj3d.bookmarks.v1") ?? "{}"),
  }));
  ok("새로고침 후 북마크·메모 유지", persisted.star === "★" && Object.keys(persisted.store).length === 2 && Object.values(persisted.store).some((v) => /힙 브레이크/.test(v.note)), { hash: persisted.hash, keys: Object.keys(persisted.store) });

  // 북마크 탭 + 필터 + 내보내기 + 가져오기
  await openPanel(page);
  await page.click('#panel-body .tabs button:has-text("북마크")');
  await page.waitForTimeout(600);
  const bmTab = await page.evaluate(() => ({
    rows: [...document.querySelectorAll("#bm-list-box .rows a")].map((a) => a.querySelector(".main .name-text")?.textContent + " || " + a.querySelector(".sub")?.textContent),
    count: document.querySelectorAll("#bm-list-box .rows a").length,
  }));
  ok("★ 북마크 탭: 저장 목록 + 메모 표시", bmTab.count === 2 && bmTab.rows.some((r) => /관장님/.test(r)), bmTab.rows);
  await shot(page, "bjj-3d-note-desktop-bookmarks.png");

  // 필터
  await page.fill("#bm-filter", "힙 브레이크");
  await page.waitForTimeout(400);
  const filtered = await page.evaluate(() => document.querySelectorAll("#bm-list-box .rows a").length);
  ok("북마크 필터(메모 내용으로 검색)", filtered === 1, { filtered });
  await page.fill("#bm-filter", "");
  await page.waitForTimeout(300);

  // 내보내기
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("#bm-export")]);
  const exportPath = `${TMP}/export.json`;
  await download.saveAs(exportPath);
  const exported = JSON.parse(readFileSync(exportPath, "utf8"));
  ok("JSON 내보내기", exported.app === "bjj-3d-note" && exported.bookmarks.length === 2 && exported.bookmarks.every((b) => b.ref && b.note !== undefined), { file: download.suggestedFilename(), n: exported.bookmarks.length });
  // 가져오기: 기존 데이터를 지우고 파일로 복원
  await page.evaluate(() => localStorage.removeItem("bjj3d.bookmarks.v1"));
  await page.reload({ waitUntil: "load" });
  await waitReady(page);
  await openPanel(page);
  await page.click('#panel-body .tabs button:has-text("북마크")');
  await page.waitForTimeout(500);
  const emptyCount = await page.evaluate(() => ({ rows: document.querySelectorAll("#bm-list-box .rows a").length, text: document.querySelector("#bm-list-box .empty")?.textContent }));
  await page.setInputFiles("#bm-file", exportPath);
  await page.waitForTimeout(900);
  const imported = await page.evaluate(() => ({
    rows: document.querySelectorAll("#bm-list-box .rows a").length,
    store: Object.keys(JSON.parse(localStorage.getItem("bjj3d.bookmarks.v1") ?? "{}")).length,
    toast: document.querySelector(".toast")?.textContent,
  }));
  ok("JSON 가져오기(비운 뒤 복원)", emptyCount.rows === 0 && imported.rows === 2 && imported.store === 2, { before: emptyCount, imported });
  await closePanel(page);

  await dctx.close();

  // ============================ DESKTOP 2 (gi colours · dark theme) ============================
  const dctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "ko-KR" });
  const page2 = await dctx2.newPage();
  page2.on("pageerror", (e) => report.errors.push("desktop2 pageerror: " + e.message));
  page2.on("console", (m) => { if (m.type() === "error") report.errors.push("desktop2 console: " + m.text()); });
  await page2.goto(`http://127.0.0.1:${PORT}/?frame=30#p/110`, { waitUntil: "load" });
  await waitReady(page2);
  await page2.waitForTimeout(1500);

  // 5) 도복 색: 🎽 빠른 토글 / ⚙ 프리셋 / 선수 꾸미기 개별 색
  const before = await page2.evaluate(() => JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").fighters?.map((f) => f.color));
  await page2.click("#gi-btn");
  await page2.waitForTimeout(700);
  const afterQuick = await page2.evaluate(() => ({ preset: JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").giPreset, colors: JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").fighters.map((f) => f.color) }));
  ok("🎽 빠른 토글 → 다음 프리셋(파랑·흰 → 검정·흰)", afterQuick.preset === "blackWhite" && afterQuick.colors[0] === "#20242c" && afterQuick.colors[1] === "#eef0ea", { before, afterQuick });

  await page2.click("#settings-btn");
  await page2.waitForTimeout(500);
  await shot(page2, "bjj-3d-note-desktop-settings.png");
  const giRow = await page2.evaluate(() => [...document.querySelectorAll("#gi-preset button")].map((b) => `${b.textContent}:${b.getAttribute("aria-pressed")}`));
  ok("⚙ 설정에 도복 색 프리셋 줄", giRow.length === 5 && giRow.some((r) => r.endsWith(":true")), giRow);
  await page2.click('#gi-preset button[data-value="blackWhite"]');
  await page2.waitForTimeout(700);
  const afterPreset = await page2.evaluate(() => ({ preset: JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").giPreset, colors: JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}").fighters.map((f) => f.color) }));
  ok("⚙ 프리셋 '검정 도복·흰 도복' 적용", afterPreset.preset === "blackWhite" && afterPreset.colors[0] === "#20242c" && afterPreset.colors[1] === "#eef0ea", afterPreset);
  await closePanel(page2);
  await dctx2.close();

  // ============================ DESKTOP 3 (선수 꾸미기 · 도복 색 · 다크 테마) ============================
  const dctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "ko-KR" });
  const page3 = await dctx3.newPage();
  page3.on("pageerror", (e) => report.errors.push("desktop3 pageerror: " + e.message));
  page3.on("console", (m) => { if (m.type() === "error") report.errors.push("desktop3 console: " + m.text()); });
  await page3.goto(`http://127.0.0.1:${PORT}/?frame=30#p/110`, { waitUntil: "load" });
  await waitReady(page3);
  await page3.waitForTimeout(1500);
  await page3.click("#settings-btn");
  await page3.waitForTimeout(400);
  await page3.click('#gi-preset button[data-value="blackWhite"]');
  await page3.waitForTimeout(600);
  await page3.click("#settings-btn"); // close settings popover
  await page3.waitForTimeout(300);
  await page3.click("#settings-btn"); // open again to reach the 🧍 button
  await page3.waitForTimeout(300);
  await page3.click("#fighters-btn");
  await page3.waitForTimeout(1800);
  await shot(page3, "bjj-3d-note-desktop-gi-colors.png");
  const cz = await page3.evaluate(() => ({
    presets: [...document.querySelectorAll("#gi-presets button")].map((b) => `${b.textContent}:${b.getAttribute("aria-pressed")}`),
    colors: [...document.querySelectorAll("#gi-colors button")].map((b) => `${b.textContent}:${b.getAttribute("aria-pressed")}`),
    tabs: [...document.querySelectorAll("#cz-tabs button")].map((b) => b.textContent),
    belts: [...document.querySelectorAll("#cz-body .choices")].map((c) => c.textContent),
  }));
  ok("선수 꾸미기: 도복 프리셋·개별 색·벨트", cz.presets.length === 5 && cz.presets[2].includes(":true") && cz.colors.length === 7 && cz.colors.some((c) => c.includes("검정 도복:true")), { presets: cz.presets, colors: cz.colors });
  // 2번 선수 → 네이비 도복
  await page3.click('#cz-tabs button:has-text("2번 선수")');
  await page3.waitForTimeout(500);
  await page3.click('#gi-colors button:has-text("네이비 도복")');
  await page3.waitForTimeout(700);
  const afterCustom = await page3.evaluate(() => JSON.parse(localStorage.getItem("bjj3d.settings.v2") ?? "{}"));
  ok("개별 도복 색(2번 선수 네이비) → giPreset=custom", afterCustom.giPreset === "custom" && afterCustom.fighters[1].color === "#1c2c52" && afterCustom.fighters[0].color === "#20242c", { preset: afterCustom.giPreset, colors: afterCustom.fighters.map((f) => f.color) });
  await page3.click("#cz-done");
  await page3.waitForTimeout(1200);
  await closePanel(page3);
  await page3.waitForTimeout(600);
  await shot(page3, "bjj-3d-note-desktop-darkgi.png");

  // 6) 다크 테마
  await openPanel(page3);
  await page3.click("#theme");
  await page3.waitForTimeout(900);
  await closePanel(page3);
  await page3.waitForTimeout(800);
  await shot(page3, "bjj-3d-note-desktop-dark-theme.png");
  const theme = await page3.evaluate(() => document.documentElement.dataset.theme);
  ok("다크 테마 전환", theme === "dark", theme);
  await dctx3.close();
  // A fresh browser process for the phone: the software GPU process gets tired after many WebGL pages.
  await browser.close();
  browser = await launch();

  // ============================ MOBILE 390×844 ============================
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" });
  const mp = await mctx.newPage();
  mp.on("pageerror", (e) => report.errors.push("mobile pageerror: " + e.message));
  mp.on("console", (m) => { if (m.type() === "error") report.errors.push("mobile console: " + m.text()); });
  await mp.goto(`http://127.0.0.1:${PORT}/?frame=4`, { waitUntil: "load" });
  await waitReady(mp);
  await mp.waitForTimeout(1800);
  await shot(mp, "bjj-3d-note-mobile-main.png");
  const m1 = await mp.evaluate(() => ({ w: document.documentElement.scrollWidth, vw: innerWidth, title: document.querySelector("#title")?.textContent, overflowX: document.documentElement.scrollWidth > innerWidth }));
  ok("모바일 390px: 가로 넘침 없음 + 한국어 제목", !m1.overflowX && /클로즈드 가드/.test(m1.title ?? ""), m1);

  await mp.click("#menu");
  await mp.waitForFunction(() => getComputedStyle(document.querySelector("#panel")).transform === "none", null, { timeout: 15000 });
  await mp.waitForTimeout(800);
  await shot(mp, "bjj-3d-note-mobile-panel.png");
  const m2 = await mp.evaluate(() => ({
    panelW: document.querySelector("#panel").getBoundingClientRect().width,
    overflowX: document.documentElement.scrollWidth > innerWidth,
    note: !!document.querySelector("#note-input"),
    bmBtn: document.querySelector("#bm-btn")?.textContent,
  }));
  ok("모바일 패널: 폭·넘침 없음·메모 입력칸", m2.panelW <= 390 && !m2.overflowX && m2.note, m2);
  await mp.fill("#search", "암바");
  await mp.waitForTimeout(700);
  const m3 = await mp.evaluate(() => ({ total: document.querySelectorAll("#panel-body .rows a").length, first: document.querySelector("#panel-body .rows a .main .name-text")?.textContent }));
  ok("모바일 검색 '암바'", m3.total > 5, m3);
  await shot(mp, "bjj-3d-note-mobile-search.png");
  await mctx.close();
} catch (e) {
  report.errors.push("script: " + (e?.stack || e));
  console.error(e);
} finally {
  await browser.close();
  srv.kill();
  writeFileSync(`${TMP}/report.json`, JSON.stringify(report, null, 2));
  const failed = report.checks.filter((c) => !c.pass).length;
  console.log(`\n== ${report.checks.length - failed}/${report.checks.length} checks passed, ${report.errors.length} errors ==`);
  if (report.errors.length) console.log(report.errors.join("\n"));
}
