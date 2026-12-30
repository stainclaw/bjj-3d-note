// Organism: what is on screen, at the top of the panel: a picture, the name, what it is,
// who moves, and the technique's steps (click one to jump there) and notes.
// (bjj-3d-note) adds the original English name, a bookmark toggle and a personal note box.
import { kindBadge } from "../atoms/badge.ts";
import { dot } from "../atoms/dot.ts";
import { el } from "../dom.ts";

export interface NowCardProps {
  kind?: string | null;
  title: string;
  /** English original, shown small under the title when the title is translated. */
  sub?: string | null;
  what: string;
  mover?: { color: string; text: string };
  steps?: { text: string; onClick: () => void }[];
  notes?: string[];
  bookmark?: { on: boolean; label: string; title: string; onClick: () => void };
  noteBox?: { value: string; placeholder: string; label: string; onInput: (v: string) => void };
}

export function nowCard(p: NowCardProps): HTMLElement {
  return el("section", { className: "now" },
    el("div", { className: "pic" }, el("img", { id: "now-pic", alt: "", draggable: false }), p.kind ? kindBadge(p.kind) : null),
    el("div", { className: "body" },
      el("h2", {}, p.title),
      p.sub ? el("p", { className: "orig", id: "now-en" }, p.sub) : null,
      el("p", { className: "what" }, p.what),
      p.mover ? el("p", { className: "mover" }, dot(p.mover.color), p.mover.text) : null,
      p.bookmark
        ? el("div", { className: "now-actions" },
          el("button", { type: "button", id: "bm-btn", className: "chip-btn bm-btn", "aria-pressed": String(p.bookmark.on), title: p.bookmark.title, onClick: p.bookmark.onClick }, p.bookmark.label))
        : null,
      p.noteBox
        ? el("label", { className: "note-wrap" }, el("span", { className: "note-label" }, p.noteBox.label),
          el("textarea", {
            id: "note-input", className: "note-input", rows: 2, placeholder: p.noteBox.placeholder, value: p.noteBox.value,
            oninput: (e: Event) => p.noteBox!.onInput((e.target as HTMLTextAreaElement).value),
          }))
        : null,
      p.steps ? el("ol", { className: "steps" }, ...p.steps.map((s) => { const li = el("li", {}, s.text); li.onclick = s.onClick; return li; })) : null,
      ...(p.notes ?? []).map((n) => el("p", { className: "muted note" }, n))));
}
