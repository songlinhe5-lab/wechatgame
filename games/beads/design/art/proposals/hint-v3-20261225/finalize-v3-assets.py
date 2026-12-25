#!/usr/bin/env python3
"""Finalize 5 v3 9-slice UI assets from Figma AI gpt-image-2.5-flare raw PNGs.

Rules applied (spec beads-hint-v3-art-assets §3.1/§3.2 + K-208 / K-231):
- Tight crop on alpha >= 8 with 8px pad
- Alpha cleanup: <= 6 -> 0, >= 250 -> 255 (both before and after LANCZOS)
- Aspect-preserving resize to exact @2x target size by 9-slice horizontal middle trim
  (for Lv4 molten crown plaque, trims symmetrically from the flat left/right spans
  between flame curls and center crown so neither crown nor flames distort)
- Optional pngquant fallback only if a file exceeds 65 KiB (keeps RGBA tRNS transparency)
"""

import os
import shutil
import subprocess
import numpy as np
from PIL import Image

RAW_DIR = "games/beads/design/art/proposals/hint-v3-20261225"
FINAL_DIR = "games/beads/design/art/final/assets"

SPECS = [
    {
        "raw": "ui_combo_plaque_lv1_wood_9s-flare.png",
        "out": "play/ui_combo_plaque_lv1_wood_9s@2x.png",
        "size": (320, 112),
        "mode": "center_trim",
        "pad": 8,
    },
    {
        "raw": "ui_combo_plaque_lv2_bronze_9s-flare.png",
        "out": "play/ui_combo_plaque_lv2_bronze_9s@2x.png",
        "size": (360, 120),
        "mode": "center_trim",
        "pad": 8,
    },
    {
        "raw": "ui_combo_plaque_lv3_gold_9s-flare.png",
        "out": "play/ui_combo_plaque_lv3_gold_9s@2x.png",
        "size": (420, 132),
        "mode": "center_trim",
        "pad": 8,
    },
    {
        "raw": "ui_combo_plaque_lv4_molten_9s-flare.png",
        "out": "play/ui_combo_plaque_lv4_molten_9s@2x.png",
        "size": (496, 168),
        "mode": "crown_trim",
        "pad": 8,
    },
    {
        "raw": "ui_cat_paw_bubble_9s-flare.png",
        "out": "menu/ui_cat_paw_bubble_9s@2x.png",
        "size": (380, 128),
        "mode": "center_trim",
        "pad": 8,
    },
]


def clean_alpha(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.uint8)
    a = arr[:, :, 3]
    a[a <= 6] = 0
    a[a >= 250] = 255
    arr[:, :, 3] = a
    # Clear RGB of fully transparent pixels for better PNG compression & zero edge bleed
    arr[a == 0, :3] = 0
    return Image.fromarray(arr, mode="RGBA")


def tight_crop(img: Image.Image, pad: int = 8, alpha_thr: int = 8):
    arr = np.array(img)
    a = arr[:, :, 3]
    ys, xs = np.where(a >= alpha_thr)
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(img.width, int(xs.max()) + 1 + pad)
    y1 = min(img.height, int(ys.max()) + 1 + pad)
    return img.crop((x0, y0, x1, y1)), (x0, y0, x1, y1)


