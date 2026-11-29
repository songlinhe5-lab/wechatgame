#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A04-P04 孔雀 v2 缩框：把主体缩到 76%×72% 居中（32 盘 N 才能落「简」D<6）。

v2fix1 盘面 N=595 ⇒ D=4+595/250=6.38「中」；计划 P4 为「简」。
按包围盒等比缩小后 N≈370 ⇒ D≈5.5。
缩放用预乘 alpha，避免透明区 RGB（近黑）在边缘拉脏。
输出：a04p04-v2fix2-s46-rgba.png
用法：python3 rescale-a04p04-v2.py
"""
import os

import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "A04-P04-peacock")
SRC = os.path.join(D, "a04p04-v2fix1-s46-rgba.png")
DST = os.path.join(D, "a04p04-v2fix2-s46-rgba.png")

TARGET_W, TARGET_H = 0.76, 0.72

im = np.asarray(Image.open(SRC).convert("RGBA")).astype(np.float64)
h, w = im.shape[:2]
a = im[..., 3] / 255.0
ys, xs = np.where(im[..., 3] > 0)
bw, bh = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
f = min(w * TARGET_W / bw, h * TARGET_H / bh)
print(f"bbox {bw}x{bh} → 缩放 {f:.3f}")

rgb = im[..., :3] * a[..., None]  # 预乘
scaled_rgb = np.asarray(Image.fromarray(rgb.astype(np.uint8)).resize(
    (int(round(w * f)), int(round(h * f))), Image.LANCZOS)).astype(np.float64)
scaled_a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize(
    (int(round(w * f)), int(round(h * f))), Image.LANCZOS)).astype(np.float64) / 255.0

sh, sw = scaled_a.shape
out_rgb = np.zeros((h, w, 3))
out_a = np.zeros((h, w))
oy, ox = (h - sh) // 2, (w - sw) // 2
np.divide(scaled_rgb, scaled_a[..., None], out=np.zeros_like(scaled_rgb), where=scaled_a[..., None] > 0)
out_rgb[oy:oy + sh, ox:ox + sw] = np.clip(scaled_rgb, 0, 255)
out_a[oy:oy + sh, ox:ox + sw] = scaled_a
Image.fromarray(np.dstack([out_rgb.astype(np.uint8), (out_a * 255).astype(np.uint8)]), "RGBA").save(DST)
print("saved", DST)
