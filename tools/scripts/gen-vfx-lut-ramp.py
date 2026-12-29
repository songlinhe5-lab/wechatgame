#!/usr/bin/env python3
"""
Deterministic zero-random generator for 64x4 1D LUT gradient ramp textures
used by 《千面拼豆》 GPU VFX shaders (`vfx-ring-dissolve.effect`, `vfx-rim-flow.effect`).

Rows (RGBA 8-bit, 64x4, power-of-two, no mipmap bleed across adjacent ramps):
  Row 0 (v ≈ 0.125): primary ring / impact burst ramp
  Row 1 (v ≈ 0.375): secondary / frost / steam ramp
  Row 2 (v ≈ 0.625): rim flow / combo aura ramp
  Row 3 (v ≈ 0.875): glaze / finale highlight ramp

Usage:
  python3 tools/scripts/gen-vfx-lut-ramp.py
"""
from pathlib import Path
from typing import List, Tuple
from PIL import Image

WIDTH = 64
HEIGHT = 4

Stop = Tuple[float, Tuple[int, int, int]]

THEMES: dict[str, List[List[Stop]]] = {
    "vfx-classic": [
        # Row 0: primary ring / impact (deeper warm honey amber on #F1E8D8 paper)
        [(0.00, (112, 62, 20)), (0.38, (206, 132, 42)), (0.76, (242, 198, 114)), (1.00, (255, 246, 224))],
        # Row 1: secondary / frost / steam (celadon mist)
        [(0.00, (79, 123, 120)), (0.40, (139, 192, 184)), (0.78, (203, 232, 227)), (1.00, (246, 253, 252))],
        # Row 2: rim flow / combo aura (caramel to sunlit amber)
        [(0.00, (158, 93, 32)), (0.38, (224, 152, 58)), (0.74, (255, 216, 138)), (1.00, (255, 248, 235))],
        # Row 3: glaze / finale highlight (rich antique bronze to warm gold leaf)
        [(0.00, (128, 76, 30)), (0.42, (224, 166, 62)), (0.78, (255, 228, 156)), (1.00, (255, 251, 238))],
    ],
    "vfx-sakura": [
        # Row 0: primary ring / impact (deeper rose to blush silk)
        [(0.00, (130, 44, 78)), (0.38, (242, 122, 154)), (0.76, (255, 198, 214)), (1.00, (255, 244, 248))],
        # Row 1: secondary / frost / steam (dusk lavender to cool pearl)
        [(0.00, (110, 91, 136)), (0.40, (191, 170, 212)), (0.78, (234, 221, 242)), (1.00, (250, 247, 253))],
        # Row 2: rim flow / combo aura (crimson petal to coral sakura)
        [(0.00, (181, 72, 111)), (0.38, (255, 133, 166)), (0.74, (255, 196, 214)), (1.00, (255, 244, 247))],
        # Row 3: glaze / finale highlight (rich dusty rosewood to petal gold)
        [(0.00, (148, 62, 96)), (0.42, (244, 154, 182)), (0.78, (255, 216, 228)), (1.00, (255, 248, 250))],
    ],
}


def sample_ramp(stops: List[Stop], t: float) -> Tuple[int, int, int, int]:
    if t <= stops[0][0]:
        r, g, b = stops[0][1]
        return (r, g, b, 255)
    for i in range(len(stops) - 1):
        t0, c0 = stops[i]
        t1, c1 = stops[i + 1]
        if t <= t1:
            u = (t - t0) / max(1e-6, t1 - t0)
            r = round(c0[0] + (c1[0] - c0[0]) * u)
            g = round(c0[1] + (c1[1] - c0[1]) * u)
            b = round(c0[2] + (c1[2] - c0[2]) * u)
            return (r, g, b, 255)
    r, g, b = stops[-1][1]
    return (r, g, b, 255)


def bundle_size_excluding_meta(bundle_dir: Path) -> int:
    total = 0
    for p in bundle_dir.rglob("*"):
        if p.is_file() and not p.name.endswith(".meta"):
            total += p.stat().st_size
    return total


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    bundles_root = repo_root / "games/beads/cocos/assets/bundles"

    for bundle_name, rows in THEMES.items():
        img = Image.new("RGBA", (WIDTH, HEIGHT))
        px = img.load()
        for y, stops in enumerate(rows):
            for x in range(WIDTH):
                t = x / float(WIDTH - 1)
                px[x, y] = sample_ramp(stops, t)
        out_path = bundles_root / bundle_name / "lut_ramp_64x4.png"
        img.save(out_path, format="PNG", optimize=True)
        lut_bytes = out_path.stat().st_size
        total_bytes = bundle_size_excluding_meta(bundles_root / bundle_name)
        print(f"{bundle_name}: wrote {out_path.name} ({lut_bytes} B), bundle total (excl. .meta) = {total_bytes} B ({total_bytes / 1024:.2f} KB)")


if __name__ == "__main__":
    main()
