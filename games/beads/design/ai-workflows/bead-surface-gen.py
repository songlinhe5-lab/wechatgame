#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
games/beads/design/ai-workflows/bead-surface-gen.py —— 珠面持续设计工具（Studio 参数化 + AI 生图转掩码）。

输出规范（对齐 `bead-hole-tint-128-mask.png`）：
- 尺寸：128×128 RGBA
- R 通道：高光 / 受光强度（0..255）
- G 通道：凹陷 / 阴影强度（0..120）
- B 通道：珠体 alpha（holed 中孔为 0，holeless 实心为 255，珠外为 0）
- A 通道：恒 255
- 同步产出 4 色（红/黄/蓝/绿）着色预览图 `preview-<style>.png`，便于直接目视验收。

用法示例：
  # 1) Studio 参数化设计（零网络、零费用、即时迭代）
  python3 games/beads/design/ai-workflows/bead-surface-gen.py \
      --mode studio --style crystal --preset jelly --spec-pow 14 --facet 6

  # 2) AI 生图设计（调用 Token Plan qwen-image-3.0-pro 生成高清珠面原画并自动提取通道）
  python3 games/beads/design/ai-workflows/bead-surface-gen.py \
      --mode ai --style amber --prompt "晶莹琥珀质感" --seed 42

  # 3) 从已有 AI 原画图提取通道
  python3 games/beads/design/ai-workflows/bead-surface-gen.py \
      --mode ai --style amber --src path/to/raw.png

  # 4) 对已有掩码做 4 色着色预览
  python3 games/beads/design/ai-workflows/bead-surface-gen.py \
      --mode preview --style matte
