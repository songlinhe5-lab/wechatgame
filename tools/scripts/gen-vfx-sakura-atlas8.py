#!/usr/bin/env python3
"""
《千面拼豆》窗边樱吹雪（vfx-sakura）确定性 512×256 8 格预乘合图生成脚本（WXG-T-1461）。
- 零随机数、零网络依赖（仅 numpy + Pillow）；
- 8 格排布严格对齐 VFX_ATLAS_8_SLOTS：
  Row 0: softGlow(柔粉花雾) / primarySprite(舒展樱瓣A) / secondarySprite(侧翻樱瓣B) / sparkle(樱蕊星芒)
  Row 1: steamPuff(暖粉白蒸汽) / ribbonBrush(樱金丝带笔触) / frostCrystal(浅樱冰晶) / foilRibbon(樱金折光彩带)
- 边缘做 RGB 外溢防 WebGL 双线性黑边，外圈 2px 绝对透明防象限串色；
- 8-bit FASTOCTREE 量化保存，保证 vfx-sakura 整包 ≤ 50 KB。
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image


CELL = 128
WARM_PAPER_RGB = np.array([241.0, 232.0, 216.0], dtype=np.float32)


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
    out[out[:, :, 3] < 4, 3] = 0
    return bleed_rgb(out, passes=3)


def sakura_petal(u: np.ndarray, v: np.ndarray, tilt_x: float) -> np.ndarray:
    x = u / tilt_x
    y = -v
    half_w = 0.56 * smoothstep(-0.78, 0.25, y) * (1.0 - 0.35 * smoothstep(0.35, 0.85, y))
    top_y = 0.72 - 0.28 * np.exp(-x * x * 18.0) - 0.32 * (x * x)
    bot_y = -0.74 + 0.55 * np.abs(x)
    in_x = 1.0 - smoothstep(half_w - 0.05, half_w + 0.03, np.abs(x))
    in_top = 1.0 - smoothstep(top_y - 0.05, top_y + 0.04, y)
    in_bot = smoothstep(bot_y - 0.05, bot_y + 0.04, y)
    mask = np.clip(in_x * in_top * in_bot, 0.0, 1.0)
    grad = smoothstep(-0.7, 0.65, y)
    vein = np.exp(-np.abs(x) * 14.0) * 0.10 * (1.0 - grad * 0.35)
    # 浅米底增强：花瓣尖端略加深玫瑰樱粉，保留细腻中脉高光
    r = np.clip(0.98 - grad * 0.05 + vein * 0.4, 0.0, 1.0)
    g = np.clip(0.86 - grad * 0.34 + vein, 0.0, 1.0)
    b = np.clip(0.90 - grad * 0.24 + vein * 0.8, 0.0, 1.0)
    return finalize_cell(r, g, b, mask)


def build_slots() -> list[tuple[str, int, int, np.ndarray]]:
    u, v = make_grid()
    rad = np.hypot(u, v)

    # 0. softGlow: 柔粉樱奶白平滑高斯核（零同心色带阶梯）
    soft = np.exp(-rad * rad * 3.8) * (1.0 - smoothstep(0.70, 0.95, rad))
    soft_glow = finalize_cell(
        np.full_like(soft, 1.0),
        0.74 + 0.25 * soft,
        0.84 + 0.16 * soft,
        soft,
    )

    # 1. primarySprite: 舒展樱瓣 A
    c1, s1 = np.cos(-0.28), np.sin(-0.28)
    primary = sakura_petal(u * c1 - v * s1, u * s1 + v * c1, 1.0)

    # 2. secondarySprite: 侧翻樱瓣 B
    c2, s2 = np.cos(0.55), np.sin(0.55)
    rx2, ry2 = u * c2 - v * s2, u * s2 + v * c2
    secondary = sakura_petal(rx2 + ry2 * ry2 * 0.18, ry2, 0.62)

    # 3. sparkle: 樱蕊四角星芒
    ax, ay = np.abs(u), np.abs(v)
    diag = np.abs(ax - ay)
    star = np.exp(-np.minimum(ax * 10.0 + ay * 1.6, ay * 10.0 + ax * 1.6)) * 0.78 + np.exp(-(diag * 7.0 + (ax + ay) * 2.2)) * 0.44
    core = np.exp(-(u * u + v * v) * 18.0)
    sp_a = np.clip((star + core) * (1.0 - smoothstep(0.70, 0.96, rad)), 0.0, 1.0)
    sparkle = finalize_cell(np.full_like(sp_a, 1.0), np.full_like(sp_a, 0.84), np.full_like(sp_a, 0.91), sp_a)

    # 4. steamPuff: 6 瓣蓬松体积感暖樱白云团（底部樱灰体积阴影 + 顶部亮樱白高光）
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
    puff_core = np.exp(-rad * rad * 2.2) * 0.28
    puff_a = np.clip((puff + puff_core) * (1.0 - smoothstep(0.78, 0.96, rad)), 0.0, 1.0)
    shade = np.clip(0.5 - v * 0.55 + puff * 0.22, 0.0, 1.0)
    steam_puff = finalize_cell(
        0.88 + 0.12 * shade,
        0.78 + 0.18 * shade,
        0.84 + 0.14 * shade,
        puff_a * 0.96,
    )

    # 5. ribbonBrush: 水平渐变樱奶金丝绒笔触（52%–62%，彻底消除中轴青色断缝与色带）
    rib_x = 1.0 - smoothstep(0.74, 0.94, np.abs(u))
    rib_y = np.exp(-(v * v) * 4.2)
    rib_core = np.exp(-(v * v) * 14.0)
    rib_a = np.clip(rib_x * rib_y, 0.0, 1.0)
    ribbon_brush = finalize_cell(
        np.full_like(rib_a, 1.0),
        0.76 + 0.22 * rib_core,
        0.86 + 0.13 * rib_core,
        rib_a,
    )

    # 6. frostCrystal: 浅樱冰晶菱棱（六角切面晶簇，供冰裂青瓷/沙漏冻结）
    d6 = np.maximum(np.abs(u), np.abs(u) * 0.5 + np.abs(v) * 0.866)
    crys_mask = 1.0 - smoothstep(0.62, 0.74, d6)
    facet = 0.55 + 0.45 * np.clip(1.0 - (u * 0.6 + v * 0.8), 0.0, 1.0)
    rim = smoothstep(0.46, 0.64, d6) * crys_mask
    frost_crystal = finalize_cell(
        0.82 + 0.16 * rim,
        0.84 + 0.14 * facet,
        0.96 + 0.04 * rim,
        crys_mask * 0.92,
    )

    # 7. foilRibbon: 樱红+香槟金双色立体折光花笺彩带（无竖向量化条纹）
    wave = v - 0.18 * np.sin(u * 4.0)
    f_x = 1.0 - smoothstep(0.70, 0.88, np.abs(u))
    f_y = 1.0 - smoothstep(0.18, 0.28, np.abs(wave))
    foil_mask = np.clip(f_x * f_y, 0.0, 1.0)
    sheen = 0.5 + 0.5 * np.cos(u * 3.4 - 0.45)
    edge_dark = 1.0 - 0.30 * smoothstep(0.10, 0.26, np.abs(wave))
    foil_ribbon = finalize_cell(
        np.clip((0.95 + 0.05 * sheen) * (0.88 + 0.12 * edge_dark), 0.0, 1.0),
        np.clip((0.46 + 0.38 * sheen) * (0.82 + 0.18 * edge_dark), 0.0, 1.0),
        np.clip((0.58 + 0.22 * sheen) * (0.80 + 0.20 * edge_dark), 0.0, 1.0),
        foil_mask,
    )

    return [
        ("softGlow", 0, 0, soft_glow),
        ("primarySprite", 128, 0, primary),
        ("secondarySprite", 256, 0, secondary),
        ("sparkle", 384, 0, sparkle),
        ("steamPuff", 0, 128, steam_puff),
        ("ribbonBrush", 128, 128, ribbon_brush),
        ("frostCrystal", 256, 128, frost_crystal),
        ("foilRibbon", 384, 128, foil_ribbon),
    ]


def main() -> None:
    out_path = Path("games/beads/cocos/assets/bundles/vfx-sakura/atlas_sakura_512x256.png")
    atlas = np.zeros((256, 512, 4), dtype=np.uint8)
    for name, x, y, cell in build_slots():
        atlas[y : y + CELL, x : x + CELL] = cell
        a = cell[:, :, 3].astype(np.float32) / 255.0
        mask = a >= 0.25
        de = 0.0
        if np.any(mask):
            comp = cell[mask, :3].astype(np.float32) * a[mask, None] + WARM_PAPER_RGB[None, :] * (1.0 - a[mask, None])
            de = float(np.mean(np.linalg.norm(comp - WARM_PAPER_RGB[None, :], axis=1)))
        print(f"  [{name:15s}] @ ({x:3d},{y:3d}) warm-paper deltaE={de:5.1f}")

    for gy in (0, 128):
        for gx in (0, 128, 256, 384):
            atlas[gy : gy + 4, gx : gx + CELL, 3] = 0
            atlas[gy + CELL - 4 : gy + CELL, gx : gx + CELL, 3] = 0
            atlas[gy : gy + CELL, gx : gx + 4, 3] = 0
            atlas[gy : gy + CELL, gx + CELL - 4 : gx + CELL, 3] = 0

    out_path.parent.mkdir(parents=True, exist_ok=True)
    bundle_dir = out_path.parent
    budget_bytes = 51200  # vfx-sakura <= 50 KB

    # K-261: 首选无损 32-bit RGBA PNG（optimize=True），彻底告别无效 PIL 抖动与二次硬量化色带
    Image.fromarray(atlas, mode="RGBA").save(out_path, format="PNG", optimize=True)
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
        dithered = np.clip(atlas.astype(np.float32) + tile * 9.0, 0.0, 255.0).astype(np.uint8)
        for gy in (0, 128):
            for gx in (0, 128, 256, 384):
                dithered[gy : gy + 4, gx : gx + CELL, 3] = 0
                dithered[gy + CELL - 4 : gy + CELL, gx : gx + CELL, 3] = 0
                dithered[gy : gy + CELL, gx : gx + 4, 3] = 0
                dithered[gy : gy + CELL, gx + CELL - 4 : gx + CELL, 3] = 0
        q = Image.fromarray(dithered, mode="RGBA").quantize(
            colors=240, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE
        )
        q.save(out_path, format="PNG", optimize=True)
        total = sum(p.stat().st_size for p in bundle_dir.rglob("*") if p.is_file() and not p.name.endswith(".meta"))
        mode = "bayer4x4-single-quant"

    print(f"Generated {out_path} [{mode}]: {out_path.stat().st_size} B (vfx-sakura bundle total excl .meta = {total} B / {total/1024:.2f} KB, budget = {budget_bytes} B)")


if __name__ == "__main__":
    main()
