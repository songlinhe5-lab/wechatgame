#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A21 蔬菜篮建章：studio 终盘（artkal-s）→ singles/L00192-200 + manifest + chapters/A21.json。

映射沿 A20（build-a20-chapter.py）：
  · levelDraft 全量字段直入；palette=artkal-s + paletteCodes；
  · id 按 DI 升序：DI = (tier+1)×1e12 + N×1e8 + C×1e4 + G；
  · uid L00192–200；id/order 190–198；boss = DI 最高者（动态取，不硬编码）；
  · contentVersion → 198（DEMO_LEVEL_COUNT 需同步改 gameplay.ts）；
  · chapter A21 order 23。
用法：python3 build-a21-chapter.py
"""
import json
from pathlib import Path

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]  # …/wechatgame
LV = REPO / "games/beads/design/levels"

# (dir, name) — response 文件按 glob 取最新的 studio-full-response-*.json
RAW = [
    ("A21-P01-carrot", "胡萝卜"),
    ("A21-P02-tomato", "西红柿"),
    ("A21-P03-eggplant", "茄子"),
    ("A21-P04-radish", "白萝卜"),
    ("A21-P05-onion", "洋葱"),
    ("A21-P06-potato", "土豆"),
    ("A21-P07-peapod", "豌豆荚"),
    ("A21-P08-mushroom", "蘑菇"),
    ("A21-P09-basket-boss", "蔬菜篮"),
]
UID0 = 192
ID0 = 190
ORDER_CHAPTER = 23
CHAPTER_ID = "A21"
CHAPTER_TITLE = "蔬菜篮"
CONTENT_VERSION = 198


def load_response(d):
    files = sorted((PRO / d).glob("studio-full-response-*.json"))
    assert files, f"{d} 缺 studio 响应"
    return files[-1], json.loads(files[-1].read_text(encoding="utf-8"))


def di_of(r):
    ld = r["levelDraft"]
    pat = ld["pattern"]
    n = sum(ch != "." for row in pat for ch in row)
    c = len(ld["paletteCodes"])
    tier = (ld.get("pricing") or {}).get("tier")
    if tier is None:
        tier = 0 if c <= 5 else 1 if c <= 8 else 2 if c <= 12 else 3
    g = ld["cols"]
    return (tier + 1) * 10**12 + n * 10**8 + c * 10**4 + g, tier, n, c, g


scored = []
for d, name in RAW:
    path, r = load_response(d)
    score, tier, n, c, g = di_of(r)
    scored.append((score, d, path.name, name, r, tier, n, c, g))
scored.sort(key=lambda x: x[0])

JOBS = []  # (dir, uid, id, name, r)
for i, (score, d, resp, name, r, tier, n, c, g) in enumerate(scored):
    uid = f"L{UID0 + i:05d}"
    lid = ID0 + i
    JOBS.append((d, uid, lid, name, r))
    print(f"DI#{i+1} {uid} id={lid} {name}: tier={tier} N={n} C={c} G={g} DI={score}")

BOSS_UID = JOBS[-1][1]  # DI 最高者

for d, uid, lid, name, r in JOBS:
    ld = r["levelDraft"]
    star = (
        r.get("report", {})
        .get("difficulty", {})
        .get("flow", {})
        .get("starTierK")
    )
    single = {
        "id": lid,
        "name": name,
        "cols": ld["cols"],
        "rows": ld["rows"],
        "time": ld["time"],
        "cycleProfile": ld["cycleProfile"],
        "pricing": ld["pricing"],
        "decoys": ld.get("decoys") or [],
        "pattern": ld["pattern"],
        "swaps": ld.get("swaps") or [],
        "misplaced": ld["misplaced"],
        "palette": r.get("palette") or "artkal-s",
        "paletteCodes": ld["paletteCodes"],
        **({"starTierK": star} if star else {}),
    }
    (LV / "singles" / f"{uid}.json").write_text(
        json.dumps(single, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"  write {uid} {name}: steps={ld['pricing'].get('steps')} time={ld['time']}")

m = json.loads((LV / "manifest.json").read_text(encoding="utf-8"))
uids = {uid for (_, uid, _, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != CHAPTER_ID]
m["contentVersion"] = CONTENT_VERSION
orders = {e["order"] for e in m["entries"]}
for (_, uid, lid, _, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append(
        {
            "uid": uid,
            "kind": "boss" if uid == BOSS_UID else "single",
            "file": f"singles/{uid}.json",
            "pack": "main",
            "order": lid,
        }
    )
m["chapters"].append(
    {"id": CHAPTER_ID, "file": f"chapters/{CHAPTER_ID}.json", "order": ORDER_CHAPTER, "open": True}
)
(LV / "manifest.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"manifest: entries+{len(JOBS)}, chapters+{CHAPTER_ID}, contentVersion {CONTENT_VERSION}, boss={BOSS_UID}")

(LV / "chapters" / f"{CHAPTER_ID}.json").write_text(
    json.dumps(
        {"id": CHAPTER_ID, "title": CHAPTER_TITLE, "levels": [uid for (_, uid, _, _, _) in JOBS]},
        ensure_ascii=False,
        indent=2,
    )
    + "\n",
    encoding="utf-8",
)
print(f"chapters/{CHAPTER_ID}.json 写入")
