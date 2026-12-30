#!/usr/bin/env python3
"""피클 미니앱(주짓수 3D 노트)용 오프라인 인덱스 생성.

apps/web/public/graph.json (601 포지션 · 1,485 전환) 과 apps/web/src/names-ko.json 을 합쳐
mini-apps/bjj-3d-note/data.js 를 만든다. 미니앱은 외부 요청 없이 이 파일만으로 동작한다.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GRAPH = ROOT / "apps/web/public/graph.json"
NAMES = ROOT / "apps/web/src/names-ko.json"
OUT = Path("/workspace/mini-apps/bjj-3d-note/data.js")

WEB_BASE = "https://bjj-3d-note.vercel.app"

# 카테고리: [id, 표시 이름]
CATS: list[list[str]] = [
    ["all", "전체"],
    ["cg", "클로즈드 가드"],
    ["hg", "하프 가드"],
    ["bf", "버터플라이"],
    ["og", "오픈 가드"],
    ["side", "사이드 컨트롤"],
    ["mount", "마운트"],
    ["back", "백 컨트롤"],
    ["turtle", "터틀"],
    ["sub", "서브미션"],
    ["td", "테이크다운"],
    ["sweep", "스윕"],
    ["pass", "가드 패스"],
]

KIND_KO = {
    "elbow": "암바(팔꿈치)",
    "shoulder": "숄더 락(어깨)",
    "knee": "니바(무릎)",
    "kneeTwist": "무릎 비틀기",
    "choke": "초크",
    "neckCrank": "넥 크랭크",
}

SUB_TAGS = {
    "armbar", "kimura", "omoplata", "monoplata", "triangle", "guillotine", "darce", "d'arce",
    "rear_naked_choke", "rnc", "heel_hook", "toehold", "knee_bar", "neck_crank", "twister",
    "shoulder_lock", "guillotine", "arm_triangle", "arm_choke", "electric chair",
}
SWEEP_TAGS = {"sweep", "butterfly_sweep"}
PASS_TAGS = {
    "pass", "pass_around", "pass_split", "pass_under", "pass_through", "pass_over",
    "pass_double_under", "knee_slice", "leg_drag", "smash", "twister_pass", "knee_pin", "leg_smash",
}
TD_TAGS = {
    "standing", "single_leg_takedown", "double_leg_takedown", "takedown", "throw", "trip",
    "inside_trip", "ankle_pick", "te_waza", "ashi_waza", "sutemi_waza", "sacrifice_throw", "koshi_waza",
}


def pos_cats(tags: list[str]) -> list[str]:
    t = set(tags)
    c: list[str] = []
    if t & {"closed_guard", "full_guard"}:
        c.append("cg")
    if t & {"half_guard", "deep_half", "quarter_guard", "lockdown"}:
        c.append("hg")
    if t & {"butterfly", "rubber_guard", "reverse_butterfly"}:
        c.append("bf")
    if t & {"spider_guard", "z_guard", "x_guard", "slx", "ashi", "50_50", "octopus", "inverted_guard"}:
        c.append("og")
    if t & {"side_control", "side_ctrl", "judo_side", "twister_side", "north_south", "knee_on_belly"}:
        c.append("side")
    if t & {"mount", "three_quarter_mount", "s_mount"}:
        c.append("mount")
    if t & {"back", "rear_naked_choke"}:
        c.append("back")
    if t & {"turtle", "all_fours"}:
        c.append("turtle")
    if t & SUB_TAGS:
        c.append("sub")
    if t & TD_TAGS:
        c.append("td")
    return c


def tr_cats(tags: list[str], kind: str | None, from_i: int | None, to_i: int | None, positions: list[dict]) -> list[str]:
    t = set(tags)
    c: list[str] = []
    if kind:
        c.append("sub")
    if t & SWEEP_TAGS:
        c.append("sweep")
    if t & PASS_TAGS:
        c.append("pass")
    if t & TD_TAGS:
        c.append("td")
    src = from_i if from_i is not None else to_i
    if src is not None:
        for x in positions[src]["cats"]:
            if x not in c and x in {"cg", "hg", "bf", "og", "side", "mount", "back", "turtle"}:
                c.append(x)
    return c


def main() -> int:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    names = json.loads(NAMES.read_text(encoding="utf-8"))
    ko_names: dict[str, str] = names["names"]
    ko_tags: dict[str, str] = names["tags"]

    tag_names: list[str] = []
    tag_index: dict[str, int] = {}

    def tag_i(tag: str) -> int:
        if tag not in tag_index:
            tag_index[tag] = len(tag_names)
            tag_names.append(ko_tags.get(tag, tag.replace("_", " ")))
        return tag_index[tag]

    positions: list[dict] = []
    for i, p in enumerate(graph["positions"]):
        ko = ko_names.get(p["name"], p["name"])
        if p["name"] == "...":
            ko = "이어지는 동작"
        positions.append({
            "i": i, "ko": ko, "en": p["name"], "desc": " ".join(p.get("description", []))[:300],
            "tags": p["tags"], "cats": pos_cats(p["tags"]),
        })

    transitions: list[dict] = []
    for i, t in enumerate(graph["transitions"]):
        ko = ko_names.get(t["name"], t["name"])
        if t["name"] == "...":
            ko = "이어지는 동작"
        transitions.append({
            "i": i, "ko": ko, "en": t["name"], "from": t["from"], "to": t["to"],
            "kind": t["kind"], "tags": t["tags"], "desc": " ".join(t.get("description", []))[:260],
            "cats": tr_cats(t["tags"], t["kind"], t["from"], t["to"], positions),
        })

    # 연결 관계: out[i] = i에서 이어지는 동작([tIndex, rev]), in[i] = i로 오는 길
    out: list[list[list[int]]] = [[] for _ in positions]
    inc: list[list[list[int]]] = [[] for _ in positions]
    for t in transitions:
        i = t["i"]
        if t["from"] is not None:
            out[t["from"]].append([i, 0])
        if t["to"] is not None:
            inc[t["to"]].append([i, 0])
        if t["from"] is not None and t["to"] is not None:
            # 미니앱에서는 양방향 전환을 되돌려 보기 쉽게 반대 방향도 함께 둔다.
            props = graph["transitions"][i].get("properties", [])
            if "bidirectional" in props:
                out[t["to"]].append([i, 1])
                inc[t["from"]].append([i, 1])

    data = {
        "web": WEB_BASE,
        "cats": CATS,
        "kindKo": KIND_KO,
        "tags": tag_names,
        "P": [[p["ko"], p["en"], ",".join(p["cats"]), ",".join(str(tag_i(x)) for x in p["tags"]), p["desc"]] for p in positions],
        "T": [[t["ko"], t["en"], t["from"], t["to"], t["kind"] or "", ",".join(t["cats"]), ",".join(str(tag_i(x)) for x in t["tags"]), t["desc"]] for t in transitions],
        "OUT": out,
        "IN": inc,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = "window.BJJ_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT.write_text(payload, encoding="utf-8")

    # 통계
    counts = {c[0]: 0 for c in CATS[1:]}
    for p in positions:
        for c in p["cats"]:
            counts[c] = counts.get(c, 0) + 1
    for t in transitions:
        for c in t["cats"]:
            counts[c] = counts.get(c, 0) + 1
    print(f"data.js: {len(payload)/1024:.0f} KB · positions {len(positions)} · transitions {len(transitions)} · tags {len(tag_names)}")
    print("category counts (positions+transitions):", counts)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
