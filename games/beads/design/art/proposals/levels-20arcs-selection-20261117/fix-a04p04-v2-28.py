#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P04 孔雀 28 盘珠格收尾（0 次生图调用）。

28 盘量化后 4 处 ≤2 格块：
  · 顶部眼瞳 (12,3)(13,3) → 补 2×2；
  · 左中眼瞳 (3,12)(3,13) → 补 2×2；
  · 左下杂黑 (6,19) → 蓝；
  · 右侧孤黄 (24,12) → 橙。
输出：a04p04-v2fix3-s46-rgba.png
用法：python3 fix-a04p04-v2-28.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P04-peacock")
SRC = os.path.join(D, "a04p04-v2fix1-s46-rgba.png")
DST = os.path.join(D, "a04p04-v2fix3-s46-rgba.png")
RESP = os.path.join(D, "studio-full-response-v2fix1-max-28-c4.json")

Y = (0xFF, 0xD2, 0x3F)
O = (0xF5, 0x9B, 0x23)
B = (0x3D, 0x7B, 0xF5)
K = (0x33, 0x33, 0x3D)
CMAP = {"1": Y, "2": O, "3": B, "4": K}

im = np.array(Image.open(SRC).convert("RGBA"))
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}

for c in ((12, 4), (13, 4), (4, 12), (4, 13)):
    assert grid[c] == "1", (c, grid[c])
    grid[c] = "4"
grid[(6, 19)] = "3"
grid[(24, 12)] = "2"


def block_at(cell):
    col = grid[cell]
    seen, stack, comp = {cell}, [cell], []
    while stack:
        c = stack.pop()
        comp.append(c)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c[0] + dx, c[1] + dy)
            if n in grid and n not in seen and grid[n] == col:
                seen.add(n)
                stack.append(n)
    return comp


# 兜底：其余 ≤2 格块并入 4 邻多数色
for _ in range(5):
    fixed = False
    seen = set()
    for c in sorted(grid):
        if c in seen:
            continue
        comp = block_at(c)
        seen |= set(comp)
        if len(comp) > 2:
            continue
        nb = Counter()
        for x, y in comp:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = grid.get((x + dx, y + dy))
                if n and n != grid[c]:
                    nb[n] += 1
        if not nb:
            continue
        new = nb.most_common(1)[0][0]
        print("并小块", sorted(comp), grid[c], "→", new)
        for cc in comp:
            grid[cc] = new
        fixed = True
    if not fixed:
        break


cnt = Counter(grid.values())
total = sum(cnt.values())
print("counts", dict(cnt), "total", total,
      "shares", {k: round(v / total * 100, 1) for k, v in cnt.items()})

for (x, y), v in grid.items():
    if rows[y][x] == v or rows[y][x] == ".":
        continue
    x0, x1 = round(x * 2048 / W), round((x + 1) * 2048 / W)
    y0, y1 = round(y * 2048 / H), round((y + 1) * 2048 / H)
    cell = im[y0:y1, x0:x1]
    m = cell[..., 3] > 0
    cell[m, :3] = CMAP[v]
    im[y0:y1, x0:x1] = cell
Image.fromarray(im, "RGBA").save(DST)
print("saved", DST)
