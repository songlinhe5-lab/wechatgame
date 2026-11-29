#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A06 甜品屋 · 0 调用珠格配比重分配（不花 Token Plan）。

读 studio 量化结果 → 在 32 位网格上做定点改色（挖孔 / 补色块 / 重配比）→ 回写 RGBA，
供 studio-a06.py 复算。思路沿 fix-a05.py：按目标占比把超额色的边界格改判给不足色，
只动边界、保形优先；≤2 格碎块最后并入邻域主色。
用法：python3 fix-a06.py <P1..P9>
输出：A06-Pxx-*/a06pxx-<suf>fix1-sNN-rgba.png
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

# 16 色板真源 = games/beads/design/levels/palette.json（2026-11-29 扩到 16 色）
PAL16 = ["#FDF6E9", "#FFD23F", "#F59B23", "#3FBF6B", "#E84C3D",
         "#8E6FD9", "#3D7BF5", "#A5652C", "#6B3E1E", "#33333D",
         "#F2A0A8", "#5FD3C4", "#1F5FA8", "#7A9A3C", "#B98AF0", "#8A8F98"]

W, Y, O, G, RED, PUR, BLU, BRN, DBR, CHA, PNK, MNT, NBL, MOS, VIO, GRY = PAL16

CFG = {
    # P1 简 4 色：白 34 / 棕 30 / 红 18 / 深棕 18
    # 原图白 48 + 棕 44.5 双超标、红只有 5.8（樱桃太小）；0 调用：
    #   · 樱桃扩成 6×4 大块（行 3–6 / 列 9–14）；
    #   · 杯底 3 行改深棕（读成深色杯底），补足第 4 色占比。
    "P1": dict(d="A06-P01-cupcake", suf="v1", cols=24, rows=24, colors=4, sym=False,
               paint=[(9, 14, 3, 6, RED),
                      (7, 16, 19, 21, DBR)],
               t={W: .33, BRN: .31, RED: .18, DBR: .18}),
    # P2 简 4 色：橙 35 / 红 35 / 黄 15 / 蓝 15
    # 原图把甜甜圈孔画成炭黑实心盘（12.1%）⇒ 挖成真孔；糖霜上没有黄/蓝糖屑 ⇒
    # 在红淋面上自动撒 6 组黄 + 5 组蓝（每组 3×3）补足第 3/4 色。
    "P2": dict(d="A06-P02-donut", suf="v1", cols=28, rows=28, colors=4, sym=False,
               cut_colors=[CHA],
               add_palette=[Y, BLU],
               sprinkle=[(Y, 6, 3, [RED, O]), (BLU, 5, 3, [RED, O])],
               t={O: .35, RED: .34, Y: .155, BLU: .155}),
    # P4 简 4 色：白 19 / 黄 33 / 棕 33 / 红 15
    # 原图奶白大椭圆盘占 47.5% ⇒ 盘改赭棕（木托盘），白只留蛋糕夹层；红果酱占比回 15%。
    "P4": dict(d="A06-P04-cakeslice", suf="v1", cols=28, rows=28, colors=4, sym=False,
               paint=[(2, 25, 18, 24, BRN)],
               t={W: .19, Y: .33, BRN: .33, RED: .15}),
    # P5 中 6 色：红 35 / 白 28 / 紫 10 / 薄荷青 9 / 棕 9 / 黄 6（黄/棕为棒与包装带）
    # 原图红 56.8% > N/2 ⇒ 全错位不可能（F=32）；补薄荷青糖粒并压红到 35%。
    "P5": dict(d="A06-P05-lollipop", suf="v2", cols=32, rows=32, colors=6, sym=False,
               add_palette=[MNT],
               sprinkle=[(MNT, 3, 2, [RED]), (MNT, 3, 2, [RED])],
               t={RED: .34, W: .30, PUR: .10, MNT: .10, BRN: .10, Y: .06}),
    # P7 中 6 色：黄 33 / 白 27 / 棕 22 / 红 6 / 绿 6 / 紫 6
    # 原图黄 43.5% 超标、红 3.3 / 绿 4.7 / 紫 4.1 偏低 ⇒ 盘上补红果、叶与酱汁各加宽 2 格。
    "P7": dict(d="A06-P07-pudding", suf="v2", cols=32, rows=32, colors=6, sym=False,
               paint=[(22, 24, 26, 28, RED), (5, 7, 27, 28, G), (14, 17, 26, 27, PUR)],
               t={Y: .33, W: .27, BRN: .22, RED: .06, G: .06, PUR: .06}),
    # P6 难 9 色：v3 三枚叠放马卡龙量化后只有 8 色（奶白夹心被并掉、另有 2 格中灰噪点）。
    # 补奶白：底层马卡龙红/粉两片之间画一条奶白夹心带（行 25–26），清灰噪点。
    "P6": dict(d="A06-P06-macaron", suf="v3", cols=36, rows=36, colors=9, sym=False,
               recolor_all={GRY: PNK},
               add_palette=[W],
               paint=[(7, 22, 25, 26, W)],
               t={}),
    # P8 难 10 色：v3s 六瓣糖霜曲奇 N=659/F=0；紫罗兰糖珠被 kmeans 并进蓝扇区，
    # 把蓝的小连通块（≤12 格）改判紫罗兰并扩到 ≥2%；饼心补一块赭棕巧克力豆。
    "P8": dict(d="A06-P08-cookie", suf="v3s", cols=40, rows=40, colors=10, sym=False,
               add_palette=[VIO],
               small_recolor=(BLU, VIO, 12),
               grow=[(VIO, 18, [W, Y, MNT, PNK, RED, G, O])],
               paint=[(18, 21, 18, 21, BRN)],
               t={}),
    # P9 超 13 色：v3 四层蛋糕 11 色 / N=1149 / F=0。补两色并抬三小色到 ≥2%：
    #   · 紫罗兰夹层上半（行 21–23）改丁香紫；
    #   · 顶层表面（行 12–13）加一条深棕巧克力淋面；
    #   · 绿果 / 粉果 / 中灰珠向奶白奶油带扩到 28–34 格（clean_tiny 后再核）。
    "P9": dict(d="A06-P09-birthdaycake", suf="v3", cols=48, rows=48, colors=13, sym=False,
               add_palette=["#8E6FD9", DBR],
               recolor_rect=[(0, 47, 21, 23, VIO, "#8E6FD9")],
               paint=[(11, 32, 12, 13, DBR)],
               grow=[(G, 28, [W]), (PNK, 28, [W]), (GRY, 34, [W])],
               t={}),
}


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def dist(h1, h2):
    a, b = hex2rgb(h1), hex2rgb(h2)
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** .5


