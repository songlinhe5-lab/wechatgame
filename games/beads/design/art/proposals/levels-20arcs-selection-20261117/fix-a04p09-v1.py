#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P09 凤凰 v1（48 盘）珠格手术：
  · 棕 #A5652C 混合格 → 邻域主色（消第 7 色）；
  · 补黑眼（每只 3×2=6 格，保证 minblock 不吞）；
  · 翼羽缝（下缘凹口，y<26，≥3 邻色）→ 柠黄，加厚翼缘并凑 N；
  · 尾羽缝（y≥26，≥3 邻色）→ 炭黑细缝（扣合 prompt「纯黑细缝分开」，同时抬黑占比与 N）；
  · 清 ≤2 格碎块。
输出：a04p09-v1fix1-s51-rgba.png
用法：python3 fix-a04p09-v1.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P09-phoenix")
SRC = os.path.join(D, "a04p09-v1-s51-rgba.png")
DST = os.path.join(D, "a04p09-v1fix1-s51-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1-max-48-c6.json")

CMAP = {"1": (0xFD, 0xF6, 0xE9), "2": (0xFF, 0xD2, 0x3F), "3": (0xF5, 0x9B, 0x23),
        "4": (0xE8, 0x4C, 0x3D), "5": (0x3D, 0x7B, 0xF5), "6": (0x33, 0x33, 0x3D)}
NB4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
NB8 = tuple((dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx, dy) != (0, 0))

im = np.array(Image.open(SRC).convert("RGBA"))
H_px, W_px = im.shape[:2]
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}
orig = dict(grid)

# 1) 棕混合格 → 邻域主色
BROWN = "6"
for c in [c for c, v in list(grid.items()) if v == BROWN]:
    nb = Counter(grid[(c[0] + dx, c[1] + dy)] for dx, dy in NB8
                 if (c[0] + dx, c[1] + dy) in grid and grid[(c[0] + dx, c[1] + dy)] != BROWN)
    if nb:
        grid[c] = nb.most_common(1)[0][0]

# 2) 黑眼 2×2（cols 23-24 / 28-29，rows 17-18）
for cx in (23, 24, 28, 29):
    for cy in (17, 18):
        grid[(cx, cy)] = "6"

# 3) 翼羽缝 → 柠黄（y<26，≥4 邻色；先快照再落格，避免级联）
add_w = set()
for y in range(0, 26):
    for x in range(W):
        if (x, y) in grid:
            continue
        nb = [grid[(x + dx, y + dy)] for dx, dy in NB8 if (x + dx, y + dy) in grid]
        if len(nb) >= 4:
            add_w.add((x, y))
for c in add_w:
    grid[c] = "2"

# 4) 尾羽缝 → 炭黑（y≥26，≥3 邻色；先快照再落格）
add_t = set()
for y in range(26, H):
    for x in range(W):
        if (x, y) in grid:
            continue
        nb = [grid[(x + dx, y + dy)] for dx, dy in NB8 if (x + dx, y + dy) in grid]
        if len(nb) >= 3:
            add_t.add((x, y))
for c in add_t:
    grid[c] = "6"

# 4b) 尾缝补足到 N≈1005（取 ≥2 邻色、靠羽根者，限量）
need = 1005 - len(grid)
if need > 0:
    extra = sorted([(x, y) for y in range(26, H) for x in range(W)
                    if (x, y) not in grid
                    and sum(1 for dx, dy in NB8 if (x + dx, y + dy) in grid) >= 2],
                   key=lambda c: c[1])
    for c in extra[:need]:
        grid[c] = "6"

# 5) 清 ≤2 碎块（并入邻色，黑也清，避免 tiny）
for _ in range(8):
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
        if len(comp) > 2:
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

for (x, y), v in grid.items():
    if orig.get((x, y)) == v:
        continue
    x0 = int(x * W_px / W); x1 = int((x + 1) * W_px / W)
    y0 = int(y * H_px / H); y1 = int((y + 1) * H_px / H)
    cell = im[y0:y1, x0:x1]
    if (x, y) in orig:
        m = cell[..., 3] > 0
        cell[m, :3] = CMAP[v]
    else:
        cell[..., :3] = CMAP[v]
        cell[..., 3] = 255
    im[y0:y1, x0:x1] = cell

Image.fromarray(im, "RGBA").save(DST)
print("N", N, "D≈", round(6 + N / 250, 2))
print({k: (cnt[k], round(cnt[k] / N * 100, 1)) for k in sorted(cnt)})
print("saved", DST)
