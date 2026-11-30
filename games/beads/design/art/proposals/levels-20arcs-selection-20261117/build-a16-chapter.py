#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A16 农庄乐建章：studio 终盘（artkal-s）→ singles/L00147-155 + manifest + chapters/A16.json。

映射沿 A15 配方，但保留 Figma/artkal-s 品牌引用（不回落 16 色 remap）：
  · levelDraft 全量字段直入；palette=artkal-s + paletteCodes；
  · id 按 DI 升序：DI = (tier+1)×1e12 + N×1e8 + C×1e4 + G；
  · uid L00147–155；id/order 145–153；boss=L00155 农场风车；
  · contentVersion / DEMO_LEVEL_COUNT → 153。
用法：python3 build-a16-chapter.py
"""
import json
from pathlib import Path

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]  # …/wechatgame
LV = REPO / "games/beads/design/levels"

# (dir, response, name) — 稍后按 DI 排序指派 uid/id
RAW = [
    ("A16-P01-corn", "studio-full-response-f1-max-22-c4.json", "玉米"),
    ("A16-P02-pumpkin", "studio-full-response-f1-max-24-c5.json", "南瓜"),
    ("A16-P03-wheat", "studio-full-response-f1-max-28-c6.json", "麦穗"),
    ("A16-P04-barn", "studio-full-response-f1-max-28-c6.json", "谷仓"),
    ("A16-P05-tractor", "studio-full-response-f1-max-30-c7.json", "拖拉机"),
    ("A16-P06-scarecrow", "studio-full-response-f1-max-34-c9.json", "稻草人"),
    ("A16-P07-milk", "studio-full-response-f1-max-28-c6.json", "牛奶罐"),
    ("A16-P08-well", "studio-full-response-f1-max-36-c10.json", "水井"),
    ("A16-P09-windmill", "studio-full-response-f1-max-40-c14.json", "农场风车"),
]


def di_of(r):
    ld = r["levelDraft"]
    pat = ld["pattern"]
    n = sum(ch != "." for row in pat for ch in row)
    c = len({ch for row in pat for ch in row if ch != "."})
    tier = (ld.get("pricing") or {}).get("tier")
    if tier is None:
        tier = 0 if c <= 5 else 1 if c <= 8 else 2 if c <= 12 else 3
    g = ld["cols"]
    return (tier + 1) * 10**12 + n * 10**8 + c * 10**4 + g, tier, n, c, g


scored = []
for d, resp, name in RAW:
    r = json.loads((PRO / d / resp).read_text(encoding="utf-8"))
    score, tier, n, c, g = di_of(r)
    scored.append((score, d, resp, name, r, tier, n, c, g))
scored.sort(key=lambda x: x[0])

JOBS = []  # (dir, resp, uid, id, name, r)
for i, (score, d, resp, name, r, tier, n, c, g) in enumerate(scored):
    uid = f"L{147 + i:05d}"
    lid = 145 + i
    JOBS.append((d, resp, uid, lid, name, r))
    print(f"DI#{i+1} {uid} id={lid} {name}: tier={tier} N={n} C={c} G={g} DI={score}")

for d, resp, uid, lid, name, r in JOBS:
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
uids = {uid for (_, _, uid, _, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A16"]
m["contentVersion"] = 153
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append(
        {
            "uid": uid,
            "kind": "boss" if uid == "L00155" else "single",
            "file": f"singles/{uid}.json",
            "pack": "main",
            "order": lid,
        }
    )
m["chapters"].append({"id": "A16", "file": "chapters/A16.json", "order": 18, "open": True})
(LV / "manifest.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("manifest: entries+9, chapters+A16, contentVersion 153")

(LV / "chapters" / "A16.json").write_text(
    json.dumps(
        {"id": "A16", "title": "农庄乐", "levels": [uid for (_, _, uid, _, _, _) in JOBS]},
        ensure_ascii=False,
        indent=2,
    )
    + "\n",
    encoding="utf-8",
)
print("chapters/A16.json 写入")
