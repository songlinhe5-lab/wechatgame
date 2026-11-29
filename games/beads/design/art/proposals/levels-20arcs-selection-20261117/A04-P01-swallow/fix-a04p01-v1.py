#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P01 燕子 v1 确定性修复（0 次 Token Plan 调用）。

输入：a04p01-v1-s42-rgba.png    输出：a04p01-v1fix-s42-rgba.png
1. 翼后缘白带加宽：把外侧 30 个蓝格改奶白，湖蓝 45.4% → ≤35%（G12）。
2. 吞 5 个炭黑孤格（翼尖/尾角/尾尖）按邻色重涂。
3. 头部重建：清头顶杂色 → 双眼 2×2、喙 2×2 炭黑（共 12 格 ≈ 4.3%，落 2–8%）。
"""
import numpy as np
from PIL import Image, ImageDraw

SRC = 'a04p01-v1-s42-rgba.png'
DST = 'a04p01-v1fix-s42-rgba.png'
BLUE = (0x3D, 0x7B, 0xF5, 255)
CREAM = (0xFD, 0xF6, 0xE9, 255)
ORANGE = (0xF5, 0x9B, 0x23, 255)
INK = (0x33, 0x33, 0x3D, 255)

src = Image.open(SRC).convert('RGBA')
C = 2048 / 32


def frame(c, r):
    return (int(round(c * C)), int(round(r * C)),
            int(round((c + 1) * C)) - 1, int(round((r + 1) * C)) - 1)


dr = ImageDraw.Draw(src)

# 1) 外侧蓝格 → 奶白（每行列出 col）
white_cells = {
    9: [9, 10, 21, 22],
    10: [8, 9, 22, 23],
    11: [8, 9, 22, 23],
    12: [7, 8, 23, 24],
    13: [6, 7, 24, 25],
    14: [5, 6, 25, 26],
    15: [5, 6, 25, 26],
    16: [4, 25],
}
for r, cols in white_cells.items():
    for c in cols:
        dr.rectangle(frame(c, r), fill=CREAM)

# 2) 吞孤格
for (r, c) in [(17, 5), (17, 24)]:
    dr.rectangle(frame(c, r), fill=CREAM)
for (r, c) in [(20, 13), (20, 18), (29, 19)]:
    dr.rectangle(frame(c, r), fill=BLUE)

# 3) 头部清杂 + 双眼/喙
for r in range(2, 6):
    for c in range(13, 19):
        dr.rectangle(frame(c, r), fill=ORANGE)
for (r, c) in [(3, 13), (3, 14), (4, 13), (4, 14),
               (3, 17), (3, 18), (4, 17), (4, 18)]:
    dr.rectangle(frame(c, r), fill=INK)
for (r, c) in [(5, 15), (5, 16), (6, 15), (6, 16)]:
    dr.rectangle(frame(c, r), fill=INK)

src.save(DST)
print(f'{DST}: 白带 +30 格 · 孤格 5 吞 · 双眼 2×2 + 喙 2×2')
