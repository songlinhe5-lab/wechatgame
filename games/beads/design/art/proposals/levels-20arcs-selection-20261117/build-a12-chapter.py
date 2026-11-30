#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A12 出行记建章转换器：studio 响应 → singles/L00111-119.json + manifest + chapters/A12.json。

映射沿 A05 配方（palette 扩 16 色、starTierK 顶置）：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json（16 色）色号；
  · starTierK 取 report.difficulty.flow.starTierK；
  · id = 109–117（= manifest order，A11 止于 108）；uid L00111–119。
  · id 按 DI 升序指派：DI = tier×1e12 + N×1e8 + C×1e4 + G（N=studio fillable，C=colorsUsed，G=cols）。
用法：python3 build-a12-chapter.py
"""
import json

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name) — DI 升序
    ("A12-P01-car", "studio-full-response-v1-max-22-c4.json", "L00111", 109, "小汽车"),
    ("A12-P02-bicycle", "studio-full-response-v2-max-22-c5.json", "L00112", 110, "自行车"),
    ("A12-P03-train", "studio-full-response-p03-max-22-c5.json", "L00113", 111, "小火车"),
    ("A12-P05-sailboat", "studio-full-response-p05-max-25-c6.json", "L00114", 112, "帆船"),
    ("A12-P04-airplane", "studio-full-response-p04-max-26-c6.json", "L00115", 113, "客机"),
    ("A12-P06-hotairballoon", "studio-full-response-p06-max-25-c6.json", "L00116", 114, "热气球"),
    ("A12-P08-motorcycle", "studio-full-response-p08-max-32-c9.json", "L00117", 115, "摩托车"),
    ("A12-P07-bus", "studio-full-response-p07-max-28-c9.json", "L00118", 116, "双层巴士"),
    ("A12-P09-cruiseship", "studio-full-response-p09-max-36-c16.json", "L00119", 117, "大游轮"),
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

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A12 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A12"]
m["contentVersion"] = 117
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00119" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A12", "file": "chapters/A12.json", "order": 14, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A12, contentVersion 117")

# chapters/A12.json
json.dump({"id": "A12", "title": "出行记",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A12.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A12.json 写入")
