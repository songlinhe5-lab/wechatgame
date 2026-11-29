#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P02 天鹅 v2 清面（0 次 Token Plan 调用）。

输入：a04p02-v2fix-s43-rgba.png  输出：a04p02-v2fix2-s43-rgba.png
1. 头脸去黑糊：row6 cols19-21 改奶白；喙基 2 格改回活力橙；黑喙尖 1 格。
2. 吞 3 个孤格：(4,22)、(14,20)、(14,22) → 奶白。
"""
from PIL import Image, ImageDraw

SRC = 'a04p02-v2fix-s43-rgba.png'
DST = 'a04p02-v2fix2-s43-rgba.png'
CREAM = (0xFD, 0xF6, 0xE9, 255)
ORANGE = (0xF5, 0x9B, 0x23, 255)
INK = (0x33, 0x33, 0x3D, 255)

src = Image.open(SRC).convert('RGBA')
C = 2048 / 28


def frame(c, r):
    return (int(round(c * C)), int(round(r * C)),
            int(round((c + 1) * C)) - 1, int(round((r + 1) * C)) - 1)


dr = ImageDraw.Draw(src)
for c in (19, 20, 21):
    dr.rectangle(frame(c, 6), fill=CREAM)
for (r, c) in [(5, 21), (5, 22)]:
    dr.rectangle(frame(c, r), fill=ORANGE)
dr.rectangle(frame(23, 6), fill=INK)
for (r, c) in [(4, 22), (14, 20), (14, 22)]:
    dr.rectangle(frame(c, r), fill=CREAM)

src.save(DST)
print(f'{DST}: 头脸清 3 格 · 喙基回橙 · 黑喙尖 1 · 孤格 3 吞')
