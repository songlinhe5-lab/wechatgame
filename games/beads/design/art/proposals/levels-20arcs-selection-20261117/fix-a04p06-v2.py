#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P06 企鹅 v1 珠格手术（温和版 v2）：从原始 v1 母版重做。

目标：N ≥ 505（D=6+505/250≈8.0 难档）、白≤35%、蓝≤35%、黑 2-8%、tinyCells=0、保留 6 色。
手法（按 studio 网格坐标）：
  1. 眼 2×2 黑（cols 13-14 / 17-18，rows 6-7）；
  2. 清 ≤2 格碎块（眼区除外）并入邻色；
  3. 头部 rows 2..9、身体 rows 13..26 左右各外扩 1 列蓝；
  4. 填 ≥3 蓝邻的凹口为蓝（rows 3..26，二轮）；
  5. 橙脚：左右各外扩 1 列 + 底增 2 行（rows 30-31）；
  6. 黄颊斑：rows 6..9 两侧白转黄（二轮）；
  7. 黑趾：每只脚底部取 3 连格涂黑（块 size=3，不算 tiny）；
  8. 收尾再清一次非黑碎块。
输出：a04p06-v1fix2-s48-rgba.png
用法：python3 fix-a04p06-v2.py
"""
import json
import os
from collections import Counter

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P06-penguin")
SRC = os.path.join(D, "a04p06-v1-s48-rgba.png")
DST = os.path.join(D, "a04p06-v1fix2-s48-rgba.png")
RESP = os.path.join(D, "studio-full-response-v1-max-32-c6.json")

CMAP = {"1": (0xFD, 0xF6, 0xE9), "2": (0xFF, 0xD2, 0x3F), "3": (0xF5, 0x9B, 0x23),
        "4": (0x8E, 0x6F, 0xD9), "5": (0x3D, 0x7B, 0xF5), "6": (0x33, 0x33, 0x3D)}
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

EYES = [(13, 6), (14, 6), (13, 7), (14, 7), (17, 6), (18, 6), (17, 7), (18, 7)]
EYE_SET = set(EYES)


def clean(max_size=2):
    """把 ≤max_size 格的 8 连通同色块并入 4 邻多数色（黑眼/黑趾块豁免）。"""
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
            if len(comp) > max_size:
                continue
            if col == "6" and (EYE_SET & set(comp) or len(comp) >= 3):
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


clean()  # 先清原图碎点
for c in EYES:
    grid[c] = "6"


def widen(rows_rng):
    add = []
    for y in rows_rng:
        xs = [x for (x, yy) in grid if yy == y and grid[(x, y)] == "5"]
        if not xs:
            continue
        lo, hi = min(xs), max(xs)
        if (lo - 1, y) not in grid:
            add.append((lo - 1, y))
        if (hi + 1, y) not in grid:
            add.append((hi + 1, y))
    for c in add:
        grid[c] = "5"


widen(range(2, 10))   # 头
widen(range(13, 27))  # 身/翼

# 填凹口：≥5 蓝 8 邻的空格 → 蓝（二轮，避开腿间）
for _ in range(2):
    add = [c for y in range(3, 27) for c in [(x, y) for x in range(W)]
           if c not in grid and sum(1 for dx, dy in NB8 if grid.get((c[0] + dx, c[1] + dy)) == "5") >= 5]
    if not add:
        break
    for c in add:
        grid[c] = "5"

# 橙脚：外扩 1 列（rows 27-29）+ 底增 rows 30-31
for y in range(27, 30):
    xs = [x for (x, yy) in grid if yy == y and grid[(x, y)] == "3"]
    if xs:
        for c in [(min(xs) - 1, y), (max(xs) + 1, y)]:
            if c not in grid:
                grid[c] = "3"
for y in (30, 31):
    for x in range(9, 24):
        if grid.get((x, y - 1)) == "3" and (x, y) not in grid:
            grid[(x, y)] = "3"

# 橙脚再外扩两轮（4 邻，仅向空格生长）
for _ in range(2):
    add = set()
    for (x, y), v in list(grid.items()):
        if v != "3" or y < 26:
            continue
        for dx, dy in NB4:
            n = (x + dx, y + dy)
            if n not in grid and 0 <= n[0] < W and 0 <= n[1] < H:
                add.add(n)
    for c in add:
        grid[c] = "3"

# 黄颊斑：rows 5-9 两侧白→黄（三轮）
for _ in range(3):
    add = [c for c in grid if grid[c] == "1" and 5 <= c[1] <= 9 and (c[0] <= 12 or c[0] >= 17)
           and any(grid.get((c[0] + dx, c[1] + dy)) == "2" for dx, dy in NB8)]
    for c in add:
        grid[c] = "2"

# 白腹内缘：蓝→白 至多 15 格（取离中线最近者，压蓝占比）
cand = sorted([c for c, v in grid.items() if v == "5" and 14 <= c[1] <= 26
               and any(grid.get((c[0] + dx, c[1] + dy)) == "1" for dx, dy in NB4)],
              key=lambda c: abs(c[0] - 15.5))
for c in cand[:15]:
    grid[c] = "1"

# 黑趾：每只脚底部 3 连格
for xs in ([11, 12, 13], [18, 19, 20]):
    y = max(yy for (x, yy) in grid if x in xs and grid[(x, yy)] == "3")
    for x in xs:
        if grid.get((x, y)) == "3":
            grid[(x, y)] = "6"

clean()  # 收尾碎块

# 分腿：rows 28-31 中线两列清空（补偿蓝见下）
CARVE = {(15, y) for y in range(28, 32)} | {(16, y) for y in range(28, 32)}
for c in CARVE:
    grid.pop(c, None)
# 补蓝 8 格（保持 N 与轮廓）
for c in [(4, 21), (25, 21), (6, 22), (21, 22), (7, 23), (21, 23), (8, 24), (23, 24)]:
    if c not in grid:
        grid[c] = "5"

cnt = Counter(grid.values())
N = sum(cnt.values())

# 重涂母版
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

# 分腿清空
for (x, y) in CARVE:
    im[y * cellsz:(y + 1) * cellsz, x * cellsz:(x + 1) * cellsz] = 0

Image.fromarray(im, "RGBA").save(DST)

print("changed", changed, "N", N, "D≈", round(6 + N / 250, 2))
print({k: (cnt[k], round(cnt[k] / N * 100, 1)) for k in sorted(cnt)})
print("saved", DST)
