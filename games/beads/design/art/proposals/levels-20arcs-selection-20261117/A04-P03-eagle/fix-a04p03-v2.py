#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P03 老鹰 v1 修复 v2（0 次 Token Plan 调用）。

输入：a04p03-v1-s44-rgba.png    输出：a04p03-v1fix4-s44-rgba.png
1. 双翼下半 42 格改奶白（白翼缘，轴对称），湖蓝 → ≤35%。
2. 翼尖各 4 格改炭黑（白头海雕黑初级飞羽），炭黑 ≈2.4%；保留原 2 颗单格眼。
3. 吞面部 1 个炭黑孤格；修 4 个 2 格碎块（蓝 2×2→白、白尾 2 格补 1）。
"""
from PIL import Image, ImageDraw

SRC = 'a04p03-v1-s44-rgba.png'
DST = 'a04p03-v1fix4-s44-rgba.png'
CREAM = (0xFD, 0xF6, 0xE9, 255)
INK = (0x33, 0x33, 0x3D, 255)

WHITE = {
    12: [1, 2, 29, 30],
    13: [1, 2, 29, 30],
    14: [2, 3, 4, 27, 28, 29],
    15: [3, 4, 5, 6, 7, 24, 25, 26, 27, 28],
    16: [4, 5, 6, 7, 8, 23, 24, 25, 26, 27],
    17: [5, 6, 7, 8, 9, 22, 23, 24, 25, 26],
    18: [9, 10, 21, 22],
}
TIP = [(6, 1), (6, 2), (7, 1), (7, 2),
       (6, 29), (6, 30), (7, 29), (7, 30)]

src = Image.open(SRC).convert('RGBA')
C = 2048 / 32


def frame(c, r):
    return (int(round(c * C)), int(round(r * C)),
            int(round((c + 1) * C)) - 1, int(round((r + 1) * C)) - 1)


dr = ImageDraw.Draw(src)
for r, cols in WHITE.items():
    for c in cols:
        dr.rectangle(frame(c, r), fill=CREAM)
for (r, c) in TIP:
    dr.rectangle(frame(c, r), fill=INK)
dr.rectangle(frame(17, 5), fill=CREAM)  # 面部孤格

src.save(DST)
print(f'{DST}: 白翼缘 +44 · 黑翼尖 8 · 孤格 1 吞')
