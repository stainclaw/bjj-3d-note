import "@bjj3d/ui/tokens.css";
import "@bjj3d/ui/ui.css";
import { Db, parseRef, refKey, type Ref } from "@bjj3d/data";
import { BELT_COLORS, BELTS, COLORS, Viewer, type BuiltinBelt, type CameraMode, type Look, type Place, type StudioFocus, type Style, type Theme } from "@bjj3d/three";
import {
  attention, button, cinema, customizer as customizerDrawer, el, eyebrow, filmstrip, helpDialog, nowCard as nowCardView,
  optionChoice, optionToggle, oss, panel as panelView, refList, refRow, segmented, settingsMenu, slider, swatchChoices, tabs, titleCard,
} from "@bjj3d/ui";
import { currentLang, kindName, koName, koTag, langName, LANGS, measureLabel, pick, risk, setLang, t } from "./i18n.ts";

/** Reloads the page. An object so tests can replace it: location.reload itself cannot be. */
export const page = { reload: location.reload.bind(location) };

type Key = Parameters<typeof t>[0];

// --- settings kept per viewer (they only make the page nicer; it works without them)

type Camera = "directed" | "free" | "side" | "top" | "eyes";
const SETTINGS_KEY = "bjj3d.settings.v2";
/** Where settings were kept while the project was called bjj-3d; read once, never written. */
const OLD_SETTINGS_KEY = "bjj-3d.settings.v2";
const prefersDark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
const settings = {
  lang: "ko", theme: (prefersDark ? "dark" : "light") as Theme, place: "mat" as Place,
  look: "gi" as Look, camera: "directed" as Camera, eyesOf: "1", speed: 1, show: "both",
  loop: false, mirror: false, degrees: false, impact: true, oss: true, helpSeen: false,
  fighters: [] as Partial<Style>[],
  /** Which gi colour preset was picked last ("custom" after a single colour is chosen). */
  giPreset: "blueWhite",
};
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem(OLD_SETTINGS_KEY) ?? "{}")); } catch { /* private mode */ }
const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ } };

// --- gi colours: presets for both fighters, single colours for each (bjj-3d-note)

const GI_COLORS: { id: string; labelKey: Key; color: string }[] = [
  { id: "white", labelKey: "colorWhite", color: "#eef0ea" },
  { id: "blue", labelKey: "colorBlue", color: "#2457b8" },
  { id: "black", labelKey: "colorBlack", color: "#20242c" },
  { id: "navy", labelKey: "colorNavy", color: "#1c2c52" },
  { id: "grey", labelKey: "colorGrey", color: "#7c8490" },
  { id: "amber", labelKey: "colorAmber", color: "#f2b544" },
  { id: "sky", labelKey: "colorSky", color: "#5fb4ff" },
];
const GI_PRESETS: { id: string; labelKey: Key; shortKey: Key; colors: [string, string] }[] = [
  { id: "default", labelKey: "presetDefault", shortKey: "giDefault", colors: ["#f2b544", "#5fb4ff"] },
  { id: "blueWhite", labelKey: "presetBlueWhite", shortKey: "giBlueWhite", colors: ["#2457b8", "#eef0ea"] },
  { id: "blackWhite", labelKey: "presetBlackWhite", shortKey: "giBlackWhite", colors: ["#20242c", "#eef0ea"] },
  { id: "dark", labelKey: "presetDark", shortKey: "giDark", colors: ["#7c8490", "#f2f2f2"] },
  { id: "navyWhite", labelKey: "presetNavyWhite", shortKey: "giNavyWhite", colors: ["#1c2c52", "#eef0ea"] },
];
const hexOk = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);

// --- boot

setLang(settings.lang);
document.documentElement.dataset.theme = settings.theme;
const query = new URLSearchParams(location.search);

// --- the page: the cinema template, filled with the organisms

const refreshers: (() => void)[] = [];
/** A row of buttons where one is chosen; it refreshes with the rest of the settings. */
function seg<V extends string | number>(items: [V, string][], get: () => V, set: (v: V) => void, id?: string, className?: string) {
  const s = segmented({ items, get, set: (v) => { set(v); changed(); }, id, className });
  refreshers.push(s.refresh);
  return s.element;
}
const looks: [Look, string][] = [["solid", t("lookSolid")], ["gi", t("lookGi")], ["wood", t("lookWood")], ["hologram", t("lookHologram")]];
// Older saved settings may name a look or camera that no longer exists.
if (!looks.some(([l]) => l === settings.look)) settings.look = "gi";
if (!["directed", "free", "side", "top", "eyes"].includes(settings.camera)) settings.camera = "directed";
const places: [Place, string][] = [["mat", t("envMat")], ["gym", t("envGym")], ["studio", t("envStudio")], ["night", t("envNight")]];
const cameras: [Camera, string][] = [["directed", t("camDirected")], ["free", t("camFree")], ["side", t("camSide")], ["top", t("camTop")], ["eyes", t("camEyes")]];

// Options: each with a line saying what it does.
function toggle(key: "loop" | "mirror" | "degrees" | "impact" | "oss", label: string, hint: string) {
  const o = optionToggle({ label, hint, get: () => settings[key], set: (on) => { settings[key] = on; changed(); } });
  refreshers.push(o.refresh);
  return o.element;
}
function choice(label: string, hint: string, items: [string, string][], get: () => string, set: (v: string) => void) {
  const o = optionChoice({ label, hint, items, get, set: (v) => { set(v); changed(); } });
  refreshers.push(o.refresh);
  return o.element;
}