def merge_offpalette(grid, pal):
    """调色板外的混色并入最近的 16 色板色（保留原 studio 调色板内的颜色）。"""
    for c, v in list(grid.items()):
        hx = pal[CH.index(v)]
        if hx in PAL16:
            continue
        best = min(pal, key=lambda x: dist(hx, x))
        grid[c] = CH[pal.index(best)]
    return grid


def sprinkle(grid, pal, color_hex, count, size, base_hexes):
    """在底色区域内自动撒 count 组 size×size 色块（确定性贪心，互不重叠）。"""
    if color_hex not in pal:
        return []
    tc = CH[pal.index(color_hex)]
    base = {CH[pal.index(h)] for h in base_hexes if h in pal}
    cands = []
    for (x, y) in sorted(grid):
        box = [(x + dx, y + dy) for dx in range(size) for dy in range(size)]
        if all(p in grid and grid[p] in base for p in box):
            cands.append((x, y, box))
    picked = []
    for x, y, box in cands:
        if any(max(abs(x - px), abs(y - py)) < size + 2 for px, py, _ in picked):
            continue
        for p in box:
            grid[p] = tc
        picked.append((x, y, box))
        if len(picked) >= count:
            break
    return picked


def small_recolor(grid, pal, src_hex, dst_hex, max_size):
    """把 src 色的 ≤max_size 连通块改判 dst（大色区不动），用于被并色的糖珠/点睛。"""
    if src_hex not in pal:
        return 0
    sc = CH[pal.index(src_hex)]
    dc = CH[pal.index(dst_hex)]
    seen, changed = set(), 0
    for c in list(grid):
        if c in seen or grid[c] != sc:
            continue
        stack, comp = [c], []
        seen.add(c)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for dx, dy in NB8:
                n = (cur[0] + dx, cur[1] + dy)
                if n in grid and n not in seen and grid[n] == sc:
                    seen.add(n)
                    stack.append(n)
        if len(comp) <= max_size:
            for p in comp:
                grid[p] = dc
            changed += len(comp)
    return changed


