#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 singles JSON 渲染某大关 3×3 终版九宫格（第 9 格金框 = boss）。
用法: python3 render-arc-final.py A12 出行记 L00111 L00112 L00113 L00114 L00115 L00116 L00117 L00118 L00119"""
import json
import os
import sys

from PIL import Image, ImageDraw

LV = "/Users/stephenhe/Development/wechatgame/games/beads/design/levels"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "preview")
PAL = json.load(open(f"{LV}/palette.json"))["palette"]
CHARS = "123456789ABCDEFGH"
CELL = 34

arc, title, *uids = sys.argv[1:]
assert len(uids) == 9
PAD, GAP, HEAD, LABEL = 24, 10, 64, 26
side = 9 * CELL + 2 * GAP
W = PAD * 2 + 3 * side + 2 * GAP
H = HEAD + PAD * 2 + 3 * (side + LABEL) + 2 * GAP
img = Image.new("RGB", (W, H), "#ECEAF3")
dr = ImageDraw.Draw(img)
try:
    from PIL import ImageFont
    font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 26)
    flabel = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 15)
except Exception:
    font = flabel = None
dr.text((PAD, 20), f"{arc} · {title}", fill="#33333D", font=font)
for i, uid in enumerate(uids):
    d = json.load(open(f"{LV}/singles/{uid}.json"))
    pat, cols, rows = d["pattern"], d["cols"], d["rows"]
    ox = PAD + (i % 3) * (side + GAP)
    oy = HEAD + PAD + (i // 3) * (side + LABEL + GAP)
    boss = uid == uids[-1]
    dr.rectangle([ox - 4, oy - 4, ox + side + 3, oy + side + 3],
                 outline="#C9A227" if boss else "#C9C6D4", width=3 if boss else 1)
    step = cols / 9
    for r in range(9):
        for c in range(9):
            ch = pat[min(rows - 1, int(r * rows / 9))][min(cols - 1, int(c * cols / 9))]
            x0, y0 = ox + c * CELL, oy + r * CELL
            if ch == ".":
                dr.rectangle([x0, y0, x0 + CELL - 2, y0 + CELL - 2], fill="#DDDBE7")
            else:
                dr.rectangle([x0, y0, x0 + CELL - 2, y0 + CELL - 2], fill=PAL[CHARS.index(ch)])
                dr.rectangle([x0 + 5, y0 + 5, x0 + CELL - 7, y0 + CELL - 7],
                             outline="#FFFFFF88", width=1)
    n = sum(ch != "." for row in pat for ch in row)
    dr.text((ox, oy + side + 4), f"{d['name']} · {uid} · {d['cols']}² · N={n}", fill="#555", font=flabel)
img.save(f"{OUT}/arc-{arc}-final.png")
print(f"ok {OUT}/arc-{arc}-final.png")