/** 🎽 quick toggle: cycles through the gi presets one tap at a time. */
const giQuick = el("button", { type: "button", id: "gi-btn", className: "float-btn gi-quick", title: t("giCycleHint"), "aria-label": t("giCycleHint") });
function updateGiQuick() {
  giQuick.replaceChildren(
    el("span", { className: "dots" }, el("i", { style: `background:${styles[0].color}` }), el("i", { style: `background:${styles[1].color}` })),
    "🎽");
}

const fightersBtn = button({ label: `🧍 ${t("fighters")}`, id: "fighters-btn" });
const helpBtn = button({ label: "?", id: "help-btn", round: true });
const settingsUi = settingsMenu({
  title: t("settings"),
  rows: [
    // The two everyday cameras also stay on screen (the camera chip); the others live here.
    { id: "look", label: t("look"), control: seg(looks, () => settings.look, (v) => (settings.look = v), "look") },
    { id: "place", label: t("environment"), control: seg(places, () => settings.place, (v) => (settings.place = v), "place") },
    { id: "camera", label: t("camera"), control: seg(cameras, () => settings.camera, (v) => (settings.camera = v), "camera") },
    { id: "speed", label: t("speed"), control: seg<number>([[0.25, "¼×"], [0.5, "½×"], [1, "1×"]], () => settings.speed, (v) => (settings.speed = v), "speed") },
    {
      id: "gi", label: t("giColor"),
      control: seg<string>(GI_PRESETS.map((p) => [p.id, t(p.shortKey)]), () => settings.giPreset, (v) => setPreset(v), "gi-preset"),
    },
  ],
  options: [
    toggle("loop", t("optLoop"), t("optLoopHint")),
    toggle("mirror", t("optMirror"), t("optMirrorHint")),
    choice(t("optShow"), t("optShowHint"), [["both", t("both")], ["0", t("fighter1")], ["1", t("fighter2")]], () => settings.show, (v) => (settings.show = v)),
    choice(t("optEyes"), t("optEyesHint"), [["0", t("fighter1")], ["1", t("fighter2")]], () => settings.eyesOf, (v) => (settings.eyesOf = v)),
    toggle("oss", t("optOss"), t("optOssHint")),
    toggle("impact", t("optImpact"), t("optImpactHint")),
    toggle("degrees", t("optDegrees"), t("optDegreesHint")),
  ],
  actions: [fightersBtn, helpBtn],
});
const settingsPanel = settingsUi.panel;

const panelUi = panelView({
  icon: "favicon.svg",
  name: t("appName"),
  searchPlaceholder: t("search"),
  about: t("about"),
  languages: LANGS.map((l) => ({ value: l, label: langName(l) })),
  language: settings.lang,
  languageTitle: t("language"),
  onSearch: () => renderPanel(),
  // Every text on the page changes; reloading is simpler than redrawing each one.
  onLanguage: (l) => { settings.lang = l; save(); page.reload(); },
  onTheme: () => { settings.theme = settings.theme === "dark" ? "light" : "dark"; changed(); },
  onClose: () => document.body.classList.remove("open"),
});
const card = titleCard();
const strip = filmstrip({
  onPlay: () => {
    if (ossUi.running) { cancelOss(); viewer.playing = true; return; }
    if (viewer.time >= viewer.last) viewer.time = 0;
    viewer.playing = !viewer.playing;
  },
  onPick: (i) => { cancelOss(); viewer.playing = false; viewer.time = stops[i]; },
  onScrub: (time) => { viewer.time = time; },
});
const ossUi = oss();
const ring = attention();
const drawer = customizerDrawer({ title: t("customize"), done: t("done"), onDone: () => setDrawer(false) });
const HELP_DISMISSED_KEY = "bjj3d.help.dismissed";
const helpDismissed = (() => {
  try { return localStorage.getItem(HELP_DISMISSED_KEY) === "1"; } catch { return false; }
})();
const help = helpDialog({
  title: t("helpTitle"),
  steps: (["help1", "help2", "help3", "help4", "help5"] as const).map((k) => t(k)),
  video: { label: `▶ ${t("demoVideo")}`, href: "https://youtu.be/yeQPuzHseZg" },
  ok: t("helpOk"),
  dontShowLabel: currentLang() === "ko" ? "다시 보지 않기" : "Don't show again",
  dontShowChecked: true,
  onOk: (dontShowAgain) => {
    help.hidden = true;
    settings.helpSeen = dontShowAgain;
    save();
    try {
      if (dontShowAgain) localStorage.setItem(HELP_DISMISSED_KEY, "1");
      else localStorage.removeItem(HELP_DISMISSED_KEY);
    } catch { /* ignore */ }
    if (viewer.last > 0 && settings.oss) startOss();
  },
  hidden: settings.helpSeen || helpDismissed,
});
helpBtn.onclick = () => { help.hidden = false; };
const screen = cinema({
  panel: panelUi.element,
  menuLabel: `☰ ${t("menu")}`,
  onMenu: () => document.body.classList.toggle("open"),
  titleCard: card.element,
  camChip: seg(cameras.slice(0, 2), () => settings.camera, (v) => (settings.camera = v), "camchip", "glass"),
  topExtras: [giQuick],
  settingsButton: settingsUi.button,
  settings: settingsPanel,
  oss: ossUi.element,
  attention: ring.element,
  customizer: drawer.element,
  help,
  player: strip.element,
});
document.body.replaceChildren(...screen.nodes, ...Array.from(document.body.querySelectorAll("script")));

