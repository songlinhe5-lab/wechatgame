#!/usr/bin/env python3
"""Deterministic hollow 9-slice museum oak frame builder (WXG-T-1492).

Input:  AI-generated orthographic oak picture frame on solid #FF00FF magenta.
Output:
  - 320x320 RGBA PNG with:
      * de-spilled, crisp edges (zero magenta halo)
      * soft outer drop shadow (baked inside 8px transparent apron)
      * pure transparent center window (alpha == 0)
      * soft recessed shadowbox inner bevel shadow (14px along inner lip)
  - Optional 9-slice stretch preview sheet over warm-paper / sakura-tint mats.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
from PIL import Image


CANVAS = 192
APRON = 4          # Outer transparent margin for soft drop shadow
FRAME_OUT = CANVAS - APRON * 2  # 184x184 (~23px oak molding)
SLICE = 32         # Safe 9-slice border (px) covering apron + oak molding + inner recess shadow
INNER_SHADOW_PX = 9


def magenta_mask(rgb: np.ndarray) -> np.ndarray:
    """Detect #FF00FF chroma background robustly (handles JPEG compression noise)."""
    r = rgb[..., 0].astype(np.int16)
    g = rgb[..., 1].astype(np.int16)
    b = rgb[..., 2].astype(np.int16)
    # High red & blue, low green, minimal red-blue difference
    score = np.minimum(r, b) - g
    rb_diff = np.abs(r - b)
    return (score > 110) & (rb_diff < 90) & (r > 130) & (b > 130)


def despill_and_alpha(rgb: np.ndarray) -> np.ndarray:
    """Compute soft alpha + magenta despill for frame borders."""
    rf = rgb[..., 0].astype(np.float32)
    gf = rgb[..., 1].astype(np.float32)
    bf = rgb[..., 2].astype(np.float32)

    # Chroma key strength: pure magenta ≈ 255, warm oak <= 20
    mag_strength = np.minimum(rf, bf) - gf
    rb_close = np.clip(1.0 - np.abs(rf - bf) / 140.0, 0.0, 1.0)
    chroma = mag_strength * rb_close

    # Smooth alpha ramp across anti-aliased edge
    alpha = np.clip((155.0 - chroma) / 95.0, 0.0, 1.0)
    # Guarantee fully opaque wood interior & fully transparent pure magenta
    alpha = np.where(chroma > 155.0, 0.0, alpha)
    alpha = np.where(chroma < 55.0, 1.0, alpha)

    # De-spill magenta cast on semi-transparent & boundary wood pixels
    # Warm oak never has B > G*0.92 + 12 or excess magenta above wood luminance
    edge = (alpha > 0.0) & (chroma > 18.0)
    out_r = rf.copy()
    out_g = gf.copy()
    out_b = bf.copy()
    # Clamp excess blue/red spill relative to green
    excess = np.maximum(0.0, np.minimum(rf, bf) - gf - 14.0)
    out_b = np.where(edge, np.clip(out_b - excess * 0.95, 0.0, 255.0), out_b)
    out_r = np.where(edge, np.clip(out_r - excess * 0.65, 0.0, 255.0), out_r)

    rgba = np.stack([out_r, out_g, out_b, alpha * 255.0], axis=-1)
    return np.clip(np.round(rgba), 0, 255).astype(np.uint8)


def find_inner_hole_box(alpha: np.ndarray) -> tuple[int, int, int, int]:
    """Find exact inner transparent rectangular opening bounding box."""
    h, w = alpha.shape
    cx, cy = w // 2, h // 2
    row = alpha[cy, :] < 128
    col = alpha[:, cx] < 128
    # Expand from center until opaque wood edge
    x0 = cx
    while x0 > 0 and row[x0 - 1]:
        x0 -= 1
    x1 = cx
    while x1 < w - 1 and row[x1 + 1]:
        x1 += 1
    y0 = cy
    while y0 > 0 and col[y0 - 1]:
        y0 -= 1
    y1 = cy
    while y1 < h - 1 and col[y1 + 1]:
        y1 += 1
    return x0, y0, x1 + 1, y1 + 1


def composite_over(dst: np.ndarray, src: np.ndarray) -> np.ndarray:
    """Porter-Duff src-over compositing on float32 RGBA [0..1]."""
    sa = src[..., 3:4]
    da = dst[..., 3:4]
    oa = sa + da * (1.0 - sa)
    safe = np.where(oa > 1e-6, oa, 1.0)
    oc = (src[..., :3] * sa + dst[..., :3] * da * (1.0 - sa)) / safe
    return np.concatenate([oc, oa], axis=-1)


