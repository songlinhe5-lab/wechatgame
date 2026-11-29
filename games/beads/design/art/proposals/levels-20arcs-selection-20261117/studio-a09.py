#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A09 小小城 · 单关上送 studio 量化（draft=1，0 次 Token Plan 调用）。

与 studio-a08.py 的唯一差异：`palette=16`（2026-11-29 珠色板扩到 16 色，
P8/P9 需 10/13 色；`--palette 10` 只会取 16 色板的前 10 色 ⇒ 超 10 色关无法出盘）。
其余口径同 A04/A05：colorsmode=error&cellmode=mode&smooth=0&swaps=0&noframe=1&notrim=1&mis=max&draft=1。
用法：python3 studio-a06.py <关卡目录> <base> <suffix> <cols> <rows> <colors>
  例：python3 studio-a06.py A06-P06-macaron a06p06 v3 36 36 9
产物（写回关卡目录）：studio-full-response-<suf>-max-<cols>-c<colors>.json /
      studio-full-verify-<suf>-max-<cols>-c<colors>.json / <base>-<suf>-max-<cols>-c<colors>-beads-plain.png
"""
import base64
import glob
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw

BATCH = os.path.dirname(os.path.abspath(__file__))
CHARS = "123456789ABCDEFGH"
CELL = 40

d, base, suf, cols, rows = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
colors = int(sys.argv[6]) if len(sys.argv) > 6 else 0
minblock = int(sys.argv[7]) if len(sys.argv) > 7 else 1

cands = sorted(glob.glob(os.path.join(BATCH, d, f"{base}-{suf}-s*-rgba.png")))
if not cands:
    raise SystemExit(f"未找到 {base}-{suf}-s*-rgba.png")
rgba = cands[-1]
im = np.asarray(Image.open(rgba).convert("RGBA"))
h, w = im.shape[:2]
body = json.dumps({"w": w, "h": h, "data": base64.b64encode(im.tobytes()).decode()}).encode()
tag = f"-mb{minblock}" if minblock > 1 else ""
board = f"{base}-{suf}-max-{cols}-c{colors}{tag}"
PORT = os.environ.get("STUDIO_PORT", "8787")
url = (f"http://127.0.0.1:{PORT}/api/generate?cols={cols}&rows={rows}&board={board}&palette=16&colors={colors}"
       f"&colorsmode=error&cellmode=mode&smooth=0&swaps=0&noframe=1&notrim=1&mis=max&draft=1")
if minblock > 1:
    url += f"&minblock={minblock}"
req = urllib.request.Request(url, data=body, method="POST",
                             headers={"Content-Type": "application/json"})
resp = json.loads(urllib.request.urlopen(req, timeout=180).read().decode())
json.dump(resp, open(os.path.join(BATCH, d, f"studio-full-response-{suf}-max-{cols}-c{colors}{tag}.json"), "w"),
          ensure_ascii=False, indent=2)

pat = resp["pattern"]
pal = resp["paletteHex"]
rows_pat = pat if isinstance(pat, list) else pat.splitlines()
out = Image.new("RGB", (cols * CELL, rows * CELL), "#ECEAF3")
dr = ImageDraw.Draw(out)
counts = {}
for y, row in enumerate(rows_pat):
    for x, ch in enumerate(row):
        if ch == ".":
            continue
        counts[ch] = counts.get(ch, 0) + 1
        dr.rectangle([x * CELL + 1, y * CELL + 1, (x + 1) * CELL - 2, (y + 1) * CELL - 2],
                     fill=pal[CHARS.index(ch)])
out.save(os.path.join(BATCH, d, f"{base}-{suf}-max-{cols}-c{colors}{tag}-beads-plain.png"))

mis = resp.get("mis") or {}
verify = {
    "board": board,
    "importable": resp.get("importable"),
    "blockers": resp.get("blockers"),
    "voidCells": resp.get("report", {}).get("voidCells", resp.get("voidCells")),
    "colorsUsed": resp.get("colorsUsed"),
    "paletteHex": pal,
    "balancedChanged": resp.get("colorLimit", {}).get("balancedChanged", resp.get("balancedChanged")),
    "mis": mis,
    "pricing": resp.get("pricing"),
    "adjacency": resp.get("adjacency"),
    "colorErrorFinal": (resp.get("colorError") or {}).get("final") if isinstance(resp.get("colorError"), dict) else resp.get("colorError"),
    "report": resp.get("report"),
}
json.dump(verify, open(os.path.join(BATCH, d, f"studio-full-verify-{suf}-max-{cols}-c{colors}{tag}.json"), "w"),
          ensure_ascii=False, indent=2)

tot = sum(counts.values())
shares = {pal[CHARS.index(ch)]: round(c / tot * 100, 1) for ch, c in counts.items()}
print(f"{base}-{suf}: importable={resp.get('importable')} blockers={resp.get('blockers')} "
      f"colorsUsed={resp.get('colorsUsed')} F={mis.get('F')} steps={(resp.get('pricing') or {}).get('steps')} "
      f"colorError={verify['colorErrorFinal']}")
print("palette", pal)
print("shares", shares)
print("report", json.dumps(resp.get("report"), ensure_ascii=False))