const viewer = new Viewer(screen.canvas);
// ?graph=<file> loads another build of the data (for comparing builds side by side).
const db = await Db.load(query.get("graph") ?? "graph.json");
const file = db.file;

// Grabbing the view while the camera is directed hands it over.
viewer.onGrab = () => { settings.camera = "free"; changed(); };

let shownPlace = "", shownLook = "";
let stripKey = "";
function styleKey() {
  return [settings.look, settings.place, settings.theme, settings.mirror ? 1 : 0, styles[0].color, styles[1].color, styles[0].belt, styles[1].belt].join("|");
}
function applySettings() {
  refreshers.forEach((r) => r());
  document.documentElement.dataset.theme = settings.theme;
  // The status bar area on iOS/iPadOS standalone takes this colour (dark navy or the light page grey).
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", settings.theme === "dark" ? "#0e1726" : "#eef1f5");
  panelUi.setTheme(settings.theme === "dark" ? "☾" : "☀", `${t("theme")}: ${settings.theme === "dark" ? t("themeDark") : t("themeLight")}`);
  if (shownPlace !== settings.place + settings.theme) { viewer.setEnvironment(settings.place, settings.theme); shownPlace = settings.place + settings.theme; }
  if (viewer.look !== settings.look) viewer.setLook(settings.look);
  viewer.speed = settings.speed;
  viewer.loop = settings.loop;
  viewer.impactEffect = settings.impact;
  viewer.visible = [settings.show !== "1", settings.show !== "0"];
  viewer.setMirrored(settings.mirror);
  const mode: CameraMode = settings.camera === "eyes" ? (settings.eyesOf === "0" ? "eyes0" : "eyes1") : settings.camera;
  if (viewer.cameraMode !== mode) viewer.setCamera(mode);
  // The filmstrip shows the fighters as they look now (look, place, gi and belt).
  const key = styleKey();
  if (stripKey && stripKey !== key) { stripKey = key; renderStrip(); }
}
function changed() { save(); applySettings(); }

// --- customizing the fighters: thickness, belt and gi colour, on a screen of their own

const BUILD: [number, number] = [0.85, 1.2];
const defaultStyle = (i: number): Style => ({ build: 1, belt: "white", color: COLORS[i] });
const startPreset = GI_PRESETS.find((p) => p.id === settings.giPreset);
const styles: Style[] = [0, 1].map((i) => {
  const saved = settings.fighters[i] ?? {};
  const build = typeof saved.build === "number" ? Math.min(BUILD[1], Math.max(BUILD[0], saved.build)) : 1;
  const belt = BELTS.includes(saved.belt as BuiltinBelt) ? (saved.belt as BuiltinBelt) : "white";
  const color = hexOk(saved.color) ? saved.color : startPreset?.colors[i] ?? COLORS[i];
  return { build, belt, color };
});
function applyStyle(i: number) {
  viewer.setStyle(i, styles[i]);
  settings.fighters[i] = styles[i];
  save();
  updateGiQuick();
  applySettings();
}
/** Applies a gi preset to both fighters. */
function setPreset(id: string) {
  const p = GI_PRESETS.find((x) => x.id === id);
  if (!p) return;
  settings.giPreset = id;
  styles[0].color = p.colors[0];
  styles[1].color = p.colors[1];
  viewer.setStyle(0, styles[0]);
  viewer.setStyle(1, styles[1]);
  settings.fighters = styles.map((s) => ({ ...s }));
  save();
  updateGiQuick();
  changed();
  if (!drawer.element.hidden) renderCustomizer();
}
styles.forEach((_, i) => applyStyle(i));
updateGiQuick();
giQuick.onclick = () => {
  const idx = GI_PRESETS.findIndex((p) => p.id === settings.giPreset);
  setPreset(GI_PRESETS[(idx + 1) % GI_PRESETS.length].id);
};

// The customizing screen shows the fighter standing, in GrappleMap's "staredown".
const standing = file.positions.findIndex((p) => p.name === "staredown");
if (standing >= 0) viewer.studioPose = db.poses({ type: "p", i: standing })[0];

const customizer = drawer.element;
fightersBtn.hidden = standing < 0;
// Customizing is its own screen: the rest of the interface steps aside, the fighter stands
// alone, and the camera follows what is being changed.
let wasPlaying = false;
const setDrawer = (open: boolean) => {
  document.body.classList.toggle("studio", open);
  customizer.hidden = !open;
  if (open) { wasPlaying = viewer.playing; viewer.playing = false; renderCustomizer(); }
  viewer.setViewShift(open ? -customizer.offsetWidth / 2 : 0);
  viewer.setStudio(open ? czFighter : null);
  if (!open) { viewer.playing = wasPlaying; applySettings(); }
};
fightersBtn.onclick = () => setDrawer(customizer.hidden);
let czFighter = 0;

