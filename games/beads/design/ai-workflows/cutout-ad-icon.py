#!/usr/bin/env python3
"""Deterministic cutout + anti-halo (K-208) + @2x 128x128 + pal-256 quantization for unified ui_icon_ad.

Archived copy of temp/ad-icon-cutout/cutout_ad_icon.py (algorithm unchanged, paths updated to repo archive).
Usage: python3 games/beads/design/ai-workflows/cutout-ad-icon.py
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

RAW_PATH = "games/beads/design/art/proposals/dialog-content-20261211/p01-raw/ui_icon_ad.png"
FINAL_PATH = "games/beads/design/art/final/assets/detail/ui_icon_ad@2x.png"
COCOS_PATH = "games/beads/design/art/proposals/dialog-content-20261211/cocos-ready/ui_icon_ad.png"
PREVIEW_PATH = "games/beads/design/art/proposals/dialog-content-20261211/preview-ad-icon.png"

LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
FASTOCTREE = getattr(Image, "Quantize", Image).FASTOCTREE
FLOYD = getattr(Image, "Dither", Image).FLOYDSTEINBERG


def flood_exterior(mask_bg: np.ndarray) -> np.ndarray:
    h, w = mask_bg.shape
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if mask_bg[0, x] and not visited[0, x]:
            visited[0, x] = True; q.append((0, x))
        if mask_bg[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True; q.append((h - 1, x))
    for y in range(h):
        if mask_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True; q.append((y, 0))
        if mask_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True; q.append((y, w - 1))
    while q:
        cy, cx = q.popleft()
        if cy > 0 and mask_bg[cy - 1, cx] and not visited[cy - 1, cx]:
            visited[cy - 1, cx] = True; q.append((cy - 1, cx))
        if cy + 1 < h and mask_bg[cy + 1, cx] and not visited[cy + 1, cx]:
            visited[cy + 1, cx] = True; q.append((cy + 1, cx))
        if cx > 0 and mask_bg[cy, cx - 1] and not visited[cy, cx - 1]:
            visited[cy, cx - 1] = True; q.append((cy, cx - 1))
        if cx + 1 < w and mask_bg[cy, cx + 1] and not visited[cy, cx + 1]:
            visited[cy, cx + 1] = True; q.append((cy, cx + 1))
    return visited


def dilate_bool(m: np.ndarray, radius: int = 2) -> np.ndarray:
    out = m.copy()
    for _ in range(radius):
        p = np.pad(out, 1, mode="edge")
        out = (
            p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] |
            p[1:-1, :-2] | p[1:-1, 2:] |
            p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )
    return out


raw = Image.open(RAW_PATH).convert("RGBA")
arr = np.asarray(raw)
rgb = arr[:, :, :3].astype(np.float32)
r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
dist_w = np.sqrt((255.0 - r) ** 2 + (255.0 - g) ** 2 + (255.0 - b) ** 2)
sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

bg = flood_exterior((dist_w < 58.0) & (sat < 30.0))
alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

rim = dilate_bool(bg, 2) & (~bg)
rim_soft = rim & (dist_w < 135.0) & (sat < 55.0)
t = np.clip((dist_w - 40.0) / 88.0, 0.0, 1.0)
alpha = np.where(rim_soft, t * 255.0, alpha)

# K-208 anti-halo decontamination against dark walnut outer rim (#3D1D06 = 61, 29, 6)
a_norm = np.clip(alpha / 255.0, 0.0, 1.0)
edge = rim & (alpha > 0) & (alpha < 252)
for c, target_c in enumerate((61.0, 29.0, 6.0)):
    ch = rgb[:, :, c]
    unblended = np.where(a_norm > 0.08, (ch - (1.0 - a_norm) * 255.0) / np.maximum(a_norm, 0.08), target_c)
    rgb[:, :, c] = np.where(edge, np.clip(unblended, 0.0, 255.0), ch)

rgb[alpha == 0] = 0.0
cut = np.zeros_like(arr)
cut[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
cut[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)

im = Image.fromarray(cut, "RGBA")
ys, xs = np.where(cut[:, :, 3] > 10)
pad = 2
cropped = im.crop((max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad),
                   min(arr.shape[1], int(xs.max()) + 1 + pad), min(arr.shape[0], int(ys.max()) + 1 + pad)))

# Fit squarely into 128x128 (@1x 64x64)
out = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
cropped.thumbnail((124, 124), LANCZOS)
out.paste(cropped, ((128 - cropped.width) // 2, (128 - cropped.height) // 2))
os.makedirs(os.path.dirname(FINAL_PATH), exist_ok=True)
os.makedirs(os.path.dirname(COCOS_PATH), exist_ok=True)
out.save(FINAL_PATH, optimize=True)

q = out.quantize(colors=256, method=FASTOCTREE, dither=FLOYD)
q.save(COCOS_PATH, optimize=True)

a0 = float((np.asarray(out)[:, :, 3] == 0).mean() * 100.0)
print(f"ui_icon_ad -> {out.size[0]}x{out.size[1]} (@1x 64x64) | alpha0={a0:.1f}% | final={os.path.getsize(FINAL_PATH)/1024:.1f}KB | cocos={os.path.getsize(COCOS_PATH)/1024:.1f}KB")

# Multi-scale x 4-surface preview sheet (128px, 64px, 32px, 24px on walnut, amber, cream, green)
sheet = Image.new("RGBA", (880, 260), (35, 24, 16, 255))
draw = ImageDraw.Draw(sheet)
bgs = [
    ("Dark Walnut #6B3D1B", (107, 61, 27, 255)),
    ("Amber Wood #B8722E", (184, 114, 46, 255)),
    ("Cream Maple #F6E6C8", (246, 230, 200, 255)),
    ("Green Continue #1D9E24", (29, 158, 36, 255)),
]
for i, (label, col) in enumerate(bgs):
    x0 = 16 + i * 214
    draw.rectangle([x0, 16, x0 + 200, 244], fill=col)
    draw.text((x0 + 8, 22), label, fill=(255, 250, 235, 255) if i != 2 else (60, 30, 10, 255))
    # 96px hero
    h96 = out.resize((96, 96), LANCZOS)
    sheet.alpha_composite(h96, (x0 + 52, 50))
    # 48px, 32px, 24px bottom row
    for px_sz, ox in [(44, 24), (32, 84), (24, 134)]:
        s = out.resize((px_sz, px_sz), LANCZOS)
        sheet.alpha_composite(s, (x0 + ox, 198 - px_sz // 2))

sheet.save(PREVIEW_PATH)
print("Saved preview:", PREVIEW_PATH)
