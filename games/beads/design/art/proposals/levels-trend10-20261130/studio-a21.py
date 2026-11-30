#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A21 蔬菜篮：Figma 豆面（8px RGBA）→ beads-studio 错位定价（artkal-s，draft=1，0 次 Token Plan 调用）。

口径与 A20 一致：palette=artkal-s、cellmode=mode、smooth=0、swaps=0、noframe=1、notrim=1、mis=max。
用法：python3 studio-a21.py                 # 处理全部 A21 关
      python3 studio-a21.py A21-P09-basket-boss   # 只处理一关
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
    "A21-P01-carrot",
    "A21-P02-tomato",
    "A21-P03-eggplant",
    "A21-P04-radish",
    "A21-P05-onion",
    "A21-P06-potato",
    "A21-P07-peapod",
    "A21-P08-mushroom",
    "A21-P09-basket-boss",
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
