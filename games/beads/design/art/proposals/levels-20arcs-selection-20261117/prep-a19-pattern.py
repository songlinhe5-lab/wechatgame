#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A19 东方雅集：figma-to-bead 量化结果 → 每关目录 figma-pattern.json + 8px RGBA（studio 输入）。

数据源：temp/figma/a19-beads/patterns.json（批量），其中 P02/P05/P07 以单关 JSON 覆盖（参数已调）。
用法：python3 prep-a18-pattern.py
"""
import json
from pathlib import Path

from PIL import Image
import numpy as np

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]
BEADS = REPO / "temp/figma/a19-beads"
SPEC = REPO / "games/beads/design/art/specs/artkal-s.json"
CHARS = "123456789ABCDEFGH"
CELL = 8

LEVELS = [
    ("A19-P01", "a19p01", "A19-P01-folding-fan", "折扇", 0),
    ("A19-P02", "a19p02", "A19-P02-teapot", "茶壶", 0),
    ("A19-P03", "a19p03", "A19-P03-jade-pendant", "玉佩", 0),
    ("A19-P04", "a19p04", "A19-P04-blue-vase", "青花瓶", 0),
    ("A19-P05", "a19p05", "A19-P05-round-fan", "团扇", 1),
    ("A19-P06", "a19p06", "A19-P06-censer", "香炉", 1),
    ("A19-P07", "a19p07", "A19-P07-lantern", "古灯", 1),
    ("A19-P08", "a19p08", "A19-P08-scroll", "画卷", 1),
    ("A19-P09", "a19p09", "A19-P09-shelf", "博古架", 3),
]

spec = json.loads(SPEC.read_text(encoding="utf-8"))
code2hex = {c: h for c, h in zip(spec["codes"], spec["palette"])}
batch = json.loads((BEADS / "patterns.json").read_text(encoding="utf-8"))


def load(pid):
    single = BEADS / "final" / f"{pid}.json"
    d = json.loads(single.read_text(encoding="utf-8"))
    return d, "final"


for pid, base, dname, name, tier in LEVELS:
    d, src = load(pid)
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
    print(f"{pid} {name}: src={src} {cols}x{rows} C={len(used)} N={n} codes={codes}")
