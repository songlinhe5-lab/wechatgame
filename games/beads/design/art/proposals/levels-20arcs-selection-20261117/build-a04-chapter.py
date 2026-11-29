#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04 飞羽集建章转换器：studio 响应 → singles/L00039-47.json + manifest + chapters/A04.json。

映射沿 A02 配方：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json 默认色号；
  · 丢 skin/paletteHex，加 id/name；id = 37–45（= manifest order，A03 止于 36）。
用法：python3 build-a04-chapter.py
"""
import json
import math

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name)
    ("A04-P01-swallow", "studio-full-response-v1fix3-max-32-c4.json", "L00039", 37, "燕子"),
    ("A04-P02-swan", "studio-full-response-v2fix5-max-28-c4.json", "L00040", 38, "天鹅"),
    ("A04-P03-eagle", "studio-full-response-v1fix7-max-32-c6.json", "L00041", 39, "老鹰"),
    ("A04-P04-peacock", "studio-full-response-v2fix3-max-28-c4.json", "L00042", 40, "孔雀"),
    ("A04-P05-parrot", "studio-full-response-v1fix3-max-32-c6.json", "L00043", 41, "金刚鹦鹉"),
    ("A04-P06-penguin", "studio-full-response-v1fix2-max-32-c7.json", "L00044", 42, "企鹅"),
    ("A04-P07-owl", "studio-full-response-v1fix1-max-32-c5.json", "L00045", 43, "猫头鹰"),
    ("A04-P08-flamingo", "studio-full-response-v2fix1-max-40-c7-mb5.json", "L00046", 44, "火烈鸟"),
    ("A04-P09-phoenix", "studio-full-response-v1fix1-max-48-c6-mb3.json", "L00047", 45, "凤凰"),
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

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A04 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A04"]
m["contentVersion"] = 53
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00047" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A04", "file": "chapters/A04.json", "order": 6, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A04, contentVersion 53")

# chapters/A04.json
json.dump({"id": "A04", "title": "飞羽集",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A04.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A04.json 写入")