function renderCustomizer() {
  const a = styles[czFighter];
  drawer.tabs.replaceWith(drawer.tabs = tabs({
    id: "cz-tabs",
    items: [0, 1].map((i) => ({ value: i, label: i === 0 ? t("fighter1") : t("fighter2"), color: styles[i].color ?? COLORS[i] })),
    value: czFighter,
    onPick: (i) => { czFighter = i; viewer.setStudio(i); renderCustomizer(); },
  }));
  const BELT_LABEL = { white: "beltWhite", blue: "beltBlue", purple: "beltPurple", brown: "beltBrown", black: "beltBlack" } as const;
  const reset = button({
    label: t("reset"),
    onClick: () => { styles[czFighter] = defaultStyle(czFighter); settings.giPreset = "custom"; applyStyle(czFighter); renderCustomizer(); viewer.focusStudio("body"); },
  });
  const presetButtons = GI_PRESETS.map((p) => {
    const b = el("button", { type: "button", "aria-pressed": String(settings.giPreset === p.id), "data-preset": p.id },
      el("span", { className: "dots" }, el("i", { style: `background:${p.colors[0]}` }), el("i", { style: `background:${p.colors[1]}` })),
      t(p.labelKey));
    b.onclick = () => { setPreset(p.id); viewer.focusStudio("body"); };
    return b;
  });
  const colorChoices = swatchChoices({
    items: GI_COLORS.map((c) => ({ value: c.color, label: t(c.labelKey), color: c.color })),
    value: hexOk(a.color) ? a.color : COLORS[czFighter],
    onPick: (color) => { a.color = color; settings.giPreset = "custom"; applyStyle(czFighter); renderCustomizer(); viewer.focusStudio("body"); },
  });
  colorChoices.id = "gi-colors";
  drawer.body.replaceChildren(
    el("h3", {}, t("giPreset")),
    el("div", { className: "gi-presets", id: "gi-presets" }, ...presetButtons),
    el("h3", {}, `${czFighter === 0 ? t("fighter1") : t("fighter2")} · ${t("giColor")}`),
    colorChoices,
    el("h3", {}, t("belt")),
    swatchChoices({
      items: BELTS.map((b) => ({ value: b, label: t(BELT_LABEL[b]), color: BELT_COLORS[b] })),
      value: a.belt as BuiltinBelt,
      onPick: (b) => { viewer.focusStudio("belt"); a.belt = b; applyStyle(czFighter); renderCustomizer(); },
    }),
    el("h3", {}, t("body")),
    slider({
      label: t("thickness"), min: BUILD[0], max: BUILD[1], step: 0.01, value: a.build, ends: [t("buildThin"), t("buildStrong")],
      onFocus: () => viewer.focusStudio("body" as StudioFocus),
      onInput: (v) => { viewer.focusStudio("body"); a.build = v; viewer.setStyle(czFighter, a); settings.fighters[czFighter] = a; save(); },
    }),
    el("div", { className: "cz-actions" }, reset),
    el("p", { className: "muted" }, t("fitNote")),
  );
}

// --- the local editor (dev only; the module and its server live outside any build)

if (import.meta.env.DEV) {
  const editorBtn = button({ label: "✎ Editor" });
  settingsUi.actions.append(editorBtn);
  let open = false;
  const openEditor = async () => {
    if (open) return;
    open = true;
    settingsPanel.hidden = true;
    const { openEditor } = await import("@bjj3d/editor");
    openEditor({ viewer, db, lang: currentLang, onClose: () => { open = false; route(); applySettings(); } });
  };
  editorBtn.onclick = openEditor;
  if (sessionStorage.getItem("bjj3d.editor")) openEditor();
}

// --- playback: play button, a filmstrip of the steps, and the next move

let stops: number[] = [];

// Oss!: the greeting, held for a second before a new fight starts (not when chaining).
const cancelOss = () => ossUi.cancel();
function startOss() {
  viewer.playing = false;
  ossUi.start(1050, () => { viewer.playing = true; });
}

const prevStop = () => { viewer.playing = false; viewer.time = [...stops].reverse().find((f) => f < viewer.time - 1e-3) ?? 0; };
const nextStop = () => { viewer.playing = false; viewer.time = stops.find((f) => f > viewer.time + 1e-3) ?? viewer.last; };
addEventListener("keydown", (e) => {
  const target = e.target as HTMLElement;
  if (target.tagName === "INPUT" && (target as HTMLInputElement).type === "search") return;
  if (e.key === " ") { e.preventDefault(); strip.play.click(); }
  if (e.key === "ArrowLeft") prevStop();
  if (e.key === "ArrowRight") nextStop();
});

/** Draws the filmstrip: one real frame per step (or per keyframe), plus the next move. */
let stripImages: string[] = [];
function renderStrip() {
  stripImages = viewer.thumbnails(stops);
  strip.setSteps(stops, stripImages, viewer.last);
  stripKey = styleKey();
  const end = current.type === "p" ? current.i : db.ends(current).to;
  const moves = end === null ? [] : db.outgoing[end];
  strip.setNext(moves.length ? {
    href: `#${refKey(moves[0])}`,
    label: t("nextShort"),
    title: title(moves[0]),
    more: moves.length > 1 ? t("moreMoves", { n: String(moves.length - 1) }) : undefined,
    onMore: () => document.body.classList.add("open"),
    onClick: () => { chainNext = true; },
  } : null);
}

