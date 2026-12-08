#!/usr/bin/env python3
"""WXG-T-1213 弹窗标题纹理字体出图（美术轨 · 确定性本地渲染，零模型）。

规格真源 = production/specs/beads-dialog-title-texture/spec.md §3.1/§3.2 + §7 拍板
（2026-12-08：① 分族定色 ② finishAll/finishChapter 去 emoji ③ buyConfirm 静态
「再用一次？」⇒ 22 张 ⑧ Δ≤4 设计 px）。

- 画布 = advance 宽 + 2×留白 × em 行框高 + 2×留白（留白 16 设计 px ≥ dx9+2×blur3=15）；
- 锚点 = PIL anchor='mm'（advance 中点 + ascent/descent 中线）落画布正中
  ⇒ 与缺图腿 `align:'center', baseline:'middle'` 语义等价（⛔ 非墨迹 bbox 居中）；
- 投影烘进 PNG：dx 9 / dyDown 7 / blur 3 / alpha 0.8（LEVEL_DETAIL_TITLE_SHADOW 同值，@2x 加倍）；
- 一律 PNG（K-139）；投放件 = pal-256 调色板量化（mediancut，无抖动，与现役投放同族）。

用法（仓库根）：
  python3 games/beads/design/ai-workflows/gen-dialog-title-textures.py \
      [--font games/beads/design/fonts/ChironGoRoundTC-ExtraBold.otf] \
      [--out-proposals temp/title-texture-proposals] [--ship]
  --ship 缺省只出「提案」到 temp/（含 manifest.json），确认后加 --ship 落
  final 正本 + cocos 投放件。⛔ 字体缺失 / 非 Chiron 一律拒绝 --ship。
"""
import argparse
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[4]
PALETTE_TS = ROOT / 'games/beads/src/view/palette.ts'
FONT_DEFAULT = ROOT / 'games/beads/design/fonts/ChironGoRoundTC-800EB.otf'
PROPOSAL_DIR = ROOT / 'games/beads/design/art/proposals/dialog-title-texture-20261208'
FINAL_DIR = ROOT / 'games/beads/design/art/final/assets/detail/dialog-title'
SHIP_DIR = ROOT / 'games/beads/cocos/assets/textures/detail'

SCALE = 2                    # @2x（spec §3.2）
PAD_DESIGN = 16              # 每边留白 ≥ dx9 + 2×blur3 = 15（spec §3.2 对齐行）
SHADOW_DX, SHADOW_DY, SHADOW_BLUR, SHADOW_ALPHA = 9, 7, 3, 0.8  # LEVEL_DETAIL_TITLE_SHADOW

# 22 键（包 D spec §3.1 + §7 拍板 ②③ 定版文案）；fam: wood=木牌16 / paper=纸面板3 / none=无底板2
TITLES = [
    ('levelDetail',      'level_detail',      '关卡详情',      'wood'),
    ('levelSelect',      'level_select',      '选关',          'wood'),
    ('settings',         'settings',          '设置',          'wood'),
    ('skins',            'skins',             '装扮馆',        'wood'),
    ('skinConfirmBuy',   'skin_confirm_buy',  '确认解锁',      'wood'),
    ('skinConfirmEquip', 'skin_confirm_equip','确认穿戴',      'wood'),
    ('staminaEmpty',     'stamina_empty',     '体力不足',      'wood'),
    ('signin',           'signin',            '七日签到',      'wood'),
    ('gallery',          'gallery',           '拼豆展厅',      'wood'),
    ('memorialCard',     'memorial_card',     '完成纪念卡',    'wood'),
    ('dailyChallenge',   'daily_challenge',   '每日挑战',      'wood'),
    ('rank',             'rank',              '好友榜',        'wood'),
    ('pause',            'pause',             '暂停',          'wood'),
    ('failTimeout',      'fail_timeout',      '时间到',        'wood'),
    ('clear',            'clear',             '过关',          'wood'),
    ('clearZen',         'clear_zen',         '禅意完工',      'wood'),
    ('clearDaily',       'clear_daily',       '每日通关',      'wood'),
    ('giveUpConfirm',    'give_up_confirm',   '确定放弃本关？','paper'),
    ('sprintSettle',     'sprint_settle',     '冲刺结束',      'paper'),
    ('buyConfirm',       'buy_confirm',       '再用一次？',    'paper'),
    ('finishAll',        'finish_all',        '全部通关',      'none'),
    ('finishChapter',    'finish_chapter',    '本章通关',      'none'),
]

