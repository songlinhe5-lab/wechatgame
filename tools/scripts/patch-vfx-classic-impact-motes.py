#!/usr/bin/env python3
"""
《千面拼豆》午后工坊经典（vfx-classic）微距光学卡扣粒子精修脚本（WXG-T-1489）。
- 零随机数、零网络依赖（仅 numpy + Pillow）；
- 仅精修 2 个高频落子微尘格，逐像素保留其余 6 格：
  * (128, 0) primarySprite  : 精致切角拉丝金箔微片（八角切面菱片、暖金斜向高光 + 焦糖暗边承托，告别皱纸团）
  * (256, 0) secondarySprite: 精致手作琥珀木晶微屑（细长微弧切角晶粒、浅胡桃高光 + 深胡桃勾边，告别粗刨花）
- 强制全部 8 格四周 4px 绝对透明 + RGB 外溢；严格校验整包 ≤ 48 KB（49152 B，K-261）。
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
    out[out[:, :, 3] < 4, 3] = 0
    return bleed_rgb(out, passes=3)


def enforce_4px_border_zero(rgba: np.ndarray) -> None:
    for gy in (0, 128):
        for gx in (0, 128, 256, 384):
            cell = rgba[gy : gy + CELL, gx : gx + CELL]
            cell[:4, :, 3] = 0
            cell[-4:, :, 3] = 0
            cell[:, :4, 3] = 0
            cell[:, -4:, 3] = 0


def build_chamfered_gold_shard(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    """精致切角拉丝金箔微片（斜置多面菱片 + 奶油白金内脊 + 焦糖暗边承托）。"""
    ang = np.deg2rad(-28.0)
    ca, sa = np.cos(ang), np.sin(ang)
    rx = u * ca - v * sa
    ry = u * sa + v * ca

    # 切角菱形 SDF：六边形/切角钻石组合，在 9–15px 缩放下轮廓利落锐利
    ax, ay = np.abs(rx), np.abs(ry)
    d_diamond = (ax / 0.56) + (ay / 0.78) - 1.0
    d_chamfer_x = (ax - 0.44) / 0.25
    d_chamfer_y = (ay - 0.62) / 0.25
    sdf = np.maximum(d_diamond, np.maximum(d_chamfer_x, d_chamfer_y))

    aa = 0.045
    alpha = 1.0 - smoothstep(-aa, aa, sdf)

    # 双面光学折光：左上亮奶油白金，右下温润琥珀拉丝，外沿焦糖暗边承托（浅底绝不发白）
    facet = smoothstep(-0.08, 0.08, rx * 0.85 + ry * 0.35)
    brush = 0.96 + 0.04 * np.sin((rx * 18.0 + ry * 4.0) * 1.4)
    ridge = np.exp(-((rx * 0.9 + ry * 0.2 + 0.06) / 0.09) ** 2) * (1.0 - smoothstep(0.45, 0.72, ay))
    rim_dark = smoothstep(-0.18, -0.02, sdf)

    # 基础暖金 (亮面 → 暗面)
    r = (1.00 - 0.14 * facet) * brush
    g = (0.93 - 0.28 * facet) * brush
    b = (0.68 - 0.42 * facet) * brush

    # 奶油白金内高光脊
    r = r * (1.0 - ridge * 0.55) + 1.00 * (ridge * 0.55)
    g = g * (1.0 - ridge * 0.55) + 0.98 * (ridge * 0.55)
    b = b * (1.0 - ridge * 0.55) + 0.88 * (ridge * 0.55)

    # 外沿焦糖暗边承托
    r = r * (1.0 - rim_dark * 0.42) + 0.56 * (rim_dark * 0.42)
    g = g * (1.0 - rim_dark * 0.42) + 0.34 * (rim_dark * 0.42)
    b = b * (1.0 - rim_dark * 0.42) + 0.11 * (rim_dark * 0.42)

    return finalize_cell(r, g, b, alpha)


def build_amber_micro_chip(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    """精致手作琥珀微晶/细木微屑（细长微弧切角梭片 + 斜向高光 + 焦糖细边）。"""
    ang = np.deg2rad(34.0)
    ca, sa = np.cos(ang), np.sin(ang)
    rx = u * ca - v * sa
    ry = u * sa + v * ca

    # 极轻微的自然弯曲（不再是粗大卷曲刨花）
    bend = 0.08 * (ry * ry)
    bx = rx - bend

    # 纤细切角梭形 SDF（宽高比 ~1:3.2，9–15px 缩放下呈精致微屑）
    ax = np.abs(bx)
    ay = np.abs(ry)
    width_env = np.clip(1.0 - (ay / 0.82) ** 1.75, 0.0, 1.0)
    half_w = 0.05 + 0.19 * width_env
    d_side = (ax - half_w) / 0.22
    d_cap = (ay - 0.78) / 0.22
    sdf = np.maximum(d_side, d_cap)

    aa = 0.055
    alpha = 1.0 - smoothstep(-aa, aa, sdf)

    # 斜向受光（左上高光、右下焦糖）
    sun = np.clip(0.5 - (bx * 2.4 + ry * 0.45), 0.0, 1.0)
    grain = 0.95 + 0.05 * np.sin(ry * 22.0 + bx * 8.0)
    rim_dark = smoothstep(-0.22, -0.02, sdf)
    spec = np.exp(-((bx + 0.055) / 0.06) ** 2) * np.exp(-(ry / 0.42) ** 2)

    r = (0.76 + 0.24 * sun) * grain
    g = (0.52 + 0.34 * sun) * grain
    b = (0.26 + 0.36 * sun) * grain

    # 细高光
    r = r * (1.0 - spec * 0.48) + 1.00 * (spec * 0.48)
    g = g * (1.0 - spec * 0.48) + 0.96 * (spec * 0.48)
    b = b * (1.0 - spec * 0.48) + 0.84 * (spec * 0.48)

    # 深胡桃承边
    r = r * (1.0 - rim_dark * 0.46) + 0.42 * (rim_dark * 0.46)
    g = g * (1.0 - rim_dark * 0.46) + 0.24 * (rim_dark * 0.46)
    b = b * (1.0 - rim_dark * 0.46) + 0.09 * (rim_dark * 0.46)

    return finalize_cell(r, g, b, alpha)


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    atlas_path = repo_root / "games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png"
    src_img = Image.open(atlas_path).convert("RGBA")
    atlas = np.array(src_img, dtype=np.uint8)
    assert atlas.shape == (256, 512, 4), f"Unexpected atlas shape: {atlas.shape}"

    u, v = make_grid()
    patches = [
        ("primarySprite", 128, 0, build_chamfered_gold_shard(u, v)),
        ("secondarySprite", 256, 0, build_amber_micro_chip(u, v)),
    ]
    for name, x, y, cell in patches:
        atlas[y : y + CELL, x : x + CELL] = cell
        solid_px = int(np.sum(cell[:, :, 3] >= 64))
        print(f"  [patch {name:15s}] @ ({x:3d},{y:3d}) solid={solid_px}/{CELL * CELL} ({solid_px / (CELL * CELL) * 100:.1f}%)")

    enforce_4px_border_zero(atlas)

    bundle_dir = atlas_path.parent
    budget_bytes = 49152  # <= 48 KB hard target from vfx-workshop-classic-lab.test.ts

    Image.fromarray(atlas, mode="RGBA").save(atlas_path, format="PNG", optimize=True)
    total = sum(p.stat().st_size for p in bundle_dir.rglob("*") if p.is_file() and not p.name.endswith(".meta"))
    mode = "lossless-RGBA32"

    if total > budget_bytes:
        # K-261: 若无损超 48KB，先用确定性量化 + 4px 透明边硬吸附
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
        # Keep alpha crisp near edges
        dithered[dithered[:, :, 3] < 4, 3] = 0
        quant_method = getattr(getattr(Image, "Quantize", Image), "FASTOCTREE")
        dither_mode = getattr(getattr(Image, "Dither", Image), "NONE")
        q = Image.fromarray(dithered, mode="RGBA").quantize(
            colors=224, method=quant_method, dither=dither_mode
        )
        q.save(atlas_path, format="PNG", optimize=True)
        total = sum(p.stat().st_size for p in bundle_dir.rglob("*") if p.is_file() and not p.name.endswith(".meta"))
        mode = "indexed-224-bayer"

    print(f"Saved {atlas_path} ({mode}), atlas={atlas_path.stat().st_size} B, bundle={total} B / {budget_bytes} B")
    if total > budget_bytes:
        raise SystemExit(f"Bundle exceeded 48KB budget: {total} > {budget_bytes}")


if __name__ == "__main__":
    main()
