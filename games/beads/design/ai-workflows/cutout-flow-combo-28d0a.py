#!/usr/bin/env python3
"""Deterministic cutout + anti-halo (K-208) + @2x scale + pal-256 quantization for 2.8d-0A warm-wood UI assets.

Usage: python3 games/beads/design/ai-workflows/cutout-flow-combo-28d0a.py
"""
import os
import subprocess
from collections import deque
import numpy as np
from PIL import Image

RAW_DIR = "games/beads/design/art/proposals/2026-12-15-flow-combo-ui-28d0a"
FINAL_DIR = "games/beads/design/art/final/assets/play"
COCOS_READY_DIR = "games/beads/design/art/proposals/2026-12-15-flow-combo-ui-28d0a/cocos-ready"
os.makedirs(FINAL_DIR, exist_ok=True)
os.makedirs(COCOS_READY_DIR, exist_ok=True)

# (name, mode, target_w, target_h)
# mode = "white" -> exterior floodfill + K-208 dark-walnut defringe + tight crop + fit
# mode = "full"  -> full-bleed resize (no cutout)
ASSETS = [
    ("ui_combo_plaque_wood_9s", "white", 320, 128),
    ("ui_combo_plaque_gold_9s", "white", 360, 144),
    ("ui_badge_new_best", "white", 288, 112),
    ("ui_curtain_linen", "full", 375, 667),
]


def flood_exterior(mask_bg: np.ndarray) -> np.ndarray:
    h, w = mask_bg.shape
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if mask_bg[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if mask_bg[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if mask_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if mask_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))
    while q:
        cy, cx = q.popleft()
        if cy > 0 and mask_bg[cy - 1, cx] and not visited[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and mask_bg[cy + 1, cx] and not visited[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and mask_bg[cy, cx - 1] and not visited[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and mask_bg[cy, cx + 1] and not visited[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))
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

    bg_candidate = (dist_w < 58.0) & (sat < 30.0)
    bg = flood_exterior(bg_candidate)
    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

    rim = dilate_bool(bg, 2) & (~bg)
    rim_soft = rim & (dist_w < 130.0) & (sat < 55.0)
    t = np.clip((dist_w - 40.0) / 85.0, 0.0, 1.0)
    alpha = np.where(rim_soft, t * 255.0, alpha)

    # K-208 anti-halo defringe toward dark walnut outline (#47260D -> 71, 38, 13)
    edge_defringe = rim & (alpha > 0) & (alpha < 250)
    a_frac = np.clip(alpha / 255.0, 0.08, 1.0)
    for c, outline_val in enumerate((71.0, 38.0, 13.0)):
        unblended = (rgb[:, :, c] - 255.0 * (1.0 - a_frac)) / a_frac
        cleaned = np.clip(unblended * 0.55 + outline_val * 0.45, 0.0, 255.0)
        rgb[:, :, c] = np.where(edge_defringe, cleaned, rgb[:, :, c])

    outer_1px = dilate_bool(bg, 1) & (~bg)
    bright_fringe = outer_1px & (dist_w < 110.0)
    for c, outline_val in enumerate((71.0, 38.0, 13.0)):
        rgb[:, :, c] = np.where(bright_fringe, rgb[:, :, c] * 0.4 + outline_val * 0.6, rgb[:, :, c])

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def tight_crop_rgba(rgba: np.ndarray, pad: int = 2) -> np.ndarray:
    ys, xs = np.where(rgba[:, :, 3] > 10)
    y0 = max(0, int(ys.min()) - pad)
    y1 = min(rgba.shape[0], int(ys.max()) + 1 + pad)
    x0 = max(0, int(xs.min()) - pad)
    x1 = min(rgba.shape[1], int(xs.max()) + 1 + pad)
    return rgba[y0:y1, x0:x1]


def fit_resize(img: Image.Image, max_w: int, max_h: int) -> Image.Image:
    w, h = img.size
    scale = min(max_w / w, max_h / h)
    nw = max(2, int(round(w * scale)))
    nh = max(2, int(round(h * scale)))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def quantize_png(src_path: str, dst_path: str) -> None:
    res = subprocess.run(
        ["pngquant", "--force", "--quality=75-95", "--speed=1", "--output", dst_path, src_path],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        # Fallback to PIL adaptive palette if pngquant rejects
        Image.open(src_path).save(dst_path, optimize=True)


def main() -> None:
    for name, mode, tw, th in ASSETS:
        raw_path = os.path.join(RAW_DIR, f"{name}_raw.png")
        im = Image.open(raw_path).convert("RGBA")
        arr = np.array(im)

        if mode == "white":
            rgba = cutout_white(arr)
            cropped = tight_crop_rgba(rgba, pad=2)
            final_im = fit_resize(Image.fromarray(cropped, "RGBA"), tw, th)
            a_arr = np.array(final_im)[:, :, 3]
            zero_pct = float((a_arr == 0).mean() * 100.0)
        else:
            final_im = im.resize((tw, th), Image.Resampling.LANCZOS).convert("RGB")
            zero_pct = 0.0

        final_path = os.path.join(FINAL_DIR, f"{name}.png")
        final_im.save(final_path, optimize=True)
        if mode == "full":
            cocos_path = os.path.join(COCOS_READY_DIR, f"{name}.jpg")
            final_im.convert("RGB").save(cocos_path, format="JPEG", quality=84, optimize=True)
        else:
            cocos_path = os.path.join(COCOS_READY_DIR, f"{name}.png")
            quantize_png(final_path, cocos_path)

        kb_final = os.path.getsize(final_path) / 1024.0
        kb_cocos = os.path.getsize(cocos_path) / 1024.0
        print(f"OK {name:26s} size={final_im.size[0]}x{final_im.size[1]:3d}  alpha0={zero_pct:5.1f}%  final={kb_final:5.1f}KB  cocos={kb_cocos:5.1f}KB")


if __name__ == "__main__":
    main()