// --- bookmarks & personal notes (localStorage, JSON export/import) — bjj-3d-note

type Bookmark = { note: string; at: number };
const BOOKMARKS_KEY = "bjj3d.bookmarks.v1";
const bookmarks: Record<string, Bookmark> = {};
try {
  const raw: unknown = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) ?? "{}");
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (!parseRef(k) || !v || typeof v !== "object") continue;
      const o = v as { note?: unknown; at?: unknown };
      bookmarks[k] = { note: typeof o.note === "string" ? o.note : "", at: typeof o.at === "number" ? o.at : 0 };
    }
  }
} catch { /* private mode or bad JSON: start empty */ }
const saveBookmarks = () => { try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks)); } catch { /* ignore */ } };

let toastEl: HTMLElement | null = null;
let toastTimer = 0;
function toast(msg: string) {
  if (!toastEl) { toastEl = el("div", { className: "toast", role: "status" }); document.body.append(toastEl); }
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { if (toastEl) toastEl.hidden = true; }, 2400);
}

const validRef = (r: Ref | null): r is Ref => !!r && (r.type === "p" ? r.i < file.positions.length : r.i < file.transitions.length);

function bookmarkRefs(): Ref[] {
  return Object.entries(bookmarks)
    .sort((a, b) => b[1].at - a[1].at)
    .map(([k]) => parseRef(k))
    .filter(validRef);
}

function refreshBookmarkButtons() {
  const k = refKey(current);
  const on = !!bookmarks[k];
  card.setStar(on, t("bookmarkToggle"));
  const b = document.getElementById("bm-btn");
  if (b) { b.setAttribute("aria-pressed", String(on)); b.textContent = on ? t("bookmarkOn") : t("bookmarkOff"); }
}

function toggleBookmark(r: Ref = current) {
  const k = refKey(r);
  if (bookmarks[k]) delete bookmarks[k];
  else bookmarks[k] = { note: "", at: Date.now() };
  saveBookmarks();
  renderPanel();
  refreshBookmarkButtons();
}

function setNote(r: Ref, value: string) {
  const k = refKey(r);
  const had = !!bookmarks[k];
  if (!had && !value) return;
  if (!bookmarks[k]) bookmarks[k] = { note: value, at: Date.now() };
  else bookmarks[k].note = value;
  saveBookmarks();
  refreshBookmarkButtons();
}

