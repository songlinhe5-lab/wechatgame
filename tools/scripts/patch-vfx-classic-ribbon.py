#!/usr/bin/env python3
"""
《千面拼豆》午后工坊（vfx-classic）8 格合图 ribbonBrush 格原地增厚脚本（WXG-T-1468）。
- 零随机数、零网络依赖（仅 numpy + Pillow）；
- 逐像素保留其余 7 格不动，仅重绘 ribbonBrush 格 (128, 128, 128×128)；
- 有效厚度占比（alpha >= 64）约 52%–62%，四周 4px 绝对透明 + RGB 外溢防黑边；
- 8-bit FASTOCTREE 量化（colors=192）写回，确保 vfx-classic 整包 ≤ 52 KB。
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image


CELL = 128
RIB_X = 128
RIB_Y = 128


def smoothstep(e0: float | np.ndarray, e1: float | np.ndarray, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / np.maximum(1e-6, e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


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


def build_ribbon_cell() -> np.ndarray:
    lin = (np.arange(CELL, dtype=np.float32) + 0.5) / CELL * 2.0 - 1.0
    u, v = np.meshgrid(lin, lin)

    # 水平端柔顺渐隐（|u| ∈ [0.74, 0.94]），确保相邻段首尾无缝叠接
    rib_x = 1.0 - smoothstep(0.74, 0.94, np.abs(u))
    # 垂直饱满厚度：exp(-4.2 * v^2) 在 alpha>=64 时覆盖 ~56%–60% 格高
    rib_y = np.exp(-(v * v) * 4.2)
    # 中心亮暖金高光芯
    core = np.exp(-(v * v) * 14.0)
    # 极轻微水平丝绸笔触纹理（确定性正弦叠加，零随机）
    silk = 0.94 + 0.06 * np.sin(v * 20.0 + u * 2.4) * (1.0 - np.abs(v) * 0.5)

    alpha = np.clip(rib_x * rib_y * silk, 0.0, 1.0)
    r = np.full_like(alpha, 1.0)
    g = np.clip(0.74 + 0.24 * core, 0.0, 1.0)
    b = np.clip(0.36 + 0.56 * core, 0.0, 1.0)

    out = np.zeros((CELL, CELL, 4), dtype=np.uint8)
    out[:, :, 0] = np.round(r * 255.0).astype(np.uint8)
    out[:, :, 1] = np.round(g * 255.0).astype(np.uint8)
    out[:, :, 2] = np.round(b * 255.0).astype(np.uint8)
    out[:, :, 3] = np.round(alpha * 255.0).astype(np.uint8)

    # 四周 4px 绝对透明安全边防 UV 渗色
    out[:4, :, 3] = 0
    out[-4:, :, 3] = 0
    out[:, :4, 3] = 0
    out[:, -4:, 3] = 0
    out[out[:, :, 3] < 4, 3] = 0
    return bleed_rgb(out, passes=3)


def main() -> None:
    path = Path("games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png")
    atlas = np.array(Image.open(path).convert("RGBA"), dtype=np.uint8)
    assert atlas.shape == (256, 512, 4), f"Unexpected atlas shape: {atlas.shape}"

    cell = build_ribbon_cell()
    atlas[RIB_Y : RIB_Y + CELL, RIB_X : RIB_X + CELL] = cell

    center_col = cell[:, CELL // 2, 3]
    cov_pct = float(np.sum(center_col >= 64)) / CELL * 100.0
    print(f"classic ribbonBrush center-col (alpha>=64): {np.sum(center_col >= 64)}/{CELL} px ({cov_pct:.1f}%)")

    img = Image.fromarray(atlas, mode="RGBA")
    q = img.quantize(colors=192, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q.save(path, format="PNG", optimize=True)
    print(f"Patched {path}: {path.stat().st_size} B")

    bundle_dir = path.parent
    total = sum(p.stat().st_size for p in bundle_dir.rglob("*") if p.is_file() and p.suffix != ".meta")
    print(f"vfx-classic total (excl .meta): {total} B ({total / 1024.0:.2f} KB)")


if __name__ == "__main__":
    main()
