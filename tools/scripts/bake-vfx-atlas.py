#!/usr/bin/env python3
"""
《千面拼豆》午后工坊（vfx-classic v2）离线 VFX 合图烘焙与浅底可读性检验脚本。

输入（3 张高分辨率 AI 精绘源图，纯黑/纯白单色底）：
  1. luminous_2x2.png（纯黑底 2×2）：TL=softGlow, TR=sparkle, BL=steamPuff, BR=ribbonBrush
  2. craft_2x2.png（纯白底 2×2）：TL=primarySprite(金箔), TR=secondarySprite(木花),
                                 BL=frostCrystal(青瓷冰晶), BR=foilRibbon(3D折光金礼带)
  3. cat_paw.png（纯白底单图）：三花店猫暖橘小爪印微章

输出：
  - games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png（512×256 8格 8-bit 量化 PNG）
  - games/beads/cocos/assets/bundles/vfx-classic/atlas_256.png（256×256 4格兼容正本，同源前4格 RGBA8888）
  - games/beads/cocos/assets/bundles/vfx-classic/cat_paw_64.png（64×64 8-bit 量化 PNG，<= 2.5 KB）
  - 可选 --preview 输出浅米/冷紫/深木三底色合成对照检验图，并打印每格相对 #F1E8D8 的视觉对比度（ΔE_rgb）。
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image


WARM_PAPER_RGB = np.array([241.0, 232.0, 216.0], dtype=np.float32)
COOL_VIOLET_RGB = np.array([236.0, 234.0, 243.0], dtype=np.float32)
DARK_WOOD_RGB = np.array([54.0, 38.0, 28.0], dtype=np.float32)


def extract_from_black(img_rgb: np.ndarray, floor: float = 0.045, gamma: float = 0.88, soft_edge_margin: int = 8) -> np.ndarray:
    """从纯黑底提取发光/水彩云雾/丝带的真透明 RGBA，并做反预乘保纯色防灰黑边。"""
    arr = img_rgb.astype(np.float32) / 255.0
    h, w, _ = arr.shape
    border = np.concatenate([arr[0], arr[-1], arr[:, 0], arr[:, -1]], axis=0)
    bg = np.percentile(border, 50, axis=0)
    diff = np.maximum(0.0, arr - bg[None, None, :])

    # 以亮度与最大通道共同定 alpha，确保奶油蒸汽与暖金丝带保留饱满厚度
    max_c = np.max(diff, axis=2)
    lum = diff[:, :, 0] * 0.299 + diff[:, :, 1] * 0.587 + diff[:, :, 2] * 0.114
    signal = np.maximum(max_c, lum * 1.05)

    alpha = np.clip((signal - floor) / max(1e-4, 1.0 - floor), 0.0, 1.0)
    alpha = np.power(alpha, gamma)

    # 边缘平滑归零，杜绝象限外框出现截断硬线
    if soft_edge_margin > 0:
        yy = np.minimum(np.arange(h), np.arange(h)[::-1]).astype(np.float32) / soft_edge_margin
        xx = np.minimum(np.arange(w), np.arange(w)[::-1]).astype(np.float32) / soft_edge_margin
        edge_mask = np.clip(yy[:, None], 0.0, 1.0) * np.clip(xx[None, :], 0.0, 1.0)
        alpha *= edge_mask

    safe_a = np.maximum(alpha, 0.06)
    straight_rgb = np.clip(diff / safe_a[:, :, None], 0.0, 1.0)
    straight_rgb[alpha < 0.015] = 0.0
    alpha[alpha < 0.015] = 0.0

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.round(straight_rgb * 255.0).astype(np.uint8)
    rgba[:, :, 3] = np.round(alpha * 255.0).astype(np.uint8)
    return rgba


def extract_from_white(img_rgb: np.ndarray, hard_tol: float = 22.0, soft_tol: float = 54.0) -> np.ndarray:
    """从纯白底通过四边连通 flood-fill 提取实心手作件 RGBA，内部白色高光零误抠。"""
    arr = img_rgb.astype(np.float32)
    h, w, _ = arr.shape
    border = np.concatenate([arr[0], arr[-1], arr[:, 0], arr[:, -1]], axis=0)
    bg = np.percentile(border, 85, axis=0)
    dist = np.linalg.norm(arr - bg[None, None, :], axis=2)

    # 1. 仅从四边连通泛洪确定外部背景，保护主体内部白色高光
    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if dist[y, x] <= soft_tol and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if dist[y, x] <= soft_tol and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx]:
                if dist[ny, nx] <= soft_tol:
                    bg_mask[ny, nx] = True
                    q.append((ny, nx))

    alpha = np.ones((h, w), dtype=np.float32)
    # 外部背景按距离平滑过渡为柔边抗锯齿，内部完全保 1.0
    bg_alpha = np.clip((dist - hard_tol) / max(1.0, soft_tol - hard_tol), 0.0, 1.0)
    alpha[bg_mask] = bg_alpha[bg_mask]
    alpha[alpha < 0.04] = 0.0

    # 对半透明边缘像素反除白底污染（color decontamination），彻底消除白边
    fg_rgb = arr.copy()
    edge = (alpha > 0.04) & (alpha < 0.98)
    if np.any(edge):
        a_e = alpha[edge][:, None]
        fg_rgb[edge] = np.clip((arr[edge] - (1.0 - a_e) * bg[None, :]) / np.maximum(a_e, 0.12), 0.0, 255.0)
    fg_rgb[alpha <= 0.04] = 0.0

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.round(fg_rgb).astype(np.uint8)
    rgba[:, :, 3] = np.round(alpha * 255.0).astype(np.uint8)
    return rgba


def bleed_rgb_into_transparent(rgba: np.ndarray, passes: int = 4) -> np.ndarray:
    """将边缘有效 RGB 向外延展进透明像素，杜绝 WebGL 双线性过滤黑边/白边。"""
    out = rgba.copy()
    h, w, _ = out.shape
    for _ in range(passes):
        alpha = out[:, :, 3]
        valid = alpha > 8
        empty = ~valid
        if not np.any(empty) or not np.any(valid):
            break
        acc_rgb = np.zeros((h, w, 3), dtype=np.float32)
        acc_cnt = np.zeros((h, w), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy0 = max(0, -dy)
            sy1 = min(h, h - dy)
            sx0 = max(0, -dx)
            sx1 = min(w, w - dx)
            ty0 = max(0, dy)
            ty1 = min(h, h + dy)
            tx0 = max(0, dx)
            tx1 = min(w, w + dx)
            v_slice = valid[sy0:sy1, sx0:sx1]
            acc_rgb[ty0:ty1, tx0:tx1] += out[sy0:sy1, sx0:sx1, :3] * v_slice[:, :, None]
            acc_cnt[ty0:ty1, tx0:tx1] += v_slice.astype(np.float32)
        fill = empty & (acc_cnt > 0)
        out[fill, :3] = np.round(acc_rgb[fill] / acc_cnt[fill][:, None]).astype(np.uint8)
    return out


def crop_and_fit_cell(rgba: np.ndarray, cell_size: int = 128, pad: int = 8, preserve_full: bool = False) -> np.ndarray:
    """自动按 alpha bbox 裁剪并等比居中置入目标尺寸格内，保安全内边距。"""
    if preserve_full:
        pil = Image.fromarray(rgba, mode="RGBA").resize((cell_size - pad * 2, cell_size - pad * 2), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (cell_size, cell_size), (0, 0, 0, 0))
        canvas.paste(pil, (pad, pad))
        return bleed_rgb_into_transparent(np.array(canvas, dtype=np.uint8), passes=3)

    alpha = rgba[:, :, 3]
    ys, xs = np.where(alpha >= 14)
    if len(ys) == 0:
        return np.zeros((cell_size, cell_size, 4), dtype=np.uint8)
    y0, y1 = max(0, int(ys.min()) - 2), min(rgba.shape[0], int(ys.max()) + 3)
    x0, x1 = max(0, int(xs.min()) - 2), min(rgba.shape[1], int(xs.max()) + 3)
    crop = Image.fromarray(rgba[y0:y1, x0:x1], mode="RGBA")
    inner = cell_size - pad * 2
    cw, ch = crop.size
    scale = min(inner / max(1, cw), inner / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (cell_size, cell_size), (0, 0, 0, 0))
    canvas.paste(resized, ((cell_size - nw) // 2, (cell_size - nh) // 2))
    out = np.array(canvas, dtype=np.uint8)
    # 强制外圈 2px 绝对透明，杜绝相邻象限采样串色
    out[:2, :, 3] = 0
    out[-2:, :, 3] = 0
    out[:, :2, 3] = 0
    out[:, -2:, 3] = 0
    return bleed_rgb_into_transparent(out, passes=3)


def split_2x2(path: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    arr = np.array(Image.open(path).convert("RGB"), dtype=np.uint8)
    h, w, _ = arr.shape
    mh, mw = h // 2, w // 2
    # 内缩 2% 跳过象限接缝处偶发噪点
    inset_y, inset_x = max(2, h // 80), max(2, w // 80)
    tl = arr[inset_y : mh - inset_y, inset_x : mw - inset_x]
    tr = arr[inset_y : mh - inset_y, mw + inset_x : w - inset_x]
    bl = arr[mh + inset_y : h - inset_y, inset_x : mw - inset_x]
    br = arr[mh + inset_y : h - inset_y, mw + inset_x : w - inset_x]
    return tl, tr, bl, br


def measure_light_bg_contrast(cell_rgba: np.ndarray) -> float:
    """计算主体在 #F1E8D8 暖米底上预乘合成后的有效视觉色差（欧氏 RGB 距离均值）。"""
    a = cell_rgba[:, :, 3].astype(np.float32) / 255.0
    rgb = cell_rgba[:, :, :3].astype(np.float32)
    mask = a >= 0.25
    if not np.any(mask):
        return 0.0
    comp = rgb[mask] * a[mask, None] + WARM_PAPER_RGB[None, :] * (1.0 - a[mask, None])
    delta = np.linalg.norm(comp - WARM_PAPER_RGB[None, :], axis=1)
    return float(np.mean(delta))