def grow_color(grid, pal, hex_color, target_count, into_hexes):
    """从现有色块向外 BFS 吃 into 色（如奶白奶油带），把该色扩到 target_count 格。"""
    if hex_color not in pal:
        return 0
    tc = CH[pal.index(hex_color)]
    into = {CH[pal.index(h)] for h in into_hexes if h in pal}
    frontier = [c for c, v in grid.items() if v == tc]
    seen, cnt, i = set(frontier), len(frontier), 0
    while cnt < target_count and i < len(frontier):
        c = frontier[i]
        i += 1
        for dx, dy in NB4:
            n = (c[0] + dx, c[1] + dy)
            if n in grid and n not in seen and grid[n] in into:
                grid[n] = tc
                seen.add(n)
                frontier.append(n)
                cnt += 1
                if cnt >= target_count:
                    break
    return cnt


def add_fill(grid, Wd, Hd, char, count):
    added = 0
    for _ in range(count):
        cand = []
        for (x, y), v in grid.items():
            if v != char:
                continue
            for dx, dy in NB4:
                n = (x + dx, y + dy)
                if n not in grid and 0 <= n[0] < Wd and 0 <= n[1] < Hd:
                    cand.append(n)
        if not cand:
            break
        n = max(set(cand), key=lambda p: (p[1], -abs(p[0] - (Wd - 1) / 2)))
        grid[n] = char
        added += 1
    return added