function exportBookmarks() {
  const items = bookmarkRefs().map((r) => ({
    ref: refKey(r),
    type: r.type,
    name: titleEn(r),
    koName: langNameOf(db.name(r)),
    note: bookmarks[refKey(r)]?.note ?? "",
    at: bookmarks[refKey(r)]?.at ?? 0,
  }));
  const payload = { app: "bjj-3d-note", version: 1, exportedAt: new Date().toISOString(), bookmarks: items };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: `bjj-3d-note-bookmarks-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast(t("bmExported"));
}

async function importBookmarks(input: HTMLInputElement) {
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  try {
    const parsed: unknown = JSON.parse(await f.text());
    const obj = parsed as { bookmarks?: unknown };
    const list: unknown[] = Array.isArray(parsed) ? parsed : Array.isArray(obj?.bookmarks) ? obj.bookmarks : [];
    if (!Array.isArray(list)) throw new Error("bad");
    let n = 0;
    for (const it of list) {
      if (!it || typeof it !== "object") continue;
      const o = it as { ref?: unknown; key?: unknown; note?: unknown; at?: unknown };
      const k = typeof o.ref === "string" ? o.ref : typeof o.key === "string" ? o.key : null;
      const r = k ? parseRef(k) : null;
      if (!k || !validRef(r)) continue;
      bookmarks[k] = {
        note: typeof o.note === "string" ? o.note : bookmarks[k]?.note ?? "",
        at: typeof o.at === "number" ? o.at : Date.now(),
      };
      n++;
    }
    saveBookmarks();
    refreshBookmarkButtons();
    renderPanel();
    toast(t("bmImported", { n: String(n) }));
  } catch {
    toast(t("bmImportFailed"));
  }
}

// --- what is on screen

let current: Ref = { type: "p", i: 0 };
let chainNext = false;
const kindOf = (r: Ref) => (r.type === "t" ? file.transitions[r.i].kind : null);
/** The Korean name of a GrappleMap position/transition when the interface is Korean. */
const langNameOf = (name: string) => {
  if (currentLang() !== "ko") return name;
  if (name === "..." || name === "…") return t("continues");
  return koName(name) ?? name;
};
const positionName = (i: number | null) => (i === null ? t("unlinked") : langNameOf(file.positions[i].name));

function titleEn(r: Ref): string {
  const tech = db.technique(r);
  if (tech) return tech.names.en;
  // GrappleMap names finishes "tap" or "finish"; say what is being finished.
  const name = db.name(r);
  const from = db.ends(r).from;
  return /^(tap|finish|\.\.\.)$/i.test(name) && from !== null ? `${file.positions[from].name}: ${name}` : name;
}
function title(r: Ref): string {
  const tech = db.technique(r);
  if (tech) return pick(tech.names);
  const name = db.name(r);
  const from = db.ends(r).from;
  const nm = langNameOf(name);
  return /^(tap|finish|\.\.\.)$/i.test(name) && from !== null ? `${positionName(from)}: ${nm}` : nm;
}
/** English original under a translated name (null when they are the same). */
const subTitle = (r: Ref): string | null => { const en = titleEn(r); return en !== title(r) ? en : null; };

/** One line saying what a ref is: "Move · from A to B" or "Position". */
function what(r: Ref) {
  if (r.type === "p") return t("position");
  const e = db.ends(r);
  const line = `${t("transition")} · ${t("fromTo", { a: positionName(e.from), b: positionName(e.to) })}`;
  return r.reversed ? `${line} (${t("reversed")})` : line;
}

function show(r: Ref) {
  const chain = chainNext;
  chainNext = false;
  current = r;
  const kind = kindOf(r);
  viewer.show({ poses: db.poses(r), substeps: r.type === "t" ? file.substeps : 1, kind, chain });
  cancelOss();

  const tech = db.technique(r);
  const keyframes = Array.from({ length: viewer.last + 1 }, (_, i) => i);
  stops = tech ? tech.steps.map((s) => s.frame) : keyframes;
  renderStrip();
  card.set({ kind: kind ? kindName(kind) : "", title: title(r), sub: subTitle(r) ?? "", ends: r.type === "p" ? t("stillAt") : what(r) });
  document.title = `${title(r)} · ${t("appName")}`;
  renderPanel();
  refreshBookmarkButtons();
  document.body.classList.remove("open");
  // A new fight (not a chained move, not a still position) opens with Oss!; it starts
  // after the strip is drawn, so slow thumbnails cannot eat its second.
  if (!chain && viewer.last > 0 && settings.oss && help.hidden) startOss();
}

viewer.onFrame = (f) => {
  // Progress: the current thumbnail is marked and fills up to the next stop.
  strip.setTime(f.time, viewer.playing, { play: t("play"), pause: t("pause") });
  const i = Math.max(0, stops.findLastIndex((s) => s <= f.time + 1e-3));
  const nowPic = document.querySelector<HTMLImageElement>("#now-pic");
  if (nowPic && stripImages[i] && nowPic.src !== stripImages[i]) nowPic.src = stripImages[i];

  // The subtitle: the current step if the technique has steps, else its name.
  const tech = db.technique(current);
  const step = tech ? [...tech.steps].reverse().find((s) => s.frame <= f.time + 1e-3) : undefined;
  const caption = step && tech ? `${tech.steps.indexOf(step) + 1}. ${pick(step.text)}` : title(current);
  if (strip.setCaption(caption)) {
    document.querySelectorAll("ol.steps li").forEach((li, k) => li.classList.toggle("now-step", tech?.steps[k] === step));
  }

  const kind = kindOf(current);
  if (kind && f.reading) strip.setRisk(tech?.risk ? pick(tech.risk) : risk(kind), f.reading.danger);
  else strip.setRisk(null, false);

  // The attention ring sits on the attacked joint while the lock is on; the finishing
  // moment darkens the edges, burns the ring and sends a pulse from the joint.
  const shown = !!(kind && f.reading && f.reading.value > 0.05 && f.joint);
  ring.set(shown ? f.joint : null, f.impact > 0.2, shown && settings.degrees ? measureLabel(kind!, f.reading!.measure) : null);
  screen.stage.style.setProperty("--impact", f.impact.toFixed(3));
  if (f.impactStart && f.joint) ring.pulse(screen.stage, f.joint);
};

// --- panel

/** A small image of where a ref ends (a position, or a transition's last frame), cached. */
const snaps = new Map<string, string>();
function snapFor(r: Ref): string {
  const key = refKey(r);
  let img = snaps.get(key);
  if (!img) {
    const poses = db.poses(r);
    img = viewer.snapshot(poses[poses.length - 1], kindOf(r));
    snaps.set(key, img);
  }
  return img;
}
const lazySnaps = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const img = e.target as HTMLImageElement;
    const r = parseRef(img.dataset.snap!);
    if (r) img.src = snapFor(r);
    lazySnaps.unobserve(img);
  }
}, { root: panelUi.body, rootMargin: "200px" });
function snapImage(r: Ref) {
  const img = el("img", { alt: "", draggable: false, "data-snap": refKey(r) }) as HTMLImageElement;
  lazySnaps.observe(img);
  return img;
}

/** A clickable row: a picture of where it ends, the name, what it is, and a badge for finishes. */
function row(r: Ref, opts: { chain?: boolean; sub?: string }) {
  const kind = kindOf(r);
  return refRow({
    href: `#${refKey(r)}`, title: title(r), titleSub: subTitle(r), picture: snapImage(r), kind: kind ? kindName(kind) : null, sub: opts.sub,
    chain: opts.chain, here: refKey(r) === refKey(current), starred: !!bookmarks[refKey(r)], onClick: opts.chain ? () => { chainNext = true; } : undefined,
  });
}