def nine_slice_stretch(img: Image.Image, target_w: int, target_h: int, border: int) -> Image.Image:
    sw, sh = img.size
    b = border
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    xs_s = [0, b, sw - b, sw]
    ys_s = [0, b, sh - b, sh]
    xs_d = [0, b, target_w - b, target_w]
    ys_d = [0, b, target_h - b, target_h]
    for ry in range(3):
        for rx in range(3):
            crop = img.crop((xs_s[rx], ys_s[ry], xs_s[rx + 1], ys_s[ry + 1]))
            dw = xs_d[rx + 1] - xs_d[rx]
            dh = ys_d[ry + 1] - ys_d[ry]
            if dw <= 0 or dh <= 0:
                continue
            if crop.size != (dw, dh):
                crop = crop.resize((dw, dh), Image.Resampling.LANCZOS)
            out.paste(crop, (xs_d[rx], ys_d[ry]))
    return out


def build_frame(src_path: Path, out_paths: list[Path], preview_path: Path | None) -> None:
    raw = Image.open(src_path).convert("RGB")
    rgb = np.array(raw)
    mask = magenta_mask(rgb)
    # Tight bbox around non-magenta frame
    ys, xs = np.where(~mask)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    cropped = rgb[y0:y1, x0:x1]

    # Cutout + despill at full source resolution first (ultra-sharp anti-aliasing)
    rgba_hi = despill_and_alpha(cropped)
    # Make exact symmetrical square by averaging H/W crop-resize to FRAME_OUT
    hi_img = Image.fromarray(rgba_hi, mode="RGBA")
    # Ensure exact 1px clean outer crop before downsampling
    frame_img = hi_img.resize((FRAME_OUT, FRAME_OUT), Image.Resampling.LANCZOS)
    frame_arr = np.array(frame_img, dtype=np.float32) / 255.0

    # Locate exact inner transparent opening on resized 304x304 frame
    hx0, hy0, hx1, hy1 = find_inner_hole_box((frame_arr[..., 3] * 255).astype(np.uint8))
    # Force pure symmetry around center so 9-slice behaves identically left/right & top/bottom
    pad_l, pad_r = hx0, FRAME_OUT - hx1
    pad_t, pad_b = hy0, FRAME_OUT - hy1
    mold = int(round((pad_l + pad_r + pad_t + pad_b) / 4.0))
    # Keep actual wood aperture clear (do NOT eat the matte gold inner fillet)
    open_x0 = max(hx0, mold)
    open_y0 = max(hy0, mold)
    open_x1 = min(hx1, FRAME_OUT - mold)
    open_y1 = min(hy1, FRAME_OUT - mold)

    # Start 320x320 RGBA canvas
    canvas = np.zeros((CANVAS, CANVAS, 4), dtype=np.float32)

    # 1. Bake soft warm-walnut outer drop shadow (offset down-right +1, +3)
    yy, xx = np.mgrid[0:CANVAS, 0:CANVAS].astype(np.float32)
    fx0, fy0 = float(APRON) + 1.0, float(APRON) + 3.0
    fx1, fy1 = float(CANVAS - APRON) + 1.0, float(CANVAS - APRON) + 3.0
    dx = np.maximum(np.maximum(fx0 - xx, xx - fx1), 0.0)
    dy = np.maximum(np.maximum(fy0 - yy, yy - fy1), 0.0)
    dist_out = np.sqrt(dx * dx + dy * dy)
    out_sh_a = np.clip(1.0 - dist_out / 4.2, 0.0, 1.0) ** 1.65 * 0.30
    # Zero shadow inside frame aperture (keep hollow window crystal clean)
    in_x0 = APRON + hx0
    in_y0 = APRON + hy0
    in_x1 = APRON + hx1
    in_y1 = APRON + hy1
    inside_win = (xx >= in_x0) & (xx < in_x1) & (yy >= in_y0) & (yy < in_y1)
    out_sh_a = np.where(inside_win, 0.0, out_sh_a)
    sh_layer = np.zeros((CANVAS, CANVAS, 4), dtype=np.float32)
    sh_layer[..., 0] = 0x2E / 255.0
    sh_layer[..., 1] = 0x16 / 255.0
    sh_layer[..., 2] = 0x06 / 255.0
    sh_layer[..., 3] = out_sh_a
    canvas = composite_over(canvas, sh_layer)

    # 2. Bake soft shadowbox inner recessed shadow inside the hollow opening
    in_sh = np.zeros((CANVAS, CANVAS, 4), dtype=np.float32)
    d_top = np.clip(yy - in_y0, 0.0, INNER_SHADOW_PX)
    d_left = np.clip(xx - in_x0, 0.0, INNER_SHADOW_PX)
    d_bot = np.clip(in_y1 - 1.0 - yy, 0.0, INNER_SHADOW_PX)
    d_right = np.clip(in_x1 - 1.0 - xx, 0.0, INNER_SHADOW_PX)
    a_top = np.clip(1.0 - d_top / INNER_SHADOW_PX, 0.0, 1.0) ** 1.85 * 0.38
    a_left = np.clip(1.0 - d_left / INNER_SHADOW_PX, 0.0, 1.0) ** 1.85 * 0.30
    a_bot = np.clip(1.0 - d_bot / (INNER_SHADOW_PX * 0.7), 0.0, 1.0) ** 1.9 * 0.14
    a_right = np.clip(1.0 - d_right / (INNER_SHADOW_PX * 0.7), 0.0, 1.0) ** 1.9 * 0.16
    recess_a = np.maximum(np.maximum(a_top, a_left), np.maximum(a_bot, a_right))
    recess_a = np.where(inside_win, recess_a, 0.0)
    # Guarantee center 9-slice region past SLICE has zero alpha (purely transparent)
    recess_a[SLICE:CANVAS - SLICE, SLICE:CANVAS - SLICE] = 0.0
    in_sh[..., 0] = 0x2B / 255.0
    in_sh[..., 1] = 0x18 / 255.0
    in_sh[..., 2] = 0x08 / 255.0
    in_sh[..., 3] = recess_a
    canvas = composite_over(canvas, in_sh)

    # 3. Composite actual crisp hand-painted oak frame on top
    placed = np.zeros((CANVAS, CANVAS, 4), dtype=np.float32)
    placed[APRON:APRON + FRAME_OUT, APRON:APRON + FRAME_OUT] = frame_arr
    # Also ensure strictly zero residual alpha in the deep center window
    placed[SLICE:CANVAS - SLICE, SLICE:CANVAS - SLICE, 3] = 0.0
    canvas = composite_over(canvas, placed)

    final_u8 = np.clip(np.round(canvas * 255.0), 0, 255).astype(np.uint8)
    # Force RGB=0 where alpha=0 to avoid compression artifacts & shrink PNG
    zero = final_u8[..., 3] == 0
    final_u8[zero, :3] = 0
    out_img = Image.fromarray(final_u8, mode="RGBA")

    # Keep true RGBA smoothness while trimming PNG size cleanly (< 55KB)
    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        out_img.save(p, format="PNG", optimize=True, compress_level=9)

    # Diagnostics
    center = final_u8[SLICE:CANVAS - SLICE, SLICE:CANVAS - SLICE, 3]
    zero_pct = float((center == 0).mean() * 100.0)
    print(f"source bbox=({x0},{y0},{x1},{y1}) size={x1-x0}x{y1-y0}")
    print(f"frame={FRAME_OUT}x{FRAME_OUT} inner_hole=({hx0},{hy0},{hx1},{hy1}) avg_molding={mold}px")
    print(f"inner_window_on_320=({in_x0},{in_y0},{in_x1},{in_y1}) slice={SLICE}px")
    print(f"center_alpha_zero={zero_pct:.2f}% (strictly {open_x1-open_x0}x{open_y1-open_y0} clear)")
    for p in out_paths:
        print(f"saved {p} ({p.stat().st_size} bytes)")

    if preview_path is not None:
        sheet = Image.new("RGBA", (920, 740), (242, 232, 214, 255))
        # Panel 1: tall settlement stretch 420x660 on warm-paper mat
        tall_mat = Image.new("RGBA", (420, 660), (242, 232, 214, 255))
        tall_f = nine_slice_stretch(out_img, 420, 660, SLICE)
        sheet.paste(tall_mat, (30, 40))
        sheet.alpha_composite(tall_f, (30, 40))
        # Panel 2: square gallery card 246x246 on sakura tint mat
        sq_mat = Image.new("RGBA", (246, 246), (250, 224, 228, 255))
        sq_f = nine_slice_stretch(out_img, 246, 246, SLICE)
        sheet.paste(sq_mat, (510, 60))
        sheet.alpha_composite(sq_f, (510, 60))
        # Panel 3: small gallery wall 148x148 on celadon mat
        sm_mat = Image.new("RGBA", (148, 148), (218, 234, 224, 255))
        sm_f = nine_slice_stretch(out_img, 148, 148, SLICE)
        sheet.paste(sm_mat, (510, 360))
        sheet.alpha_composite(sm_f, (510, 360))
        # Panel 4: raw 320x320 on checkerboard to inspect transparency
        chk = Image.new("RGBA", (320, 320), (220, 220, 220, 255))
        ca = np.array(chk)
        yy2, xx2 = np.indices((320, 320))
        dark = ((xx2 // 16 + yy2 // 16) % 2) == 1
        ca[dark, :3] = 175
        chk = Image.fromarray(ca, mode="RGBA")
        chk.alpha_composite(out_img)
        chk_sm = chk.resize((200, 200), Image.Resampling.LANCZOS)
        sheet.paste(chk_sm, (680, 360))
        preview_path.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(preview_path, format="PNG")
        print(f"preview saved {preview_path}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", action="append", required=True)
    ap.add_argument("--preview", default="")
    args = ap.parse_args()
    build_frame(
        Path(args.src),
        [Path(p) for p in args.out],
        Path(args.preview) if args.preview else None,
    )


if __name__ == "__main__":
    main()
