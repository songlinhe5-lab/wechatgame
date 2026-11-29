#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P04 孔雀 v1 珠格修正（0 次生图调用）。

问题：母版只有 3 色（橙被 k-means 并入柠黄），蓝 69.8% / 黄 28% / 黑 2.2%，
      G12 需 4 色且三主色各 15–35%。

修正：
  1) 拆掉第 7 枚眼斑（右上 (24,12)-(27,15) 环 + 瞳）→ 蓝，满足「眼斑 ≤6 枚」；
  2) 躯干列 x13-18 y23-25 蓝→黄，与双腿连成黄色下身（补黄到 ~29%）；
  3) 4 处 ≤2 格黄碎片并色（2 处入橙带、1 处置蓝、1 处入橙）；
  4) 顶部眼瞳扩成 2×2（黑 ≥2%）；
  5) 扇面蓝格按半径由外向内改橙，直到蓝降到 209 内、橙 ≤209。
输出：a04p04-v1fix1-s45-rgba.png
用法：python3 fix-a04p04-v1.py
"""
import json
import math
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P04-peacock")
SRC = os.path.join(D, "a04p04-v1-s45-rgba.png")
DST = os.path.join(D, "a04p04-v1fix1-s45-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1-max-32-c4.json")

Y = (0xFF, 0xD2, 0x3F)
B = (0x3D, 0x7B, 0xF5)
K = (0x33, 0x33, 0x3D)
O = (0xF5, 0x9B, 0x23)

im = np.array(Image.open(SRC).convert("RGBA"))
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}
CH = {"1": Y, "2": B, "3": K}


def block_at(cell):
    """同色 4 邻连通块（返回字符集合）。"""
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


# 1) 拆第 7 枚眼斑：右上黄环 + 瞳 → 蓝
ring = block_at((25, 13))
for c in ring:
    grid[c] = "2"
grid[(26, 13)] = "2"
print("拆眼斑", len(ring), "+1 格 → 蓝")

# 2) 躯干 x13-18 y23-25 → 黄
n = 0
for y in range(23, 26):
    for x in range(13, 19):
        if grid.get((x, y)) == "2":
            grid[(x, y)] = "1"
            n += 1
print("躯干→黄", n, "格")

# 3) ≤2 格黄碎片并色
for c in ((28, 8), (28, 9)):
    grid[c] = "2"
for c in ((15, 9), (16, 9), (29, 20), (29, 21), (2, 21)):
    grid[c] = "4"  # 临时橙标记
print("碎片并色 7 格")

# 4) 顶部眼瞳 2×2
for c in ((15, 6), (16, 6)):
    assert grid[c] == "1", (c, grid[c])
    grid[c] = "3"

# 5) 扇面蓝→橙：按距扇心半径由外向内
cx, cy = 15.5, 22.0
blues = [c for c, v in grid.items() if v == "2"]
blue_before = len(blues)
bf = 209
while bf > 189 and blue_before - bf > 209:
    bf -= 1
band_n = blue_before - bf
cand = sorted(blues, key=lambda c: -math.hypot(c[0] - cx, c[1] - cy))
for c in cand[:band_n]:
    grid[c] = "4"
print(f"蓝 {blue_before} → 橙带 {band_n} 格，目标蓝 {bf}")

# 统计 + 小色块自检
cnt = Counter(grid.values())
total = sum(cnt.values())
shares = {k: round(v / total * 100, 1) for k, v in cnt.items()}
print("counts", dict(cnt), "total", total, "shares", shares)
seen, tiny = set(), []
for c in grid:
    if c in seen:
        continue
    comp = block_at(c)
    seen |= set(comp)
    if len(comp) <= 2:
        tiny.append((grid[c], comp))
print("tiny blocks", tiny)

# 落盘：只改有内容的像素（alpha>0），保留轮廓
CMAP = {"1": Y, "2": B, "3": K, "4": O}
cellsz = 2048 // W
for (x, y), v in grid.items():
    orig = rows[y][x]
    if orig == v or orig == ".":
        continue
    cell = im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz]
    m = cell[..., 3] > 0
    cell[m, :3] = CMAP[v]
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = cell
Image.fromarray(im, "RGBA").save(DST)
print("saved", DST)
