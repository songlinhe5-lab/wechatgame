#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A06 甜品屋建章转换器：studio 响应 → singles/L00057-65.json + manifest + chapters/A06.json。

映射沿 A04/A05 配方：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json 默认色号；
  · 丢 skin/paletteHex，加 id/name；id = 55–63（= manifest order，A05 止于 54）。
用法：python3 build-a06-chapter.py
"""
import json
import math

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name)
    ("A06-P01-cupcake", "studio-full-response-v1fix1-max-24-c4.json", "L00057", 55, "纸杯蛋糕"),
    ("A06-P02-donut", "studio-full-response-v1fix1-max-28-c4.json", "L00058", 56, "甜甜圈"),
    ("A06-P03-icecream", "studio-full-response-v2-max-32-c6.json", "L00059", 57, "冰淇淋"),
    ("A06-P04-cakeslice", "studio-full-response-v1fix1-max-28-c4.json", "L00060", 58, "蛋糕切块"),
    ("A06-P05-lollipop", "studio-full-response-v2fix1-max-32-c6.json", "L00061", 59, "棒棒糖"),
    ("A06-P06-macaron", "studio-full-response-v3fix1-max-36-c9.json", "L00062", 60, "马卡龙"),
    ("A06-P07-pudding", "studio-full-response-v2fix1-max-32-c6.json", "L00063", 61, "布丁"),
    ("A06-P08-cookie", "studio-full-response-v3sfix1-max-40-c10.json", "L00064", 62, "曲奇"),
    ("A06-P09-birthdaycake", "studio-full-response-v3fix1-max-48-c13.json", "L00065", 63, "生日蛋糕"),
]

CHARS = "123456789ABCDEFGH"
# 十六色板真源 = games/beads/design/levels/palette.json（2026-11-29 扩到 16 色）
PAL16 = ["#FDF6E9", "#FFD23F", "#F59B23", "#3FBF6B", "#E84C3D",
         "#8E6FD9", "#3D7BF5", "#A5652C", "#6B3E1E", "#33333D",
         "#F2A0A8", "#5FD3C4", "#1F5FA8", "#7A9A3C", "#B98AF0", "#8A8F98"]


def remap(rows, palette_hex):
    """studio 紧凑号（1 基，指 paletteHex[i-1]）→ demo 色号（PAL16 序，1 基）。"""
    demo = [PAL16.index(h) + 1 for h in palette_hex]
    out = []
    for row in rows:
        out.append("".join("." if ch == "." else CHARS[demo[CHARS.index(ch)] - 1] for ch in row))
    return out


for d, resp, uid, lid, name in JOBS:
    r = json.load(open(f"{PRO}/{d}/{resp}"))
    ld = r["levelDraft"]
    palette_hex = r["paletteHex"]
    time = ld.get("time")
    pricing = ld.get("pricing")
    if time is None and pricing:
        time = math.ceil(math.ceil(pricing["steps"] * pricing["secPerStep"]) / pricing["tierK"])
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
    print(f"{uid} {name}: id={lid} colors={len(palette_hex)} steps={(pricing or {}).get('steps')} "
          f"tier={(pricing or {}).get('tier')} time={time}")

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A06 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A06"]
m["contentVersion"] = 63
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00065" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A06", "file": "chapters/A06.json", "order": 8, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A06, contentVersion 63")

# chapters/A06.json
json.dump({"id": "A06", "title": "甜品屋",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A06.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A06.json 写入")
