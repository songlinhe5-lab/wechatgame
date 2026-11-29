#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P03 老鹰 v1 确定性修复（0 次 Token Plan 调用）。

输入：a04p03-v1-s44-rgba.png    输出：a04p03-v1fix-s44-rgba.png
1. 湖蓝 44.7% → ≤35%：双翼下半 42 格改奶白（白翼缘，轴对称）。
2. 双眼 2×2 + 喙尖 2 格：炭黑 1.0% → ≈2.4%。
"""
from PIL import Image, ImageDraw

SRC = 'a04p03-v1-s44-rgba.png'
DST = 'a04p03-v1fix-s44-rgba.png'
CREAM = (0xFD, 0xF6, 0xE9, 255)
INK = (0x33, 0x33, 0x3D, 255)

WHITE = {
    13: [1, 2, 29, 30],
    14: [2, 3, 4, 27, 28, 29],
    15: [3, 4, 5, 6, 7, 24, 25, 26, 27, 28],
    16: [4, 5, 6, 7, 8, 23, 24, 25, 26, 27],
    17: [5, 6, 7, 8, 23, 24, 25, 26],
    18: [9, 10, 21, 22],
}

src = Image.open(SRC).convert('RGBA')
C = 2048 / 32


def frame(c, r):
    return (int(round(c * C)), int(round(r * C)),
            int(round((c + 1) * C)) - 1, int(round((r + 1) * C)) - 1)


dr = ImageDraw.Draw(src)
for r, cols in WHITE.items():
    for c in cols:
        dr.rectangle(frame(c, r), fill=CREAM)

for (r, c) in [(3, 13), (3, 14), (4, 13), (4, 14),
               (3, 17), (3, 18), (4, 17), (4, 18),
               (6, 15), (6, 16)]:
    dr.rectangle(frame(c, r), fill=INK)

src.save(DST)
print(f'{DST}: 白翼缘 +42 格 · 双眼 2×2 · 喙尖 2')
