#!/usr/bin/env python3
"""
Compose crisp contact sheets, time-evolution filmstrip, and 0.35x slow-mo GIF
for WXG-T-1489 Macro Optical Snap dual-host verification (zero external deps beyond Pillow).

Usage:
  python3 tools/scripts/compose-vfx-impact-sheets.py <out_dir>
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def load_font(size: int) -> ImageFont.ImageFont:
    candidates = [
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def draw_label_bar(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, text: str, font: ImageFont.ImageFont, fg=(255, 244, 224), bg=(43, 32, 24)) -> None:
    draw.rectangle([x, y, x + w, y + h], fill=bg)
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    draw.text((x + (w - tw) // 2, y + (h - th) // 2 - 1), text, fill=fg, font=font)


def open_rgb(path: Path) -> Image.Image:
    return Image.open(path).convert("RGB")


def compose_ab_old_vs_new(out_dir: Path, baseline_path: Path, new_path: Path, font_title: ImageFont.ImageFont, font_sub: ImageFont.ImageFont) -> None:
    if not baseline_path.exists() or not new_path.exists():
        print(f"[compose] skip AB (missing {baseline_path} or {new_path})")
        return
    # 2.5x macro crop centered on (375, 660): box 260x260 -> 520x520
    crop_box = (245, 530, 505, 790)
    old_img = open_rgb(baseline_path).crop(crop_box).resize((520, 520), Image.BICUBIC)
    new_img = open_rgb(new_path).crop(crop_box).resize((520, 520), Image.BICUBIC)

    header_h = 44
    sub_h = 30
    gap = 6
    canvas_w = 520 * 2 + gap
    canvas_h = header_h + sub_h + 520
    canvas = Image.new("RGB", (canvas_w, canvas_h), (28, 21, 16))
    draw = ImageDraw.Draw(canvas)

    draw_label_bar(draw, 0, 0, canvas_w, header_h, "WXG-T-1489 A/B Macro Compare (2.5x Crop @ 375,660)", font_title, bg=(56, 40, 28))
    draw_label_bar(draw, 0, header_h, 520, sub_h, "OLD Baseline (Cocos 3.8.8)", font_sub, fg=(240, 200, 175), bg=(43, 32, 24))
    draw_label_bar(draw, 520 + gap, header_h, 520, sub_h, "NEW Macro Optical Snap (Cocos 3.8.8)", font_sub, fg=(255, 232, 160), bg=(43, 32, 24))

    canvas.paste(old_img, (0, header_h + sub_h))
    canvas.paste(new_img, (520 + gap, header_h + sub_h))

    out_path = out_dir / "impact-verify-ab-old-vs-new.png"
    canvas.save(out_path, format="PNG", optimize=True)
    print(f"[compose] saved {out_path}")


def compose_matrix(out_dir: Path, labels: list[tuple[str, str]], font_title: ImageFont.ImageFont, font_sub: ImageFont.ImageFont) -> None:
    cell_w = 240
    cell_h = 240
    pair_gap = 2
    pair_w = cell_w * 2 + pair_gap
    col_gap = 10
    row_gap = 10
    hdr_h = 42
    lbl_h = 26
    sub_h = 20

    # Layout: 2 cols x 4 rows (row 4 spans wider for batch finisher)
    total_w = pair_w * 2 + col_gap + 16
    row_h = lbl_h + sub_h + cell_h
    total_h = hdr_h + 12 + row_h * 4 + row_gap * 3 + 12
    canvas = Image.new("RGB", (total_w, total_h), (28, 21, 16))
    draw = ImageDraw.Draw(canvas)
    draw_label_bar(draw, 0, 0, total_w, hdr_h, "7-Scene Dual-Host Impact Matrix (Left: Harness Canvas2D | Right: Cocos WebGL)", font_title, bg=(56, 40, 28))

    def place_pair(px: int, py: int, key: str, title: str, crop_box: tuple[int, int, int, int], cw: int, ch: int) -> None:
        h_path = out_dir / f"kf-harness-{key}.jpg"
        c_path = out_dir / f"kf-cocos-{key}.jpg"
        pw = cw * 2 + pair_gap
        draw_label_bar(draw, px, py, pw, lbl_h, title, font_sub, fg=(255, 232, 160), bg=(43, 32, 24))
        draw_label_bar(draw, px, py + lbl_h, cw, sub_h, "Harness", font_sub, fg=(210, 220, 230), bg=(36, 28, 22))
        draw_label_bar(draw, px + cw + pair_gap, py + lbl_h, cw, sub_h, "Cocos WebGL", font_sub, fg=(245, 225, 195), bg=(36, 28, 22))
        if h_path.exists():
            canvas.paste(open_rgb(h_path).crop(crop_box).resize((cw, ch), Image.BICUBIC), (px, py + lbl_h + sub_h))
        if c_path.exists():
            canvas.paste(open_rgb(c_path).crop(crop_box).resize((cw, ch), Image.BICUBIC), (px + cw + pair_gap, py + lbl_h + sub_h))

    std_crop = (265, 550, 485, 770)
    batch_crop = (175, 550, 535, 770)

    # First 6 non-batch scenes in 2x3 grid
    non_batch = [(k, t) for k, t in labels if k != "classic-batch-finisher"]
    for idx, (key, title) in enumerate(non_batch[:6]):
        r = idx // 2
        c = idx % 2
        px = 8 + c * (pair_w + col_gap)
        py = hdr_h + 12 + r * (row_h + row_gap)
        place_pair(px, py, key, title, std_crop, cell_w, cell_h)

    # Last row: classic-batch-finisher centered wider
    bw = 420
    bh = 240
    batch_pair_w = bw * 2 + pair_gap
    bpx = (total_w - batch_pair_w) // 2
    bpy = hdr_h + 12 + 3 * (row_h + row_gap)
    place_pair(bpx, bpy, "classic-batch-finisher", "6. classic-batch-finisher (5 mid -> 6th finisher double ring + 5 motes + star)", batch_crop, bw, bh)

    out_path = out_dir / "impact-verify-matrix.png"
    canvas.save(out_path, format="PNG", optimize=True)
    print(f"[compose] saved {out_path}")


def compose_filmstrip(out_dir: Path, font_title: ImageFont.ImageFont, font_sub: ImageFont.ImageFont) -> None:
    single_steps = ["single_025ms", "single_060ms", "single_100ms", "single_145ms", "single_185ms"]
    single_titles = ["+25ms Snap", "+60ms Ring", "+100ms Expand", "+145ms Fade", "+185ms Clean"]
    batch_steps = ["batch_mid2", "batch_mid4", "batch_fin035", "batch_fin075", "batch_fin130"]
    batch_titles = ["Mid #2 (Thin)", "Mid #4 (Thin)", "Finisher +35ms", "Finisher +75ms", "Finisher +130ms"]

    tw, th = 210, 210
    bw, bh = 210, 150
    gap = 6
    hdr_h = 40
    row_lbl_h = 26
    sub_h = 22

    total_w = 5 * tw + 4 * gap + 16
    total_h = hdr_h + row_lbl_h + sub_h + th + 14 + row_lbl_h + sub_h + bh + 16
    canvas = Image.new("RGB", (total_w, total_h), (28, 21, 16))
    draw = ImageDraw.Draw(canvas)
    draw_label_bar(draw, 0, 0, total_w, hdr_h, "Cocos 3.8.8 Temporal Filmstrip — Single Bead vs 6-Bead Batch Cadence", font_title, bg=(56, 40, 28))

    # Row 1: single bead evolution
    y1 = hdr_h + 6
    draw_label_bar(draw, 8, y1, total_w - 16, row_lbl_h, "Row 1: Single Red facet-4 Impact (0-195ms clean settle)", font_sub, fg=(255, 232, 160), bg=(43, 32, 24))
    single_crop = (270, 555, 480, 765)
    for i, (key, title) in enumerate(zip(single_steps, single_titles)):
        x = 8 + i * (tw + gap)
        draw_label_bar(draw, x, y1 + row_lbl_h, tw, sub_h, title, font_sub, fg=(225, 225, 225), bg=(36, 28, 22))
        p = out_dir / f"fs-cocos-{key}.jpg"
        if p.exists():
            canvas.paste(open_rgb(p).crop(single_crop).resize((tw, th), Image.BICUBIC), (x, y1 + row_lbl_h + sub_h))

    # Row 2: batch cadence evolution
    y2 = y1 + row_lbl_h + sub_h + th + 12
    draw_label_bar(draw, 8, y2, total_w - 16, row_lbl_h, "Row 2: 6-Bead Rapid Batch (Mid beads light -> Finisher double ring + 5 motes + star)", font_sub, fg=(255, 232, 160), bg=(43, 32, 24))
    batch_crop = (175, 560, 535, 760)
    for i, (key, title) in enumerate(zip(batch_steps, batch_titles)):
        x = 8 + i * (bw + gap)
        draw_label_bar(draw, x, y2 + row_lbl_h, bw, sub_h, title, font_sub, fg=(225, 225, 225), bg=(36, 28, 22))
        p = out_dir / f"fs-cocos-{key}.jpg"
        if p.exists():
            canvas.paste(open_rgb(p).crop(batch_crop).resize((bw, bh), Image.BICUBIC), (x, y2 + row_lbl_h + sub_h))

    out_path = out_dir / "impact-verify-filmstrip.png"
    canvas.save(out_path, format="PNG", optimize=True)
    print(f"[compose] saved {out_path}")


def compose_slow_gif(out_dir: Path, meta_path: Path, font_sub: ImageFont.ImageFont) -> None:
    if not meta_path.exists():
        print("[compose] skip slow GIF (no gif metadata)")
        return
    meta = json.loads(meta_path.read_text("utf-8"))
    samples = meta.get("gifSamples", [])
    if not samples:
        print("[compose] skip slow GIF (empty samples)")
        return
    crop_box = (175, 530, 535, 790)  # 360x260 covering full batch & single effects
    cw, ch = 360, 260
    hdr = 26
    gif_frames: list[Image.Image] = []
    for s in samples:
        hp = Path(s["harness"])
        cp = Path(s["cocos"])
        if not hp.exists() or not cp.exists():
            continue
        frame = Image.new("RGB", (cw * 2 + 4, ch + hdr), (28, 21, 16))
        d = ImageDraw.Draw(frame)
        draw_label_bar(d, 0, 0, cw, hdr, f"Harness | t={s['tMs']}ms", font_sub, fg=(210, 220, 230), bg=(43, 32, 24))
        draw_label_bar(d, cw + 4, 0, cw, hdr, f"Cocos WebGL | t={s['tMs']}ms", font_sub, fg=(255, 232, 160), bg=(43, 32, 24))
        frame.paste(open_rgb(hp).crop(crop_box).resize((cw, ch), Image.BICUBIC), (0, hdr))
        frame.paste(open_rgb(cp).crop(crop_box).resize((cw, ch), Image.BICUBIC), (cw + 4, hdr))
        gif_frames.append(frame.quantize(colors=128))
    if not gif_frames:
        return
    out_path = out_dir / "impact-verify-slow.gif"
    gif_frames[0].save(
        out_path,
        format="GIF",
        save_all=True,
        append_images=gif_frames[1:],
        duration=115,  # ~0.35x slow-mo playback for ~40ms sample spacing
        loop=0,
        optimize=True,
    )
    print(f"[compose] saved {out_path} ({len(gif_frames)} frames, {out_path.stat().st_size} B)")


def main() -> None:
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("dev/harness/preview/vfx-impact-verify")
    font_title = load_font(18)
    font_sub = load_font(14)

    compose_ab_old_vs_new(
        out_dir,
        out_dir / "baseline-cocos-impact.jpg",
        out_dir / "kf-cocos-classic-facet4-red.jpg",
        font_title,
        font_sub,
    )

    labels = [
        ("classic-facet4-red", "1. facet-4 (Red, Cross Star + Gold Shard)"),
        ("classic-jelly-green", "2. jelly (Green, Caustic Bloom + Bubbles)"),
        ("classic-celadon-blue", "3. celadon-crackle (Blue, Frost Ring + Crystal)"),
        ("classic-matte-ochre", "4. matte (Ochre, Muted Warm Micro-Dust)"),
        ("classic-neighbor-echo", "5. Neighbor Echo (Up/Down/Left Seam Bridges)"),
        ("sakura-finisher", "7. Sakura pearl Finisher (Soft Pink + Petals)"),
        ("classic-batch-finisher", "6. Batch Finisher"),
    ]
    compose_matrix(out_dir, labels, font_title, font_sub)
    compose_filmstrip(out_dir, font_title, font_sub)
    compose_slow_gif(out_dir, out_dir / "_gif_meta.json", font_sub)


if __name__ == "__main__":
    main()
