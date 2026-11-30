#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A22 主食料理：Figma 豆面（8px RGBA）→ beads-studio 错位定价（artkal-s，draft=1，0 次 Token Plan 调用）。

口径与 A21 一致：palette=artkal-s、cellmode=mode、smooth=0、swaps=0、noframe=1、notrim=1、mis=max。
用法：python3 studio-a22.py                       # 处理全部 A22 关
      python3 studio-a22.py A22-P09-platter-boss  # 只处理一关
产物：<关目录>/studio-full-response-f1-max-<cols>-c<colors>.json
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
    "A22-P01-dumpling",
    "A22-P02-bun",
    "A22-P03-pizza",
    "A22-P04-burger",
    "A22-P05-sushi",
    "A22-P06-ramen",
    "A22-P07-drumstick",
    "A22-P08-sandwich",
    "A22-P09-platter-boss",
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
    mis = (resp.get("report") or {}).get("mis") or {}
    print(
        f"{d}: importable={resp.get('importable')} blockers={resp.get('blockers')} "
        f"F={mis.get('F')} tier={((resp.get('levelDraft') or {}).get('pricing') or {}).get('tier')} "
        f"time={(resp.get('levelDraft') or {}).get('time')}"
    )


if __name__ == "__main__":
    targets = sys.argv[1:] or DIRS
    for d in targets:
        run(d)