def save_quantized_rgba_png(rgba: np.ndarray, out_path: Path, colors: int = 192) -> int:
    """保存高保真 8-bit 调色板量化 RGBA PNG（保留平滑透明通道，体积压缩 ~65%）。"""
    img = Image.fromarray(rgba, mode="RGBA")
    q = img.quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    q.save(out_path, format="PNG", optimize=True)
    return out_path.stat().st_size


def save_rgba8888_png(rgba: np.ndarray, out_path: Path) -> int:
    """保存标准 32-bit RGBA8888 PNG（供现有 256×256 兼容测试直检 bitDepth=8/colorType=6）。"""
    img = Image.fromarray(rgba, mode="RGBA")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="PNG", optimize=True, compress_level=9)
    return out_path.stat().st_size


def composite_preview(slots: list[tuple[str, np.ndarray]], cat_paw: np.ndarray, out_path: Path) -> None:
    """输出暖米纸 / 冷紫灰 / 深木三底色视觉检验图，直观核查浅底显色与边缘干净度。"""
    bgs = [WARM_PAPER_RGB, COOL_VIOLET_RGB, DARK_WOOD_RGB]
    n = len(slots) + 1
    tile = 128
    sheet = np.zeros((tile * len(bgs), tile * n, 3), dtype=np.uint8)
    all_cells = [c for _, c in slots] + [np.array(Image.fromarray(cat_paw).resize((128, 128), Image.Resampling.NEAREST))]
    for r, bg in enumerate(bgs):
        for c_idx, cell in enumerate(all_cells):
            a = cell[:, :, 3:4].astype(np.float32) / 255.0
            rgb = cell[:, :, :3].astype(np.float32)
            # 按预乘近似（emissive 0.15）合成
            comp = np.clip(rgb * a + bg[None, None, :] * (1.0 - a * 0.85), 0, 255).astype(np.uint8)
            sheet[r * tile : (r + 1) * tile, c_idx * tile : (c_idx + 1) * tile] = comp
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet, mode="RGB").save(out_path, format="PNG")


