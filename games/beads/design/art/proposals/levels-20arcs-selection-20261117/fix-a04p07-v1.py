#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P07 猫头鹰 v1 珠格手术：压橙占比（45.8%→≤35%）、补黑瞳到 2-8%、清碎格。

字符序 = paletteHex：1 奶白 2 柠黄 3 活力橙 4 湖蓝 5 炭黑
手法：
  1. 双瞳改 2×3 黑（cols12-13 / 18-19，rows7-9）→ 黑 12 格；
  2. 脚背杂黑 (16,28) 改黄；
  3. 白腹：rows12-18 中央橙→白（白 21%→27%）；
  4. 黄脚外扩：靠黄橙格转黄（二轮）；
  5. 清 ≤2 格碎块（黑瞳/黑块豁免）。
输出：a04p07-v1fix1-s49-rgba.png
用法：python3 fix-a04p07-v1.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P07-owl")
SRC = os.path.join(D, "a04p07-v1-s49-rgba.png")
DST = os.path.join(D, "a04p07-v1fix1-s49-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1-max-32-c5.json")

CMAP = {"1": (0xFD, 0xF6, 0xE9), "2": (0xFF, 0xD2, 0x3F), "3": (0xF5, 0x9B, 0x23),
        "4": (0x3D, 0x7B, 0xF5), "5": (0x33, 0x33, 0x3D)}
NB4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
NB8 = tuple((dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx, dy) != (0, 0))

im = np.array(Image.open(SRC).convert("RGBA"))
H_px, W_px = im.shape[:2]
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
cellsz = H_px // W
grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}
orig = dict(grid)

# 1) 双瞳 2×3 黑
for x in (12, 13, 18, 19):
    for y in (7, 8, 9):
        grid[(x, y)] = "5"
# 2) 脚背杂黑改黄
if grid.get((16, 28)) == "5":
    grid[(16, 28)] = "2"

# 3) 白腹：中央橙→白
for y in range(12, 19):
    for x in range(14, 18):
        if grid.get((x, y)) == "3":
            grid[(x, y)] = "1"

# 4) 黄脚外扩：橙→黄，靠黄（二轮，仅下半身）
for _ in range(2):
    add = [c for c in grid if grid[c] == "3" and c[1] >= 25
           and any(grid.get((c[0] + dx, c[1] + dy)) == "2" for dx, dy in NB8)]
    for c in add:
        grid[c] = "2"

# 5) 清 ≤2 碎块
for _ in range(6):
    seen, comps = set(), []
    for c in sorted(grid):
        if c in seen:
            continue
        col, stack, comp = grid[c], [c], []
        seen.add(c)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for dx, dy in NB8:
                n = (cur[0] + dx, cur[1] + dy)
                if n in grid and n not in seen and grid[n] == col:
                    seen.add(n)
                    stack.append(n)
        comps.append((col, comp))
    fixed = False
    for col, comp in comps:
        if len(comp) > 2 or (col == "5" and len(comp) >= 3):
            continue
        nb = Counter(grid[(x + dx, y + dy)] for x, y in comp for dx, dy in NB4
                     if (x + dx, y + dy) in grid and grid[(x + dx, y + dy)] != col)
        if not nb:
            continue
        new = nb.most_common(1)[0][0]
        for cc in comp:
            grid[cc] = new
        fixed = True
    if not fixed:
        break

cnt = Counter(grid.values())
N = sum(cnt.values())

# 右耳侧孤格（原单格橙被并成白/再改橙都孤立），直接清空
CARVE_EDGE = {(23, 8), (23, 9)}
for c in CARVE_EDGE:
    grid.pop(c, None)
# 分爪：rows 26-29 中线两列清空
CARVE = CARVE_EDGE | {(15, y) for y in range(26, 30)} | {(16, y) for y in range(26, 30)}
for c in CARVE:
    grid.pop(c, None)
# 橙→黄 6 格（rows 24-26 两侧最外橙），压橙占比
for y in (24, 25, 26):
    xs = sorted(x for (x, yy) in grid if yy == y and grid[(x, y)] == "3")
    if xs:
        for x in (xs[0], xs[-1]):
            grid[(x, y)] = "2"

cnt = Counter(grid.values())
N = sum(cnt.values())

changed = 0
for (x, y), v in grid.items():
    if orig.get((x, y)) == v:
        continue
    changed += 1
    cell = im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz]
    m = cell[..., 3] > 0
    cell[m, :3] = CMAP[v]
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = cell

for (x, y) in CARVE:
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = 0

Image.fromarray(im, "RGBA").save(DST)
print("changed", changed, "N", N, "D≈", round(5 + N / 250, 2))
print({k: (cnt[k], round(cnt[k] / N * 100, 1)) for k in sorted(cnt)})
print("saved", DST)
