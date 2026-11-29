#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P08 火烈鸟 v2（展翼 40 盘）珠格手术：
  · 白翼占比 43.7% → ≤34.5%：下缘橙羽带加厚（白→橙）；
  · 湖蓝尾羽 11.2% → ≥15%：尾羽向外生长（新增空格为蓝，N 同步升）；
  · 炭黑 1.8% → 2-8%：加黑翼尖（火烈鸟飞羽本就是黑），并清 3 个杂黑；
  · tinyCells 清 0。
输出：a04p08-v2fix1-s60-rgba.png
用法：python3 fix-a04p08-v1.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P08-flamingo")
SRC = os.path.join(D, "a04p08-v2-s60-rgba.png")
DST = os.path.join(D, "a04p08-v2fix1-s60-rgba.png")
RESP = os.path.join(D, "studio-full-response-v2-max-40-c6.json")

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


def bx(x):
    return int(x * W_px / W)


def by(y):
    return int(y * H_px / H)


# 1) 清 3 个杂黑（非头部区域），直接指定邻域主色并整格重填
FORCE = {(24, 15): "1", (17, 28): "5", (26, 30): "1"}
for c, v in FORCE.items():
    if grid.get(c) == "6":
        grid[c] = v

# 2) 黑翼尖各 3 格（飞羽）
for c in [(2, 6), (3, 6), (2, 7), (3, 7), (4, 7), (3, 8),
          (37, 6), (36, 6), (37, 7), (36, 7), (35, 7), (36, 8)]:
    if grid.get(c) == "1":
        grid[c] = "6"

# 3) 湖蓝尾羽：把身体下缘玫红格并入蓝（尾羽上延），至蓝 ≥15.5%
while True:
    n = len(grid)
    blue = sum(1 for v in grid.values() if v == "5")
    if blue / n >= 0.155:
        break
    cand = [c for c, v in grid.items() if v == "4" and 22 <= c[1] <= 27
            and any(grid.get((c[0] + dx, c[1] + dy)) == "5" for dx, dy in NB4)]
    if not cand:
        break
    cand.sort(key=lambda c: (-c[1], abs(c[0] - 19)))
    grid[cand[0]] = "5"

# 4) 白翼下缘橙羽带加厚，至白 ≤34.5%
while True:
    n = len(grid)
    white = sum(1 for v in grid.values() if v == "1")
    if white / n <= 0.325:
        break
    cand = [c for c, v in grid.items() if v == "1" and c[1] >= 12
            and any(grid.get((c[0] + dx, c[1] + dy)) == "3" for dx, dy in NB8)]
    if not cand:
        break
    for c in cand:
        if sum(1 for v in grid.values() if v == "1") / n <= 0.325:
            break
        grid[c] = "3"

# 5) 清 ≤2 碎块（黑块 size≥3 豁免）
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
                nn = (cur[0] + dx, cur[1] + dy)
                if nn in grid and nn not in seen and grid[nn] == col:
                    seen.add(nn)
                    stack.append(nn)
        comps.append((col, comp))
    fixed = False
    for col, comp in comps:
        if len(comp) > 2 or (col == "6" and len(comp) >= 3):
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

# 重涂
for (x, y), v in grid.items():
    if orig.get((x, y)) == v:
        continue
    x0, x1, y0, y1 = bx(x), bx(x + 1), by(y), by(y + 1)
    cell = im[y0:y1, x0:x1]
    if (x, y) in orig and (x, y) not in FORCE:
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
