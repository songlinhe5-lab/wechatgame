#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P04 孔雀 v2 珠格修正（0 次生图调用）。

v2 自然占比：橙 32.4 / 黄 26.6 / 蓝 40.0 / 黑 1.0 —— 蓝超 35%、黑低于 2%。
修正：
  1) 左上杂散黑珠 (1,11) → 橙；
  2) 5 枚眼斑各补成 2×2 黑瞳（顶部那枚量化时被吃掉）；
  3) 蓝格按「贴黄且靠躯干」优先改黄 33 格，蓝降到 ~34.5%、黄 ~29%。
输出：a04p04-v2fix1-s46-rgba.png
用法：python3 fix-a04p04-v2.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P04-peacock")
SRC = os.path.join(D, "a04p04-v2-s46-rgba.png")
DST = os.path.join(D, "a04p04-v2fix1-s46-rgba.png")
RESP = os.path.join(D, "studio-full-response-v2-max-32-c4.json")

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


def fill_2x2(center):
    """把 center 所在小块补成 2×2 黑瞳；优先整窗皆黄的窗口。"""
    best, best_bad = None, 99
    for x0 in (center[0] - 1, center[0]):
        for y0 in (center[1] - 1, center[1]):
            win = [(x0 + i, y0 + j) for i in range(2) for j in range(2)]
            if not all(c in grid for c in win):
                continue
            bad = sum(1 for c in win if grid[c] not in ("1", "4"))
            if bad < best_bad:
                best, best_bad = win, bad
    if best is None:
        return 0
    for c in best:
        grid[c] = "4"
    return len(best)


# 1) 杂散黑珠 → 橙
grid[(1, 11)] = "2"

# 2) 五枚眼斑补 2×2 黑瞳（顶部那枚无瞳，中心取 (15,4)）
pupils = [(7, 7), (21, 7), (15, 4), (4, 15), (27, 15)]
for c in pupils:
    n = fill_2x2(c)
    print("瞳补", c, n, "格")

# 2b) 顶部眼斑盘补大（黑瞳需落在黄盘内）：橙→黄
for c, v in list(grid.items()):
    if v == "2" and abs(c[0] - 15.5) ** 2 + (c[1] - 4.5) ** 2 <= 2.6 ** 2:
        grid[c] = "1"

# 3) 蓝→黄：贴黄且靠躯干（15.5,18）优先，凑 33 格
cand = [c for c, v in grid.items() if v == "3" and
        any(grid.get((c[0] + dx, c[1] + dy)) == "1" for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
cand.sort(key=lambda c: (c[1] < 20, abs(c[0] - 15.5) + abs(c[1] - 18) * 0.5))
pick = cand[:33]
for c in pick:
    grid[c] = "1"
print("蓝→黄", len(pick), "格")

cnt = Counter(grid.values())
total = sum(cnt.values())
print("counts", dict(cnt), "total", total,
      "shares", {k: round(v / total * 100, 1) for k, v in cnt.items()})
seen, tiny = set(), []
for c in grid:
    if c in seen:
        continue
    comp = block_at(c)
    seen |= set(comp)
    if len(comp) <= 2:
        tiny.append((grid[c], comp))
print("tiny blocks", tiny)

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
