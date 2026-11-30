#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A14 远古纪建章转换器：studio 终盘响应 → singles/L00129-137.json + manifest + chapters/A14.json。

映射沿 A13 配方（build-a13-chapter.py）：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json（16 色）色号；
  · starTierK 取 report.difficulty.flow.starTierK；
  · id = 127–135（= manifest order，A13 止于 126）；uid L00129–137。
  · id 按 DI 升序指派：DI = (tier+1)×1e12 + N×1e8 + C×1e4 + G（N=report.fillable，C=report.colorsUsed，G=cols）。
    终盘 DI 序：长颈龙/恐龙蛋/剑龙/三角龙/翼龙/霸王龙/迅猛龙/蕨类/暴龙王（互异无并列）。
用法：python3 build-a14-chapter.py
"""
import json

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name) — DI 升序
    ("A14-P02-brachiosaurus", "studio-full-response-v2e-max-26-c5.json", "L00129", 127, "长颈龙"),
    ("A14-P06-egg", "studio-full-response-v1d-max-22-c4.json", "L00130", 128, "恐龙蛋"),
    ("A14-P04-stegosaurus", "studio-full-response-v2d-max-28-c7.json", "L00131", 129, "剑龙"),
    ("A14-P03-triceratops", "studio-full-response-v1d-max-28-c6.json", "L00132", 130, "三角龙"),
    ("A14-P05-pteranodon", "studio-full-response-v2b-max-30-c6.json", "L00133", 131, "翼龙"),
    ("A14-P01-tyrannosaurus", "studio-full-response-v3d-max-30-c6.json", "L00134", 132, "霸王龙"),
    ("A14-P08-raptor", "studio-full-response-v1e-max-34-c10.json", "L00135", 133, "迅猛龙"),
    ("A14-P07-fern", "studio-full-response-v2c-max-34-c12.json", "L00136", 134, "蕨类"),
    ("A14-P09-trexking", "studio-full-response-v1e-max-39-c16.json", "L00137", 135, "暴龙王"),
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

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A14 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A14"]
m["contentVersion"] = 135
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00137" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A14", "file": "chapters/A14.json", "order": 16, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A14, contentVersion 135")

# chapters/A14.json
json.dump({"id": "A14", "title": "远古纪",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A14.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A14.json 写入")