# §7 拍板 ① 分族 + 2026-12-08 token 映射定版（选项 A 主流票）：
#   木牌16→plateSubInk 暖奶油 / 纸面板3→text 深墨 / 无底板2→woodText 奶油白；⛔ 只读 palette.ts，不新增裸 hex
FAM_FILL = {'wood': 'plateSubInk', 'paper': 'text', 'none': 'woodText'}
SHADOW_TOKEN = 'plateTitleInk'   # spec §3.4 投影色真源

# §7-⑧ 超阈处置选项 A（用户 2026-12-08 拍板）：资产侧墨迹补偿——
# 每键在画布内平移字形，使纹理填充墨迹中心 = 缺图腿（Chrome bold 64px sans-serif）实测墨迹中心，
# 换图视觉跳变归零。⚠ 偏离 spec §3.2「画布中心 = em-box 中线」硬契约，口径由规划端随包 D 同步。
# 目标值 = 包 D checklist §4 实测表；finishAll/finishChapter（去🎊）与 buyConfirm（静态新文案）
# 为 2026-12-08 同法复测（探针页 temp/title-anchor-probe.html，19 未变键复测值与原表逐条一致）。
# 单位 = 设计 px，x 右正 / y 上正。
INK_TARGET = {
    'levelDetail': (-0.5, 4), 'levelSelect': (-0.5, 4), 'settings': (-0.5, 3),
    'skins': (-1.5, 4), 'skinConfirmBuy': (-0.5, 3.5), 'skinConfirmEquip': (-0.5, 4),
    'staminaEmpty': (-1, 3.5), 'signin': (-1.5, 4), 'gallery': (-1.5, 3.5),
    'memorialCard': (-1, 3.5), 'dailyChallenge': (-0.5, 3.5), 'rank': (-0.5, 3.5),
    'pause': (-0.5, 4), 'failTimeout': (-0.5, 4), 'giveUpConfirm': (-16.5, 4),
    'clear': (-0.5, 3.5), 'clearZen': (-1, 3.5), 'clearDaily': (-0.5, 4),
    'finishAll': (-1, 4), 'finishChapter': (-1, 4), 'sprintSettle': (0, 4),
    'buyConfirm': (-16, 4),
}


def load_palette_hexes() -> dict:
    src = PALETTE_TS.read_text(encoding='utf-8')
    out = {}
    for m in re.finditer(r"^\s*(\w+):\s*'#([0-9A-Fa-f]{6})'", src, re.M):
        out.setdefault(m.group(1), m.group(2).upper())
    need = set(FAM_FILL.values()) | {SHADOW_TOKEN}
    missing = need - out.keys()
    if missing:
        raise SystemExit(f'palette.ts 缺色值键：{missing}')
    return out


def render(font: ImageFont.FreeTypeFont, text: str, fill_hex: str, shadow_hex: str, target):
    asc, desc = font.getmetrics()          # @ 字号像素（此处字号 = 64×SCALE）
    adv = font.getlength(text)             # advance 宽（含末字全角标点）
    pad = PAD_DESIGN * SCALE
    w = int(adv + 2 * pad + 0.5)
    h = asc + desc + 2 * pad
    w += w % 2
    h += h % 2                            # 偶数边，中心即整数像素
    canvas = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    cx, cy = w / 2, h / 2
    # ① 墨迹补偿（选项 A）：先按 mm 落笔测填充墨心，再平移字形使墨心 = 缺图腿实测值
    probe = Image.new('L', (w, h), 0)
    ImageDraw.Draw(probe).text((cx, cy), text, font=font, anchor='mm', fill=255)
    pb = probe.getbbox()
    if pb is None:
        raise SystemExit(f'空字形：{text!r}')
    ox = cx + target[0] * SCALE - (pb[0] + pb[2]) / 2   # 画布坐标平移量
    oy = cy - target[1] * SCALE - (pb[1] + pb[3]) / 2
    tx, ty = cx + ox, cy + oy
    # ② 投影层：同字偏 (dx, +dyDown)，高斯模糊 blur，α 0.8
    sh = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sh).text(
        (tx + SHADOW_DX * SCALE, ty + SHADOW_DY * SCALE), text, font=font, anchor='mm',
        fill=(*tuple(int(shadow_hex[i:i+2], 16) for i in (0, 2, 4)), int(255 * SHADOW_ALPHA)))
    sh = sh.filter(ImageFilter.GaussianBlur(SHADOW_BLUR * SCALE))
    canvas.alpha_composite(sh)
    # ③ 填充层
    ImageDraw.Draw(canvas).text(
        (tx, ty), text, font=font, anchor='mm',
        fill=(*tuple(int(fill_hex[i:i+2], 16) for i in (0, 2, 4)), 255))
    return canvas