function nowCard() {
  const kind = kindOf(current);
  const mover = db.mover(current);
  const who = mover === null ? null : viewer.swapped ? 1 - mover : mover;
  const tech = db.technique(current);
  const key = refKey(current);
  const on = !!bookmarks[key];
  return nowCardView({
    kind: kind ? kindName(kind) : null,
    title: title(current),
    sub: subTitle(current),
    what: current.type === "p" ? t("stillAt") : what(current),
    mover: who === null ? undefined : { color: styles[who].color ?? COLORS[who], text: t("mover", { who: who === 0 ? t("fighter1") : t("fighter2") }) },
    bookmark: { on, label: on ? t("bookmarkOn") : t("bookmarkOff"), title: t("bookmarkToggle"), onClick: () => toggleBookmark(current) },
    noteBox: { value: bookmarks[key]?.note ?? "", placeholder: t("notePlaceholder"), label: t("note"), onInput: (v) => setNote(current, v) },
    steps: tech?.steps.map((s) => ({ text: pick(s.text), onClick: () => { viewer.time = s.frame; viewer.playing = false; } })),
    notes: tech ? [...(tech.note ? [pick(tech.note)] : []), ...(tech.reviewed ? [] : [t("draft")])] : [],
  });
}

function nextMoves(): HTMLElement[] {
  const end = current.type === "p" ? current.i : db.ends(current).to;
  const moves = end === null ? [] : db.outgoing[end];
  if (!moves.length) return [eyebrow(t("next")), el("p", { className: "empty" }, t("noNext"))];
  return [
    eyebrow(t("next")),
    refList(moves.map((r) => row(r, { chain: true, sub: t("fromTo", { a: positionName(db.ends(r).from), b: positionName(db.ends(r).to) }) })), "rows moves"),
    el("p", { className: "muted" }, t("nextHint")),
  ];
}

/** Quick searches: closed guard favourites and other common techniques. */
function recChips(): HTMLElement[] {
  const items = t("recChips").split("|").map((s) => s.trim()).filter(Boolean);
  return [
    eyebrow(t("recommended")),
    el("div", { className: "rec-chips", id: "rec-chips" }, ...items.map((q) => {
      const b = el("button", { type: "button" }, q);
      b.onclick = () => { search.value = q; renderPanel(); };
      return b;
    })),
  ];
}

const transitionRef = (i: number): Ref => ({ type: "t", i, reversed: false });
const TECHNIQUES = Object.keys(file.techniques).map((i) => transitionRef(+i));
/** Finishing moves: a submission kind and a name like "tap" or "finish". */
const SUBMISSIONS = file.transitions.flatMap((tr, i) => (tr.kind && /tap|finish|submit/i.test(tr.name) ? [transitionRef(i)] : []));
const POSITIONS = file.positions.map((_, i): Ref => ({ type: "p", i })).sort((a, b) => {
  const an = currentLang() === "ko" ? koName(db.name(a)) ?? db.name(a) : db.name(a);
  const bn = currentLang() === "ko" ? koName(db.name(b)) ?? db.name(b) : db.name(b);
  return an.localeCompare(bn, "ko");
});
type TabKey = "techniques" | "submissions" | "positions" | "bookmarks";
const TABS: Record<TabKey, { label: string; hint: string; refs: Ref[] }> = {
  techniques: { label: t("tabTechniques"), hint: t("hintTechniques"), refs: TECHNIQUES },
  submissions: { label: t("tabSubmissions"), hint: t("hintSubmissions"), refs: SUBMISSIONS },
  positions: { label: t("tabPositions"), hint: t("hintPositions"), refs: POSITIONS },
  bookmarks: { label: t("tabBookmarks"), hint: t("hintBookmarks"), refs: [] },
};
let tab: TabKey = "techniques";
let bmFilter = "";

function bookmarkRows(): HTMLLIElement[] {
  const f = bmFilter.trim().toLowerCase();
  const refs = bookmarkRefs().filter((r) => {
    if (!f) return true;
    const note = bookmarks[refKey(r)]?.note ?? "";
    return `${title(r)} ${titleEn(r)} ${note}`.toLowerCase().includes(f);
  });
  return refs.map((r) => {
    const note = bookmarks[refKey(r)]?.note?.trim();
    const sub = [what(r), note ? `📝 ${note}` : null].filter(Boolean).join(" · ");
    return row(r, { sub });
  });
}
function bookmarkListBox(): HTMLElement {
  const rows = bookmarkRows();
  if (rows.length) return refList(rows, "rows");
  return el("p", { className: "empty" }, bookmarkRefs().length ? t("bmNoMatch") : t("noBookmarks"));
}

function bookmarkTab(): HTMLElement[] {
  const fileInput = el("input", { type: "file", accept: "application/json,.json", hidden: true, id: "bm-file" }) as HTMLInputElement;
  fileInput.onchange = () => { void importBookmarks(fileInput); };
  const listBox = el("div", { id: "bm-list-box" }, bookmarkListBox());
  const filter = el("input", {
    id: "bm-filter", className: "bm-filter", type: "search", autocomplete: "off", spellcheck: false,
    placeholder: t("bmFilter"), value: bmFilter,
    oninput: (e: Event) => { bmFilter = (e.target as HTMLInputElement).value; listBox.replaceChildren(bookmarkListBox()); },
  }) as HTMLInputElement;
  return [
    el("div", { className: "bm-tools" },
      button({ label: `⬇ ${t("bmExport")}`, id: "bm-export", onClick: exportBookmarks }),
      button({ label: `⬆ ${t("bmImport")}`, id: "bm-import", onClick: () => fileInput.click() }),
      fileInput),
    filter,
    listBox,
  ];
}

