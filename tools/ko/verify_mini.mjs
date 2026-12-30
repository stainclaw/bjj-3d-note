// 미니앱(주짓수 3D 노트) 검증 — 390×844 모바일, 외부 요청 0, 경고 0
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire("/workspace/.tmp/domtest/node_modules/");
const { chromium } = require("playwright-core");
const DIR = "/workspace/mini-apps/bjj-3d-note";
const DL = "/workspace/downloads";
const PORT = 8767;
const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "--directory", DIR], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({
  executablePath: "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const report = { checks: [], errors: [], warnings: [], requests: [] };
const ok = (n, p, d) => { report.checks.push({ name: n, pass: !!p, detail: d }); console.log(p ? "PASS" : "FAIL", n, d === undefined ? "" : JSON.stringify(d)); };
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR", colorScheme: "light" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => report.errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") report.errors.push("console: " + m.text()); if (m.type() === "warning") report.warnings.push(m.text()); });
  page.on("request", (r) => report.requests.push(r.url()));
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: "load" });
  await page.waitForTimeout(600);

  const boot = await page.evaluate(() => ({
    title: document.title, h1: document.querySelector("h1")?.textContent,
    count: document.querySelector("#count")?.textContent,
    rows: document.querySelectorAll("#resultRows .row").length,
    cats: [...document.querySelectorAll("#catChips .chip")].map(b => b.textContent),
    recs: [...document.querySelectorAll("#recChips .chip")].map(b => b.textContent),
    overflow: document.documentElement.scrollWidth > innerWidth,
    webTop: document.querySelector("#webTop")?.href,
    data: { p: window.BJJ_DATA.P.length, t: window.BJJ_DATA.T.length },
  }));
  ok("미니앱 로드: 한국어 제목·601+1485 데이터·가로 넘침 없음", boot.h1 === "주짓수 3D 노트" && boot.data.p === 601 && boot.data.t === 1485 && !boot.overflow, boot);
  await page.screenshot({ path: `${DL}/bjj-3d-note-mini-main.png` });

  // 검색: 클로즈드 가드
  await page.fill("#q", "클로즈드 가드");
  await page.waitForTimeout(300);
  const s1 = await page.evaluate(() => ({ count: document.querySelector("#count")?.textContent, rows: [...document.querySelectorAll("#resultRows .row")].slice(0, 5).map(r => r.querySelector(".nm")?.textContent) }));
  ok("검색 '클로즈드 가드'", /검색 결과 \d+개/.test(s1.count) && s1.rows.some(r => /클로즈드 가드/.test(r)), s1);
  await page.screenshot({ path: `${DL}/bjj-3d-note-mini-search.png` });

  // 추천 칩: 암바
  await page.click('#recChips .chip:has-text("암바")');
  await page.waitForTimeout(300);
  const s2 = await page.evaluate(() => ({ q: document.querySelector("#q").value, count: document.querySelector("#count")?.textContent, first: document.querySelector("#resultRows .nm")?.textContent }));
  ok("추천 칩 '암바' 검색", s2.q === "암바" && s2.first.includes("암바"), s2);

  // 카테고리: 클로즈드 가드
  await page.fill("#q", "");
  await page.waitForTimeout(200);
  await page.click('#catChips .chip:has-text("클로즈드 가드")');
  await page.waitForTimeout(300);
  const s3 = await page.evaluate(() => ({ count: document.querySelector("#count")?.textContent, pressed: document.querySelector('#catChips .chip[aria-pressed="true"]')?.textContent }));
  ok("카테고리 필터 '클로즈드 가드'", s3.pressed === "클로즈드 가드" && /\d+개/.test(s3.count), s3);
  await page.click('#catChips .chip:has-text("전체")');
  await page.waitForTimeout(200);

  // 상세 열기: 클로즈드 가드 포지션 검색해서 첫 항목
  await page.fill("#q", "포스처 브레이크 풀 가드");
  await page.waitForTimeout(300);
  await page.click("#resultRows .row");
  await page.waitForTimeout(400);
  const d1 = await page.evaluate(() => ({
    open: document.querySelector("#sheet").classList.contains("open"),
    title: document.querySelector("#sheetTitle")?.textContent,
    en: document.querySelector("#sheetEn")?.textContent,
    ft: document.querySelector("#sheetFromTo")?.textContent,
    openLink: document.querySelector("#sheetOpen")?.href,
    hash: location.hash,
    nextSect: document.querySelector("#sectNext")?.textContent,
    prevSect: document.querySelector("#sectPrev")?.textContent,
    nextRows: document.querySelectorAll("#nextList .row").length,
    prevRows: document.querySelectorAll("#prevList .row").length,
    tags: [...document.querySelectorAll("#sheetTags .tag")].map(b => b.textContent).slice(0, 5),
  }));
  ok("상세: 한국어 제목·3D 웹 링크(#p/110)·이어지는 기술", d1.open && /포스처 브레이크 풀 가드/.test(d1.title) && /^https:\/\/bjj-3d-note\.vercel\.app\/#p\/\d+$/.test(d1.openLink) && d1.nextRows > 0, d1);
  await page.screenshot({ path: `${DL}/bjj-3d-note-mini-detail.png` });

  // 북마크 + 메모
  await page.click("#sheetStar");
  await page.waitForTimeout(300);
  await page.fill("#noteInput", "관장님: 팔을 몸 가까이 붙이고 힙을 확실히 돌리기");
  await page.waitForTimeout(500);
  const b1 = await page.evaluate(() => ({ star: document.querySelector("#sheetStar")?.textContent, keys: Object.keys(localStorage).filter(k => k.startsWith("bm:")), val: localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith("bm:"))) }));
  ok("북마크 + 메모 저장(localStorage 항목별 키)", b1.star === "★" && b1.keys.length === 1 && /관장님/.test(b1.val ?? ""), { keys: b1.keys, val: b1.val });

  // 이어지는 기술로 이동 (동작 상세)
  const nextFirst = page.locator("#nextList .row").first();
  const tName = await nextFirst.locator(".nm").textContent();
  await nextFirst.click();
  await page.waitForTimeout(400);
  const d2 = await page.evaluate(() => ({ title: document.querySelector("#sheetTitle")?.textContent, ft: document.querySelector("#sheetFromTo")?.textContent, openLink: document.querySelector("#sheetOpen")?.href, kind: document.querySelector("#sheetKind")?.textContent }));
  ok("연결 동작으로 이동(동작 상세 + #t/ 링크)", d2.openLink.includes("/#t/") && d2.ft.includes("→"), { tName, ...d2 });
  // 이 동작도 북마크
  await page.click("#sheetStar"); await page.waitForTimeout(250);
  await page.click("#sheetBack"); await page.waitForTimeout(350);
  const back = await page.evaluate(() => ({ open: document.querySelector("#sheet").classList.contains("open"), bmCount: document.querySelector("#bmCount")?.textContent }));
  ok("뒤로: 시트 닫힘 · 북마크 수 2", back.open === false && back.bmCount.trim() === "2", back);

  // 새로고침 후 유지
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(500);
  const afterReload = await page.evaluate(() => ({ bmCount: document.querySelector("#bmCount")?.textContent, rows: document.querySelectorAll("#resultRows .row").length }));
  ok("새로고침 후 북마크 유지", afterReload.bmCount.trim() === "2", afterReload);

  // 북마크 탭
  await page.click("#tabBm");
  await page.waitForTimeout(350);
  const bmView = await page.evaluate(() => ({
    info: document.querySelector("#bmInfo")?.textContent,
    rows: document.querySelectorAll("#bmList .row-wrap, #bmList .bm-row").length,
    hasNote: /관장님/.test(document.querySelector("#bmList")?.textContent ?? ""),
    link: document.querySelector("#bmList .bm-link")?.href,
  }));
  ok("북마크 탭: 2개 목록 + 메모 표시", bmView.rows === 2 && bmView.hasNote && /#(p|t)\/\d+$/.test(bmView.link ?? ""), bmView);
  await page.screenshot({ path: `${DL}/bjj-3d-note-mini-bookmarks.png` });
  await page.fill("#bmq", "관장님");
  await page.waitForTimeout(250);
  const bmFilter = await page.evaluate(() => ({ info: document.querySelector("#bmInfo")?.textContent, rows: document.querySelectorAll("#bmList .row-wrap, #bmList .bm-row").length }));
  ok("북마크 필터(메모 내용)", bmFilter.rows === 1, bmFilter);
  await page.fill("#bmq", "");

  // 도복 색 탭
  await page.click("#tabGi");
  await page.waitForTimeout(350);
  const gi1 = await page.evaluate(() => ({ fig0: document.querySelector("#fig0 rect")?.getAttribute("fill"), presets: [...document.querySelectorAll("#giPresets .preset")].map(b => b.textContent + ":" + b.getAttribute("aria-pressed")), colors: document.querySelectorAll("#giColors .sw").length, belts: document.querySelectorAll("#giBelts .sw").length }));
  ok("도복 색 탭: 미리보기·프리셋 5·색 7·띠 5", gi1.presets.length === 5 && gi1.colors === 7 && gi1.belts === 5 && gi1.presets[1].endsWith(":true"), gi1);
  await page.screenshot({ path: `${DL}/bjj-3d-note-mini-gi.png` });
  await page.click('#giPresets .preset:has-text("검정 도복")');
  await page.waitForTimeout(250);
  await page.click('#giTabs .sw:has-text("2번 선수")');
  await page.waitForTimeout(150);
  await page.click('#giColors .sw:has-text("네이비 도복")');
  await page.waitForTimeout(250);
  const gi2 = await page.evaluate(() => ({ c0: localStorage.getItem("gi:0"), c1: localStorage.getItem("gi:1"), preset: localStorage.getItem("gi:preset"), pressed: [...document.querySelectorAll("#giColors .sw")].filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.textContent) }));
  ok("도복 색 변경 저장(검정·네이비, custom)", gi2.c0 === "#20242c" && gi2.c1 === "#1c2c52" && gi2.preset === "custom" && gi2.pressed.some(t => /네이비/.test(t)), gi2);
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(400);
  await page.click("#tabGi");
  await page.waitForTimeout(300);
  const gi3 = await page.evaluate(() => ({ c0: localStorage.getItem("gi:0"), c1: localStorage.getItem("gi:1"), cap: document.querySelector("#cap1")?.textContent }));
  ok("새로고침 후 도복 색 유지", gi3.c0 === "#20242c" && gi3.c1 === "#1c2c52" && /네이비/.test(gi3.cap), gi3);

  // 외부 요청 점검
  const external = report.requests.filter((u) => !u.startsWith(`http://127.0.0.1:${PORT}/`));
  ok("외부 요청 0건", external.length === 0, { requests: report.requests, external });
  ok("콘솔 경고/오류 0건", report.errors.length === 0 && report.warnings.length === 0, { errors: report.errors, warnings: report.warnings });
} catch (e) {
  report.errors.push("script: " + (e?.stack || e));
  console.error(e);
} finally {
  await browser.close(); srv.kill();
  const failed = report.checks.filter((c) => !c.pass).length;
  console.log(`\n== ${report.checks.length - failed}/${report.checks.length} checks passed, ${report.errors.length} errors ==`);
}
