#!/usr/bin/env python3
"""Deterministic cutout + anti-halo (K-208) + @2x scale + pal-256 quantization for 7 dialog content assets.

Archived copy of temp/dialog-content-cutout/cutout_dialog_assets.py (algorithm unchanged, paths updated to repo archive).
Usage: python3 games/beads/design/ai-workflows/cutout-dialog-content.py
"""
import os
import math
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFont

RAW_DIR = "games/beads/design/art/proposals/dialog-content-20261211/raw"
FINAL_DIR = "games/beads/design/art/final/assets/detail"
COCOS_DIR = "games/beads/design/art/proposals/dialog-content-20261211/cocos-ready"
os.makedirs(FINAL_DIR, exist_ok=True)
os.makedirs(COCOS_DIR, exist_ok=True)

ASSETS = [
    # (name, mode, target_max_w, target_max_h, remove_interior_white)
    ("ui_memorial_seal", "white", 144, 160, False),
    ("ui_daily_pouch", "white", 112, 120, False),
    ("ui_finish_laurel", "white", 440, 300, True),
    ("ui_stamina_heart_empty", "white", 192, 192, False),
    ("ui_sprint_new_best", "white", 440, 180, False),
    ("ui_rank_empty_cat", "chroma_green", 520, 460, False),
    ("ui_clear_bead_coin", "white", 112, 112, False),
]


def flood_exterior(mask_bg: np.ndarray) -> np.ndarray:
    """Return boolean mask of bg pixels connected to image borders (4-connected)."""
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


def cutout_white(arr: np.ndarray, remove_interior_white: bool) -> np.ndarray:
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    # Pure/near white detection
    dist_w = np.sqrt((255.0 - r) ** 2 + (255.0 - g) ** 2 + (255.0 - b) ** 2)
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    if remove_interior_white:
        # For golden laurel wreath: interior open center & leaf gaps are pure neutral white
        bg_candidate = (dist_w < 52.0) & (sat < 26.0)
        bg = bg_candidate
    else:
        bg_candidate = (dist_w < 58.0) & (sat < 30.0)
        bg = flood_exterior(bg_candidate)

    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

    # Anti-alias & defringe 2px rim adjacent to background
    rim = dilate_bool(bg, 2) & (~bg)
    # Soft transition for light rim pixels blended with white
    rim_soft = rim & (dist_w < 130.0) & (sat < 55.0)
    t = np.clip((dist_w - 40.0) / 85.0, 0.0, 1.0)
    alpha = np.where(rim_soft, t * 255.0, alpha)

    # Decontaminate white halo on semi-transparent / outer rim pixels:
    # Un-blend white background assuming outline color ~ dark warm brown (74, 37, 8)
    edge_defringe = rim & (alpha > 0) & (alpha < 250)
    a_frac = np.clip(alpha / 255.0, 0.08, 1.0)
    for c, outline_val in enumerate((74.0, 37.0, 8.0)):
        unblended = (rgb[:, :, c] - 255.0 * (1.0 - a_frac)) / a_frac
        # Blend gently toward clean dark-brown contour to completely kill white fringe
        cleaned = np.clip(unblended * 0.55 + outline_val * 0.45, 0.0, 255.0)
        rgb[:, :, c] = np.where(edge_defringe, cleaned, rgb[:, :, c])

    # Also catch any bright neutral 1px residual fringe right on the outer silhouette
    outer_1px = dilate_bool(bg, 1) & (~bg)
    bright_fringe = outer_1px & (dist_w < 110.0)
    for c, outline_val in enumerate((74.0, 37.0, 8.0)):
        rgb[:, :, c] = np.where(bright_fringe, rgb[:, :, c] * 0.4 + outline_val * 0.6, rgb[:, :, c])

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def cutout_chroma_green(arr: np.ndarray) -> np.ndarray:
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    max_rb = np.maximum(r, b)
    green_excess = g - max_rb

    bg_candidate = green_excess > 28.0
    bg = flood_exterior(bg_candidate)

    # Also catch enclosed chroma-green gaps (e.g., between trophy handle and body!)
    enclosed_green = (green_excess > 60.0) & (g > 140.0)
    bg = bg | enclosed_green

    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)

    # Soft transition on 2px rim around green bg
    rim = dilate_bool(bg, 2) & (~bg)
    rim_green = rim & (green_excess > 4.0)
    t = np.clip(1.0 - (green_excess - 4.0) / 36.0, 0.0, 1.0)
    alpha = np.where(rim_green, t * 255.0, alpha)

    # Despill green channel everywhere on rim (zero green halo on dark wood!)
    despill = rim & (g > max_rb)
    rgb[:, :, 1] = np.where(despill, max_rb * 0.85, rgb[:, :, 1])
    # Pull semi-transparent outer contour pixels toward warm dark outline
    semi = rim & (alpha > 0) & (alpha < 245)
    for c, outline_val in enumerate((68.0, 38.0, 18.0)):
        rgb[:, :, c] = np.where(semi, rgb[:, :, c] * 0.45 + outline_val * 0.55, rgb[:, :, c])

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def process_one(name: str, mode: str, max_w: int, max_h: int, remove_int_white: bool):
    raw_path = os.path.join(RAW_DIR, f"{name}.png")
    im = Image.open(raw_path).convert("RGBA")
    arr = np.array(im)

    if mode == "white":
        cut = cutout_white(arr, remove_int_white)
    elif mode == "chroma_green":
        cut = cutout_chroma_green(arr)
    else:
        raise ValueError(mode)

    # Tight bbox on opaque core (alpha >= 128, per K-231)
    ys, xs = np.where(cut[:, :, 3] >= 128)
    pad = 8
    y0 = max(0, int(ys.min()) - pad)
    y1 = min(cut.shape[0], int(ys.max()) + pad + 1)
    x0 = max(0, int(xs.min()) - pad)
    x1 = min(cut.shape[1], int(xs.max()) + pad + 1)
    cropped = Image.fromarray(cut[y0:y1, x0:x1], "RGBA")

    # Downscale with LANCZOS preserving aspect ratio
    cw, ch = cropped.size
    scale = min(max_w / cw, max_h / ch)
    nw = max(2, int(round(cw * scale)))
    nh = max(2, int(round(ch * scale)))
    # Ensure even dimensions for @2x crispness
    nw += nw % 2
    nh += nh % 2
    resized = cropped.resize((nw, nh), getattr(Image, "Resampling", Image).LANCZOS)

    # K-208: zero out low-alpha LANCZOS ringing halo (alpha < 18 -> 0)
    r_arr = np.array(resized)
    low_a = r_arr[:, :, 3] < 18
    r_arr[low_a] = 0
    # Re-clamp any slight green spill on cat after LANCZOS
    if mode == "chroma_green":
        m = (r_arr[:, :, 3] > 0) & (r_arr[:, :, 3] < 220)
        r_arr[m, 1] = np.minimum(r_arr[m, 1], np.maximum(r_arr[m, 0], r_arr[m, 2]))
    clean_im = Image.fromarray(r_arr, "RGBA")

    final_path = os.path.join(FINAL_DIR, f"{name}@2x.png")
    clean_im.save(final_path, optimize=True)

    # Quantized PNG-8 for Cocos lean package
    q_im = clean_im.quantize(colors=256, method=getattr(Image, "Quantize", Image).FASTOCTREE, dither=getattr(Image, "Dither", Image).NONE)
    cocos_path = os.path.join(COCOS_DIR, f"{name}.png")
    q_im.save(cocos_path, optimize=True)

    alpha0_pct = float((r_arr[:, :, 3] == 0).mean() * 100.0)
    f_kb = os.path.getsize(final_path) / 1024.0
    c_kb = os.path.getsize(cocos_path) / 1024.0
    print(f"{name:24s} | {nw:3d}x{nh:<3d} (@1x {nw//2}x{nh//2}) | alpha0={alpha0_pct:5.1f}% | final={f_kb:5.1f}KB | cocos(pal256)={c_kb:5.1f}KB")
    return name, clean_im, q_im.convert("RGBA"), c_kb


