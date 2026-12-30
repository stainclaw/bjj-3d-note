// Interface text. Each language is a JSON file in locales/ with the same keys as en.json;
// pt-BR is the upstream default, and this Korean edition opens in Korean (ko).
// Technique texts (data/techniques) come in English and Portuguese only and fall back to English.
//
// names-ko.json (built by tools/ko/build_names_ko.py from public/graph.json) maps every
// GrappleMap position and transition name to Korean; the English original stays visible
// small under the Korean name.

import type { Text } from "@bjj3d/data";
import type { Kind } from "@bjj3d/metrics";
import namesKo from "./names-ko.json";
import ptBR from "./locales/pt-BR.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";
import de from "./locales/de.json";
import it from "./locales/it.json";
import ru from "./locales/ru.json";
import zh from "./locales/zh.json";
import ja from "./locales/ja.json";
import ko from "./locales/ko.json";
import hi from "./locales/hi.json";
import ar from "./locales/ar.json";
import id from "./locales/id.json";
import tr from "./locales/tr.json";
import nl from "./locales/nl.json";
import pl from "./locales/pl.json";

export const LANGS = ["ko", "en", "pt-BR", "es", "fr", "de", "it", "ru", "zh", "ja", "hi", "ar", "id", "tr", "nl", "pl"] as const;
export type Lang = (typeof LANGS)[number];
type Key = keyof typeof en;

const TABLES: Record<Lang, Record<string, string>> = {
  ko,
  "pt-BR": ptBR,
  en,
  es,
  fr,
  de,
  it,
  ru,
  zh,
  ja,
  hi,
  ar,
  id,
  tr,
  nl,
  pl,
};

/** Languages written right to left. */
const RTL = new Set<Lang>(["ar"]);

/** This Korean edition opens in Korean; an unknown language falls back to it. */
let current: Lang = "ko";

export function setLang(l: string) {
  current = (LANGS as readonly string[]).includes(l) ? (l as Lang) : "ko";
  document.documentElement.lang = current;
  document.documentElement.dir = RTL.has(current) ? "rtl" : "ltr";
}

export const currentLang = () => current;
/** A language's own name ("Português (Brasil)", "日本語"…). */
export const langName = (l: Lang) => TABLES[l].name;

export function t(key: Key, vars: Record<string, string> = {}): string {
  return (TABLES[current][key] ?? TABLES.en[key] ?? "").replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

export const pick = (text: Text) => text[current] ?? text.en;
export const kindName = (k: Kind) => t(`kind.${k}` as Key);
export const risk = (k: Kind) => t(`risk.${k}` as Key);

/** Label next to the joint: the measure behind the glow. */
export function measureLabel(kind: Kind, m: number): string {
  return t(`measure.${kind}` as Key, { n: String(Math.round(kind === "choke" ? m * 100 : m)) });
}

// --- Korean names of GrappleMap positions and transitions ---

const KO_NAMES = (namesKo as { names: Record<string, string>; tags: Record<string, string> }).names;
const KO_TAGS = (namesKo as { names: Record<string, string>; tags: Record<string, string> }).tags;

/** Korean name of a GrappleMap position/transition, or null when there is none. */
export const koName = (name: string): string | null => KO_NAMES[name] ?? null;
/** Korean name of a GrappleMap tag, or null when there is none. */
export const koTag = (tag: string): string | null => KO_TAGS[tag] ?? null;
/** The name to show for a GrappleMap item in the current language. */
export const pickName = (name: string, lang: Lang = current): string => (lang === "ko" ? KO_NAMES[name] ?? name : name);
