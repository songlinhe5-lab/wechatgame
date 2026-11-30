#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
games/beads/design/ai-workflows/level-art-preflight.py
AI 生图后、送入 Studio 量化前的 0 成本前置体检脚本（仅依赖 numpy / PIL）。

用法：
  python3 games/beads/design/ai-workflows/level-art-preflight.py <image.png> --tier <0|1|2|3> [--base <int>] [--colors <int>] [--trim] [--allow-round] [--json]

v2 体检项（对齐 A07 标杆版 `prompt-tier-spec.md` 与 Studio `cellmode=mode` + `notrim=1`）：
  1. 支持纯黑 `#000000` mask（优先，遵循 series-spec §3）与 RGBA 透明底 / 白底
  2. 采用与 Studio 一致的逐格众数（cellmode=mode）+ `notrim=1`（默认不紧缩裁切）采样，消除 LANCZOS 边缘假碎点
  3. 有效填充率 boardFill = N / base²、外接盒长宽比 AR 与有效珠数 N
  4. 16 色 CIELAB 预量化与 K 色归并后的裸色数 C、有效色数 C_eff、单色最大占比、近色对 ΔE < 28
  5. 同色四邻接率 colorAdjacency（目标 ≥72%–78%）、4 连通块数 fgComponents（须为 1）、孤立碎点率 islandRatio（8 邻域 ≤2 格）
  6. 圆形徽章底牌风险检测 circularBadgeRisk（针对非天然圆形物体硬套圆盘底牌给出告警）
