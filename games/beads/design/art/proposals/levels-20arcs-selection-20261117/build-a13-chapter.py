#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A13 星河间建章转换器：studio 终盘响应 → singles/L00120-128.json + manifest + chapters/A13.json。

映射沿 A12 配方（build-a12-chapter.py，其正本为 A05）：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json（16 色）色号；
  · starTierK 取 report.difficulty.flow.starTierK；
  · id = 118–126（= manifest order，A12 止于 117）；uid L00120–128。
  · id 按 DI 升序指派：DI = (tier+1)×1e12 + N×1e8 + C×1e4 + G（N=report.fillable，C=report.colorsUsed，G=cols）。
    终盘 DI 序：星星/月亮/彗星/行星/太阳/飞碟/火箭/宇航员/空间站（互异无并列）。
用法：python3 build-a13-chapter.py
"""
import json

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name) — DI 升序
    ("A13-P02-star", "studio-full-response-v1f2-max-22-c4.json", "L00120", 118, "星星"),
    ("A13-P01-moon", "studio-full-response-v1f1-max-22-c4.json", "L00121", 119, "月亮"),
    ("A13-P05-comet", "studio-full-response-v3f3-max-28-c6.json", "L00122", 120, "彗星"),
    ("A13-P04-planet", "studio-full-response-v1f1-max-28-c7.json", "L00123", 121, "行星"),
    ("A13-P03-sun", "studio-full-response-v2f1-max-30-c6.json", "L00124", 122, "太阳"),
    ("A13-P07-ufo", "studio-full-response-v2f1-max-28-c7.json", "L00125", 123, "飞碟"),
    ("A13-P08-rocket", "studio-full-response-v3-max-34-c9.json", "L00126", 124, "火箭"),
    ("A13-P06-astronaut", "studio-full-response-v3f4-max-34-c9.json", "L00127", 125, "宇航员"),
    ("A13-P09-spacestation", "studio-full-response-v4f1-max-40-c13.json", "L00128", 126, "空间站"),
]

CHARS = "123456789ABCDEFGH"
PAL16 = json.load(open(f"{LV}/palette.json"))["palette"]


def remap(rows, palette_hex):
    """studio 紧凑号（CHARS 1 基，指 paletteHex[i-1]）→ 16 色板色号（1 基）。"""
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
    star = r.get("report", {}).get("difficulty", {}).get("flow", {}).get("starTierK")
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
        **({"starTierK": star} if star else {}),
    }
    json.dump(single, open(f"{LV}/singles/{uid}.json", "w"), ensure_ascii=False, indent=2)
    print(f"{uid} {name}: id={lid} steps={(pricing or {}).get('steps')} time={time} colors={len(palette_hex)}")

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A13 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A13"]
m["contentVersion"] = 126
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00128" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A13", "file": "chapters/A13.json", "order": 15, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A13, contentVersion 126")

# chapters/A13.json
json.dump({"id": "A13", "title": "星河间",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A13.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A13.json 写入")
