#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A17 游乐场：Figma 豆面（8px RGBA）→ beads-studio 错位定价（artkal-s，draft=1，0 次 Token Plan 调用）。

口径与 A16 一致：palette=artkal-s、cellmode=mode、smooth=0、swaps=0、noframe=1、notrim=1、mis=max。
用法：python3 studio-a17.py            # 处理全部 A17 关
      python3 studio-a17.py A17-P09-ferriswheel   # 只处理一关
产物：<关目录>/studio-full-response-f1-max-<base>-c<colors>.json
"""
import base64
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

BATCH = os.path.dirname(os.path.abspath(__file__))
PORT = os.environ.get("STUDIO_PORT", "8787")
DIRS = [
    "A17-P01-ball",
    "A17-P02-kite",
    "A17-P03-top",
    "A17-P04-sandcastle",
    "A17-P05-rattle",
    "A17-P06-bumpercar",
    "A17-P07-slide",
    "A17-P08-rockinghorse",
    "A17-P09-ferriswheel",
]


def run(d):
    fp = json.load(open(os.path.join(BATCH, d, "figma-pattern.json"), encoding="utf-8"))
    base = fp["base"]
    cols = rows = fp["cols"]
    colors = fp["colors"]
    rgba = os.path.join(BATCH, d, f"{base}-f1-s1-rgba.png")
    im = np.asarray(Image.open(rgba).convert("RGBA"))
    h, w = im.shape[:2]
    body = json.dumps({"w": w, "h": h, "data": base64.b64encode(im.tobytes()).decode()}).encode()
    board = f"{base}-f1-max-{cols}-c{colors}"
    url = (
        f"http://127.0.0.1:{PORT}/api/generate?cols={cols}&rows={rows}&board={board}"
        f"&palette=artkal-s&colors={colors}&colorsmode=error&cellmode=mode&smooth=0&swaps=0"
        f"&noframe=1&notrim=1&mis=max&draft=1"
    )
    req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json"})
    resp = json.loads(urllib.request.urlopen(req, timeout=300).read().decode())
    out = os.path.join(BATCH, d, f"studio-full-response-f1-max-{cols}-c{colors}.json")
    json.dump(resp, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    mis = resp.get("mis") or {}
    print(
        f"{d}: importable={resp.get('importable')} blockers={resp.get('blockers')} "
        f"colorsUsed={resp.get('colorsUsed')} F={mis.get('F')} steps={(resp.get('pricing') or {}).get('steps')} "
        f"time={(resp.get('levelDraft') or {}).get('time')} cycle={(resp.get('levelDraft') or {}).get('cycleProfile')}"
    )


if __name__ == "__main__":
    targets = sys.argv[1:] or DIRS
    for d in targets:
        run(d)
