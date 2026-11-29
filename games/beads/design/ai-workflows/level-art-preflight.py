#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
games/beads/design/ai-workflows/level-art-preflight.py
AI 生图后、送入 Studio 量化前的 0 成本前置体检脚本（仅依赖 numpy / PIL）。

用法：
  python3 games/beads/design/ai-workflows/level-art-preflight.py <image.png> --tier <0|1|2|3> [--base <int>] [--json]

体检项（对齐 `prompt-tier-spec.md`）：
  1. 有效填充率 fill = N / base² 与有效珠数 N（防高 base 稀疏盘）
  2. 16 色 CIELAB 预量化后的裸色数 C、有效色数 C_eff 与单色最大占比（防凑色）
  3. 近色对 ΔE < 28 检测（T0/T1 硬禁）
  4. 8 邻域 ≤2 颗孤立碎点占比 islandRatio（防 1px 描边/反光碎斑）
  5. 不达标时输出针对性的改 Prompt / 构图建议，0 次调用浪费。
"""
import argparse
import collections
import json
import math
import os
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
PALETTE_JSON = os.path.join(REPO, "games", "beads", "design", "levels", "palette.json")

TIER_SPECS = {
    0: {"name": "简单", "base_def": 22, "fill_min": 0.35, "n_min": 140, "n_max": 240, "c_min": 4, "c_max": 5, "ceff_min": 3.2, "max_share": 0.40, "island_cap": 0.02, "forbid_close28": True},
    1: {"name": "中等", "base_def": 28, "fill_min": 0.45, "n_min": 250, "n_max": 380, "c_min": 6, "c_max": 8, "ceff_min": 4.8, "max_share": 0.35, "island_cap": 0.02, "forbid_close28": True},
    2: {"name": "难",   "base_def": 34, "fill_min": 0.45, "n_min": 400, "n_max": 560, "c_min": 9, "c_max": 12, "ceff_min": 7.0, "max_share": 0.28, "island_cap": 0.05, "forbid_close28": False},
    3: {"name": "超难", "base_def": 40, "fill_min": 0.52, "n_min": 600, "n_max": 850, "c_min": 13, "c_max": 16, "ceff_min": 9.5, "max_share": 0.22, "island_cap": 0.05, "forbid_close28": False},
}


def rgb_to_lab(rgb_arr):
    """rgb_arr: (..., 3) float32 in [0, 255] -> CIELAB (..., 3)"""
    c = rgb_arr / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    r, g, b = lin[..., 0], lin[..., 1], lin[..., 2]
    x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
    y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000
    z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883
    f = lambda t: np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16.0 / 116.0)
    fx, fy, fz = f(x), f(y), f(z)
    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b_ch = 200.0 * (fy - fz)
    return np.stack([L, a, b_ch], axis=-1)


def segment_foreground(im: Image.Image) -> Image.Image:
    """支持透明底或白底：从四角边缘泛洪扣除外部白底，保留主体内部奶油白高亮不被误挖穿。"""
    rgba = np.array(im.convert("RGBA"), dtype=np.uint8)
    h, w, _ = rgba.shape
    if rgba[..., 3].min() < 250:
        return Image.fromarray(rgba, "RGBA")

    dist_white = np.linalg.norm(rgba[..., :3].astype(np.float32) - 255.0, axis=2)
    is_white = dist_white <= 22.0
    bg = np.zeros((h, w), dtype=bool)
    q = collections.deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_white[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_white[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and is_white[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    out = rgba.copy()
    out[..., 3] = np.where(bg, 0, 255)
    return Image.fromarray(out, "RGBA")


def island_ratio_8(idx_grid: np.ndarray, fg_mask: np.ndarray) -> float:
    h, w = idx_grid.shape
    seen = np.zeros((h, w), dtype=bool)
    island_cells = 0
    total = int(fg_mask.sum())
    if total == 0:
        return 0.0
    for r in range(h):
        for c in range(w):
            if not fg_mask[r, c] or seen[r, c]:
                continue
            target = idx_grid[r, c]
            seen[r, c] = True
            q = [(r, c)]
            qi = 0
            while qi < len(q):
                cr, cc = q[qi]
                qi += 1
                for dr in (-1, 0, 1):
                    for dc in (-1, 0, 1):
                        if dr == 0 and dc == 0:
                            continue
                        nr, nc = cr + dr, cc + dc
                        if 0 <= nr < h and 0 <= nc < w and fg_mask[nr, nc] and not seen[nr, nc] and idx_grid[nr, nc] == target:
                            seen[nr, nc] = True
                            q.append((nr, nc))
            if len(q) <= 2:
                island_cells += len(q)
    return island_cells / total


def analyze(image_path: str, tier: int, base: int):
    spec = TIER_SPECS[tier]
    palette_hex = json.load(open(PALETTE_JSON))["palette"]
    pal_rgb = np.array([[int(h[i:i+2], 16) for i in (1, 3, 5)] for h in palette_hex], dtype=np.float32)
    pal_lab = rgb_to_lab(pal_rgb)

    im = segment_foreground(Image.open(image_path))
    arr = np.array(im)
    ys, xs = np.where(arr[..., 3] > 128)
    if len(xs) == 0:
        raise SystemExit(f"未检测到前景像素: {image_path}")

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = im.crop((x0, y0, x1, y1))
    side = max(crop.width, crop.height)
    pad = max(1, int(round(side * 0.02)))
    sq = Image.new("RGBA", (side + pad * 2, side + pad * 2), (0, 0, 0, 0))
    sq.paste(crop, ((sq.width - crop.width) // 2, (sq.height - crop.height) // 2), crop)

    small_rgb = sq.convert("RGB").resize((base, base), Image.Resampling.LANCZOS)
    small_a = sq.split()[3].resize((base, base), Image.Resampling.BILINEAR)
    fg = np.array(small_a) > 128

    cell_lab = rgb_to_lab(np.array(small_rgb, dtype=np.float32))
    # 最近邻匹配到 16 色板
    diff = cell_lab[:, :, None, :] - pal_lab[None, None, :, :]
    dist = np.linalg.norm(diff, axis=-1)
    idx_grid = np.argmin(dist, axis=-1)

    fg_indices = idx_grid[fg]
    n = int(fg.sum())
    fill = n / float(base * base)
    unique, counts = np.unique(fg_indices, return_counts=True)
    c = int(len(unique))
    probs = counts / max(1, n)
    c_eff = float(math.exp(-float(np.sum(probs * np.log(probs))))) if n > 0 else 0.0
    max_share = float(probs.max()) if n > 0 else 0.0

    used_labs = pal_lab[unique]
    min_de = 99.0
    close_pairs_28 = []
    for i in range(len(unique)):
        for j in range(i + 1, len(unique)):
            de = float(np.linalg.norm(used_labs[i] - used_labs[j]))
            if de < min_de:
                min_de = de
            if de < 28.0:
                close_pairs_28.append((palette_hex[int(unique[i])], palette_hex[int(unique[j])], round(de, 1)))

    isl = island_ratio_8(idx_grid, fg)

    issues = []
    advice = []
    if fill < spec["fill_min"]:
        issues.append(f"填充率过低 {fill:.2f} < {spec['fill_min']:.2f}")
        advice.append("构图过散/细长：增加底座、餐盘或外框组合，确保主体占画布 ≥88%。")
    if n < spec["n_min"] or n > spec["n_max"]:
        issues.append(f"有效珠数 N={n} 越出档位建议区间 [{spec['n_min']}, {spec['n_max']}]")
        if n < spec["n_min"]:
            advice.append(f"需提高填充率或略增 base（当前 base={base}），避免高 base 稀疏盘。")
        else:
            rec_b = max(12, min(base - 1, int(round(base * math.sqrt(spec["n_max"] / n)))))
            advice.append(f"当前体量偏大，建议下调 base 至 {rec_b}。")
    if c < spec["c_min"]:
        issues.append(f"色数不足 C={c} < {spec['c_min']}")
        advice.append("在 Prompt 中按物理分区显式指定更多高区分度颜色块（如薄荷青/亮橙/樱花粉）。")
    if c_eff < spec["ceff_min"]:
        issues.append(f"有效色数偏低 Ceff={c_eff:.1f} < {spec['ceff_min']:.1f}")
        advice.append("存在大量极小点缀色或大面积单一色块：均衡各区色块面积。")
    if max_share > spec["max_share"]:
        issues.append(f"单色占比过高 {max_share*100:.1f}% > {spec['max_share']*100:.0f}%")
        advice.append("拆分面积最大的单色区域，用装饰带或相邻撞色切块。")
    if spec["forbid_close28"] and close_pairs_28:
        issues.append(f"存在 {len(close_pairs_28)} 对近色 (ΔE<28): {close_pairs_28}")
        advice.append("T0/T1 禁止同时使用紫罗兰+丁香紫/天蓝，或双棕/黄橙近色。")
    if isl > spec["island_cap"]:
        issues.append(f"孤立碎点偏多 {isl*100:.1f}% > {spec['island_cap']*100:.0f}%")
        advice.append("疑似含 1px 细描边或柔光噪点：Prompt 强化「无黑细边、硬边纯色块」。")

    return {
        "image": image_path,
        "tier": tier,
        "tierName": spec["name"],
        "base": base,
        "N": n,
        "fill": round(fill, 3),
        "C": c,
        "C_eff": round(c_eff, 2),
        "maxShare": round(max_share, 3),
        "minDeltaE": round(min_de, 1),
        "closePairs28": close_pairs_28,
        "islandRatio": round(isl, 4),
        "passed": len(issues) == 0,
        "issues": issues,
        "advice": advice,
    }


def main():
    p = argparse.ArgumentParser(description="AI 原画入 Studio 前 0 成本体检脚本")
    p.add_argument("image", help="待体检的原画 PNG 路径")
    p.add_argument("--tier", type=int, choices=[0, 1, 2, 3], required=True, help="目标难度档 0简单/1中等/2难/3超难")
    p.add_argument("--base", type=int, default=0, help="量化画布边长（缺省按档位默认 22/28/34/40）")
    p.add_argument("--json", action="store_true", help="输出纯 JSON")
    args = p.parse_args()

    base = args.base if args.base > 0 else TIER_SPECS[args.tier]["base_def"]
    res = analyze(args.image, args.tier, base)
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return

    tag = "PASS" if res["passed"] else "NEED_ADJUST"
    print(f"[{tag}] {os.path.basename(res['image'])} (T{res['tier']}·{res['tierName']}, base={res['base']})")
    print(f"  N={res['N']}  fill={res['fill']:.2f}  C={res['C']}  C_eff={res['C_eff']:.2f}  maxShare={res['maxShare']*100:.1f}%  minΔE={res['minDeltaE']}  islandRatio={res['islandRatio']*100:.1f}%")
    if res["issues"]:
        print("  问题:")
        for it in res["issues"]:
            print(f"    - {it}")
        print("  调图建议:")
        for ad in res["advice"]:
            print(f"    -> {ad}")


if __name__ == "__main__":
    main()
