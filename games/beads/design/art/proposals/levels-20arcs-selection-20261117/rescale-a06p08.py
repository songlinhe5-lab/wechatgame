#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A06-P08 曲奇 v3 缩框：N=1179 ⇒ 目标 ≈650（40 盘「难」档，且 pricing.steps 须 ≤160）。

按包围盒等比缩小到 f≈0.742（预乘 alpha + LANCZOS，避免透明区 RGB 拉脏边缘）。
输出：a06p08-v3s-s100-rgba.png（供 studio-a06.py 以 suf=v3s 复算）
"""
import os

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A06-P08-cookie")
SRC = os.path.join(D, "a06p08-v3-s100-rgba.png")
DST = os.path.join(D, "a06p08-v3s-s100-rgba.png")

F = 0.742

im = np.asarray(Image.open(SRC).convert("RGBA")).astype(np.float64)
h, w = im.shape[:2]
a = im[..., 3] / 255.0
rgb = im[..., :3] * a[..., None]  # 预乘
sw, sh = int(round(w * F)), int(round(h * F))
scaled_rgb = np.asarray(Image.fromarray(rgb.astype(np.uint8)).resize((sw, sh), Image.LANCZOS)).astype(np.float64)
scaled_a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((sw, sh), Image.LANCZOS)).astype(np.float64) / 255.0

out_rgb = np.zeros((h, w, 3))
out_a = np.zeros((h, w))
oy, ox = (h - sh) // 2, (w - sw) // 2
np.divide(scaled_rgb, scaled_a[..., None], out=np.zeros_like(scaled_rgb), where=scaled_a[..., None] > 0)
out_rgb[oy:oy + sh, ox:ox + sw] = np.clip(scaled_rgb, 0, 255)
out_a[oy:oy + sh, ox:ox + sw] = scaled_a
Image.fromarray(np.dstack([out_rgb.astype(np.uint8), (out_a * 255).astype(np.uint8)]), "RGBA").save(DST)
print("saved", DST)