"""
import argparse
import os
import subprocess
import sys
import numpy as np
from PIL import Image, ImageFilter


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

PRESETS = {
    "glossy": {"spec_pow": 8.0, "spec_amp": 0.78, "pit_amp": 0.30, "ring_w": 0.0, "facet": 4},
    "matte":  {"spec_pow": 2.0, "spec_amp": 0.25, "pit_amp": 0.42, "ring_w": 0.0, "facet": 0},
    "jelly":  {"spec_pow": 12.0, "spec_amp": 0.96, "pit_amp": 0.20, "ring_w": 0.08, "facet": 6},
    "pearl":  {"spec_pow": 5.0, "spec_amp": 0.72, "pit_amp": 0.28, "ring_w": 0.14, "facet": 0},
    "wood":   {"spec_pow": 3.0, "spec_amp": 0.35, "pit_amp": 0.48, "ring_w": 0.0, "facet": 0},
}

PREVIEW_COLORS = [
    (230, 75, 59),   # 红
    (242, 201, 76),  # 黄
    (59, 130, 246),  # 蓝
    (52, 168, 83),   # 绿
]


def _save_mask(lit, pit, b_mask, path):
    rgba = np.zeros((128, 128, 4), dtype=np.uint8)
    rgba[..., 0] = np.clip(lit * b_mask * 255.0, 0, 255).astype(np.uint8)
    rgba[..., 1] = np.clip(pit * b_mask * 120.0, 0, 120).astype(np.uint8)
    rgba[..., 2] = np.clip(b_mask * 255.0, 0, 255).astype(np.uint8)
    rgba[..., 3] = 255
    Image.fromarray(rgba, "RGBA").save(path)


def render_preview(holed_path, out_path):
    arr = np.array(Image.open(holed_path).convert("RGBA"), dtype=np.float32) / 255.0
    lit = arr[..., 0]
    pit = arr[..., 1]
    alpha = arr[..., 2]
    pad = 16
    cell = 128
    canvas = Image.new("RGBA", (pad + (cell + pad) * len(PREVIEW_COLORS), cell + pad * 2), (107, 61, 27, 255))
    for i, base_rgb in enumerate(PREVIEW_COLORS):
        base = np.array(base_rgb, dtype=np.float32) / 255.0
        # 模拟运行时 tintFx：受光向白插值、背光向深色压暗
        rgb = base[None, None, :] * (0.55 + 0.65 * lit[..., None]) + np.maximum(0.0, lit[..., None] - 0.72) * 0.85
        rgb = rgb * (1.0 - 0.45 * pit[..., None])
        rgb = np.clip(rgb * 255.0, 0, 255).astype(np.uint8)
        tile = np.zeros((cell, cell, 4), dtype=np.uint8)
        tile[..., :3] = rgb
        tile[..., 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
        bead_im = Image.fromarray(tile, "RGBA")
        canvas.paste(bead_im, (pad + i * (cell + pad), pad), bead_im)
    canvas.save(out_path)


def run_studio(args):
    preset = PRESETS[args.preset]
    spec_pow = args.spec_pow if args.spec_pow is not None else preset["spec_pow"]
    spec_amp = args.spec_amp if args.spec_amp is not None else preset["spec_amp"]
    pit_amp = args.pit_amp if args.pit_amp is not None else preset["pit_amp"]
    ring_w = args.ring_w if args.ring_w is not None else preset["ring_w"]
    facet = args.facet if args.facet is not None else preset["facet"]
    hole_ratio = args.hole_ratio

    N = 128
    yy, xx = np.mgrid[0:N, 0:N]
    cx = cy = (N - 1) / 2.0
    dx = (xx - cx) / 52.0
    dy = (yy - cy) / 52.0
    r = np.sqrt(dx * dx + dy * dy)
    theta = np.arctan2(dy, dx)

    outer_alpha = np.clip((1.0 - r) * 26.0, 0.0, 1.0)
    hole_alpha = np.clip((r - hole_ratio) * 26.0, 0.0, 1.0)

    nx = np.clip(dx, -1.0, 1.0)
    ny = np.clip(dy, -1.0, 1.0)
    nz = np.sqrt(np.maximum(0.0, 1.0 - nx * nx - ny * ny))
    if facet > 0:
        # 离散棱面调制法线，产生晶面/四棱刻面感
        sector = np.cos(theta * facet) * 0.14
        nx = np.clip(nx + sector * dx, -1.0, 1.0)
        ny = np.clip(ny + sector * dy, -1.0, 1.0)
    dot = np.clip(nx * -0.55 + ny * -0.65 + nz * 0.52, 0.0, 1.0)

    lit = 0.44 + 0.36 * dot + spec_amp * (dot ** spec_pow)
    if ring_w > 0:
        ring = np.exp(-((r - 0.78) ** 2) / (2.0 * (ring_w * 0.5) ** 2)) * 0.18
        lit = lit + ring
    lit = np.clip(lit, 0.0, 1.0)
    pit = np.clip(pit_amp * (1.0 - dot), 0.0, 1.0)

    os.makedirs(args.out_dir, exist_ok=True)
    holed_p = os.path.join(args.out_dir, f"bead-{args.style}-holed-tint-128-mask.png")
    holeless_p = os.path.join(args.out_dir, f"bead-{args.style}-holeless-tint-128-mask.png")
    preview_p = os.path.join(args.out_dir, f"preview-{args.style}.png")

    _save_mask(lit, pit, outer_alpha * hole_alpha, holed_p)
    _save_mask(lit, pit, outer_alpha, holeless_p)
    render_preview(holed_p, preview_p)
    print(f"Studio 导出完成:\n  holed:    {holed_p}\n  holeless: {holeless_p}\n  preview:  {preview_p}")


def _extract_from_ai_image(src_path, style, out_dir, hole_ratio):
    im = Image.open(src_path).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    # 兼容白底图（RGB 接近 255）或透明底图
    has_alpha = arr[..., 3].min() < 250
    if has_alpha:
        mask = arr[..., 3] > 24
    else:
        bg_dist = np.linalg.norm(arr[..., :3] - 255.0, axis=2)
        mask = bg_dist > 22.0

    ys, xs = np.where(mask)
    if len(xs) == 0:
        raise SystemExit(f"未能从原图分割出珠体主体: {src_path}")
    x0, x1 = xs.min(), xs.max() + 1
    y0, y1 = ys.min(), ys.max() + 1
    side = max(x1 - x0, y1 - y0)
    pad = int(side * 0.10)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    half = side // 2 + pad
    crop = im.crop((cx - half, cy - half, cx + half, cy + half)).resize((128, 128), Image.Resampling.LANCZOS)

    c_arr = np.array(crop, dtype=np.float32) / 255.0
    lum = 0.299 * c_arr[..., 0] + 0.587 * c_arr[..., 1] + 0.114 * c_arr[..., 2]

    N = 128
    yy, xx = np.mgrid[0:N, 0:N]
    r = np.sqrt(((xx - 63.5) / 52.0) ** 2 + ((yy - 63.5) / 52.0) ** 2)
    outer_alpha = np.clip((1.0 - r) * 26.0, 0.0, 1.0)
    hole_alpha = np.clip((r - hole_ratio) * 26.0, 0.0, 1.0)

    # 归一化亮度到 [0.25, 1.0] 作为高光浮雕 R 通道，暗部反转为凹陷 G 通道
    body = outer_alpha > 0.2
    lo, hi = np.percentile(lum[body], [5, 98])
    lit = np.clip((lum - lo) / max(1e-3, hi - lo), 0.0, 1.0)
    lit = np.clip(0.32 + 0.68 * lit, 0.0, 1.0)
    pit = np.clip(0.45 * (1.0 - lit), 0.0, 1.0)

    os.makedirs(out_dir, exist_ok=True)
    holed_p = os.path.join(out_dir, f"bead-{style}-holed-tint-128-mask.png")
    holeless_p = os.path.join(out_dir, f"bead-{style}-holeless-tint-128-mask.png")
    preview_p = os.path.join(out_dir, f"preview-{style}.png")

    _save_mask(lit, pit, outer_alpha * hole_alpha, holed_p)
    _save_mask(lit, pit, outer_alpha, holeless_p)
    render_preview(holed_p, preview_p)
    print(f"AI 掩码提取完成:\n  holed:    {holed_p}\n  holeless: {holeless_p}\n  preview:  {preview_p}")


def run_ai(args):
    src = args.src
    if not src:
        if not args.prompt:
            raise SystemExit("AI 模式需提供 --prompt 或 --src")
        full_prompt = (
            f"单个正圆俯视拼豆珠子，纯白背景(#FFFFFF)，居中占比75%，正中间有清晰圆孔，"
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
    _extract_from_ai_image(src, args.style, args.out_dir, args.hole_ratio)


def main():
    p = argparse.ArgumentParser(description="珠面持续设计工具（Studio 参数化 + AI 生图转 128×128 tint 掩码）")
    p.add_argument("--mode", choices=["studio", "ai", "preview"], required=True)
    p.add_argument("--style", required=True, help="珠面 styleId（如 matte / jelly / pearl / amber）")
    p.add_argument("--out-dir", default=DEFAULT_OUT)
    p.add_argument("--hole-ratio", type=float, default=0.30)
    # studio 参数
    p.add_argument("--preset", choices=list(PRESETS.keys()), default="glossy")
    p.add_argument("--spec-pow", type=float, default=None)
    p.add_argument("--spec-amp", type=float, default=None)
    p.add_argument("--pit-amp", type=float, default=None)
    p.add_argument("--ring-w", type=float, default=None)
    p.add_argument("--facet", type=int, default=None)
    # ai 参数
    p.add_argument("--prompt", default="", help="AI 珠面材质描述（如 晶莹琥珀质感）")
    p.add_argument("--src", default="", help="已有 AI 原画路径（跳过生图直接提取通道）")
    p.add_argument("--model", default="qwen-image-3.0-pro")
    p.add_argument("--seed", type=int, default=42)
    args = p.parse_args()

    if args.mode == "studio":
        run_studio(args)
    elif args.mode == "ai":
        run_ai(args)
    else:
        holed_p = os.path.join(args.out_dir, f"bead-{args.style}-holed-tint-128-mask.png")
        preview_p = os.path.join(args.out_dir, f"preview-{args.style}.png")
        render_preview(holed_p, preview_p)
        print(f"预览已生成: {preview_p}")


if __name__ == "__main__":
    main()
