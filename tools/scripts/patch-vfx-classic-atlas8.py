#!/usr/bin/env python3
"""
《千面拼豆》午后工坊经典（vfx-classic）确定性 512×256 8 格预乘合图修补脚本（WXG-T-1471）。
- 零随机数、零网络依赖（仅 numpy + Pillow）；
- 逐像素保留已有手绘的 4 格：primarySprite(金箔) / secondarySprite(木刨花) / sparkle(四角星) / frostCrystal(青瓷冰晶)；
- 仅重绘有实拍缺陷的 4 格：
  * (0,0) softGlow: 纯白至柔和暖奶白的平滑高斯径向衰减（彻底根治橙红同心煎蛋色带）
  * (0,128) steamPuff: 6 瓣蓬松体积感暖白云团（底部暖灰阴影 + 顶部亮暖白高光）
  * (128,128) ribbonBrush: 52%–60% 饱满丝绒笔触（水平柔隐、零断缝与量化阶梯）
  * (384,128) foilRibbon: 高饱和暖金箔立体折光缎带
- 全部 4 个重绘格强制四周 4px 绝对透明 + RGB 外溢，并使用平滑抖动量化（K-261），守 vfx-classic ≤ 52 KB。
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image

CELL = 128


def smoothstep(e0: float | np.ndarray, e1: float | np.ndarray, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / np.maximum(1e-6, e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_grid() -> tuple[np.ndarray, np.ndarray]:
    lin = (np.arange(CELL, dtype=np.float32) + 0.5) / CELL * 2.0 - 1.0
    u, v = np.meshgrid(lin, lin)
    return u, v


def bleed_rgb(rgba: np.ndarray, passes: int = 3) -> np.ndarray:
    out = rgba.copy()
    h, w, _ = out.shape
    for _ in range(passes):
        valid = out[:, :, 3] > 8
        empty = ~valid
        if not np.any(empty) or not np.any(valid):
            break
        acc_rgb = np.zeros((h, w, 3), dtype=np.float32)
        acc_cnt = np.zeros((h, w), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy0, sy1 = max(0, -dy), min(h, h - dy)
            sx0, sx1 = max(0, -dx), min(w, w - dx)
            ty0, ty1 = max(0, dy), min(h, h + dy)
            tx0, tx1 = max(0, dx), min(w, w + dx)
            v_slice = valid[sy0:sy1, sx0:sx1]
            acc_rgb[ty0:ty1, tx0:tx1] += out[sy0:sy1, sx0:sx1, :3] * v_slice[:, :, None]
            acc_cnt[ty0:ty1, tx0:tx1] += v_slice.astype(np.float32)
        fill = empty & (acc_cnt > 0)
        out[fill, :3] = np.round(acc_rgb[fill] / acc_cnt[fill][:, None]).astype(np.uint8)
    return out


def finalize_cell(r: np.ndarray, g: np.ndarray, b: np.ndarray, a: np.ndarray) -> np.ndarray:
    out = np.zeros((CELL, CELL, 4), dtype=np.uint8)
    a_c = np.clip(a, 0.0, 1.0)
    out[:, :, 0] = np.round(np.clip(r, 0.0, 1.0) * 255.0).astype(np.uint8)
    out[:, :, 1] = np.round(np.clip(g, 0.0, 1.0) * 255.0).astype(np.uint8)
    out[:, :, 2] = np.round(np.clip(b, 0.0, 1.0) * 255.0).astype(np.uint8)
    out[:, :, 3] = np.round(a_c * 255.0).astype(np.uint8)
    out[:4, :, 3] = 0
    out[-4:, :, 3] = 0
    out[:, :4, 3] = 0
    out[:, -4:, 3] = 0
    out[out[:, :, 3] < 3, 3] = 0
    return bleed_rgb(out, passes=3)


def enforce_4px_border_zero(rgba: np.ndarray) -> None:
    """Force 4px transparent margin on every 128×128 cell of the 512×256 atlas."""
    for gy in (0, 128):
        for gx in (0, 128, 256, 384):
            cell = rgba[gy : gy + CELL, gx : gx + CELL]
            cell[:4, :, 3] = 0
            cell[-4:, :, 3] = 0
            cell[:, :4, 3] = 0
            cell[:, -4:, 3] = 0


def build_soft_glow(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    rad = np.hypot(u, v)
    # 平滑高斯核 + 柔和奶白温差（零同心橙色煎蛋环）
    g = np.exp(-rad * rad * 3.8) * (1.0 - smoothstep(0.70, 0.95, rad))
    r = np.full_like(g, 1.0)
    gr = 0.92 + 0.08 * g
    b = 0.80 + 0.20 * g
    return finalize_cell(r, gr, b, g)


def build_steam_puff(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    rad = np.hypot(u, v)
    # 6 瓣蓬松体积感云团（底部暖灰阴影 + 顶部亮暖白高光）
    lobes = [
        (0.00, -0.06, 0.58, 0.94),
        (-0.32, 0.06, 0.48, 0.86),
        (0.32, 0.08, 0.46, 0.84),
        (-0.20, -0.26, 0.42, 0.80),
        (0.22, -0.24, 0.42, 0.80),
        (0.02, 0.26, 0.46, 0.76),
    ]
    puff = np.zeros_like(rad)
    for lx, ly, lr, lw in lobes:
        d = np.hypot(u - lx, v - ly) / lr
        lobe_val = np.power(np.clip(1.0 - d, 0.0, 1.0), 1.35) * lw
        puff = np.maximum(puff, lobe_val)
    # 轻微叠加柔和内核，营造云朵内部散射感
    core = np.exp(-rad * rad * 2.2) * 0.28
    alpha = np.clip((puff + core) * (1.0 - smoothstep(0.78, 0.96, rad)), 0.0, 1.0)
    # 顶亮底暖灰体积明暗（v < 0 为上方）
    shade = np.clip(0.5 - v * 0.55 + puff * 0.22, 0.0, 1.0)
    r = 0.78 + 0.22 * shade
    g = 0.73 + 0.24 * shade
    b = 0.67 + 0.28 * shade
    return finalize_cell(r, g, b, alpha * 0.96)


def build_ribbon_brush(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    # 水平柔和渐隐（|u| ∈ [0.74, 0.94]），垂直饱满覆盖 52%–60%
    rib_x = 1.0 - smoothstep(0.74, 0.94, np.abs(u))
    rib_y = np.exp(-(v * v) * 4.2)
    rib_core = np.exp(-(v * v) * 14.0)
    alpha = np.clip(rib_x * rib_y, 0.0, 1.0)
    # 纯白到奶油暖金的连续过渡，严禁中轴硬断缝
    r = np.full_like(alpha, 1.0)
    g = 0.90 + 0.09 * rib_core
    b = 0.72 + 0.26 * rib_core
    return finalize_cell(r, g, b, alpha)


def build_foil_ribbon(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    # 高饱和暖金箔立体折光 S 型缎带（斜向金属光泽，无竖向条纹）
    wave = v - 0.18 * np.sin(u * 3.8)
    fx = 1.0 - smoothstep(0.70, 0.88, np.abs(u))
    fy = 1.0 - smoothstep(0.18, 0.28, np.abs(wave))
    mask = np.clip(fx * fy, 0.0, 1.0)
    # 沿曲线做平滑金属折光高光
    crease = 0.5 + 0.5 * np.cos(u * 3.6 - 0.55)
    edge_dark = 1.0 - 0.35 * smoothstep(0.10, 0.26, np.abs(wave))
    r = np.clip((0.92 + 0.08 * crease) * (0.85 + 0.15 * edge_dark), 0.0, 1.0)
    g = np.clip((0.64 + 0.28 * crease) * (0.78 + 0.22 * edge_dark), 0.0, 1.0)
    b = np.clip((0.18 + 0.36 * crease) * (0.72 + 0.28 * edge_dark), 0.0, 1.0)
    return finalize_cell(r, g, b, mask)


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    atlas_path = repo_root / "games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png"
    src_img = Image.open(atlas_path).convert("RGBA")
    atlas = np.array(src_img, dtype=np.uint8)
    assert atlas.shape == (256, 512, 4), f"Unexpected atlas shape: {atlas.shape}"

    u, v = make_grid()
    patches = [
        ("softGlow", 0, 0, build_soft_glow(u, v)),
        ("steamPuff", 0, 128, build_steam_puff(u, v)),
        ("ribbonBrush", 128, 128, build_ribbon_brush(u, v)),
        ("foilRibbon", 384, 128, build_foil_ribbon(u, v)),
    ]
    for name, x, y, cell in patches:
        atlas[y : y + CELL, x : x + CELL] = cell
        mid_a = cell[:, 64, 3]
        solid_px = int(np.sum(mid_a >= 64))
        print(f"  [patch {name:11s}] @ ({x:3d},{y:3d}) mid-col solid={solid_px}/{CELL} ({solid_px / CELL * 100:.1f}%)")

    enforce_4px_border_zero(atlas)

    bundle_dir = atlas_path.parent
    budget_bytes = 53248  # vfx-classic <= 52 KB

    # K-261: 首选无损 32-bit RGBA PNG（optimize=True），避免 PIL 对 RGBA 无效抖动与二次硬量化色带
    Image.fromarray(atlas, mode="RGBA").save(atlas_path, format="PNG", optimize=True)
    total = sum(p.stat().st_size for p in bundle_dir.rglob("*") if p.is_file() and not p.name.endswith(".meta"))
    mode = "lossless-RGBA32"

    if total > budget_bytes:
        # 仅超预算时才用确定性 numpy 4×4 Bayer 有序抖动单次量化
        bayer = (
            np.array(
                [
                    [0, 8, 2, 10],
                    [12, 4, 14, 6],
                    [3, 11, 1, 9],
                    [15, 7, 13, 5],
                ],
                dtype=np.float32,
            )
            / 16.0
            - 0.5
        )
        tile = np.tile(bayer, (atlas.shape[0] // 4, atlas.shape[1] // 4))[:, :, None]
        dithered = np.clip(atlas.astype(np.float32) + tile * 3.0, 0.0, 255.0).astype(np.uint8)
        enforce_4px_border_zero(dithered)
        q = Image.fromarray(dithered, mode="RGBA").quantize(
            colors=224, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE
        )
        q.save(atlas_path, format="PNG", optimize=True)
        total = sum(p.stat().st_size for p in bundle_dir.rglob("*") if p.is_file() and not p.name.endswith(".meta"))
        mode = "bayer4x4-single-quant"

    print(f"Patched {atlas_path} [{mode}]: {atlas_path.stat().st_size} B (vfx-classic bundle total excl .meta = {total} B / {total/1024:.2f} KB, budget = {budget_bytes} B)")


if __name__ == "__main__":
    main()