"""
import argparse
import collections
import json
import math
import os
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
    0: {"name": "简单", "base_def": 22, "fill_min": 0.32, "ar_max": 1.55, "adj_min": 0.78, "n_min": 140, "n_max": 240, "c_min": 4, "c_max": 5, "ceff_min": 3.2, "max_share": 0.40, "island_cap": 0.02, "forbid_close28": True},
    1: {"name": "中等", "base_def": 28, "fill_min": 0.36, "ar_max": 1.50, "adj_min": 0.78, "n_min": 250, "n_max": 380, "c_min": 6, "c_max": 8, "ceff_min": 4.8, "max_share": 0.35, "island_cap": 0.02, "forbid_close28": True},
    2: {"name": "难",   "base_def": 36, "fill_min": 0.34, "ar_max": 1.45, "adj_min": 0.75, "n_min": 400, "n_max": 560, "c_min": 9, "c_max": 12, "ceff_min": 7.0, "max_share": 0.28, "island_cap": 0.05, "forbid_close28": False},
    3: {"name": "超难", "base_def": 40, "fill_min": 0.44, "ar_max": 1.35, "adj_min": 0.72, "n_min": 600, "n_max": 850, "c_min": 13, "c_max": 16, "ceff_min": 9.5, "max_share": 0.22, "island_cap": 0.05, "forbid_close28": False},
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
    """支持已有透明底、纯黑 `#000000` mask 背景（series-spec §3），以及纯白背景 fallback。"""
    rgba = np.array(im.convert("RGBA"), dtype=np.uint8)
    h, w, _ = rgba.shape
    if rgba[..., 3].min() < 250:
        return Image.fromarray(rgba, "RGBA")

    patch = min(8, h, w)
    corners = np.concatenate([
        rgba[:patch, :patch, :3].reshape(-1, 3),
        rgba[:patch, -patch:, :3].reshape(-1, 3),
        rgba[-patch:, :patch, :3].reshape(-1, 3),
        rgba[-patch:, -patch:, :3].reshape(-1, 3),
    ], axis=0)
    corner_med_max = float(np.median(corners.max(axis=1)))

    if corner_med_max <= 32.0:
        # 纯黑 mask 模式（series-spec §3.2）
        is_bg = rgba[..., :3].max(axis=2) <= 48
    else:
        # 兼容白底图 fallback
        dist_white = np.linalg.norm(rgba[..., :3].astype(np.float32) - 255.0, axis=2)
        is_bg = dist_white <= 22.0

    bg = np.zeros((h, w), dtype=bool)
    q = collections.deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and is_bg[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    out = rgba.copy()
    out[..., 3] = np.where(bg, 0, 255)
    return Image.fromarray(out, "RGBA")


def quantize_mode_grid(im: Image.Image, base: int, pal_lab: np.ndarray, k_limit: int, trim: bool):
    """按 Studio cellmode=mode + notrim=1(默认) 对 RGBA 原画做逐格众数采样，避免透明像素混色。"""
    if trim:
        arr = np.array(im)
        ys, xs = np.where(arr[..., 3] > 128)
        if len(xs) == 0:
            raise SystemExit("未检测到前景像素")
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        crop = im.crop((x0, y0, x1, y1))
        side = max(crop.width, crop.height)
        pad = max(1, int(round(side * 0.02)))
        work = Image.new("RGBA", (side + pad * 2, side + pad * 2), (0, 0, 0, 0))
        work.paste(crop, ((work.width - crop.width) // 2, (work.height - crop.height) // 2), crop)
    else:
        w, h = im.size
        if w == h:
            work = im
        else:
            side = max(w, h)
            work = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            work.paste(im, ((side - w) // 2, (side - h) // 2), im)

    # 先缩放到 4*base（NEAREST 保持硬边、零透明混色），再每 4×4 子块做有效覆盖判定与众数选色
    sub = 4
    arr = np.array(work.resize((base * sub, base * sub), Image.Resampling.NEAREST), dtype=np.uint8)
    alpha_blocks = (arr[..., 3] >= 128).reshape(base, sub, base, sub).transpose(0, 2, 1, 3).reshape(base, base, sub * sub)
    rgb_blocks = arr[..., :3].astype(np.float32).reshape(base, sub, base, sub, 3).transpose(0, 2, 1, 3, 4).reshape(base, base, sub * sub, 3)

    lab_blocks = rgb_to_lab(rgb_blocks)  # (base, base, 16, 3)
    diff = lab_blocks[..., None, :] - pal_lab[None, None, None, :, :]
    nearest_idx = np.argmin(np.linalg.norm(diff, axis=-1), axis=-1)  # (base, base, 16)

    fg = np.zeros((base, base), dtype=bool)
    idx_grid = np.zeros((base, base), dtype=np.int32)
    min_fg_sub = math.ceil(sub * sub * 0.45)

    for r in range(base):
        for c in range(base):
            mask = alpha_blocks[r, c]
            if int(mask.sum()) < min_fg_sub:
                continue
            fg[r, c] = True
            vals = nearest_idx[r, c][mask]
            u, cnts = np.unique(vals, return_counts=True)
            idx_grid[r, c] = int(u[int(np.argmax(cnts))])

    # 匹配 Studio --colors K 上限：迭代将极小尾色并入 CIELAB 最近邻的留存色
    if k_limit > 0 and fg.any():
        while True:
            u, cnts = np.unique(idx_grid[fg], return_counts=True)
            if len(u) <= k_limit:
                break
            smallest = int(u[int(np.argmin(cnts))])
            others = [int(x) for x in u if int(x) != smallest]
            dists = [float(np.linalg.norm(pal_lab[smallest] - pal_lab[o])) for o in others]
            target = others[int(np.argmin(dists))]
            idx_grid[(fg) & (idx_grid == smallest)] = target

    return idx_grid, fg


def component_stats(fg: np.ndarray, idx_grid: np.ndarray):
    """计算 4 连通块数、8 邻域 ≤2 格碎点比例与同色四邻接率。"""
    h, w = fg.shape
    total = int(fg.sum())
    if total == 0:
        return 0, 0.0, 0.0

    # 4-connected foreground components
    seen_fg = np.zeros((h, w), dtype=bool)
    fg_comps = 0
    for r in range(h):
        for c in range(w):
            if not fg[r, c] or seen_fg[r, c]:
                continue
            fg_comps += 1
            seen_fg[r, c] = True
            q = [(r, c)]
            qi = 0
            while qi < len(q):
                cr, cc = q[qi]
                qi += 1
                for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nr, nc = cr + dr, cc + dc
                    if 0 <= nr < h and 0 <= nc < w and fg[nr, nc] and not seen_fg[nr, nc]:
                        seen_fg[nr, nc] = True
                        q.append((nr, nc))

    # 8-connected <=2 bead islands
    seen_c = np.zeros((h, w), dtype=bool)
    island_cells = 0
    for r in range(h):
        for c in range(w):
            if not fg[r, c] or seen_c[r, c]:
                continue
            target = idx_grid[r, c]
            seen_c[r, c] = True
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
                        if 0 <= nr < h and 0 <= nc < w and fg[nr, nc] and not seen_c[nr, nc] and idx_grid[nr, nc] == target:
                            seen_c[nr, nc] = True
                            q.append((nr, nc))
            if len(q) <= 2:
                island_cells += len(q)

    # 4-neighbor same-color adjacency among internal foreground edges
    same_edges = 0
    total_edges = 0
    for r in range(h):
        for c in range(w):
            if not fg[r, c]:
                continue
            for dr, dc in ((0, 1), (1, 0)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < h and 0 <= nc < w and fg[nr, nc]:
                    total_edges += 1
                    if idx_grid[nr, nc] == idx_grid[r, c]:
                        same_edges += 1

    adj = same_edges / max(1, total_edges)
    return fg_comps, island_cells / total, adj


def shape_metrics(fg: np.ndarray):
    """计算外接盒长宽比 AR、bboxFill 与内接椭圆 IoU（检测强凑圆形底牌）。"""
    ys, xs = np.where(fg)
    if len(xs) == 0:
        return 1.0, 0.0, 0.0
    r0, r1 = int(ys.min()), int(ys.max())
    c0, c1 = int(xs.min()), int(xs.max())
    bh = r1 - r0 + 1
    bw = c1 - c0 + 1
    ar = max(bw, bh) / max(1, min(bw, bh))
    n = int(fg.sum())
    bbox_fill = n / float(bw * bh)

    cy = (r0 + r1) / 2.0
    cx = (c0 + c1) / 2.0
    ry = max(0.5, bh / 2.0)
    rx = max(0.5, bw / 2.0)
    rr, cc = np.ogrid[:fg.shape[0], :fg.shape[1]]
    ellipse = (((rr - cy) / ry) ** 2 + ((cc - cx) / rx) ** 2) <= 1.0
    inter = int((fg & ellipse).sum())
    union = int((fg | ellipse).sum())
    circular_iou = inter / max(1, union)
    return ar, bbox_fill, circular_iou


def analyze(image_path: str, tier: int, base: int, colors: int = 0, trim: bool = False, allow_round: bool = False):
    spec = TIER_SPECS[tier]
    palette_hex = json.load(open(PALETTE_JSON))["palette"]
    pal_rgb = np.array([[int(h[i:i+2], 16) for i in (1, 3, 5)] for h in palette_hex], dtype=np.float32)
    pal_lab = rgb_to_lab(pal_rgb)

    im = segment_foreground(Image.open(image_path))
    k_limit = colors if colors > 0 else spec["c_max"]
    idx_grid, fg = quantize_mode_grid(im, base, pal_lab, k_limit, trim=trim)

    fg_indices = idx_grid[fg]
    n = int(fg.sum())
    if n == 0:
        raise SystemExit(f"量化后有效珠数为 0: {image_path}")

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

    fg_comps, isl, adj = component_stats(fg, idx_grid)
    ar, bbox_fill, circular_iou = shape_metrics(fg)
    circular_risk = (not allow_round) and (ar <= 1.15) and (bbox_fill >= 0.74) and (circular_iou >= 0.91)

    issues = []
    warnings = []
    advice = []

    if fg_comps > 1:
        issues.append(f"主体存在 {fg_comps} 个断开连通块（含游离碎点或悬浮件）")
        advice.append("保持单连通整体，去除外圈游离光晕点与悬浮件。")
    if fill < spec["fill_min"]:
        issues.append(f"填充率过低 boardFill={fill:.2f} < {spec['fill_min']:.2f}")
        advice.append("构图过散/细长：采用 A07「整物+切半/同族并排/自然基座贴合」增密，严禁加圆形底牌。")
    if ar > spec["ar_max"]:
        issues.append(f"外接盒长宽比偏细长 AR={ar:.2f} > {spec['ar_max']:.2f}")
        advice.append("细长物请改用伴随物贴合组合并排（如双枝并排/整物+剖面），禁止强加圆形底牌。")
    if n < spec["n_min"] or n > spec["n_max"]:
        issues.append(f"有效珠数 N={n} 越出档位建议区间 [{spec['n_min']}, {spec['n_max']}]")
        if n < spec["n_min"]:
            advice.append(f"需提高自然伴随物占比或略增 base（当前 base={base}），避免高 base 稀疏盘。")
        else:
            rec_b = max(14, min(base - 1, int(round(base * math.sqrt(spec["n_max"] / n)))))
            advice.append(f"当前体量偏大，建议下调 base 至 {rec_b}。")
    if c < spec["c_min"]:
        issues.append(f"色数不足 C={c} < {spec['c_min']}")
        advice.append("在 Prompt 中按物理分区显式指定更多高区分度颜色块（如薄荷青/亮橙/亮玫红）。")
    if c_eff < spec["ceff_min"]:
        issues.append(f"有效色数偏低 Ceff={c_eff:.1f} < {spec['ceff_min']:.1f}")
        advice.append("存在大量极小点缀色或大面积单一色块：均衡各物理分区色块面积。")
    if max_share > spec["max_share"]:
        issues.append(f"单色占比过高 {max_share*100:.1f}% > {spec['max_share']*100:.0f}%")
        advice.append("拆分面积最大的单色区域，用自然特征分块（如切面/条纹/双色并排）降占比。")
    if spec["forbid_close28"] and close_pairs_28:
        issues.append(f"存在 {len(close_pairs_28)} 对近色 (ΔE<28): {close_pairs_28}")
        advice.append("T0/T1 禁止同时使用紫罗兰+天蓝、双棕或黄+橙近色对。")
    if adj < spec["adj_min"]:
        issues.append(f"同色四邻接率偏低 adj={adj*100:.1f}% < {spec['adj_min']*100:.0f}%")
        advice.append("色块过碎：Prompt 强化大面积纯色实心块与 ≥3 格厚实特征。")
    if isl > spec["island_cap"]:
        issues.append(f"孤立碎点偏多 islandRatio={isl*100:.1f}% > {spec['island_cap']*100:.0f}%")
        advice.append("疑似含 1px 细边、细密点阵或渐变噪点：Prompt 强化无描边、≥3×3 实心色块。")

    if circular_risk:
        warnings.append(
            f"疑似硬套圆形徽章底牌（circularIoU={circular_iou*100:.1f}%, bboxFill={bbox_fill:.2f}, AR={ar:.2f}）："
            "若主题非天然圆形物体，请去除底牌改用 A07 自然伴随物构图（天然圆形物体可传 --allow-round 豁免）"
        )

    return {
        "image": image_path,
        "tier": tier,
        "tierName": spec["name"],
        "base": base,
        "N": n,
        "boardFill": round(fill, 3),
        "bboxFill": round(bbox_fill, 3),
        "aspectRatio": round(ar, 2),
        "circularIoU": round(circular_iou, 3),
        "circularBadgeRisk": bool(circular_risk),
        "fgComponents": fg_comps,
        "colorAdjacency": round(adj, 4),
        "C": c,
        "C_eff": round(c_eff, 2),
        "maxShare": round(max_share, 3),
        "minDeltaE": round(min_de, 1),
        "closePairs28": close_pairs_28,
        "islandRatio": round(isl, 4),
        "passed": len(issues) == 0 and not circular_risk,
        "issues": issues,
        "warnings": warnings,
        "advice": advice,
    }


def main():
    p = argparse.ArgumentParser(description="AI 原画入 Studio 前 0 成本体检脚本（v2 · A07 标杆版）")
    p.add_argument("image", help="待体检的原画 PNG 路径")
    p.add_argument("--tier", type=int, choices=[0, 1, 2, 3], required=True, help="目标难度档 0简单/1中等/2难/3超难")
    p.add_argument("--base", type=int, default=0, help="量化画布边长（缺省按档位默认 22/28/36/40）")
    p.add_argument("--colors", type=int, default=0, help="目标色数上限 K（缺省用档位上限）")
    p.add_argument("--trim", action="store_true", help="按 bbox+2%% 紧缩裁切（默认与 Studio notrim=1 一致不裁切）")
    p.add_argument("--allow-round", action="store_true", help="天然圆形物体豁免圆形徽章风险告警")
    p.add_argument("--json", action="store_true", help="输出纯 JSON")
    args = p.parse_args()

    base = args.base if args.base > 0 else TIER_SPECS[args.tier]["base_def"]
    res = analyze(args.image, args.tier, base, colors=args.colors, trim=args.trim, allow_round=args.allow_round)
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return

    tag = "PASS" if res["passed"] else "NEED_ADJUST"
    print(f"[{tag}] {os.path.basename(res['image'])} (T{res['tier']}·{res['tierName']}, base={res['base']})")
    print(
        f"  N={res['N']}  boardFill={res['boardFill']:.2f}  bboxFill={res['bboxFill']:.2f}  AR={res['aspectRatio']:.2f}  "
        f"circIoU={res['circularIoU']*100:.1f}%  comps={res['fgComponents']}  adj={res['colorAdjacency']*100:.1f}%  "
        f"C={res['C']}  C_eff={res['C_eff']:.2f}  maxShare={res['maxShare']*100:.1f}%  minΔE={res['minDeltaE']}  "
        f"islandRatio={res['islandRatio']*100:.1f}%"
    )
    if res["warnings"]:
        print("  告警:")
        for w in res["warnings"]:
            print(f"    ! {w}")
    if res["issues"]:
        print("  问题:")
        for it in res["issues"]:
            print(f"    - {it}")
    if res["advice"]:
        print("  调图建议:")
        for ad in res["advice"]:
            print(f"    -> {ad}")


if __name__ == "__main__":
    main()
