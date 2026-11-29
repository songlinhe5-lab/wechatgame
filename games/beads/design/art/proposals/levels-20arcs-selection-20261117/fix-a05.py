#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A05 九关 0 调用珠格配比重分配（对称保形 nibble）。

思路：按 studio 量化结果（minblock=1）读 pattern；
  · 先并掉调色板外混色（如 #A5652C 棕）；
  · 以「左右镜像成对」为单位，把超额色的边界格改判给「当前不足且相邻最多」的目标色，
    避免破坏左右对称与色块连贯；
  · 最后清 ≤2 格碎块（并入邻域主色），0 次 Token Plan 调用。
用法：python3 fix-a05.py <P1..P9>
输出：A05-Pxx-*/a05pxx-<suf>fix1-sNN-rgba.png（供 studio 复算）
"""
import json
import os
import sys
from collections import Counter

import numpy as np
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))
CH = "123456789ABCDEFGH"
NB4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
NB8 = tuple((dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx, dy) != (0, 0))

CONST = ["#FFD23F", "#E84C3D", "#3FBF6B", "#FDF6E9", "#8E6FD9", "#33333D"]

# level: dir, resp_suffix, cols, rows, colors, symmetric, targets(hex→fraction)
CFG = {
    # 2026-11-29 用户令：P1 蝴蝶与 boss 蝶之后重复 ⇒ 换蝉（24×24/4 色/简）。
    "P1": dict(d="A05-P01-cicada", suf="v1", cols=24, rows=24, colors=4, sym=True,
               # 2026-11-29 用户判「偏绿甲虫」⇒ 紫翅向体侧加宽 1–2 列、身体压窄，0 调用。
               paint=[(8, 8, 7, 10, "#8E6FD9"), (15, 15, 7, 10, "#8E6FD9"),
                      (9, 9, 14, 18, "#8E6FD9"), (14, 14, 14, 18, "#8E6FD9")],
               post=[(8, 7, "#3FBF6B"), (15, 7, "#3FBF6B")],
               t={"#3FBF6B": .32, "#8E6FD9": .34, "#33333D": .19, "#FFD23F": .15}),
    "P2": dict(d="A05-P02-bee", suf="v2", cols=32, rows=32, colors=4, sym=True,
               # 2026-11-29 大头卡通 v2：原图尾针太小被 kmeans 并入黄/黑，只剩 3 色（BOOT 下限 4）。
               # 0 调用补回玫红：腹端三行改玫红（18 格 ≈5.2%），其余配比不动。
               add_palette=["#E84C3D"],
               paint=[(12, 19, 24, 26, "#E84C3D")],
               t={"#FDF6E9": .26, "#FFD23F": .35, "#33333D": .34, "#E84C3D": .05}),
    "P3": dict(d="A05-P03-ladybug", suf="v2", cols=32, rows=32, colors=5, sym=True,
               t={"#E84C3D": .34, "#FFD23F": .20, "#33333D": .32, "#3FBF6B": .09, "#FDF6E9": .05}),
    "P4": dict(d="A05-P04-dragonfly", suf="v2fix1", out_suf="v2fix2", cols=28, rows=28, colors=4, sym=True,
               protect=[(14, 17, 2, 7)],
               # 2026-11-29 用户令「炭黑再压、翅面更透白」：把两侧翅内黑带最外一列（x=9 / x=18）
               # 改奶白，黑只留贴胸一侧的细带 + 眼瞳/胸节/尾尖；0 次 Token Plan 调用。
               whiten=[(9, y) for y in range(9, 15)] + [(18, y) for y in range(9, 15)],
               t={"#FDF6E9": .35, "#8E6FD9": .34, "#3FBF6B": .15, "#33333D": .16}),
    "P5": dict(d="A05-P05-ant", suf="v2", cols=32, rows=32, colors=5, sym=True,
               # 大头卡通 v2：黑头 49.3% 超 35% 上限 ⇒ 后腹改玫红（火蚁配色）、
               # 腰部补一条柠黄横带（原图黄带被并色吞掉）；0 调用。
               add_palette=["#FFD23F"],
               paint=[(13, 18, 21, 21, "#E84C3D"), (12, 19, 22, 23, "#E84C3D"),
                      (0, 31, 24, 28, "#E84C3D"), (12, 19, 17, 17, "#FFD23F")],
               t={"#3FBF6B": .26, "#33333D": .325, "#E84C3D": .26, "#FDF6E9": .125, "#FFD23F": .03}),
    "P6": dict(d="A05-P06-snail", suf="v2", cols=36, rows=36, colors=7, sym=False,
               # 大头轻量版：32 盘只 N=453（D=7.81 中）⇒ 36 盘 N=559 回「难」；壳心补黑 4×4 到 ≥2%。
               post=[(x, y, "#33333D") for x in range(17, 21) for y in range(14, 18)]
                    + [(15, 20, "#FFD23F"), (16, 20, "#FFD23F")]
                    # 2026-11-29 用户令修眼柄：两根眼柄的黑瞳各扩成 2×2，读成「大眼」。
                    + [(x, y, "#33333D") for x in (7, 8) for y in (5, 6)]
                    + [(x, y, "#33333D") for x in (12, 13) for y in (5, 6)],
               t={"#FDF6E9": .34, "#E84C3D": .26, "#3FBF6B": .23, "#8E6FD9": .12,
                  "#FFD23F": .025, "#33333D": .025}),
    "P7": dict(d="A05-P07-firefly", suf="v2", cols=32, rows=32, colors=5, sym=True,
               protect=[(12, 19, 25, 30)],
               t={"#33333D": .345, "#FDF6E9": .30, "#FFD23F": .17, "#E84C3D": .12, "#3FBF6B": .065}),
    "P8": dict(d="A05-P08-beetle", suf="v2", cols=40, rows=40, colors=7, sym=True,
               # 大头卡通 v2：N=479 差 21 格才进「难」档 ⇒ 叶底补 24 格草绿（N=503、D=8.01）。
               fill=("#3FBF6B", 24),
               t={"#8E6FD9": .30, "#33333D": .27, "#E84C3D": .18, "#FFD23F": .08,
                  "#3FBF6B": .12, "#FDF6E9": .05}),
    "P9": dict(d="A05-P09-butterfly-queen", suf="v5s", cols=48, rows=48, colors=6, sym=True,
               # 2026-11-29 用户令「头再大一圈、翅膀收一点」⇒ v5 头宽 32%、整幅 74%；
               # 0 调用：冠座补绿成横带、双眼扩成 4×4 白块 + 2×2 黑瞳、红压到 ≤40%。
               paint=[(19, 28, 6, 6, "#3FBF6B"),
                      (18, 21, 9, 12, "#FDF6E9"), (25, 28, 9, 12, "#FDF6E9")],
               post=[(x, y, "#33333D") for (x, y) in [
                         (19, 10), (20, 10), (19, 11), (20, 11),
                         (26, 10), (27, 10), (26, 11), (27, 11)]],
               t={"#8E6FD9": .39, "#E84C3D": .375, "#FFD23F": .09, "#33333D": .09,
                  "#FDF6E9": .035, "#3FBF6B": .02}),
}


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def dist(h1, h2):
    a, b = hex2rgb(h1), hex2rgb(h2)
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** .5


def merge_offpalette(grid, pal):
    """把调色板外的混合色（棕/深棕等）并入邻域中最近的宪法色。"""
    for c, v in list(grid.items()):
        hx = pal[CH.index(v)]
        if hx in CONST and hx in pal:
            continue
        nb = [pal[CH.index(grid[(c[0] + dx, c[1] + dy)])]
              for dx, dy in NB8 if (c[0] + dx, c[1] + dy) in grid]
        nb = [x for x in nb if x in CONST and x in pal]
        best = min(nb, key=lambda x: dist(hx, x)) if nb else min(pal, key=lambda x: dist(hx, x))
        grid[c] = CH[pal.index(best)]
    return grid


def add_fill(grid, W, H, char, count):
    """在指定色底部向外补 count 格（镜像成对），用于抬 N。"""
    added = 0
    for _ in range(count):
        cand = []
        for (x, y), v in grid.items():
            if v != char:
                continue
            for dx, dy in NB4:
                n = (x + dx, y + dy)
                if n not in grid and 0 <= n[0] < W and 0 <= n[1] < H:
                    cand.append(n)
        if not cand:
            break
        n = max(set(cand), key=lambda p: (p[1], -abs(p[0] - (W - 1) / 2)))
        grid[n] = char
        added += 1
    return added


def rebalance(grid, W, H, targets, sym, pal, protect=None, max_iter=4000):
    """targets: hex→count。按镜像对 nibble。"""
    char_by_hex = {}
    for i, h in enumerate(pal):
        if h in targets:
            char_by_hex[h] = CH[i]
    # 若目标色不在 pal 中（理论上不会），补位
    for h in targets:
        if h not in char_by_hex:
            char_by_hex[h] = CH[CONST.index(h)]
    tgt = {char_by_hex[h]: n for h, n in targets.items()}

    def counts():
        return Counter(grid.values())

    # 锁定：≤3 格小块（眼睛/瞳）一律不动；≤6 格且属于「目标不足色」的块也保护
    def small_cells(limit):
        seen, out = set(), set()
        for c in list(grid):
            if c in seen:
                continue
            col, stack, comp = grid[c], [c], []
            seen.add(c)
            while stack:
                cur = stack.pop()
                comp.append(cur)
                for dx, dy in NB8:
                    n = (cur[0] + dx, cur[1] + dy)
                    if n in grid and n not in seen and grid[n] == col:
                        seen.add(n)
                        stack.append(n)
            if len(comp) <= limit:
                out.update(comp)
        return out

    cnt0 = Counter(grid.values())
    under0 = {c for c in tgt if tgt[c] > cnt0[c]}
    locked = small_cells(3)
    for c in list(grid):
        if grid[c] in under0:
            pass
    # 目标不足色的 ≤6 块保护
    seen, comps = set(), []
    for c in list(grid):
        if c in seen:
            continue
        col, stack, comp = grid[c], [c], []
        seen.add(c)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for dx, dy in NB8:
                n = (cur[0] + dx, cur[1] + dy)
                if n in grid and n not in seen and grid[n] == col:
                    seen.add(n)
                    stack.append(n)
        if len(comp) <= 6 and col in under0:
            locked.update(comp)
    if protect:
        locked |= set(protect)

    for _ in range(max_iter):
        cnt = counts()
        over = sorted([(c, cnt[c] - tgt[c]) for c in tgt if cnt[c] - tgt[c] > 0],
                      key=lambda kv: -kv[1])
        under = [(c, tgt[c] - cnt[c]) for c in tgt if tgt[c] - cnt[c] > 0]
        if not over or not under:
            break
        moved = False
        for oc, ov in over:
            # 候选镜像对（非对称关用单格）
            pairs = []
            if sym:
                for y in range(H):
                    for x in range(W // 2):
                        a, b = (x, y), (W - 1 - x, y)
                        if grid.get(a) == oc and grid.get(b) == oc:
                            pairs.append((a, b))
                    if W % 2:
                        a = (W // 2, y)
                        if grid.get(a) == oc:
                            pairs.append((a, a))
            else:
                pairs = [[c] for c in grid if grid[c] == oc]
            if not pairs:
                continue
            best = None
            for uc, uv in under:
                for pr in pairs:
                    if all(p in locked for p in pr):
                        continue
                    adj = 0
                    for p in pr:
                        for dx, dy in NB8:
                            if grid.get((p[0] + dx, p[1] + dy)) == uc:
                                adj += 1
                    score = adj * 10 + uv
                    if best is None or score > best[0]:
                        best = (score, pr, uc, adj)
            if best is None:
                continue
            _, pr, uc, adj = best
            if adj == 0:
                for pr2 in pairs:
                    if any((pr2[0][0] + dx, pr2[0][1] + dy) in grid for dx, dy in NB4):
                        pr = pr2
                        break
            for p in pr:
                grid[p] = uc
            moved = True
            break
        if not moved:
            break
    return grid


def clean_tiny(grid):
    """清 ≤2 格同色块（并入 4 邻域主色），保留 ≥3 的块。"""
    for _ in range(12):
        seen, comps = set(), []
        for c in sorted(grid):
            if c in seen:
                continue
            col, stack, comp = grid[c], [c], []
            seen.add(c)
            while stack:
                cur = stack.pop()
                comp.append(cur)
                for dx, dy in NB8:
                    n = (cur[0] + dx, cur[1] + dy)
                    if n in grid and n not in seen and grid[n] == col:
                        seen.add(n)
                        stack.append(n)
            comps.append((col, comp))
        fixed = False
        for col, comp in comps:
            if len(comp) > 2:
                continue
            nb = Counter(grid[(x + dx, y + dy)] for x, y in comp for dx, dy in NB4
                         if (x + dx, y + dy) in grid and grid[(x + dx, y + dy)] != col)
            if not nb:
                continue
            new = nb.most_common(1)[0][0]
            for cc in comp:
                grid[cc] = new
            fixed = True
        if not fixed:
            break
    return grid


def main(tag):
    cfg = CFG[tag]
    d = os.path.join(BASE, cfg["d"])
    pat_file = os.path.join(d, f"studio-full-response-{cfg['suf']}-max-{cfg['cols']}-c{cfg['colors']}.json")
    num = f"{int(tag[1:]):02d}"
    rgba_file = None
    for f in sorted(os.listdir(d)):
        if f.startswith(f"a05p{num}-{cfg['suf']}-s") and f.endswith("-rgba.png"):
            rgba_file = os.path.join(d, f)
    resp = json.load(open(pat_file))
    pal = resp["paletteHex"]
    # 补色：kmeans 把占比很小的点睛色并掉后（如 P2 玫红尾针、P5 柠黄腰带），
    # 允许在固定色板上追加该色，再由 paint 定点落回，避免多花一次生图调用。
    for h in cfg.get("add_palette", []):
        if h not in pal and h in CONST:
            pal.append(h)
    rows = resp["pattern"]
    rows = rows if isinstance(rows, list) else rows.splitlines()
    H, W = len(rows), len(rows[0])
    grid = {(x, y): rows[y][x] for y in range(H) for x in range(W) if rows[y][x] != "."}

    grid = merge_offpalette(grid, pal)
    for src, dst in (cfg.get("recolor_all") or {}).items():
        if src in pal and dst in pal:
            sc, dc = CH[pal.index(src)], CH[pal.index(dst)]
            for c in list(grid):
                if grid[c] == sc:
                    grid[c] = dc
    for (x0, x1, y0, y1, ph) in cfg.get("paint", []):
        if ph not in pal:
            continue
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if (x, y) in grid:
                    grid[(x, y)] = CH[pal.index(ph)]
    protect = set()
    for (x0, x1, y0, y1) in cfg.get("protect", []):
        protect |= {(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)}
    if cfg.get("fill"):
        fh, fn = cfg["fill"]
        added = add_fill(grid, W, H, CH[pal.index(fh)], fn)
        print(f"{tag} fill +{added} {fh}")
    N0 = len(grid)
    # 精确目标（保持总数）
    tgt = {h: round(f * N0) for h, f in cfg["t"].items()}
    diff = N0 - sum(tgt.values())
    if diff:
        big = max(tgt, key=lambda h: tgt[h])
        tgt[big] += diff

    grid = rebalance(grid, W, H, tgt, cfg["sym"], pal, protect)
    grid = clean_tiny(grid)
    for (px, py, ph) in cfg.get("post", []):
        if (px, py) in grid and ph in pal:
            grid[(px, py)] = CH[pal.index(ph)]
    # 定点「黑→奶白」（翅面透白微调）：只对当前是炭黑的格子生效，其余格不动。
    if cfg.get("whiten") and "#33333D" in pal and "#FDF6E9" in pal:
        bc, wc = CH[pal.index("#33333D")], CH[pal.index("#FDF6E9")]
        for (px, py) in cfg["whiten"]:
            if grid.get((px, py)) == bc:
                grid[(px, py)] = wc
    if cfg.get("trim"):
        th, tk = cfg["trim"]
        tc = CH[pal.index(th)]
        for c in list(grid):
            if grid[c] != tc:
                continue
            x, y = c
            if min(x + y, (W - 1 - x) + y, x + (H - 1 - y), (W - 1 - x) + (H - 1 - y)) < tk:
                del grid[c]
    cnt = Counter(grid.values())
    N = sum(cnt.values())

    # 重涂 RGBA
    im = np.array(Image.open(rgba_file).convert("RGBA"))
    Hp, Wp = im.shape[:2]
    rows_out = ["".join(grid.get((x, y), ".") for x in range(W)) for y in range(H)]
    rgb = {c: hex2rgb(pal[CH.index(c)]) for c in cnt}
    for (x, y), v in grid.items():
        x0, x1 = int(x * Wp / W), int((x + 1) * Wp / W)
        y0, y1 = int(y * Hp / H), int((y + 1) * Hp / H)
        im[y0:y1, x0:x1, :3] = rgb[v]
        im[y0:y1, x0:x1, 3] = 255
    # 空格外透明
    filled = set(grid)
    for y in range(H):
        for x in range(W):
            if (x, y) in filled:
                continue
            x0, x1 = int(x * Wp / W), int((x + 1) * Wp / W)
            y0, y1 = int(y * Hp / H), int((y + 1) * Hp / H)
            im[y0:y1, x0:x1, 3] = 0
    sNN = os.path.basename(rgba_file).split("-s")[-1].split("-")[0].split(".")[0]
    out_suf = cfg.get("out_suf") or f"{cfg['suf']}fix1"
    out = os.path.join(d, f"a05p{num}-{out_suf}-s{sNN}-rgba.png")
    Image.fromarray(im, "RGBA").save(out)
    hx = {pal[CH.index(c)]: cnt[c] for c in cnt}
    print(f"{tag} N {N0}->{N} D={len(cnt)}colors")
    for h in pal:
        if h in hx:
            print(f"  {h} {hx[h]:4d} {hx[h]/N*100:5.1f}%  target {tgt.get(h,0)/N*100:5.1f}%")
    print("  saved", os.path.basename(out))


if __name__ == "__main__":
    main(sys.argv[1])
