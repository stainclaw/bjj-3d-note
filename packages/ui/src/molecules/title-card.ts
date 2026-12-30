// Molecule: what is on screen, top left: the submission badge, the name, where it goes, and
// (bjj-3d-note) a one-tap bookmark star and the original English name underneath.
import { el } from "../dom.ts";

export interface TitleCardSet { kind: string; title: string; ends: string; sub?: string }
export interface TitleCard {
  element: HTMLDivElement;
  star: HTMLButtonElement;
  set(p: TitleCardSet): void;
  setStar(on: boolean, title: string): void;
}

export function titleCard(): TitleCard {
  const kind = el("span", { id: "kind", className: "kind" });
  const title = el("h1", { id: "title" });
  const sub = el("p", { id: "title-en", className: "orig" });
  const ends = el("p", { id: "ends" });
  const star = el("button", { type: "button", id: "star-btn", className: "star-btn", "aria-pressed": "false", title: "" }, "☆");
  return {
    element: el("div", { id: "title-card", className: "glass" },
      el("div", { className: "title-row" }, kind, el("div", { className: "title-corner" }, star)),
      title, sub, ends),
    star,
    set(p) {
      kind.textContent = p.kind;
      title.textContent = p.title;
      (sub as HTMLElement).textContent = p.sub ?? "";
      (sub as HTMLElement).hidden = !p.sub;
      ends.textContent = p.ends;
    },
    setStar(on: boolean, title: string) {
      star.textContent = on ? "★" : "☆";
      star.setAttribute("aria-pressed", String(on));
      star.title = title;
      star.classList.toggle("on", on);
    },
  };
}
