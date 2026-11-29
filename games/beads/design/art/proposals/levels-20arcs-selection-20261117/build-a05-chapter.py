#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A05 虫虫园建章转换器：studio 响应 → singles/L00048-56.json + manifest + chapters/A05.json。

映射沿 A04 配方：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json 默认色号；
  · 丢 skin/paletteHex，加 id/name；id = 46–54（= manifest order，A04 止于 45）。
用法：python3 build-a05-chapter.py
"""
import json
import math

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name)
    ("A05-P01-butterfly", "studio-full-response-v1fix1-max-24-c4.json", "L00048", 46, "蝴蝶"),
    ("A05-P02-bee", "studio-full-response-v2fix1-max-32-c4.json", "L00049", 47, "蜜蜂"),
    ("A05-P03-ladybug", "studio-full-response-v1fix1-max-32-c5.json", "L00050", 48, "瓢虫"),
    ("A05-P04-dragonfly", "studio-full-response-v2fix2-max-28-c4.json", "L00051", 49, "蜻蜓"),
    ("A05-P05-ant", "studio-full-response-v2fix1-max-32-c5.json", "L00052", 50, "蚂蚁"),
    ("A05-P06-snail", "studio-full-response-v1cfix1-max-32-c7.json", "L00053", 51, "蜗牛"),
    ("A05-P07-firefly", "studio-full-response-v2fix1-max-32-c5.json", "L00054", 52, "萤火虫"),
    ("A05-P08-beetle", "studio-full-response-v2fix1-max-40-c7.json", "L00055", 53, "甲虫"),
    ("A05-P09-butterfly-queen", "studio-full-response-v1fix1-max-48-c6.json", "L00056", 54, "蝶之后"),
]

CHARS = "123456789ABCDEFGH"
# 十色板真源 = apps/beads-studio/public/board-render.js L43-46 = games/beads/src/view/palette.ts BEAD_PALETTE
PAL10 = ["#FDF6E9", "#FFD23F", "#F59B23", "#3FBF6B", "#E84C3D",
         "#8E6FD9", "#3D7BF5", "#A5652C", "#6B3E1E", "#33333D"]


def remap(rows, palette_hex):
    """studio 紧凑号（1 基，指 paletteHex[i-1]）→ demo 色号（PAL10 序，1 基）。"""
    demo = [PAL10.index(h) + 1 for h in palette_hex]
    out = []
    for row in rows:
        out.append("".join("." if ch == "." else CHARS[demo[int(ch) - 1] - 1] for ch in row))
    return out


for d, resp, uid, lid, name in JOBS:
    r = json.load(open(f"{PRO}/{d}/{resp}"))
    ld = r["levelDraft"]
    palette_hex = r["paletteHex"]
    # bot --patch 已回写 time / pricing；缺 pricing 时用 time 兜底
    time = ld.get("time")
    pricing = ld.get("pricing")
    if time is None and pricing:
        steps = pricing["steps"]
        sec = pricing["secPerStep"]
        tk = pricing["tierK"]
        time = math.ceil(math.ceil(steps * sec) / tk)
    single = {
        "id": lid,
        "name": name,
        "cols": ld["cols"],
        "rows": ld["rows"],
        "time": time,
        "cycleProfile": ld["cycleProfile"],
        **({"pricing": pricing} if pricing else {}),
        "decoys": ld["decoys"],
        "pattern": remap(ld["pattern"], palette_hex),
        "swaps": ld["swaps"],
        "misplaced": remap(ld["misplaced"], palette_hex),
    }
    json.dump(single, open(f"{LV}/singles/{uid}.json", "w"), ensure_ascii=False, indent=2)
    print(f"{uid} {name}: id={lid} steps={(pricing or {}).get('steps')} time={time} colors={len(palette_hex)}")

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A05 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A05"]
m["contentVersion"] = 54
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00056" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A05", "file": "chapters/A05.json", "order": 7, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A05, contentVersion 54")

# chapters/A05.json
json.dump({"id": "A05", "title": "虫虫园",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A05.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A05.json 写入")
