#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P05 鹦鹉 v1 珠格修正（0 次生图调用）。

v1 量化占比：蓝 54.3 / 黄 25.3 / 橙 10.8 / 白 7.8 / 黑 1.9 —— 蓝超 35%、黑低于 2%、无眼。
修正：
  1) 清 3 颗杂黑；摘掉 2 枚 1 格孤爪（alpha=0）；
  2) 白脸上补 2×2 眼瞳；脚底 3 格橙→黑当爪；
  3) 白脸/黄胸/橙喙脚各自向蓝区 BFS 扩张，把蓝压到 ≈34.5%、白 ≥15%。
输出：a04p05-v1fix1-s47-rgba.png
用法：python3 fix-a04p05-v1.py
"""
import json
import os
from collections import Counter, deque

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P05-parrot")
SRC = os.path.join(D, "a04p05-v1-s47-rgba.png")
DST = os.path.join(D, "a04p05-v1fix1-s47-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1-max-32-c5.json")

W_, Y_, O_, B_, K_ = (0xFD, 0xF6, 0xE9), (0xFF, 0xD2, 0x3F), (0xF5, 0x9B, 0x23), (0x3D, 0x7B, 0xF5), (0x33, 0x33, 0x3D)
CMAP = {"1": W_, "2": Y_, "3": O_, "4": B_, "5": K_}

im = np.array(Image.open(SRC).convert("RGBA"))
resp = json.load(open(RESP))
rows = resp["pattern"] if isinstance(resp["pattern"], list) else resp["pattern"].splitlines()
H, W = len(rows), len(rows[0])
grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}
NB = ((1, 0), (-1, 0), (0, 1), (0, -1))


def nb(x, y):
    return [(x + dx, y + dy) for dx, dy in NB]


# 1) 杂黑 → 4 邻多数非黑色
for c in ((19, 10), (10, 20), (21, 25)):
    cnt = Counter(grid[n] for n in nb(*c) if n in grid and grid[n] != "5")
    grid[c] = cnt.most_common(1)[0][0]
    print("清杂黑", c, "→", grid[c])

# 2) 白脸补 2×2 眼瞳；脚底 3 格橙→黑爪
for c in ((10, 4), (11, 4), (10, 5), (11, 5)):
    assert grid[c] == "1", (c, grid[c])
    grid[c] = "5"
for c in ((12, 21), (13, 21), (14, 21)):
    assert grid[c] == "3", (c, grid[c])
    grid[c] = "5"

# 摘掉 2 枚 1 格孤爪（整格 alpha=0）
CLEAR = [(11, 22), (15, 22)]


def grow(col, k):
    seen, q, out = set(), deque(), []
    for c, v in grid.items():
        if v == col:
            for n in nb(*c):
                if grid.get(n) == "4" and n not in seen:
                    seen.add(n)
                    q.append(n)
    while q and len(out) < k:
        c = q.popleft()
        out.append(c)
        for n in nb(*c):
            if grid.get(n) == "4" and n not in seen:
                seen.add(n)
                q.append(n)
    for c in out:
        grid[c] = col
    return len(out)


for c in CLEAR:
    grid.pop(c, None)
n = len(grid)
k_cnt = sum(1 for v in grid.values() if v == "5")
blue_t = round(0.345 * n)
white_t = round(0.155 * n)
orange_t = round(0.16 * n)
yellow_t = n - k_cnt - blue_t - white_t - orange_t
cur = Counter(grid.values())
print(f"n={n} 目标 白{white_t} 黄{yellow_t} 橙{orange_t} 蓝{blue_t} 黑{k_cnt}；现 {dict(cur)}")
for col, t in (("1", white_t), ("2", yellow_t), ("3", orange_t)):
    print("扩张", col, grow(col, t - cur.get(col, 0)), "格")
extra = sum(1 for v in grid.values() if v == "4") - blue_t
if extra > 0:  # 橙/黄够不着蓝区 ⇒ 白脸继续吃蓝
    print("白补收", grow("1", extra))


def block_at(cell):
    col = grid[cell]
    seen, stack, comp = {cell}, [cell], []
    while stack:
        c = stack.pop()
        comp.append(c)
        for nn in nb(*c):
            if nn in grid and nn not in seen and grid[nn] == col:
                seen.add(nn)
                stack.append(nn)
    return comp


for _ in range(6):
    fixed, seen = False, set()
    for c in sorted(grid):
        if c in seen:
            continue
        comp = block_at(c)
        seen |= set(comp)
        if len(comp) > 2:
            continue
        cnt2 = Counter(grid[nn] for x, y in comp for nn in nb(x, y)
                       if nn in grid and grid[nn] != grid[c])
        if not cnt2:
            continue
        for cc in comp:
            grid[cc] = cnt2.most_common(1)[0][0]
        fixed = True
    if not fixed:
        break

cnt = Counter(grid.values())
print("counts", dict(cnt), "shares", {k: round(v / n * 100, 1) for k, v in cnt.items()})

cellsz = 2048 // W
for c in CLEAR:
    x, y = c
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz, 3] = 0
for (x, y), v in grid.items():
    if rows[y][x] == v or rows[y][x] == ".":
        continue
    cell = im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz]
    m = cell[..., 3] > 0
    cell[m, :3] = CMAP[v]
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = cell
Image.fromarray(im, "RGBA").save(DST)
print("saved", DST)
