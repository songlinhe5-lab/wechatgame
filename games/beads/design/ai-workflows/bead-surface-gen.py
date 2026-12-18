#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
games/beads/design/ai-workflows/bead-surface-gen.py —— 珠面持续设计工具（Studio 参数化 + AI 生图转掩码）。

对齐生产管线规范（`export-cocos-textures.py` v1.1 / `export-cocos-textures-holeless.py` v1.0-holeless）：
- 尺寸：128×128 RGBA（512×512 4x 超采样 → LANCZOS 缩回 128 + SHAPE_RINGING_FLOOR=8 去振铃）
- 造型：与经典四棱亮面一致的圆角方轮廓（30dp 格径居中）：
  - 有孔（holed）：珠面 26dp、圆角 8dp、真透中心孔 ⌀12dp（含 1dp 孔边线与 0.25dp 羽化）
  - 无孔（holeless）：珠面 24dp、圆角 7dp、实心无孔
- 通道编码（`out = base * d + (1 - base) * l`, `alpha = shape`）：
  - R 通道：d（暗系数 0..1 → 0..255）
  - G 通道：l（亮系数 0..1 → 0..255）
  - B 通道：shape（珠体 alpha 0..255）
  - A 通道：恒 255（免疫 Cocos Trim）
- 同步产出 4 色（红/黄/蓝/绿）着色预览图 `preview-<style>.png`（含 holed + holeless 双行对照）。
"""
import argparse
import os
import subprocess
import sys
import numpy as np
from PIL import Image

def _repo_root(start):
    d = start
    while os.path.dirname(d) != d:
        if os.path.exists(os.path.join(d, "pnpm-workspace.yaml")):
            return d
        d = os.path.dirname(d)
    raise RuntimeError("找不到仓库根（pnpm-workspace.yaml）")


REPO = _repo_root(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_OUT = os.path.join(REPO, "games", "beads", "design", "art", "final", "assets", "beads", "tint-masks")
DASHSCOPE_SCRIPT = os.path.join(REPO, "games", "beads", "design", "ai-workflows", "dashscope-generate.py")

OUT = 128
SS = 4
RENDER = OUT * SS          # 512
CELL_DP = 30.0
PX = RENDER / CELL_DP      # px per dp
SHAPE_RINGING_FLOOR = 8

PREVIEW_COLORS = [
    (230, 75, 59),   # 红
    (242, 201, 76),  # 黄
    (59, 130, 246),  # 蓝
    (52, 168, 83),   # 绿
]

# 3 大风格 × 3 款预设（共 9 套表面材质，每套同时渲染 holed + holeless）
STUDIO_VARIANTS = {
    "jelly-v1": {"family": "jelly", "desc": "清透四棱果冻"},
    "jelly-v2": {"family": "jelly", "desc": "糖心渐变果冻"},
    "jelly-v3": {"family": "jelly", "desc": "冰晶多面果冻"},
    "pearl-v1": {"family": "pearl", "desc": "柔光丝绸珍珠"},
    "pearl-v2": {"family": "pearl", "desc": "贝壳虹彩珠光"},
    "pearl-v3": {"family": "pearl", "desc": "釉面瓷珠"},
    "matte-v1": {"family": "matte", "desc": "细腻磨砂四棱"},
    "matte-v2": {"family": "matte", "desc": "粉雾软陶哑光"},
    "matte-v3": {"family": "matte", "desc": "粗砾石膏磨砂"},
}

PRESETS = {
    "glossy": {"variant": "jelly-v1"},
    "jelly":  {"variant": "jelly-v1"},
    "pearl":  {"variant": "pearl-v1"},
    "matte":  {"variant": "matte-v1"},
}


def _smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _sd_rounded_box(px_dp, py_dp, half_dp, corner_dp):
    qx = np.abs(px_dp) - (half_dp - corner_dp)
    qy = np.abs(py_dp) - (half_dp - corner_dp)
    out_d = np.sqrt(np.maximum(qx, 0.0) ** 2 + np.maximum(qy, 0.0) ** 2)
    in_d = np.minimum(np.maximum(qx, qy), 0.0)
    return out_d + in_d - corner_dp


def _hash_noise(xx, yy, scale=1, seed=17):
    gx = (xx // scale).astype(np.int64)
    gy = (yy // scale).astype(np.int64)
    h = (gx * 374761393 + gy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFF).astype(np.float32) / 65535.0 - 0.5


def _build_geometry(holed: bool):
    """构建 512×512 dp 空间几何场：对齐经典四棱亮面（有孔 26dp/8dp+⌀12dp，无孔 24dp/7dp）。"""
    yy, xx = np.mgrid[0:RENDER, 0:RENDER]
    c = (RENDER - 1) / 2.0
    x_dp = (xx - c) / PX
    y_dp = (yy - c) / PX

    if holed:
        bead_dp, corner_dp = 26.0, 8.0
        hole_r_dp, hole_ring_dp = 6.0, 1.0
    else:
        bead_dp, corner_dp = 24.0, 7.0
        hole_r_dp, hole_ring_dp = 0.0, 0.0

    frame_dp = 1.0
    half_dp = bead_dp * 0.5
    sd_outer = _sd_rounded_box(x_dp, y_dp, half_dp, corner_dp)
    aa = 0.5 / PX
    outer_alpha = _smoothstep(aa, -aa, sd_outer)

    r_dp = np.sqrt(x_dp * x_dp + y_dp * y_dp)
    if holed:
        hole_alpha = _smoothstep(hole_r_dp - 0.25, hole_r_dp + 0.25, r_dp)
        shape = outer_alpha * hole_alpha
        # 孔边环权重（r ∈ [6.0, 7.0] dp）
        hole_ring_w = _smoothstep(hole_r_dp - 0.1, hole_r_dp + 0.3, r_dp) * (
            1.0 - _smoothstep(hole_r_dp + hole_ring_dp - 0.3, hole_r_dp + hole_ring_dp + 0.2, r_dp)
        )
    else:
        shape = outer_alpha
        hole_ring_w = np.zeros_like(shape)

    # 外框 1dp 权重（sd_outer ∈ [-1.0, 0.0]）
    frame_w = _smoothstep(-frame_dp - 0.2, -frame_dp + 0.2, sd_outer)

    # 归一化表面坐标（[-1, 1] 映射到珠体内部），保证有孔和无孔表面材质比例完全一致
    body_half = half_dp - frame_dp
    nx = np.clip(x_dp / body_half, -1.0, 1.0)
    ny = np.clip(y_dp / body_half, -1.0, 1.0)
    r_norm = np.sqrt(nx * nx + ny * ny)
    theta = np.arctan2(ny, nx)

    return {
        "xx": xx,
        "yy": yy,
        "nx": nx,
        "ny": ny,
        "r_norm": r_norm,
        "theta": theta,
        "sd_outer": sd_outer,
        "frame_w": frame_w,
        "hole_ring_w": hole_ring_w,
        "shape": shape,
        "holed": holed,
    }


def _evaluate_surface(geo, variant_name: str):
    """对给定几何场计算 (d, l) 通道，有孔/无孔共用同一套表面材质逻辑。"""
    nx, ny = geo["nx"], geo["ny"]
    r_norm = geo["r_norm"]
    theta = geo["theta"]
    xx, yy = geo["xx"], geo["yy"]
    frame_w = geo["frame_w"]
    hole_ring_w = geo["hole_ring_w"]

    # 统一主光源方向（左上角）
    lx, ly, lz = -0.58, -0.64, 0.50
    nz = np.sqrt(np.maximum(0.05, 1.0 - 0.65 * (nx * nx + ny * ny)))
    dot_smooth = np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)

    # 4 象限软棱面法线（与经典四棱同构：上/左/右/下）
    is_top = (ny <= nx) & (ny <= -nx)
    is_left = (nx < ny) & (ny <= -nx)
    is_right = (nx >= ny) & (ny > -nx)
    # 4 向亮度基值：上 1.0 / 左 0.62 / 右 0.78 / 下 0.28
    facet4 = np.where(is_top, 1.0, np.where(is_right, 0.78, np.where(is_left, 0.58, 0.24)))

    # ── 1. 水晶果冻 (jelly) ─────────────────────────────────────────────────
    if variant_name == "jelly-v1":
        # 清透四棱果冻：高透光底色 + 四棱折光 + 右下角次表面透亮暖晕 + 左上锐利玻璃高光
        d = 0.84 + 0.16 * (0.5 * facet4 + 0.5 * dot_smooth)
        # 右下角次表面透射光晕（果冻内部聚光）
        sss = np.exp(-(((nx - 0.26) ** 2 + (ny - 0.28) ** 2) / (2.0 * 0.38 ** 2))) * 0.22
        # 左上锐利玻璃高光
        spec = np.exp(-(((nx + 0.36) ** 2 + (ny + 0.38) ** 2) / (2.0 * 0.16 ** 2))) * 0.62
        # 内缘折光亮边
        rim = _smoothstep(-1.8, -0.9, geo["sd_outer"]) * (1.0 - frame_w) * 0.16
        l = np.clip(sss + spec + rim + 0.10 * (dot_smooth ** 3), 0.0, 0.72)
        frame_d, frame_l = 0.62, 0.18
        hole_d, hole_l = 0.54, 0.12

    elif variant_name == "jelly-v2":
        # 糖心渐变果冻：无硬棱线软糖穹顶 + 中心/右下糖心透亮 + 左上双点湿润高光
        d = 0.80 + 0.20 * dot_smooth
        # 右下糖心聚光
        gummy_core = np.exp(-(((nx - 0.16) ** 2 + (ny - 0.20) ** 2) / (2.0 * 0.45 ** 2))) * 0.26
        # 主水滴高光（左上斜椭圆）
        u = (nx + 0.34) * 0.707 + (ny + 0.34) * 0.707
        v = -(nx + 0.34) * 0.707 + (ny + 0.34) * 0.707
        spec1 = np.exp(-(u ** 2 / (2.0 * 0.11 ** 2) + v ** 2 / (2.0 * 0.22 ** 2))) * 0.72
        # 副反光点
        spec2 = np.exp(-(((nx + 0.06) ** 2 + (ny + 0.50) ** 2) / (2.0 * 0.06 ** 2))) * 0.45
        l = np.clip(gummy_core + spec1 + spec2, 0.0, 0.78)
        frame_d, frame_l = 0.64, 0.22
        hole_d, hole_l = 0.56, 0.14

    elif variant_name == "jelly-v3":
        # 冰晶多面果冻：8 向宝石切面折光 + 细腻镜面高光与晶棱线
        sector8 = np.floor((theta + np.pi) / (np.pi / 4.0))
        ang_mid = (sector8 + 0.5) * (np.pi / 4.0) - np.pi
        fnx = np.cos(ang_mid) * 0.28 + nx * 0.72
        fny = np.sin(ang_mid) * 0.28 + ny * 0.72
        fnz = np.sqrt(np.maximum(0.05, 1.0 - 0.6 * (fnx * fnx + fny * fny)))
        fdot = np.clip(fnx * lx + fny * ly + fnz * lz, 0.0, 1.0)
        # 内外两层切面（中心台面 vs 外围斜切面）
        table = _smoothstep(0.64, 0.58, r_norm)
        crystal = 0.72 * fdot + 0.28 * (table * dot_smooth + (1.0 - table) * 0.65)
        d = 0.78 + 0.22 * crystal
        spec = (fdot ** 10) * 0.52 + np.exp(-(((nx + 0.34) ** 2 + (ny + 0.36) ** 2) / (2.0 * 0.14 ** 2))) * 0.36
        # 8 向切面棱线微亮
        seam = np.exp(-((np.abs(np.sin(theta * 4.0))) ** 2) / 0.005) * (1.0 - table * 0.7) * 0.16
        l = np.clip(spec + seam, 0.0, 0.72)
        frame_d, frame_l = 0.58, 0.16
        hole_d, hole_l = 0.50, 0.10

    # ── 2. 珍珠贝母 (pearl) ─────────────────────────────────────────────────
    elif variant_name == "pearl-v1":
        # 柔光丝绸珍珠：温润球面渐变 + 宽丝绸高光带 + 边缘菲涅尔珠光反光
        d = 0.70 + 0.30 * (dot_smooth ** 0.75)
        # 宽丝绸高光
        satin = (dot_smooth ** 3.2) * 0.50
        # 边缘柔和菲涅尔反光
        fresnel = (np.clip(r_norm, 0.0, 1.0) ** 2.6) * 0.20 * (0.4 + 0.6 * dot_smooth)
        l = np.clip(satin + fresnel, 0.0, 0.62)
        frame_d, frame_l = 0.62, 0.16
        hole_d, hole_l = 0.50, 0.08

    elif variant_name == "pearl-v2":
        # 贝壳虹彩珠光：斜向天然贝母流光纹 + 偏心双层珠光晕
        nacre_wave = np.sin((nx * 3.8 + ny * 2.6) + 0.7 * np.sin(nx * 2.4 - ny * 3.1)) * 0.022
        d = np.clip(0.74 + 0.26 * dot_smooth + nacre_wave, 0.60, 1.0)
        # 主珠光（左上偏心）
        glow1 = np.exp(-(((nx + 0.30) ** 2 + (ny + 0.30) ** 2) / (2.0 * 0.26 ** 2))) * 0.46
        # 对角次珠光回弹（贝母虹彩感）
        glow2 = np.exp(-(((nx - 0.30) ** 2 + (ny - 0.28) ** 2) / (2.0 * 0.28 ** 2))) * 0.22
        l = np.clip(glow1 + glow2 + np.maximum(0.0, nacre_wave) * 1.4, 0.0, 0.64)
        frame_d, frame_l = 0.60, 0.14
        hole_d, hole_l = 0.48, 0.08

    elif variant_name == "pearl-v3":
        # 釉面瓷珠：整体偏亮高张力曲面 + 左上饱满椭圆高光 + 极干净暗部过渡
        d = 0.78 + 0.22 * (dot_smooth ** 0.65)
        u = (nx + 0.30) * 0.707 + (ny + 0.32) * 0.707
        v = -(nx + 0.30) * 0.707 + (ny + 0.32) * 0.707
        glaze_spec = np.exp(-(u ** 2 / (2.0 * 0.16 ** 2) + v ** 2 / (2.0 * 0.28 ** 2))) * 0.58
        soft_fill = (dot_smooth ** 1.8) * 0.14
        l = np.clip(glaze_spec + soft_fill, 0.0, 0.66)
        frame_d, frame_l = 0.64, 0.18
        hole_d, hole_l = 0.52, 0.10

    # ── 3. 磨砂哑光 (matte) ─────────────────────────────────────────────────
    elif variant_name == "matte-v1":
        # 细腻磨砂四棱：保留四棱微刻面，打散锐利高光 + 细密微米级磨砂颗粒
        grain = _hash_noise(xx, yy, scale=2, seed=31) * 0.075
        d = np.clip(0.56 + 0.40 * (0.62 * facet4 + 0.38 * dot_smooth) + grain, 0.40, 1.0)
        # 极柔和漫反射提亮，无镜面高光点
        l = np.clip(0.11 * (dot_smooth ** 1.3) + grain * 0.35, 0.0, 0.16)
        frame_d, frame_l = 0.46, 0.04
        hole_d, hole_l = 0.40, 0.02

    elif variant_name == "matte-v2":
        # 粉雾软陶哑光：柔和圆枕曲面 + 极低高光反差 + 丝绒微颗粒
        grain = _hash_noise(xx, yy, scale=2, seed=53) * 0.06
        d = np.clip(0.60 + 0.34 * (dot_smooth ** 0.85) + grain, 0.46, 1.0)
        l = np.clip(0.08 * dot_smooth + grain * 0.25, 0.0, 0.12)
        frame_d, frame_l = 0.48, 0.03
        hole_d, hole_l = 0.42, 0.02

    elif variant_name == "matte-v3":
        # 粗砾石膏磨砂：明显粗微粒质感 + 较高漫反射对比 + 硬朗倒角
        grain_coarse = _hash_noise(xx, yy, scale=4, seed=79) * 0.13
        grain_fine = _hash_noise(xx, yy, scale=2, seed=97) * 0.05
        d = np.clip(0.50 + 0.46 * dot_smooth + grain_coarse + grain_fine, 0.36, 1.0)
        l = np.clip(0.14 * (dot_smooth ** 1.5) + grain_coarse * 0.45, 0.0, 0.20)
        frame_d, frame_l = 0.42, 0.04
        hole_d, hole_l = 0.38, 0.02

    else:
        raise ValueError(f"未知变体: {variant_name}")

    # 融合外框 1dp 与孔边环 1dp
    d = d * (1.0 - frame_w) + (frame_d + 0.14 * dot_smooth) * frame_w
    l = l * (1.0 - frame_w) + (frame_l * dot_smooth) * frame_w

    d = d * (1.0 - hole_ring_w) + hole_d * hole_ring_w
    l = l * (1.0 - hole_ring_w) + hole_l * hole_ring_w

    return np.clip(d, 0.0, 1.0), np.clip(l, 0.0, 1.0)


def _downsample_and_save(d_hi, l_hi, shape_hi, out_path, ref_mask_path=None):
    """512×512 → LANCZOS ÷4 → 128×128，并与经典四棱基准 mask 的 B(shape) 通道逐像素对齐。"""
    hi = np.zeros((RENDER, RENDER, 4), dtype=np.uint8)
    hi[..., 0] = np.clip(np.round(d_hi * 255.0), 0, 255).astype(np.uint8)
    hi[..., 1] = np.clip(np.round(l_hi * 255.0), 0, 255).astype(np.uint8)
    hi[..., 2] = np.clip(np.round(shape_hi * 255.0), 0, 255).astype(np.uint8)
    hi[..., 3] = 255

    lanczos = getattr(Image, "Resampling", Image).LANCZOS
    im_128 = Image.fromarray(hi, "RGBA").resize((OUT, OUT), lanczos)
    arr = np.array(im_128, dtype=np.uint8)
    if ref_mask_path and os.path.exists(ref_mask_path):
        ref_b = np.array(Image.open(ref_mask_path).convert("RGBA"), dtype=np.uint8)[..., 2]
        arr[..., 2] = ref_b
        outside = ref_b == 0
        arr[..., 0][outside] = 0
        arr[..., 1][outside] = 0
    else:
        b = arr[..., 2]
        arr[..., 2] = np.where(b <= SHAPE_RINGING_FLOOR, 0, b)
    arr[..., 3] = 255
    Image.fromarray(arr, "RGBA").save(out_path)


def _tint_tile(mask_path, base_rgb):
    arr = np.array(Image.open(mask_path).convert("RGBA"), dtype=np.float32) / 255.0
    d = arr[..., 0:1]
    l = arr[..., 1:2]
    shape = arr[..., 2]
    base = np.array(base_rgb, dtype=np.float32)[None, None, :] / 255.0
    # 生产合成式：out = base * d + (1 - base) * l
    rgb = base * d + (1.0 - base) * l
    tile = np.zeros((OUT, OUT, 4), dtype=np.uint8)
    tile[..., :3] = np.clip(rgb * 255.0, 0, 255).astype(np.uint8)
    tile[..., 3] = np.clip(shape * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(tile, "RGBA")


def render_preview(holed_path, out_path, holeless_path=None):
    pad = 16
    rows = 2 if holeless_path and os.path.exists(holeless_path) else 1
    w = pad + (OUT + pad) * len(PREVIEW_COLORS)
    h = pad + (OUT + pad) * rows
    canvas = Image.new("RGBA", (w, h), (107, 61, 27, 255))
    paths = [holed_path] + ([holeless_path] if rows == 2 else [])
    for row_idx, p in enumerate(paths):
        for col_idx, base_rgb in enumerate(PREVIEW_COLORS):
            tile = _tint_tile(p, base_rgb)
            canvas.paste(tile, (pad + col_idx * (OUT + pad), pad + row_idx * (OUT + pad)), tile)
    canvas.save(out_path)


def run_studio(args):
    variant = args.variant or PRESETS[args.preset]["variant"]
    os.makedirs(args.out_dir, exist_ok=True)
    holed_p = os.path.join(args.out_dir, f"bead-{args.style}-holed-tint-128-mask.png")
    holeless_p = os.path.join(args.out_dir, f"bead-{args.style}-holeless-tint-128-mask.png")
    preview_p = os.path.join(args.out_dir, f"preview-{args.style}.png")

    geo_h = _build_geometry(holed=True)
    d_h, l_h = _evaluate_surface(geo_h, variant)
    _downsample_and_save(d_h, l_h, geo_h["shape"], holed_p)

    geo_s = _build_geometry(holed=False)
    d_s, l_s = _evaluate_surface(geo_s, variant)
    _downsample_and_save(d_s, l_s, geo_s["shape"], holeless_p)

    render_preview(holed_p, preview_p, holeless_p)
    print(f"Studio 导出完成 ({variant}):\n  holed:    {holed_p}\n  holeless: {holeless_p}\n  preview:  {preview_p}")


def _extract_from_ai_image(src_path, style, out_dir):
    im = Image.open(src_path).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    has_alpha = arr[..., 3].min() < 250
    if has_alpha:
        mask = arr[..., 3] > 24
    else:
        corners = np.array([arr[4, 4, :3], arr[4, -5, :3], arr[-5, 4, :3], arr[-5, -5, :3]])
        bg_rgb = np.median(corners, axis=0)
        bg_dist = np.linalg.norm(arr[..., :3] - bg_rgb, axis=2)
        mask = bg_dist > 14.0

    ys, xs = np.where(mask)
    if len(xs) == 0:
        raise SystemExit(f"未能从原图分割出珠体主体: {src_path}")
    x0, x1 = xs.min(), xs.max() + 1
    y0, y1 = ys.min(), ys.max() + 1
    side = max(x1 - x0, y1 - y0)
    pad = int(side * 0.08)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    half = side // 2 + pad
    lanczos = getattr(Image, "Resampling", Image).LANCZOS
    crop = im.crop((cx - half, cy - half, cx + half, cy + half)).resize((RENDER, RENDER), lanczos)

    c_arr = np.array(crop, dtype=np.float32) / 255.0
    lum = 0.299 * c_arr[..., 0] + 0.587 * c_arr[..., 1] + 0.114 * c_arr[..., 2]

    geo_h = _build_geometry(holed=True)
    geo_s = _build_geometry(holed=False)
    # 只统计内部主体（排除最外 1.2dp 边缘防白底干扰）
    inner_body = (geo_h["shape"] > 0.5) & (geo_h["sd_outer"] < -1.2)
    lo, hi = np.percentile(lum[inner_body], [4, 97])
    norm_lum = np.clip((lum - lo) / max(1e-3, hi - lo), 0.0, 1.0)
    d_val = np.clip(0.48 + 0.52 * (norm_lum / 0.68), 0.48, 1.0)
    l_val = np.clip((norm_lum - 0.64) / 0.36 * 0.56, 0.0, 0.64)

    # 统一外框 1dp 与孔边环 1dp，彻底消除 AI 白底/投影边缘溢色
    dot_edge = np.clip(geo_h["nx"] * -0.55 + geo_h["ny"] * -0.65 + 0.45, 0.0, 1.0)
    fw = geo_h["frame_w"]
    d_val = d_val * (1.0 - fw) + (0.54 + 0.14 * dot_edge) * fw
    l_val = l_val * (1.0 - fw) + (0.12 * dot_edge) * fw

    hrw = geo_h["hole_ring_w"]
    d_holed = d_val * (1.0 - hrw) + 0.46 * hrw
    l_holed = l_val * (1.0 - hrw) + 0.06 * hrw

    # 无孔版：按 24/26 比例缩放表面肌理以匹配 24dp 无孔轮廓，并在 24dp 外缘施加 1dp 外框
    c = (RENDER - 1) / 2.0
    yy, xx = np.mgrid[0:RENDER, 0:RENDER]
    # 将 24dp 坐标反向映射到 26dp 采样坐标，使无孔珠表面完整缩小到 24dp
    scale_24_26 = 26.0 / 24.0
    sx_s = np.clip(np.round(c + (xx - c) * scale_24_26).astype(np.int32), 0, RENDER - 1)
    sy_s = np.clip(np.round(c + (yy - c) * scale_24_26).astype(np.int32), 0, RENDER - 1)
    d_base_s = d_val[sy_s, sx_s]
    l_base_s = l_val[sy_s, sx_s]

    r_dp = np.sqrt(((xx - c) / PX) ** 2 + ((yy - c) / PX) ** 2)
    ring_mask = (r_dp >= 7.0) & (r_dp <= 9.6)
    from PIL import ImageFilter
    d_low = np.array(Image.fromarray(np.clip(d_base_s * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), dtype=np.float32) / 255.0
    l_low = np.array(Image.fromarray(np.clip(l_base_s * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), dtype=np.float32) / 255.0
    d_hi_freq = d_base_s - d_low
    l_hi_freq = l_base_s - l_low
    p_d = d_hi_freq[76:136, 200:312] * 0.42
    p_l = l_hi_freq[76:136, 200:312] * 0.42
    tile_d = p_d[yy % p_d.shape[0], xx % p_d.shape[1]]
    tile_l = p_l[yy % p_l.shape[0], xx % p_l.shape[1]]
    d_ring_mean = float(np.mean(d_base_s[ring_mask]))
    l_ring_mean = float(np.mean(l_base_s[ring_mask]))
    grad = np.clip(((-geo_s["nx"] * 0.55 - geo_s["ny"] * 0.65) + 0.35) * 0.12, -0.06, 0.09)
    d_fill = np.clip(d_ring_mean + grad + tile_d, 0.48, 1.0)
    l_fill = np.clip(l_ring_mean + grad * 0.5 + tile_l, 0.0, 0.60)
    center_w = _smoothstep(7.4, 5.6, r_dp)
    d_holeless = d_base_s * (1.0 - center_w) + d_fill * center_w
    l_holeless = l_base_s * (1.0 - center_w) + l_fill * center_w

    # 在无孔 24dp 自身外缘施加 1dp 外框（不再沿用 26dp 外框）
    dot_edge_s = np.clip(geo_s["nx"] * -0.55 + geo_s["ny"] * -0.65 + 0.45, 0.0, 1.0)
    fw_s = geo_s["frame_w"]
    d_holeless = d_holeless * (1.0 - fw_s) + (0.54 + 0.14 * dot_edge_s) * fw_s
    l_holeless = l_holeless * (1.0 - fw_s) + (0.12 * dot_edge_s) * fw_s

    os.makedirs(out_dir, exist_ok=True)
    holed_p = os.path.join(out_dir, f"bead-{style}-holed-tint-128-mask.png")
    holeless_p = os.path.join(out_dir, f"bead-{style}-holeless-tint-128-mask.png")
    preview_p = os.path.join(out_dir, f"preview-{style}.png")

    ref_holed = os.path.join(REPO, "games", "beads", "cocos", "assets", "textures", "bead-hole-tint-128-mask.png")
    ref_holeless = os.path.join(REPO, "games", "beads", "cocos", "assets", "textures", "bead-holeless-tint-128-mask.png")
    _downsample_and_save(d_holed, l_holed, geo_h["shape"], holed_p, ref_mask_path=ref_holed)
    _downsample_and_save(d_holeless, l_holeless, geo_s["shape"], holeless_p, ref_mask_path=ref_holeless)
    render_preview(holed_p, preview_p, holeless_p)
    print(f"AI 掩码提取完成:\n  holed:    {holed_p}\n  holeless: {holeless_p}\n  preview:  {preview_p}")


def run_ai(args):
    src = args.src
    if not src:
        if not args.prompt:
            raise SystemExit("AI 模式需提供 --prompt 或 --src")
        full_prompt = (
            f"单个圆角正方形俯视拼豆珠子，纯白背景(#FFFFFF)，居中占比75%，正中间有清晰圆孔，"
            f"纯中性浅灰白色材质以突出表面质感：{args.prompt}，无文字，无多余装饰，3D微距写实光照"
        )
        cmd = [
            sys.executable, DASHSCOPE_SCRIPT,
            "--profile", "token-plan",
            "--model", args.model,
            "--size", "1024*1024",
            "--seed", str(args.seed),
            "--text", full_prompt,
        ]
        subprocess.run(cmd, check=True)
        slug = args.model.replace(".", "").replace("-", "_") + ".png"
        raw_out = os.path.join(REPO, "temp", "dashscope-out", "custom", slug)
        os.makedirs(args.out_dir, exist_ok=True)
        src = os.path.join(args.out_dir, f"raw-ai-{args.style}-s{args.seed}.png")
        os.replace(raw_out, src)
    _extract_from_ai_image(src, args.style, args.out_dir)


def main():
    p = argparse.ArgumentParser(description="珠面持续设计工具（对齐经典四棱亮面造型与生产 R=d/G=l/B=shape 编码）")
    p.add_argument("--mode", choices=["studio", "ai", "preview", "batch-all"], required=True)
    p.add_argument("--style", default="", help="珠面 styleId（如 jelly-v1 / pearl-v2 / matte-v3）")
    p.add_argument("--out-dir", default=DEFAULT_OUT)
    p.add_argument("--preset", choices=list(PRESETS.keys()), default="glossy")
    p.add_argument("--variant", choices=list(STUDIO_VARIANTS.keys()), default=None)
    p.add_argument("--prompt", default="", help="AI 珠面材质描述")
    p.add_argument("--src", default="", help="已有 AI 原画路径")
    p.add_argument("--model", default="qwen-image-3.0-pro")
    p.add_argument("--seed", type=int, default=42)
    args = p.parse_args()

    if args.mode == "batch-all":
        for v_name in STUDIO_VARIANTS:
            args.style = v_name
            args.variant = v_name
            run_studio(args)
    elif args.mode == "studio":
        if not args.style:
            raise SystemExit("studio 模式需要 --style")
        run_studio(args)
    elif args.mode == "ai":
        if not args.style:
            raise SystemExit("ai 模式需要 --style")
        run_ai(args)
    else:
        if not args.style:
            raise SystemExit("preview 模式需要 --style")
        holed_p = os.path.join(args.out_dir, f"bead-{args.style}-holed-tint-128-mask.png")
        holeless_p = os.path.join(args.out_dir, f"bead-{args.style}-holeless-tint-128-mask.png")
        preview_p = os.path.join(args.out_dir, f"preview-{args.style}.png")
        render_preview(holed_p, preview_p, holeless_p)
        print(f"预览已生成: {preview_p}")


if __name__ == "__main__":
    main()