def main() -> None:
    parser = argparse.ArgumentParser(description="Bake vfx-classic 512x256 8-slot atlas + cat_paw_64")
    parser.add_argument("--luminous", required=True, type=Path)
    parser.add_argument("--craft", required=True, type=Path)
    parser.add_argument("--cat-paw", required=True, type=Path)
    parser.add_argument("--out-dir", type=Path, default=Path("games/beads/cocos/assets/bundles/vfx-classic"))
    parser.add_argument("--preview", type=Path, default=None)
    args = parser.parse_args()

    l_tl, l_tr, l_bl, l_br = split_2x2(args.luminous)
    c_tl, c_tr, c_bl, c_br = split_2x2(args.craft)
    paw_rgb = np.array(Image.open(args.cat_paw).convert("RGB"), dtype=np.uint8)

    soft_glow = crop_and_fit_cell(extract_from_black(l_tl, floor=0.05, gamma=0.92), 128, pad=6, preserve_full=True)
    sparkle = crop_and_fit_cell(extract_from_black(l_tr, floor=0.06, gamma=0.82), 128, pad=6)
    steam_puff = crop_and_fit_cell(extract_from_black(l_bl, floor=0.055, gamma=0.95), 128, pad=8)
    ribbon_brush = crop_and_fit_cell(extract_from_black(l_br, floor=0.055, gamma=0.85), 128, pad=6)

    primary_foil = crop_and_fit_cell(extract_from_white(c_tl, hard_tol=20.0, soft_tol=52.0), 128, pad=10)
    secondary_wood = crop_and_fit_cell(extract_from_white(c_tr, hard_tol=20.0, soft_tol=52.0), 128, pad=10)
    frost_crystal = crop_and_fit_cell(extract_from_white(c_bl, hard_tol=18.0, soft_tol=48.0), 128, pad=10)
    foil_ribbon = crop_and_fit_cell(extract_from_white(c_br, hard_tol=20.0, soft_tol=52.0), 128, pad=8)
    cat_paw = crop_and_fit_cell(extract_from_white(paw_rgb, hard_tol=20.0, soft_tol=52.0), 64, pad=4)

    # 拼装 512×256（4列 × 2行 = 8格）
    atlas_512 = np.zeros((256, 512, 4), dtype=np.uint8)
    placements = [
        ("softGlow", 0, 0, soft_glow),
        ("primarySprite", 128, 0, primary_foil),
        ("secondarySprite", 256, 0, secondary_wood),
        ("sparkle", 384, 0, sparkle),
        ("steamPuff", 0, 128, steam_puff),
        ("ribbonBrush", 128, 128, ribbon_brush),
        ("frostCrystal", 256, 128, frost_crystal),
        ("foilRibbon", 384, 128, foil_ribbon),
    ]
    for name, x, y, cell in placements:
        atlas_512[y : y + 128, x : x + 128] = cell
        de = measure_light_bg_contrast(cell)
        print(f"  [{name:15s}] @ ({x:3d},{y:3d}) warm-paper deltaE={de:5.1f}")

    # 同步输出兼容 256×256（前4核心格：Q0 softGlow / Q1 primary / Q2 secondary / Q3 sparkle）
    atlas_256 = np.zeros((256, 256, 4), dtype=np.uint8)
    atlas_256[0:128, 0:128] = soft_glow
    atlas_256[0:128, 128:256] = primary_foil
    atlas_256[128:256, 0:128] = secondary_wood
    atlas_256[128:256, 128:256] = sparkle

    b512 = save_quantized_rgba_png(atlas_512, args.out_dir / "atlas_classic_512x256.png", colors=192)
    b256 = save_rgba8888_png(atlas_256, args.out_dir / "atlas_256.png")
    bpaw = save_quantized_rgba_png(cat_paw, args.out_dir / "cat_paw_64.png", colors=96)
    print(f"Baked atlas_classic_512x256.png: {b512} B")
    print(f"Baked atlas_256.png (compat):    {b256} B")
    print(f"Baked cat_paw_64.png:            {bpaw} B (deltaE={measure_light_bg_contrast(cat_paw):.1f})")

    if args.preview:
        composite_preview([(n, c) for n, _, _, c in placements], cat_paw, args.preview)
        print(f"Preview contact sheet saved to:  {args.preview}")


if __name__ == "__main__":
    main()
