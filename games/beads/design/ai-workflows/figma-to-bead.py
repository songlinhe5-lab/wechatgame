#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
games/beads/design/ai-workflows/figma-to-bead.py
Figma 矢量草图 → N 对齐 → mode 众数采样 → 单连通与碎点同化精修 → 豆面 JSON / 预览图 / Figma 画布脚本参数。

单图用法：
  python3 games/beads/design/ai-workflows/figma-to-bead.py <input.png> --tier 0 [--base 22] [--colors 4] [--target-n 195] [--keep-chars 2] [--out-json out.json] [--out-preview out.png]

批量用法（manifest JSON 数组，每项含 image, id, name, tier, base, colors, target_n, keep_chars）：
  python3 games/beads/design/ai-workflows/figma-to-bead.py --batch manifest.json --out-dir out_dir/
"""
import argparse
import importlib.util
import json
import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[4]
PALETTE_PATH = REPO / "games" / "beads" / "design" / "levels" / "palette.json"
PREFLIGHT_PATH = Path(__file__).resolve().parent / "level-art-preflight.py"

_spec = importlib.util.spec_from_file_location("level_art_preflight", str(PREFLIGHT_PATH))
pf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pf)

CHARS = "123456789ABCDEFG"
PALETTE = json.loads(PALETTE_PATH.read_text(encoding="utf-8"))["palette"]
COLOR_MAP = {ch: PALETTE[i] for i, ch in enumerate(CHARS)}
PAL_RGB = np.array([[int(h[i : i + 2], 16) for i in (1, 3, 5)] for h in PALETTE], dtype=np.float32)
PAL_LAB = pf.rgb_to_lab(PAL_RGB)


def pattern_metrics(pattern):
    """计算豆面网格的核心量化指标（N / C / adj / isl / comps）。"""
    h, w = len(pattern), len(pattern[0])
    fg = np.array([[ch not in (".", "x") for ch in row] for row in pattern], dtype=bool)
    idx_grid = np.array([[CHARS.index(ch) if ch in CHARS else 0 for ch in row] for row in pattern], dtype=np.int32)
    comps, isl, adj = pf.component_stats(fg, idx_grid)
    n = int(fg.sum())
    c = len(set(ch for row in pattern for ch in row if ch in CHARS))
    return {"base": w, "n": n, "c": c, "adj": round(adj * 100, 1), "isl": round(isl * 100, 1), "comps": int(comps)}


def scale_foreground_to_target(im_rgba: Image.Image, cur_n: int, target_n: int):
    """按 sqrt(target_n / cur_n) 等比放大前景，保留画布安全留白，对齐目标有效珠数 N。"""
    if not target_n or cur_n >= target_n * 0.92:
        return im_rgba, 1.0
    arr = np.array(im_rgba)
    ys, xs = np.where(arr[..., 3] > 128)
    if len(xs) == 0:
        return im_rgba, 1.0
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = im_rgba.crop((x0, y0, x1, y1))

    w_c, h_c = im_rgba.size
    desired_scale = math.sqrt(target_n / max(1, cur_n))
    max_safe = min((w_c * 0.90) / crop.width, (h_c * 0.90) / crop.height)
    scale = min(desired_scale, max_safe)
    if scale <= 1.02:
        return im_rgba, 1.0

    nw, nh = int(round(crop.width * scale)), int(round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.NEAREST)
    out = Image.new("RGBA", (w_c, h_c), (0, 0, 0, 0))
    out.paste(resized, ((w_c - nw) // 2, (h_c - nh) // 2), resized)
    return out, round(scale, 2)


def refine_bead_grid(grid, keep_chars=(), max_kept_islands=3):
    """清理游离前景连通域（仅保留最大 4 连通主体），并将 <=2 颗碎点同化到 4 邻域多数主色。"""
    h, w = len(grid), len(grid[0])
    g = [list(r) for r in grid]

    vis = [[False] * w for _ in range(h)]
    comps = []
    for r in range(h):
        for c in range(w):
            if g[r][c] == "." or vis[r][c]:
                continue
            q = [(r, c)]
            comp = []
            vis[r][c] = True
            while q:
                cr, cc = q.pop(0)
                comp.append((cr, cc))
                for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nr, nc = cr + dr, cc + dc
                    if 0 <= nr < h and 0 <= nc < w and not vis[nr][nc] and g[nr][nc] != ".":
                        vis[nr][nc] = True
                        q.append((nr, nc))
            comps.append(comp)
    comps.sort(key=len, reverse=True)
    for comp in comps[1:]:
        for cr, cc in comp:
            g[cr][cc] = "."

    for _pass in range(2):
        vis_c = [[False] * w for _ in range(h)]
        kept_count = 0
        for r in range(h):
            for c in range(w):
                ch = g[r][c]
                if ch == "." or vis_c[r][c]:
                    continue
                q = [(r, c)]
                comp = []
                vis_c[r][c] = True
                while q:
                    cr, cc = q.pop(0)
                    comp.append((cr, cc))
                    for dr in (-1, 0, 1):
                        for dc in (-1, 0, 1):
                            if dr == 0 and dc == 0:
                                continue
                            nr, nc = cr + dr, cc + dc
                            if 0 <= nr < h and 0 <= nc < w and not vis_c[nr][nc] and g[nr][nc] == ch:
                                vis_c[nr][nc] = True
                                q.append((nr, nc))
                touches_bg = any(
                    0 <= cr + dr < h and 0 <= cc + dc < w and g[cr + dr][cc + dc] == "."
                    for cr, cc in comp
                    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1))
                )
                if len(comp) <= 2:
                    if ch in keep_chars and not touches_bg and kept_count < max_kept_islands:
                        kept_count += 1
                        continue
                    ncounts = {}
                    for cr, cc in comp:
                        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                            nr, nc = cr + dr, cc + dc
                            if 0 <= nr < h and 0 <= nc < w and g[nr][nc] not in (".", ch):
                                nch = g[nr][nc]
                                ncounts[nch] = ncounts.get(nch, 0) + 1
                    if ncounts:
                        best = max(ncounts.items(), key=lambda x: x[1])[0]
                        for cr, cc in comp:
                            g[cr][cc] = best
    return ["".join(r) for r in g]


def render_preview(pattern, box_size=320):
    """生成高对比浅紫底豆面预览图。"""
    h, w = len(pattern), len(pattern[0])
    img = Image.new("RGB", (box_size, box_size), "#EAE8F2")
    d = ImageDraw.Draw(img)
    cell = (box_size - 24) / max(h, w)
    ox, oy = (box_size - w * cell) / 2, (box_size - h * cell) / 2
    for r in range(h):
        for c in range(w):
            ch = pattern[r][c]
            if ch in (".", "x"):
                continue
            d.rectangle(
                [ox + c * cell + 0.5, oy + r * cell + 0.5, ox + (c + 1) * cell - 0.5, oy + (r + 1) * cell - 0.5],
                fill=COLOR_MAP.get(ch, "#CCC"),
            )
    return img


def process_one(image_path: Path, tier: int, base: int, k_lim: int, target_n: int, keep_chars, max_kept_islands: int):
    spec = pf.TIER_SPECS[tier]
    base = base or spec["base_def"]
    k_lim = k_lim or spec["c_max"]

    im = pf.segment_foreground(Image.open(image_path))
    _, fg0 = pf.quantize_mode_grid(im, base, PAL_LAB, k_lim, trim=False)
    im_scaled, scale = scale_foreground_to_target(im, int(fg0.sum()), target_n)
    idx_grid, fg = pf.quantize_mode_grid(im_scaled, base, PAL_LAB, k_lim, trim=False)
    raw_pat = ["".join(CHARS[int(idx_grid[r, c])] if fg[r, c] else "." for c in range(base)) for r in range(base)]
    refined_pat = refine_bead_grid(raw_pat, keep_chars=tuple(keep_chars), max_kept_islands=max_kept_islands)
    return {
        "scale": scale,
        "raw_metrics": pattern_metrics(raw_pat),
        "refined_metrics": pattern_metrics(refined_pat),
        "pattern": refined_pat,
    }


def main():
    ap = argparse.ArgumentParser(description="Figma 矢量草图转高邻接低碎点豆面工具")
    ap.add_argument("image", nargs="?", help="输入 PNG（#000000 mask 或 RGBA 透明底）")
    ap.add_argument("--tier", type=int, default=0, choices=[0, 1, 2, 3])
    ap.add_argument("--base", type=int, default=0)
    ap.add_argument("--colors", type=int, default=0)
    ap.add_argument("--target-n", type=int, default=0)
    ap.add_argument("--keep-chars", default="", help="逗号分隔的保留点缀色字符（如 2,9）")
    ap.add_argument("--max-kept-islands", type=int, default=3)
    ap.add_argument("--out-json", default="")
    ap.add_argument("--out-preview", default="")
    ap.add_argument("--batch", default="", help="批量 manifest JSON 路径")
    ap.add_argument("--out-dir", default="", help="批量输出目录")
    args = ap.parse_args()

    if args.batch:
        items = json.loads(Path(args.batch).read_text(encoding="utf-8"))
        out_dir = Path(args.out_dir or "figma-bead-out")
        out_dir.mkdir(parents=True, exist_ok=True)
        results = {}
        for it in items:
            res = process_one(
                Path(it["image"]),
                int(it.get("tier", 0)),
                int(it.get("base", 0)),
                int(it.get("colors", 0)),
                int(it.get("target_n", 0)),
                it.get("keep_chars", []),
                int(it.get("max_kept_islands", 3)),
            )
            uid = it["id"]
            results[uid] = {"name": it.get("name", uid), "tier": it.get("tier", 0), **res}
            render_preview(res["pattern"]).save(out_dir / f"{uid}.png")
            m = res["refined_metrics"]
            print(f"{uid} {it.get('name','')}: scale={res['scale']}x -> N={m['n']}, C={m['c']}, adj={m['adj']}%, isl={m['isl']}%, comps={m['comps']}")
        (out_dir / "patterns.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
        return

    if not args.image:
        ap.error("请提供输入图片路径或 --batch manifest.json")
    keep = [x.strip() for x in args.keep_chars.split(",") if x.strip()]
    res = process_one(Path(args.image), args.tier, args.base, args.colors, args.target_n, keep, args.max_kept_islands)
    m = res["refined_metrics"]
    print(f"scale={res['scale']}x | N={m['n']} C={m['c']} adj={m['adj']}% isl={m['isl']}% comps={m['comps']}")
    if args.out_json:
        Path(args.out_json).write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    if args.out_preview:
        render_preview(res["pattern"]).save(args.out_preview)


if __name__ == "__main__":
    main()
