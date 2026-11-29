#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P05 鹦鹉 fix1 残渣清理：把量化后 ≤2 格块并入 4 邻多数色。

fix1 后仍有 3 颗单格黑（母版翼缘暗像素被 k-means 判黑）：(20,10)(22,14)(23,19)。
输出：a04p05-v1fix2-s47-rgba.png
用法：python3 clean-a04p05-v1fix1.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P05-parrot")
SRC = os.path.join(D, "a04p05-v1fix1-s47-rgba.png")
DST = os.path.join(D, "a04p05-v1fix3-s47-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1fix1-max-32-c5.json")

CMAP = {"1": (0xFD, 0xF6, 0xE9), "2": (0xFF, 0xD2, 0x3F), "3": (0xF5, 0x9B, 0x23),
        "4": (0x3D, 0x7B, 0xF5), "5": (0x33, 0x33, 0x3D)}
NB = ((1, 0), (-1, 0), (0, 1), (0, -1))

im = np.array(Image.open(SRC).convert("RGBA"))
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}


def block_at(cell):
    col = grid[cell]
    seen, stack, comp = {cell}, [cell], []
    while stack:
        c = stack.pop()
        comp.append(c)
        for dx, dy in NB:
            n = (c[0] + dx, c[1] + dy)
            if n in grid and n not in seen and grid[n] == col:
                seen.add(n)
                stack.append(n)
    return comp


for _ in range(5):
    fixed, seen = False, set()
    for c in sorted(grid):
        if c in seen:
            continue
        comp = block_at(c)
        seen |= set(comp)
        if len(comp) > 2:
            continue
        nb = Counter(grid[(x + dx, y + dy)] for x, y in comp for dx, dy in NB
                     if (x + dx, y + dy) in grid and grid[(x + dx, y + dy)] != grid[c])
        if not nb:
            continue
        new = nb.most_common(1)[0][0]
        print("并小块", comp, grid[c], "→", new)
        for cc in comp:
            grid[cc] = new
        fixed = True
    if not fixed:
        break

# 蓝压到 ≤35%：优先充黄胸（≤34%），余量再补白脸
n = len(grid)
blues = [c for c, v in grid.items() if v == "4"]
extra = len(blues) - int(0.345 * n)
y_room = int(0.34 * n) - sum(1 for v in grid.values() if v == "2")
if extra > 0 and y_room > 0:
    give = min(extra, y_room)
    cand = [c for c in blues if any(grid.get((c[0] + dx, c[1] + dy)) == "2" for dx, dy in NB)]
    for c in cand[:give]:
        grid[c] = "2"
        print("蓝→黄", c)
    extra -= give
if extra > 0:
    cand = [c for c in blues if c in grid and grid[c] == "4"
            and any(grid.get((c[0] + dx, c[1] + dy)) == "1" for dx, dy in NB)]
    for c in cand[:extra]:
        grid[c] = "1"
        print("蓝→白", c)

cellsz = 2048 // W
for (x, y), v in grid.items():
    if rows[y][x] == v or rows[y][x] == ".":
        continue
    cell = im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz]
    m = cell[..., 3] > 0
    cell[m, :3] = CMAP[v]
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = cell
Image.fromarray(im, "RGBA").save(DST)
print("saved", DST)