def make_contact_sheet(results):
    # Show each cutout on dark walnut (#6B3D1B) on top row and light check on bottom row
    cell_w, cell_h = 260, 240
    n = len(results)
    sheet = Image.new("RGBA", (cell_w * n, cell_h * 2 + 40), (30, 32, 44, 255))
    draw = ImageDraw.Draw(sheet)

    for i, (name, clean_im, q_im, c_kb) in enumerate(results):
        x0 = i * cell_w
        # Top cell: dark walnut #6B3D1B with gold border #F5C759
        draw.rectangle([x0 + 8, 8, x0 + cell_w - 8, cell_h - 8], fill=(107, 61, 27, 255), outline=(245, 199, 89, 255), width=2)
        # Bottom cell: checkerboard
        bx0, by0, bx1, by1 = x0 + 8, cell_h + 8, x0 + cell_w - 8, cell_h * 2 - 8
        for cy in range(by0, by1, 16):
            for cx in range(bx0, bx1, 16):
                col = (225, 225, 230, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (195, 195, 205, 255)
                draw.rectangle([cx, cy, min(cx + 16, bx1), min(cy + 16, by1)], fill=col)

        # Fit quantized image into cell
        iw, ih = q_im.size
        s = min((cell_w - 36) / iw, (cell_h - 46) / ih, 1.0)
        disp = q_im.resize((int(iw * s), int(ih * s)), getattr(Image, "Resampling", Image).LANCZOS)
        dx = x0 + (cell_w - disp.width) // 2
        dy1 = (cell_h - disp.height) // 2
        dy2 = cell_h + (cell_h - disp.height) // 2
        sheet.alpha_composite(disp, (dx, dy1))
        sheet.alpha_composite(disp, (dx, dy2))
        draw.text((x0 + 12, cell_h * 2 + 8), f"{name}\n{iw}x{ih} {c_kb:.1f}KB", fill=(253, 246, 226, 255))

    sheet_path = "temp/dialog-content-cutout/preview_contact_sheet.png"
    sheet.save(sheet_path)
    print(f"\nSaved contact sheet: {sheet_path}")


if __name__ == "__main__":
    results = []
    total_kb = 0.0
    for spec in ASSETS:
        r = process_one(*spec)
        results.append(r)
        total_kb += r[3]
    print(f"\nTOTAL cocos(pal256) size: {total_kb:.1f} KB (budget <= 150 KB)")
    make_contact_sheet(results)
