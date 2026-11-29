#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P06 企鹅 v1 珠格手术：把 N 从 398 抬到 ≥500（难档），并压白腹占比到 ≤35%。

手法（全部按 studio 网格坐标，母版 2048 / 32 格）：
  1. 眼：每只扩成 2×2 黑（cols 13-14 / 17-18，rows 6-7），补足黑占比；
  2. 清 ≤2 格孤立杂色（眼区除外）并邻色；
  3. 蓝轮廓 8 邻外扩一圈（rows 3..26），增 N 并压白/蓝比；
  4. 橙脚外扩：底加 row30、左右各加 1 列（col9 / col22）；
  5. 黄颊斑：rows 6..10 两侧（col≤12 / col≥17）白转黄，两轮。
输出：a04p06-v1fix1-s48-rgba.png
用法：python3 fix-a04p06-v1.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P06-penguin")
SRC = os.path.join(D, "a04p06-v1-s48-rgba.png")
DST = os.path.join(D, "a04p06-v1fix1-s48-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1-max-32-c6.json")

# 字符序 = paletteHex：1 奶白 2 柠黄 3 活力橙 4 丁香紫 5 湖蓝 6 炭黑
CMAP = {"1": (0xFD, 0xF6, 0xE9), "2": (0xFF, 0xD2, 0x3F), "3": (0xF5, 0x9B, 0x23),
        "4": (0x8E, 0x6F, 0xD9), "5": (0x3D, 0x7B, 0xF5), "6": (0x33, 0x33, 0x3D)}
NB4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
NB8 = tuple((dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx, dy) != (0, 0))

im = np.array(Image.open(SRC).convert("RGBA"))
H_px, W_px = im.shape[:2]
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
assert H == W == 32, (H, W)
cellsz = H_px // W

grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}
orig = dict(grid)

# 1) 眼扩 2×2
EYES = [(13, 6), (14, 6), (13, 7), (14, 7), (17, 6), (18, 6), (17, 7), (18, 7)]
for c in EYES:
    grid[c] = "6"

# 2) 清 ≤2 格孤立块（眼区豁免），并入邻色
eye_set = set(EYES)
for _ in range(6):
    fixed, seen = False, set()
    for c in sorted(grid):
        if c in seen:
            continue
        col = grid[c]
        stack, comp = [c], []
        seen |= {c}
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for dx, dy in NB4:
                n = (cur[0] + dx, cur[1] + dy)
                if n in grid and n not in seen and grid[n] == col:
                    seen.add(n)
                    stack.append(n)
        if len(comp) > 2 or (col == "6" and set(comp) & eye_set):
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

# 3) 蓝轮廓 8 邻外扩一圈（rows 3..26）
add_blue = []
for y in range(3, 27):
    for x in range(W):
        if (x, y) in grid:
            continue
        if any(grid.get((x + dx, y + dy)) == "5" for dx, dy in NB8):
            add_blue.append((x, y))
for c in add_blue:
    grid[c] = "5"

# 4) 橙脚外扩：底 row30 + 外沿 col9 / col22（rows 27-29）
for c in [(x, 30) for x in range(10, 22)]:
    if any(grid.get((c[0] + dx, c[1] + dy)) == "3" for dx, dy in NB4):
        grid[c] = "3"
for y in range(27, 30):
    if grid.get((10, y)) == "3":
        grid[(9, y)] = "3"
    if grid.get((21, y)) == "3":
        grid[(22, y)] = "3"

# 5) 黄颊斑：两侧白转黄（两轮）
for _ in range(2):
    add_y = [c for c in grid
             if grid[c] == "1" and 6 <= c[1] <= 10 and (c[0] <= 12 or c[0] >= 17)
             and any(grid.get((c[0] + dx, c[1] + dy)) == "2" for dx, dy in NB8)]
    for c in add_y:
        grid[c] = "2"

# 重涂母版：原有格只改 alpha>0 像素；新格整格填色并置 alpha=255
changed = 0
for (x, y), v in grid.items():
    if orig.get((x, y)) == v:
        continue
    changed += 1
    cell = im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz]
    if (x, y) in orig:
        m = cell[..., 3] > 0
        cell[m, :3] = CMAP[v]
    else:
        cell[..., :3] = CMAP[v]
        cell[..., 3] = 255
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = cell

Image.fromarray(im, "RGBA").save(DST)
cnt = Counter(grid.values())
N = sum(cnt.values())
print("changed", changed, "N", N, "cellsz", cellsz)
print({k: (cnt[k], round(cnt[k] / N * 100, 1)) for k in sorted(cnt)})
print("saved", DST)
