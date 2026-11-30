#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A18 温馨家：figma-to-bead 量化结果 → 每关目录 figma-pattern.json + 8px RGBA（studio 输入）。

数据源：temp/figma/a18-beads/patterns.json（批量），其中 P02/P05/P07 以单关 JSON 覆盖（参数已调）。
用法：python3 prep-a18-pattern.py
"""
import json
from pathlib import Path

from PIL import Image
import numpy as np

PRO = Path(__file__).resolve().parent
REPO = PRO.parents[5]
BEADS = REPO / "temp/figma/a18-beads"
SPEC = REPO / "games/beads/design/art/specs/artkal-s.json"
CHARS = "123456789ABCDEFGH"
CELL = 8

LEVELS = [
    ("A18-P01", "a18p01", "A18-P01-teacup", "茶杯", 0),
    ("A18-P02", "a18p02", "A18-P02-sofa", "沙发", 0),
    ("A18-P03", "a18p03", "A18-P03-bed", "床", 1),
    ("A18-P04", "a18p04", "A18-P04-clock", "时钟", 1),
    ("A18-P05", "a18p05", "A18-P05-key", "钥匙", 1),
    ("A18-P06", "a18p06", "A18-P06-umbrella", "雨伞", 2),
    ("A18-P07", "a18p07", "A18-P07-vase", "花瓶", 2),
    ("A18-P08", "a18p08", "A18-P08-mirror", "镜子", 2),
    ("A18-P09", "a18p09", "A18-P09-fireplace", "壁炉", 3),
]

spec = json.loads(SPEC.read_text(encoding="utf-8"))
code2hex = {c: h for c, h in zip(spec["codes"], spec["palette"])}
batch = json.loads((BEADS / "patterns.json").read_text(encoding="utf-8"))


def load(pid):
    single = BEADS / f"{pid}.json"
    if single.exists():
        d = json.loads(single.read_text(encoding="utf-8"))
        return d, "single"
    return batch[pid], "batch"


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
