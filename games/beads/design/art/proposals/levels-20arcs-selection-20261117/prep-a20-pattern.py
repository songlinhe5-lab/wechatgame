#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A20 晶石集：figma-to-bead 量化结果 → 每关目录 figma-pattern.json + 8px RGBA（studio 输入）。

数据源：temp/figma/a20-beads/final/<pid>.json（单关量化结果；P04 为候选，未入关）。
用法：python3 prep-a20-pattern.py
"""
import json
from pathlib import Path

from PIL import Image
import numpy as np

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]
BEADS = REPO / "temp/figma/a20-beads"
SPEC = REPO / "games/beads/design/art/specs/artkal-s.json"
CHARS = "123456789ABCDEFGH"
CELL = 8

# (pid, 文件名前缀, 目录名, 题材, tier, 量化源文件)
LEVELS = [
    ("A20-P01", "a20p01", "A20-P01-jade-cabbage", "翡翠白菜", 0, "A20-P01"),
    ("A20-P02", "a20p02", "A20-P02-diamond", "钻石", 0, "A20-P02"),
    ("A20-P03", "a20p03", "A20-P03-amber", "琥珀", 1, "A20-P03"),
    ("A20-P04", "a20p04", "A20-P04-agate", "玛瑙", 0, "A20-P04"),
    ("A20-P05", "a20p05", "A20-P05-pearl", "珍珠", 1, "A20-P05"),
    ("A20-P06", "a20p06", "A20-P06-ore", "原矿", 2, "A20-P06"),
    ("A20-P07", "a20p07", "A20-P07-gem", "宝石", 1, "A20-P07"),
    ("A20-P08", "a20p08", "A20-P08-gold", "金块", 2, "A20-P08"),
    ("A20-P09", "a20p09", "A20-P09-crystal-king", "水晶王", 3, "A20-P09"),
]

spec = json.loads(SPEC.read_text(encoding="utf-8"))
code2hex = {c: h for c, h in zip(spec["codes"], spec["palette"])}

for pid, base, dname, name, tier, src_name in LEVELS:
    d = json.loads((BEADS / "final" / f"{src_name}.json").read_text(encoding="utf-8"))
    pattern = d["pattern"]
    rows = len(pattern)
    cols = len(pattern[0])
    used = sorted({ch for row in pattern for ch in row if ch != "."}, key=CHARS.index)
    n = sum(ch != "." for row in pattern for ch in row)
    codes = d["paletteCodes"]
    assert all(CHARS.index(ch) < len(codes) for ch in used), f"{pid} 色号越界"
    fp = {
        "id": pid,
        "name": name,
        "base": base,
        "tier": tier,
        "cols": cols,
        "rows": rows,
        "colors": len(used),
        "paletteCodes": codes,
        "pattern": pattern,
        "n": n,
        "palette": "artkal-s",
    }
    out = PRO / dname
    out.mkdir(exist_ok=True)
    (out / "figma-pattern.json").write_text(json.dumps(fp, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    img = np.zeros((rows * CELL, cols * CELL, 4), dtype=np.uint8)
    for r, row in enumerate(pattern):
        for c, ch in enumerate(row):
            if ch == ".":
                continue
            hx = code2hex[codes[CHARS.index(ch)]].lstrip("#")
            rgb = [int(hx[i : i + 2], 16) for i in (0, 2, 4)]
            img[r * CELL : (r + 1) * CELL, c * CELL : (c + 1) * CELL] = rgb + [255]
    Image.fromarray(img, "RGBA").save(out / f"{base}-f1-s1-rgba.png")
    print(f"{pid} {name}: src={src_name} {cols}x{rows} C={len(used)} N={n} codes={codes}")