function explore() {
  const { hint } = TABS[tab];
  return [
    eyebrow(t("explore")),
    tabs({ items: (Object.keys(TABS) as TabKey[]).map((k) => ({ value: k, label: k === "bookmarks" ? `${TABS[k].label} ${Object.keys(bookmarks).length}` : TABS[k].label })), value: tab, onPick: (k) => { tab = k; renderPanel(); } }),
    el("p", { className: "muted tab-hint" }, hint),
    ...(tab === "bookmarks" ? bookmarkTab() : [refList(TABS[tab].refs.map((r) => row(r, { sub: r.type === "t" ? what(r) : undefined })))]),
  ];
}

function details() {
  const entry = current.type === "p" ? file.positions[current.i] : file.transitions[current.i];
  const chips = el("div", { className: "chips" }, ...entry.tags.map((tag) => {
    const label = currentLang() === "ko" ? koTag(tag) ?? tag.replaceAll("_", " ") : tag.replaceAll("_", " ");
    const b = el("button", { type: "button", title: tag.replaceAll("_", " ") }, label);
    b.onclick = () => { search.value = label; renderPanel(); };
    return b;
  }));
  const refs = el("div", { className: "refs" }, ...entry.refs.map((r) => {
    const url = /https?:\/\/\S+/.exec(r)?.[0];
    const text = r.replace(/\s*@?\s*https?:\/\/\S+/, "").trim();
    return el("p", {}, url ? el("a", { href: url, target: "_blank", rel: "noopener" }, text || url) : text);
  }));
  const into = current.type === "p" ? db.incoming[current.i] : [];
  return el("details", { className: "more" }, el("summary", {}, t("details")),
    entry.description.length ? el("p", { className: "muted" }, entry.description.join(" ")) : null,
    entry.tags.length ? chips : null,
    entry.refs.length ? refs : null,
    into.length ? eyebrow(t("into")) : null,
    into.length ? refList(into.map((r) => row(r, { sub: what(r) }))) : null,
    el("p", { className: "muted" }, t("source", { n: String(entry.line) })));
}

const search = panelUi.search;

// --- search: Korean and English names, Korean and English tags, from->to

type Hay = { name: string; all: string };
let searchIndex: { p: Hay[]; t: Hay[] } | null = null;
function buildSearchIndex() {
  const tagText = (tags: string[]) => tags.map((x) => `${x.replaceAll("_", " ")} ${koTag(x) ?? ""}`).join(" ");
  // Both the English and Korean names are always searchable, whatever the interface language.
  const ko = (s: string) => koName(s) ?? s;
  const p: Hay[] = file.positions.map((pos) => {
    const name = `${pos.name} ${ko(pos.name)}`.toLowerCase();
    return { name, all: `${name} ${tagText(pos.tags)}`.toLowerCase() };
  });
  const t: Hay[] = file.transitions.map((tr) => {
    const ends = [tr.from, tr.to].map((x) => (x === null ? "" : `${file.positions[x].name} ${ko(file.positions[x].name)}`)).join(" ");
    const name = `${tr.name} ${ko(tr.name)} ${ends}`.toLowerCase();
    const k = tr.kind ? `${kindName(tr.kind)} ${tr.kind}` : "";
    return { name, all: `${name} ${tagText(tr.tags)} ${k}`.toLowerCase() };
  });
  return { p, t };
}
function searchRefs(query: string, limit = 80): Ref[] {
  searchIndex ??= buildSearchIndex();
  const q = query.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const scoreOf = (h: Hay) => {
    if (!words.every((w) => h.all.includes(w))) return 0;
    if (h.name.includes(q)) return 3;
    if (words.some((w) => h.name.includes(w))) return 2;
    return 1;
  };
  const hits: { r: Ref; s: number }[] = [];
  file.positions.forEach((_, i) => { const s = scoreOf(searchIndex!.p[i]); if (s) hits.push({ r: { type: "p", i }, s }); });
  file.transitions.forEach((_, i) => { const s = scoreOf(searchIndex!.t[i]); if (s) hits.push({ r: { type: "t", i, reversed: false }, s }); });
  hits.sort((a, b) => b.s - a.s);
  return hits.slice(0, limit).map((h) => h.r);
}

function renderPanel() {
  const body = panelUi.body;
  const q = search.value.trim();
  if (q) {
    const hits = searchRefs(q);
    body.replaceChildren(eyebrow(t("results")), hits.length
      ? refList(hits.map((r) => row(r, { sub: what(r) })))
      : el("p", { className: "empty" }, t("noResults")));
  } else body.replaceChildren(eyebrow(t("now")), nowCard(), ...recChips(), ...nextMoves(), ...explore(), details());
}

// --- routing

function route() {
  const r = parseRef(location.hash.slice(1));
  const valid = validRef(r);
  show(valid ? r! : TECHNIQUES[0] ?? { type: "p", i: 0 });
}
addEventListener("hashchange", route);
card.star.onclick = () => toggleBookmark(current);
applySettings();
route();

// For checking: ?frame=<n> opens paused at a keyframe, ?debug=1 draws the stick figures.
viewer.showSticks(query.get("debug") === "1");
if (query.get("debug") === "1") Object.assign(window, { viewer });
const frame = query.get("frame");
if (frame !== null) { cancelOss(); viewer.time = Math.min(Number(frame), viewer.last); viewer.playing = false; }