def rebalance(grid, Wd, Hd, targets, sym, pal, protect=None, max_iter=4000):
    char_by_hex = {}
    for i, h in enumerate(pal):
        if h in targets:
            char_by_hex[h] = CH[i]
    for h in targets:
        if h not in char_by_hex:
            char_by_hex[h] = CH[PAL16.index(h)]
    tgt = {char_by_hex[h]: n for h, n in targets.items()}

    def counts():
        return Counter(grid.values())

    def components():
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
            comps.append((col, comp))
        return comps

    cnt0 = Counter(grid.values())
    under0 = {c for c in tgt if tgt[c] > cnt0[c]}
    locked = set()
    for col, comp in components():
        if len(comp) <= 3:
            locked.update(comp)
        elif len(comp) <= 8 and col in under0:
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
            if sym:
                pairs = []
                for y in range(Hd):
                    for x in range(Wd // 2):
                        a, b = (x, y), (Wd - 1 - x, y)
                        if grid.get(a) == oc and grid.get(b) == oc:
                            pairs.append((a, b))
                    if Wd % 2:
                        a = (Wd // 2, y)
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
    """清 ≤2 格同色块（并入 4 邻域主色）。"""
    for _ in range(200):
        comps = []
        seen = set()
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
    num = f"{int(tag[1:]):02d}"
    pat_file = os.path.join(d, f"studio-full-response-{cfg['suf']}-max-{cfg['cols']}-c{cfg['colors']}.json")
    rgba_file = None
    for f in sorted(os.listdir(d)):
        if f.startswith(f"a06p{num}-{cfg['suf']}-s") and f.endswith("-rgba.png"):
            rgba_file = os.path.join(d, f)
    if not rgba_file:
        raise SystemExit(f"{tag}: 未找到 a06p{num}-{cfg['suf']}-s*-rgba.png")
    resp = json.load(open(pat_file))
    pal = list(resp["paletteHex"])
    for h in cfg.get("add_palette", []):
        if h not in pal:
            pal.append(h)
    rows = resp["pattern"]
    rows = rows if isinstance(rows, list) else rows.splitlines()
    H, Wd = len(rows), len(rows[0])
    grid = {(x, y): rows[y][x] for y in range(H) for x in range(Wd) if rows[y][x] != "."}

    grid = merge_offpalette(grid, pal)
    # 整色改判（噪点色并入邻域主色）
    for src, dst in (cfg.get("recolor_all") or {}).items():
        if src in pal and dst in pal:
            sc, dc = CH[pal.index(src)], CH[pal.index(dst)]
            n0 = sum(1 for v in grid.values() if v == sc)
            for c in list(grid):
                if grid[c] == sc:
                    grid[c] = dc
            print(f"{tag} recolor_all {src}->{dst}: {n0}")
    # 矩形内两色改判（分层双色）
    for (x0, x1, y0, y1, sh, dh) in cfg.get("recolor_rect", []):
        if sh in pal and dh in pal:
            sc, dc = CH[pal.index(sh)], CH[pal.index(dh)]
            n0 = 0
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    if grid.get((x, y)) == sc:
                        grid[(x, y)] = dc
                        n0 += 1
            print(f"{tag} recolor_rect {sh}->{dh}: {n0}")
    # 小连通块改判（被并色的糖珠）
    if cfg.get("small_recolor"):
        sh, dh, mx = cfg["small_recolor"]
        print(f"{tag} small_recolor {sh}->{dh}: {small_recolor(grid, pal, sh, dh, mx)}")
    # 挖孔：删除指定颜色的全部格子（甜甜圈中心炭黑盘 → 真孔）
    for h in cfg.get("cut_colors", []):
        if h in pal:
            c = CH[pal.index(h)]
            n0 = len(grid)
            grid = {k: v for k, v in grid.items() if v != c}
            print(f"{tag} cut {h}: -{n0 - len(grid)}")
    # 定点重涂（只改已存在的格）
    for (x0, x1, y0, y1, ph) in cfg.get("paint", []):
        if ph not in pal:
            continue
        c = CH[pal.index(ph)]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if (x, y) in grid:
                    grid[(x, y)] = c
    protect = set()
    for (x0, x1, y0, y1) in cfg.get("protect", []):
        protect |= {(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)}
    for (ph, n, size, base) in cfg.get("sprinkle", []):
        picked = sprinkle(grid, pal, ph, n, size, base)
        for _, _, box in picked:
            protect |= set(box)
        print(f"{tag} sprinkle {ph} ×{len(picked)}")
    for (gh, gc, into) in cfg.get("grow", []):
        print(f"{tag} grow {gh} -> {grow_color(grid, pal, gh, gc, into)}")
    if cfg.get("fill"):
        fh, fn = cfg["fill"]
        print(f"{tag} fill +{add_fill(grid, Wd, H, CH[pal.index(fh)], fn)}")
    N0 = len(grid)
    tgt = {h: round(f * N0) for h, f in cfg["t"].items()}
    if tgt:
        diff = N0 - sum(tgt.values())
        if diff:
            big = max(tgt, key=lambda h: tgt[h])
            tgt[big] += diff
        grid = rebalance(grid, Wd, H, tgt, cfg["sym"], pal, protect)
    grid = clean_tiny(grid)
    cnt = Counter(grid.values())
    N = sum(cnt.values())
    print(f"{tag} N {N0}->{N} {len(cnt)} colors")

    # 回写 RGBA
    im = np.array(Image.open(rgba_file).convert("RGBA"))
    Hp, Wp = im.shape[:2]
    rgb = {c: hex2rgb(pal[CH.index(c)]) for c in cnt}
    for (x, y), v in grid.items():
        x0, x1 = int(x * Wp / Wd), int((x + 1) * Wp / Wd)
        y0, y1 = int(y * Hp / H), int((y + 1) * Hp / H)
        im[y0:y1, x0:x1, :3] = rgb[v]
        im[y0:y1, x0:x1, 3] = 255
    filled = set(grid)
    for y in range(H):
        for x in range(Wd):
            if (x, y) in filled:
                continue
            x0, x1 = int(x * Wp / Wd), int((x + 1) * Wp / Wd)
            y0, y1 = int(y * Hp / H), int((y + 1) * Hp / H)
            im[y0:y1, x0:x1, 3] = 0
    sNN = os.path.basename(rgba_file).split("-s")[-1].split("-")[0].split(".")[0]
    out_suf = cfg.get("out_suf") or f"{cfg['suf']}fix1"
    out = os.path.join(d, f"a06p{num}-{out_suf}-s{sNN}-rgba.png")
    Image.fromarray(im, "RGBA").save(out)
    hx = {pal[CH.index(c)]: cnt[c] for c in cnt}
    for h in pal:
        if h in hx:
            print(f"  {h} {hx[h]:4d} {hx[h]/N*100:5.1f}%  target {tgt.get(h,0)/N*100:5.1f}%")
    print("  saved", os.path.basename(out))


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        main(arg)
