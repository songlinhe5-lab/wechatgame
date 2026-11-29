#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P02 天鹅 v2 确定性修复（0 次 Token Plan 调用）。

输入：a04p02-v2-s43-rgba.png    输出：a04p02-v2fix-s43-rgba.png
1. 奶白 42.7% → ≤35%：腹侧 rows20-21 改活力橙（胸带向下延伸）。
2. 吞翼缘 1 个炭黑孤格。
3. 头眼 2×2（rows4-5, cols18-19）+ 喙基黑瘤 2 格（row5, cols21-22），炭黑 ≈2.6%。
"""
from PIL import Image, ImageDraw

SRC = 'a04p02-v2-s43-rgba.png'
DST = 'a04p02-v2fix-s43-rgba.png'
BLUE = (0x3D, 0x7B, 0xF5, 255)
ORANGE = (0xF5, 0x9B, 0x23, 255)
INK = (0x33, 0x33, 0x3D, 255)

src = Image.open(SRC).convert('RGBA')
C = 2048 / 28


def frame(c, r):
    return (int(round(c * C)), int(round(r * C)),
            int(round((c + 1) * C)) - 1, int(round((r + 1) * C)) - 1)


dr = ImageDraw.Draw(src)

for c in range(6, 19):
    dr.rectangle(frame(c, 20), fill=ORANGE)
for c in range(7, 20):
    dr.rectangle(frame(c, 21), fill=ORANGE)

dr.rectangle(frame(20, 14), fill=BLUE)

for (r, c) in [(4, 18), (4, 19), (5, 18), (5, 19),
               (5, 21), (5, 22)]:
    dr.rectangle(frame(c, r), fill=INK)

src.save(DST)
print(f'{DST}: 腹侧 +26 橙 · 孤格 1 吞 · 眼 2×2 + 喙基 2')