def fit_horizontal_9slice(img: Image.Image, target_w: int, target_h: int, mode: str) -> Image.Image:
    scale = target_h / img.height
    scaled_w = round(img.width * scale)
    scaled = img.resize((scaled_w, target_h), Image.Resampling.LANCZOS)
    scaled = clean_alpha(scaled)

    if scaled_w == target_w:
        return scaled
    if scaled_w < target_w:
        # Insert clean uniform center columns symmetrically (or crown dual-span)
        add = target_w - scaled_w
        arr = np.array(scaled)
        if mode == "crown_trim":
            # Take two 1px samples inside the smooth left/right flat spans
            lx = int(scaled_w * 0.30)
            rx = int(scaled_w * 0.70)
            add_l = add // 2
            add_r = add - add_l
            left = arr[:, :lx, :]
            mid_l = np.repeat(arr[:, lx:lx + 1, :], add_l, axis=1)
            center = arr[:, lx:rx, :]
            mid_r = np.repeat(arr[:, rx:rx + 1, :], add_r, axis=1)
            right = arr[:, rx:, :]
            out = np.concatenate([left, mid_l, center, mid_r, right], axis=1)
        else:
            cx = scaled_w // 2
            mid = np.repeat(arr[:, cx:cx + 1, :], add, axis=1)
            out = np.concatenate([arr[:, :cx, :], mid, arr[:, cx:, :]], axis=1)
        return Image.fromarray(out, mode="RGBA")

    # scaled_w > target_w: remove uniform horizontal middle strip(s)
    cut = scaled_w - target_w
    arr = np.array(scaled)
    if mode == "crown_trim":
        # Remove symmetrically around 30% and 70% width (avoiding left/right flame caps and center crown)
        cut_l = cut // 2
        cut_r = cut - cut_l
        lx = int(scaled_w * 0.30)
        rx = int(scaled_w * 0.70)
        part1 = arr[:, :lx - cut_l // 2, :]
        part2 = arr[:, lx + (cut_l - cut_l // 2):rx - cut_r // 2, :]
        part3 = arr[:, rx + (cut_r - cut_r // 2):, :]
        out = np.concatenate([part1, part2, part3], axis=1)
    else:
        cx = scaled_w // 2
        cut_l = cut // 2
        cut_r = cut - cut_l
        out = np.concatenate([arr[:, :cx - cut_l, :], arr[:, cx + cut_r:, :]], axis=1)
    return Image.fromarray(out, mode="RGBA")


def main():
    total_bytes = 0
    pngquant = shutil.which("pngquant")
    for spec in SPECS:
        in_path = os.path.join(RAW_DIR, spec["raw"])
        out_path = os.path.join(FINAL_DIR, spec["out"])
        os.makedirs(os.path.dirname(out_path), exist_ok=True)

        raw = Image.open(in_path).convert("RGBA")
        raw = clean_alpha(raw)
        cropped, bbox = tight_crop(raw, pad=spec["pad"], alpha_thr=8)
        tw, th = spec["size"]
        final_img = fit_horizontal_9slice(cropped, tw, th, spec["mode"])
        final_img = clean_alpha(final_img)

        final_img.save(out_path, format="PNG", optimize=True)
        size_b = os.path.getsize(out_path)
        used_pq = False
        if size_b > 65 * 1024 and pngquant:
            tmp_pq = out_path + ".pq.png"
            res = subprocess.run(
                [pngquant, "--force", "--quality=80-98", "--speed", "1", "--output", tmp_pq, out_path],
                capture_output=True,
                text=True,
            )
            if res.returncode == 0 and os.path.exists(tmp_pq):
                pq_img = Image.open(tmp_pq).convert("RGBA")
                pq_img = clean_alpha(pq_img)
                pq_img.save(out_path, format="PNG", optimize=True)
                os.remove(tmp_pq)
                size_b = os.path.getsize(out_path)
                used_pq = True
            elif os.path.exists(tmp_pq):
                os.remove(tmp_pq)

        check = Image.open(out_path)
        a = np.array(check.convert("RGBA"))[:, :, 3]
        a0 = (a == 0).mean() * 100
        a255 = (a == 255).mean() * 100
        leak = ((a > 0) & (a <= 6)).sum()
        total_bytes += size_b
        print(
            f"{spec['out']}: crop={bbox} ({cropped.width}x{cropped.height}) -> "
            f"out={check.mode} {check.size} | {size_b} B ({size_b/1024:.1f} KiB) | "
            f"a==0:{a0:.1f}% a==255:{a255:.1f}% leak(1..6):{leak} "
            f"min={a.min()} max={a.max()} pq={used_pq}"
        )
    print(f"TOTAL: {total_bytes} B ({total_bytes/1024:.1f} KiB)")


if __name__ == "__main__":
    main()
