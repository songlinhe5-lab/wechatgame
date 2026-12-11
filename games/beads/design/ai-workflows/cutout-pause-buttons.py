#!/usr/bin/env python3
"""Deterministic cutout + anti-halo (K-208) + cap-preserving pill composition + pal-256 quantization for P01 Option A assets.

Archived copy of temp/p01-option-a-cutout/cutout_p01_assets.py (algorithm unchanged, paths updated to repo archive).
Usage: python3 games/beads/design/ai-workflows/cutout-pause-buttons.py
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

RAW_DIR = "games/beads/design/art/proposals/dialog-content-20261211/p01-raw"
FINAL_DIR = "games/beads/design/art/final/assets/detail"
COCOS_DIR = "games/beads/design/art/proposals/dialog-content-20261211/cocos-ready"
os.makedirs(FINAL_DIR, exist_ok=True)
os.makedirs(COCOS_DIR, exist_ok=True)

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


def dilate_bool(m: np.ndarray, radius: int = 1) -> np.ndarray:
    out = m.copy()
    for _ in range(radius):
        p = np.pad(out, 1, mode="edge")
        out = (
            p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] |
            p[1:-1, :-2] | p[1:-1, 2:] |
            p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )
    return out


def cutout_white(arr: np.ndarray) -> np.ndarray:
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

    # K-208 anti-halo decontamination
    a_norm = np.clip(alpha / 255.0, 0.0, 1.0)
    edge = rim & (alpha > 0) & (alpha < 252)
    for c, target_c in enumerate((95.0, 52.0, 16.0)):
        ch = rgb[:, :, c]
        unblended = np.where(a_norm > 0.08, (ch - (1.0 - a_norm) * 255.0) / np.maximum(a_norm, 0.08), target_c)
        unblended = np.clip(unblended, 0.0, 255.0)
        rgb[:, :, c] = np.where(edge, unblended, ch)

    rgb[alpha == 0] = 0.0
    out = np.zeros_like(arr)
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def cutout_chroma_green(arr: np.ndarray) -> np.ndarray:
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    greenness = g - np.maximum(r, b)
    bg = flood_exterior((greenness > 50.0) & (g > 110.0))
    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

    rim = dilate_bool(bg, 3) & (~bg)
    rim_soft = rim & (greenness > 8.0)
    t = np.clip(1.0 - (greenness - 8.0) / 55.0, 0.0, 1.0)
    alpha = np.where(rim_soft, t * 255.0, alpha)

    # Despill any residual green on icon contour
    spill = (greenness > 0.0) & (alpha > 0)
    rgb[:, :, 1] = np.where(spill, np.minimum(g, np.maximum(r, b) * 0.96), g)
    rgb[alpha == 0] = 0.0
    out = np.zeros_like(arr)
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def crop_rgba(im: Image.Image, pad: int = 2) -> Image.Image:
    arr = np.asarray(im)
    ys, xs = np.where(arr[:, :, 3] > 10)
    y0, y1 = max(0, int(ys.min()) - pad), min(arr.shape[0], int(ys.max()) + 1 + pad)
    x0, x1 = max(0, int(xs.min()) - pad), min(arr.shape[1], int(xs.max()) + 1 + pad)
    return im.crop((x0, y0, x1, y1))


def compose_pill(im: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Scale uniformly to target_h, preserve circular left/right caps, stretch only flat wood center."""
    w, h = im.size
    scaled_w = max(target_h, int(round(w * (target_h / h))))
    base = im.resize((scaled_w, target_h), LANCZOS)
    if scaled_w >= target_w:
        return base.resize((target_w, target_h), LANCZOS)
    cap = min(int(round(target_h * 0.56)), scaled_w // 2 - 4)
    left = base.crop((0, 0, cap, target_h))
    right = base.crop((scaled_w - cap, 0, scaled_w, target_h))
    mid = base.crop((cap, 0, scaled_w - cap, target_h))
    mid_w = target_w - cap * 2
    mid_stretched = mid.resize((mid_w, target_h), LANCZOS)
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    out.paste(left, (0, 0))
    out.paste(mid_stretched, (cap, 0))
    out.paste(right, (cap + mid_w, 0))
    return out


def fit_even(im: Image.Image, max_w: int, max_h: int) -> Image.Image:
    w, h = im.size
    scale = min(max_w / w, max_h / h)
    nw = max(2, int(round(w * scale / 2)) * 2)
    nh = max(2, int(round(h * scale / 2)) * 2)
    return im.resize((nw, nh), LANCZOS)


def quantize_cocos(im: Image.Image) -> Image.Image:
    # RGB quantize + original alpha preservation (clean pal-256 with crisp alpha)
    return im.quantize(colors=256, method=FASTOCTREE, dither=FLOYD)


JOBS = [
    ("ui_pause_resume_bg", "white", "pill", 912, 224),
    ("ui_pause_assist_bg", "white", "pill", 912, 224),
    ("ui_pause_assist_icon", "white", "fit", 136, 136),
    ("ui_pause_play_icon", "green", "fit", 80, 84),
]

previews = []
total_cocos = 0
for name, bg_mode, kind, tw, th in JOBS:
    raw = Image.open(os.path.join(RAW_DIR, f"{name}.png")).convert("RGBA")
    arr = np.asarray(raw)
    cut = cutout_white(arr) if bg_mode == "white" else cutout_chroma_green(arr)
    im = crop_rgba(Image.fromarray(cut, "RGBA"), pad=2)
    out = compose_pill(im, tw, th) if kind == "pill" else fit_even(im, tw, th)
    fp = os.path.join(FINAL_DIR, f"{name}@2x.png")
    out.save(fp, optimize=True)
    q = quantize_cocos(out)
    cp = os.path.join(COCOS_DIR, f"{name}.png")
    q.save(cp, optimize=True)
    fkb = os.path.getsize(fp) / 1024.0
    ckb = os.path.getsize(cp) / 1024.0
    total_cocos += os.path.getsize(cp)
    a0 = float((np.asarray(out)[:, :, 3] == 0).mean() * 100.0)
    print(f"{name:24s} -> {out.size[0]:3d}x{out.size[1]:3d} (@1x {out.size[0]//2}x{out.size[1]//2}) | alpha0={a0:4.1f}% | final={fkb:5.1f}KB | cocos={ckb:4.1f}KB")
    previews.append((name, out))

print(f"TOTAL Cocos pal-256: {total_cocos / 1024.0:.1f} KB")

# Contact sheet on warm oak (#BD7D40) and checkerboard
sheet = Image.new("RGBA", (1120, 760), (42, 30, 20, 255))
draw = ImageDraw.Draw(sheet)
for idx, (name, im) in enumerate(previews):
    y0 = 20 + idx * 182
    # Warm oak wood plaque color (#B97538) on left half, checkerboard on right half
    draw.rectangle([20, y0, 560, y0 + 168], fill=(185, 117, 56, 255))
    for cy in range(y0, y0 + 168, 16):
        for cx in range(570, 1100, 16):
            c = (210, 210, 210, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (160, 160, 160, 255)
            draw.rectangle([cx, cy, min(cx + 15, 1100), min(cy + 15, y0 + 168)], fill=c)
    thumb = im.copy()
    thumb.thumbnail((500, 148), LANCZOS)
    sheet.alpha_composite(thumb, (290 - thumb.width // 2, y0 + 84 - thumb.height // 2))
    sheet.alpha_composite(thumb, (835 - thumb.width // 2, y0 + 84 - thumb.height // 2))
    draw.text((28, y0 + 6), f"{name} ({im.size[0]}x{im.size[1]})", fill=(255, 250, 235, 255))

sheet.save("temp/p01-option-a-cutout/preview_contact_sheet.png")
print("Saved contact sheet.")
