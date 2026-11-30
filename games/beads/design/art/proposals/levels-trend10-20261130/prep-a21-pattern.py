#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A21 蔬菜篮：figma-to-bead 定稿量化结果 → 每关目录 figma-pattern.json + 8px RGBA（studio 输入）。

数据源：temp/figma/a21-final/<pid>.json（九关定稿，artkal-s 色号）。
口径沿 A20（prep-a20-pattern.py）：CELL=8，RGBA 由 paletteCodes 查 artkal-s 真色。
用法：python3 prep-a21-pattern.py
"""
import json
from pathlib import Path

from PIL import Image
import numpy as np

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]
FINAL = REPO / "temp/figma/a21-final"
SPEC = REPO / "games/beads/design/art/specs/artkal-s.json"
CHARS = "123456789ABCDEFGH"
CELL = 8

# (pid, 文件名前缀, 目录名, 题材, tier)
LEVELS = [
    ("A21-P01", "a21p01", "A21-P01-carrot", "胡萝卜", 0),
    ("A21-P02", "a21p02", "A21-P02-tomato", "西红柿", 0),
    ("A21-P03", "a21p03", "A21-P03-eggplant", "茄子", 0),
    ("A21-P04", "a21p04", "A21-P04-radish", "白萝卜", 0),
    ("A21-P05", "a21p05", "A21-P05-onion", "洋葱", 0),
    ("A21-P06", "a21p06", "A21-P06-potato", "土豆", 0),
    ("A21-P07", "a21p07", "A21-P07-peapod", "豌豆荚", 0),
    ("A21-P08", "a21p08", "A21-P08-mushroom", "蘑菇", 0),
    ("A21-P09", "a21p09", "A21-P09-basket-boss", "蔬菜篮", 1),
]

spec = json.loads(SPEC.read_text(encoding="utf-8"))
code2hex = {c: h for c, h in zip(spec["codes"], spec["palette"])}

for pid, base_tag, dname, name, tier in LEVELS:
    d = json.loads((FINAL / f"{pid}.json").read_text(encoding="utf-8"))
    pattern = d["pattern"]
    rows = len(pattern)
    cols = len(pattern[0])
    used = sorted({ch for row in pattern for ch in row if ch != "."}, key=CHARS.index)
    n = sum(ch != "." for row in pattern for ch in row)
    codes = d["paletteCodes"]
    assert all(CHARS.index(ch) < len(codes) for ch in used), f"{pid} 色号越界"
    base = d["refined_metrics"]["base"]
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
    print(f"{pid} {name}: {cols}x{rows} base={base} C={len(used)} N={n} codes={codes}")
