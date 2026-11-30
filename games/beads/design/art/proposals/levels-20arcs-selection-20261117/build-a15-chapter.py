#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A15 幻兽国建章转换器：studio 终盘响应 → singles/L00138-146.json + manifest + chapters/A15.json。

映射沿 A13/A14 配方（build-a14-chapter.py）：
  · levelDraft 全量字段直入（cols/rows/time/cycleProfile/pricing/decoys/swaps/pattern/misplaced）；
  · pattern/misplaced 字符 = studio 紧凑号（1..k）→ 按 paletteHex 重映射回 palette.json（16 色）色号；
  · starTierK 取 report.difficulty.flow.starTierK；
  · id = 136–144（= manifest order，A14 止于 135）；uid L00138–146。
  · id 按 DI 升序指派：DI = (tier+1)×1e12 + N×1e8 + C×1e4 + G（N=report.fillable，C=report.colorsUsed，G=cols）。
    终盘 DI 序：石巨人/独角兽/飞马/魔法杖/小精灵/蘑菇屋/小龙/美人鱼/巨龙宝藏（互异无并列）。
用法：python3 build-a15-chapter.py
"""
import json

PRO = "/Users/stephenhe/Development/wechatgame/games/beads/design/art/proposals/levels-20arcs-selection-20261117"
LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"

JOBS = [  # (dir, response, uid, id, name) — DI 升序
    ("A15-P07-golem", "studio-full-response-f1-max-22-c5.json", "L00138", 136, "石巨人"),
    ("A15-P02-unicorn", "studio-full-response-f2-max-28-c7.json", "L00139", 137, "独角兽"),
    ("A15-P05-pegasus", "studio-full-response-f1-max-28-c6.json", "L00140", 138, "飞马"),
    ("A15-P06-wand", "studio-full-response-f1-max-28-c6.json", "L00141", 139, "魔法杖"),
    ("A15-P04-fairy", "studio-full-response-f1-max-28-c8.json", "L00142", 140, "小精灵"),
    ("A15-P08-mushroomhouse", "studio-full-response-f1-max-28-c7.json", "L00143", 141, "蘑菇屋"),
    ("A15-P01-littledragon", "studio-full-response-f1-max-36-c11.json", "L00144", 142, "小龙"),
    ("A15-P03-mermaid", "studio-full-response-f1-max-36-c9.json", "L00145", 143, "美人鱼"),
    ("A15-P09-dragon", "studio-full-response-f1-max-40-c13.json", "L00146", 144, "巨龙宝藏"),
]

CHARS = "123456789ABCDEFG"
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

# manifest：追加 entries + chapters + contentVersion（幂等：先清 A15 残留）
m = json.load(open(f"{LV}/manifest.json"))
uids = {uid for (_, _, uid, _, _) in JOBS}
m["entries"] = [e for e in m["entries"] if e["uid"] not in uids]
m["chapters"] = [c for c in m["chapters"] if c["id"] != "A15"]
m["contentVersion"] = 144
orders = {e["order"] for e in m["entries"]}
for (_, _, uid, lid, _) in JOBS:
    assert lid not in orders, f"order {lid} 冲突"
    m["entries"].append({"uid": uid, "kind": "boss" if uid == "L00146" else "single",
                         "file": f"singles/{uid}.json", "pack": "main", "order": lid})
m["chapters"].append({"id": "A15", "file": "chapters/A15.json", "order": 17, "open": True})
json.dump(m, open(f"{LV}/manifest.json", "w"), ensure_ascii=False, indent=2)
print("manifest: entries+9, chapters+A15, contentVersion 144")

# chapters/A15.json
json.dump({"id": "A15", "title": "幻兽国",
           "levels": [uid for (_, _, uid, _, _) in JOBS]},
          open(f"{LV}/chapters/A15.json", "w"), ensure_ascii=False, indent=2)
print("chapters/A15.json 写入")