def ink_offset(img: Image.Image):
    """**填充字墨**（α≥250，排除投影半透明像素）bbox 中心 − 画布中心
    （设计 px，x 右正 / y 上正）——供 §6 Scenario 2 登记。"""
    alpha = img.getchannel('A').point(lambda v: 255 if v >= 250 else 0)
    bb = alpha.getbbox()
    if bb is None:
        return None
    ix, iy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
    cx, cy = img.width / 2, img.height / 2
    return (round((ix - cx) / SCALE, 2), round((cy - iy) / SCALE, 2))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--font', default=str(FONT_DEFAULT))
    ap.add_argument('--out-proposals', default=str(PROPOSAL_DIR))
    ap.add_argument('--ship', action='store_true',
                    help='落 final 正本 + cocos pal-256 投放件（⛔ 非 Chiron 字体拒绝）')
    args = ap.parse_args()

    fpath = Path(args.font)
    if not fpath.exists():
        raise SystemExit(f'字体文件不存在：{fpath}\n⇒ 放置 Chiron GoRound TC ExtraBold (.otf/.ttf) 后重跑')
    if args.ship and 'chiron' not in fpath.name.lower():
        raise SystemExit(f'--ship 拒绝：{fpath.name} 非 Chiron 正本字体（⛔ 不得用替代字族落库）')

    hexes = load_palette_hexes()
    size = 64 * SCALE
    font = ImageFont.truetype(str(fpath), size)
    outdir = Path(args.out_proposals).resolve()
    outdir.mkdir(parents=True, exist_ok=True)
    manifest = {'font': str(fpath), 'fontMetrics': dict(zip(('ascent', 'descent'), font.getmetrics())),
                'sizeDesign': 64, 'scale': SCALE, 'padDesign': PAD_DESIGN, 'items': []}

    for key, snake, text, fam in TITLES:
        img = render(font, text, hexes[FAM_FILL[fam]], hexes[SHADOW_TOKEN], INK_TARGET[key])
        ink = ink_offset(img)
        # 补偿自检：实测墨心须收敛到目标 ±0.5 设计 px（1x），否则说明平移模型失真
        assert abs(ink[0] - INK_TARGET[key][0]) <= 0.5 and abs(ink[1] - INK_TARGET[key][1]) <= 0.5, \
            f'{key}: inkΔ={ink} 偏离目标 {INK_TARGET[key]} 超 0.5'
        p = outdir / f'ui_title_{snake}@2x.png'
        img.save(p)
        item = {'key': key, 'text': text, 'family': fam, 'fillToken': FAM_FILL[fam],
                'fillHex': hexes[FAM_FILL[fam]], 'shadowHex': hexes[SHADOW_TOKEN],
                'pixels': [img.width, img.height], 'box1x': [img.width / SCALE, img.height / SCALE],
                'inkOffsetDesignPx': ink, 'inkTargetDesignPx': list(INK_TARGET[key]),
                'proposal': str(p.relative_to(ROOT))}
        if args.ship:
            FINAL_DIR.mkdir(parents=True, exist_ok=True)
            SHIP_DIR.mkdir(parents=True, exist_ok=True)
            fp = FINAL_DIR / f'ui_title_{snake}@2x.png'
            img.save(fp, optimize=True)
            q = img.quantize(colors=256, method=2, dither=0)  # MEDIANCUT / NONE（旧 Pillow 兼容）
            sp = SHIP_DIR / f'ui_title_{snake}.png'
            q.save(sp, optimize=True)
            item['final'] = str(fp.relative_to(ROOT))
            item['ship'] = str(sp.relative_to(ROOT))
            item['shipBytes'] = sp.stat().st_size
        manifest['items'].append(item)
        print(f"{key:16s} {text:8s} {fam:5s} px={img.width}x{img.height} "
              f"box1x={item['box1x']} inkΔ={item['inkOffsetDesignPx']}")

    mp = outdir / 'manifest.json'
    mp.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'manifest → {mp}')
    if not args.ship:
        print('（提案模式：未落 final/cocos；确认后用 --ship 出正本+投放件）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
