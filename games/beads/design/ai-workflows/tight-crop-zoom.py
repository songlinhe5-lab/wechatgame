#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""紧裁透明留白并按「最长边占画布比例」重采样到正方形画布（像素层处理，不进网格）。

用途：studio 单次量化前的前处理。生图主体常只占画布 25–35% ⇒ 量化后有效珠数 N
低于档位区间；先把内容紧裁再放大，N 随面积线性提升，且不改任何结构。

用法：
  python3 tight-crop-zoom.py <in-alpha.png> <out.png> [--zoom 1.15]
  python3 tight-crop-zoom.py in.png out.png --canvas 2048 --zoom 1.0

参数：
  --zoom      目标比例：裁切后最长边占画布 1/zoom（默认 1.0 = 顶到边距上限）。
              紧裁本身已把内容放大到画布极限，>1 是「再留白」而非再放大。
  --canvas    输出正方形边长（默认 2048，与 token-plan 出图同尺寸）
  --alpha-min 前景判定阈值（默认 128；⛔ 不要用 8 之类低阈值，AA 光晕散点会把 bbox 撑满全图）
  --edge-ratio 列/行前景占比阈值（默认 0.002）：只有前景计数超过该比例的列/行才计入 bbox，
              用来挡掉零星光晕像素
  --margin    裁切框外留白占比（默认 0.04）
  --keep-size 不重采样，只输出裁切结果（调试用）

为什么 bbox 不用 `getbbox()`/`alpha>8`：实测生图边缘常残留几十个半透明 AA 像素散布在
四角，任何「非零即内容」的 bbox 都会退化成整图，紧裁等于没做（2026-11-30 A12 客机实测：
alpha>8 的 bbox = 全图，改列/行计数阈值后才收到主体上）。

输出诊断为一行：裁切框、重采样倍率、输出前景占比，便于和档位区间对照。
"""
import argparse
import sys

import numpy as np
from PIL import Image


def tight_bbox(alpha, alpha_min, edge_ratio):
    """返回内容 bbox (x0, y0, x1, y1)；无内容时返回 None。"""
    fg = alpha > alpha_min
    h, w = fg.shape
    col = fg.sum(axis=0)
    row = fg.sum(axis=1)
    thr_c = max(1, int(w * edge_ratio))
    thr_r = max(1, int(h * edge_ratio))
    xs = np.nonzero(col > thr_c)[0]
    ys = np.nonzero(row > thr_r)[0]
    if xs.size == 0 or ys.size == 0:
        return None
    return int(xs[0]), int(ys[0]), int(xs[-1]), int(ys[-1])


def main():
    ap = argparse.ArgumentParser(description="紧裁透明留白 + 按最长边比例重采样")
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--zoom", type=float, default=1.0)
    ap.add_argument("--canvas", type=int, default=2048)
    ap.add_argument("--alpha-min", type=int, default=128)
    ap.add_argument("--edge-ratio", type=float, default=0.002)
    ap.add_argument("--margin", type=float, default=0.04)
    ap.add_argument("--keep-size", action="store_true")
    a = ap.parse_args()
    if a.zoom <= 0:
        sys.exit("--zoom 必须 > 0")

    im = Image.open(a.src).convert("RGBA")
    alpha = np.asarray(im)[..., 3]
    h, w = alpha.shape
    box = tight_bbox(alpha, a.alpha_min, a.edge_ratio)
    if box is None:
        sys.exit(f"未在前景阈值 alpha>{a.alpha_min} 下找到内容：{a.src}")

    x0, y0, x1, y1 = box
    mx, my = int(w * a.margin), int(h * a.margin)
    x0, y0 = max(0, x0 - mx), max(0, y0 - my)
    x1, y1 = min(w - 1, x1 + mx), min(h - 1, y1 + my)
    crop = im.crop((x0, y0, x1 + 1, y1 + 1))

    if a.keep_size:
        crop.save(a.dst)
        print(f"ok {a.dst} bbox=({x0},{y0})-({x1},{y1}) keep-size {crop.width}x{crop.height}")
        return

    scale = (a.canvas / a.zoom) / max(crop.width, crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    crop = crop.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (a.canvas, a.canvas), (0, 0, 0, 0))
    out.paste(crop, ((a.canvas - nw) // 2, (a.canvas - nh) // 2), crop)
    out.save(a.dst)

    fg_ratio = (np.asarray(out)[..., 3] > a.alpha_min).mean()
    print(f"ok {a.dst} bbox=({x0},{y0})-({x1},{y1}) scale={scale:.3f} fg={fg_ratio:.3f}")


if __name__ == "__main__":
    main()
