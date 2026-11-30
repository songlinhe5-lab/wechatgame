#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A18 温馨家建章：studio 终盘（artkal-s）→ singles/L00165-173 + manifest + chapters/A18.json。

映射沿 A15 配方，但保留 Figma/artkal-s 品牌引用（不回落 16 色 remap）：
  · levelDraft 全量字段直入；palette=artkal-s + paletteCodes；
  · id 按 DI 升序：DI = (tier+1)×1e12 + N×1e8 + C×1e4 + G；
  · uid L00165–173；id/order 163–171；boss=L00173（DI 最高者）；
  · contentVersion → 171（DEMO_LEVEL_COUNT 需同步改 gameplay.ts）。
用法：python3 build-a18-chapter.py
"""
import json
from pathlib import Path

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]  # …/wechatgame
LV = REPO / "games/beads/design/levels"

# (dir, response, name) — 稍后按 DI 排序指派 uid/id
RAW = [
    ("A18-P01-teacup", "studio-full-response-f1-max-22-c4.json", "茶杯"),
    ("A18-P02-sofa", "studio-full-response-f1-max-22-c5.json", "沙发"),
    ("A18-P03-bed", "studio-full-response-f1-max-28-c6.json", "床"),
    ("A18-P04-clock", "studio-full-response-f1-max-28-c6.json", "时钟"),
    ("A18-P05-key", "studio-full-response-f1-max-32-c7.json", "钥匙"),
    ("A18-P06-umbrella", "studio-full-response-f1-max-34-c9.json", "雨伞"),
    ("A18-P07-vase", "studio-full-response-f1-max-38-c9.json", "花瓶"),
    ("A18-P08-mirror", "studio-full-response-f1-max-34-c9.json", "镜子"),
    ("A18-P09-fireplace", "studio-full-response-f1-max-40-c14.json", "壁炉"),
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
    uid = f"L{165 + i:05d}"
    lid = 163 + i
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
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A18"]
m["contentVersion"] = 171
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append(
        {
            "uid": uid,
            "kind": "boss" if uid == "L00173" else "single",
            "file": f"singles/{uid}.json",
            "pack": "main",
            "order": lid,
        }
    )
m["chapters"].append({"id": "A18", "file": "chapters/A18.json", "order": 20, "open": True})
(LV / "manifest.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("manifest: entries+9, chapters+A18, contentVersion 171")

(LV / "chapters" / "A18.json").write_text(
    json.dumps(
        {"id": "A18", "title": "温馨家", "levels": [uid for (_, _, uid, _, _, _) in JOBS]},
        ensure_ascii=False,
        indent=2,
    )
    + "\n",
    encoding="utf-8",
)
print("chapters/A18.json 写入")
