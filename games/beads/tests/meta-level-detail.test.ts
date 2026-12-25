/**
 * `[WXG-T-601 / T-602]` 关卡详情弹窗（选关墙格 → 详情 → 开始）—— **判据只钉工程可证面**：
 *  ① 流程：点已解锁格开详情（不扣心）→ 「开始」进关（扣 1 心）；「返回」回选关页。
 *  ② 版面不变式：几何 = Figma `92:36` 原值（木牌 581×1044 @89 / 开始 326×154 @212 / 返回 È Ð80 同中线）；
 *     内容带不压板标题、不压开始钮。
 *  ③ 绘制面：无位图宿主 ⇒ 程序化回退腿（副标题 / 文字星 / 难度行 / 色豆·时长行 / 右上 ✕ 凹槽）；
 *     注入位图宿主 ⇒ 木牌 / 开始 / 三枚星全部走 blit；`[WXG-T-1344]` 详情页不放道具信息。
 *
 * 设计真源：Figma 关卡详情弹窗（file `PBIK3RbfGlfzFsAnd97ZsP` / node `92:36`）；
 * 几何单源：`config/tuning/level-detail.ts`（绘制与热区共读）。
 * 语义判据（闸门/体力/事件）仍住 `arc-level-select.test.ts` / `arc-stamina-refill.test.ts`，
 * ⛔ 本文件不重复造判据，只补「详情弹窗自身」的形状门。
 */

import { afterEach, describe, it, expect } from 'vitest';
import { LEVELS } from '../src/config/levels.js';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    RenderModelBuilder,
    Viewport,
    createRng,
    type EventMap,
    type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { hitTestMeta, metaLayout, setMenuBitmapResolver, type MetaViewData } from '../src/view/meta-view.js';
import { drawLevelDetailPage } from '../src/view/meta-level-detail-page.js';
import { levelDetailBand, levelDetailPlate } from '../src/view/meta-layout.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { LEVEL_DETAIL_TIPS } from '../src/config/detail-tips.js';
import { DEFAULT_PALETTE, withAlpha } from '../src/view/palette.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { DESIGN_H, DESIGN_W, LEVEL_DETAIL_GEO, LEVEL_DETAIL_TEXT_ALPHA, LEVEL_DETAIL_TEXTURES, LEVEL_DETAIL_TITLE_SHADOW, MENU_TEXTURES, STAMINA_START_COST, WALL_ROWS } from '../src/config/tuning.js';

const META_KEY = 'test.t602.meta';
const PLAY_KEY = 'test.t602.play';

interface Rig {
    readonly shell: BeadsShell;
    readonly overlayEvents: { open: boolean; name: string }[];
}

function rig(): Rig {
    const now = 1_700_000_000_000;
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const storage = platform.createStorage();
    storage.set(PLAY_KEY, JSON.stringify({ ...defaultBeadsSave(), maxUnlockedLevel: 9 }));
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta() }));
    const events = new EventBus<EventMap>();
    const services: GameServices = {
        events,
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('t602-seed'),
        viewport: new Viewport(DESIGN_W, DESIGN_H),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const overlayEvents: { open: boolean; name: string }[] = [];
    (events as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on('meta:overlay', (p) =>
        overlayEvents.push(p as { open: boolean; name: string }),
    );
    const shell = createBeadsShell({ clock: () => now, metaKey: META_KEY, play: { saveKey: PLAY_KEY } });
    shell.init(services);
    return { shell, overlayEvents };
}

type Btn = { box: { x: number; y: number; w: number; h: number } };
const center = (b: Btn): [number, number] => [b.box.x + b.box.w / 2, b.box.y + b.box.h / 2];
const btn = (overlay: 'levels' | 'level-detail' | 'none', id: string, slot?: number): Btn =>
    metaLayout(overlay, WALL_ROWS).buttons.find(
        (b) => b.id === id && (slot === undefined || b.slot === slot),
    ) as Btn;

/** 主菜单 → 选关页（点 Boss 图位）。 */
function openLevels(shell: BeadsShell): void {
    const [x, y] = center(btn('none', 'open-levels'));
    expect(shell.tapMeta(x, y), 'Boss 图位 = 选关入口').toBe(true);
    expect(shell.overlay).toBe('levels');
}
/** 选关页第 slot 格 → 关卡详情。 */
function openDetail(shell: BeadsShell, slot: number): void {
    const [x, y] = center(btn('levels', 'pick-level', slot));
    expect(shell.tapMeta(x, y), '点格 → 开关卡详情').toBe(true);
    expect(shell.overlay, '详情弹窗叠在选关页上').toBe('level-detail');
}
/** 走真渲染链拿一帧（shell ⇒ buildRenderModel）。 */
function frame(shell: BeadsShell) {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    shell.buildRenderModel(b);
    return b.end().commands as unknown as {
        kind: string;
        text?: string;
        r?: number;
        x?: number;
        y?: number;
        w?: number;
        h?: number;
        x1?: number;
        y1?: number;
        x2?: number;
        y2?: number;
        lineWidth?: number;
        textureId?: string;
        font?: string;
        fill?: string;
        shadow?: { offsetX: number; offsetY: number; blur?: number };
    }[];
}

afterEach(() => setMenuBitmapResolver());

describe('[WXG-T-601] 关卡详情弹窗 — 流程', () => {
    it('点已解锁格开详情：不扣心、发出 open 事件；「开始」才进关并扣 1 心', () => {
        const r = rig();
        const before = r.shell.meta!.stamina;
        openLevels(r.shell);
        openDetail(r.shell, 8);

        expect(r.shell.meta!.stamina, '开详情不是开局 ⇒ 不扣心').toBe(before);
        expect(r.shell.screen, '仍停在菜单壳（弹窗盖在其上）').toBe('menu');
        expect(r.overlayEvents.at(-1), '弹窗开启事件').toEqual({ open: true, name: 'level-detail' });

        const [x, y] = center(btn('level-detail', 'start-detail'));
        expect(r.shell.tapMeta(x, y), '「开始」= 可点').toBe(true);
        expect(r.shell.screen, '开始 = 进玩法').toBe('play');
        expect(r.shell.meta!.stamina, '开局扣 1 心').toBe(before - STAMINA_START_COST);
        expect(r.overlayEvents.at(-1), '进关即收弹窗').toEqual({ open: false, name: 'none' });
    });

    it('右上 ✕ 关闭回选关页（不是回主菜单），详情态清零', () => {
        const r = rig();
        openLevels(r.shell);
        openDetail(r.shell, 8);

        const [x, y] = center(btn('level-detail', 'close-detail'));
        expect(r.shell.tapMeta(x, y), '✕ = 可点').toBe(true);
        expect(r.shell.overlay, '退回下一层 = 选关页').toBe('levels');
        expect(r.shell.screen, '不离开菜单壳').toBe('menu');

        // 详情态已清：再开一次仍是新会话（不是上一次的残留关）。
        openDetail(r.shell, 3);
        const b = btn('level-detail', 'start-detail');
        expect(b.box.w, '开始钮宽 = Figma 300（718:383）').toBe(300);
    });

    it('点木牌外空白关闭；点木牌内空白不关', () => {
        const r = rig();
        openLevels(r.shell);
        openDetail(r.shell, 8);

        const plate = levelDetailPlate();
        // 牌内空白（左上角内侧，不在任何钮上）⇒ 不关。
        expect(r.shell.tapMeta(plate.x + 10, plate.y + plate.h - 10), '牌内空白 = 零命中').toBe(false);
        expect(r.shell.overlay, '仍停在详情').toBe('level-detail');

        // 牌外（左侧留白）⇒ 关。
        expect(r.shell.tapMeta(20, plate.y + plate.h / 2), '牌外空白 = 关闭').toBe(true);
        expect(r.shell.overlay, '关闭 = 回选关页').toBe('levels');
    });
});

describe('[WXG-T-602] 关卡详情弹窗 — 版面不变式（`[WXG-T-1220 §3.2-2]` tall 模版内容带单源）', () => {
    it('木牌 / 开始 / 右上 ✕ 的绝对几何 = tall 模版单源，点牌外可关、点牌内空白不关', () => {
        const plate = levelDetailPlate();
        expect(plate, '木牌 581×1044 严格居中 @ x84.5 / y_up 145').toEqual({ x: 84.5, y: 145, w: 581, h: 1044 });

        const band = levelDetailBand();
        const cta = btn('level-detail', 'start-detail').box;
        expect(cta, '开始 300×142 @ x225 / y_up 172（Figma 718:383）').toEqual({ x: 225, y: 172, w: 300, h: 142 });

        const close = btn('level-detail', 'close-detail').box;
        expect(close.w, '刻槽热区 = TOUCH_MIN 88').toBe(88);
        expect(close.x + close.w / 2, '✕ 在牌右上（模版 closeCenter 619）').toBe(619);
        expect(close.y + close.h / 2, '✕ 中心 y_up = 1146').toBe(1146);
        expect(close.y, '✕ 不压开始钮').toBeGreaterThan(cta.y + cta.h);

        // 开始钮在牌内（底缘 = 内容框底，距牌底 54）；✕ 刻槽同样落在牌面右上。
        expect(cta.x).toBeGreaterThanOrEqual(plate.x);
        expect(cta.x + cta.w).toBeLessThanOrEqual(plate.x + plate.w);
        expect(cta.y).toBeGreaterThanOrEqual(plate.y);

        // 点牌外 = 关闭（四条遮罩带）；点牌内空白 = 零命中。
        const dismiss = metaLayout('level-detail', WALL_ROWS).buttons.filter((b) => b.id === 'dismiss-detail');
        expect(dismiss.length, '牌外四条贴边带').toBe(4);
        expect(hitTestMeta('level-detail', 20, plate.y + plate.h / 2)?.id, '左边空白').toBe('dismiss-detail');
        expect(hitTestMeta('level-detail', 375, plate.y + plate.h - 20), '牌内空白').toBeNull();

        // 内容带（band 单源）：四行信息（星 / 难度 / 其它 / 教学提示）都在开始钮之上、落在橱窗面板内；标题中线低于牌顶。
        expect(band.tipCy - 9, '教学提示行与开始钮不抢位').toBeGreaterThan(cta.y + cta.h);
        expect(band.tipCy - 9, '教学提示行底缘落在橱窗面板内').toBeGreaterThanOrEqual(band.showcaseY);
        expect(plate.y + 934, '板标题在牌内').toBeLessThan(plate.y + plate.h);

        // 稿面几何表自证：三颗星放大突出 58×60 / 净距 12；详情页不放道具（无 items 项）。
        expect(LEVEL_DETAIL_GEO.stars.size).toBe(58);
        expect(LEVEL_DETAIL_GEO.stars.h).toBe(60);
        expect(LEVEL_DETAIL_GEO.stars.gap).toBe(12);
        expect('items' in LEVEL_DETAIL_GEO, '详情页不放道具信息').toBe(false);

        // 四行自上而下：星行（58×60）→ 难度（bold 28）→ 其它信息（22）→ 教学提示（18），逐行不压。
        expect(band.starsTop - LEVEL_DETAIL_GEO.stars.h - (band.infoCy + 14), '星行底距难度行顶').toBeGreaterThanOrEqual(8);
        expect(band.infoCy - 14 - (band.captionCy + 11), '难度行底距第三行顶').toBeGreaterThanOrEqual(6);
        expect(band.captionCy - 11 - (band.tipCy + 9), '第三行底距教学提示行顶').toBeGreaterThanOrEqual(5);
        expect(band.tipCy - 9 - (cta.y + cta.h), '教学提示行底距开始钮顶').toBeGreaterThanOrEqual(12);
    });
});

describe('[WXG-T-602] 关卡详情弹窗 — 绘制面', () => {
    it('回退腿：大关名·小关名 / 文字星 / 难度行 / 色豆·时长行 / 右上 ✕ 圆', () => {
        const r = rig();
        openLevels(r.shell);
        openDetail(r.shell, 8);
        for (let i = 0; i < 40; i += 1) r.shell.update(1 / 60); // 等淡入到 1（否则整层 alpha=0）

        const cmds = frame(r.shell);
        const texts = cmds.filter((c) => c.kind === 'text').map((c) => c.text ?? '');
        expect(texts, '副标题 = 大关名·小关名').toContain(`初见集·${LEVELS[8]!.name}`);
        expect(texts, '板标题').toContain('关卡详情');
        expect(texts, 'CTA 文案复用主菜单令牌').toContain(COPY_TOKENS.btn_start_label);
        expect(texts.some((t) => ['简单', '中等', '难', '超难'].some((l) => t === `难度：${l}`)), '难度行').toBe(true);
        expect(texts.some((t) => /^\d+色·\d+豆·约\d+分钟$/.test(t)), '第三行 = 精简色豆·约时长').toBe(true);
        expect(texts.filter((t) => LEVEL_DETAIL_TIPS.includes(t)).length, '最底教学提示恰一行（来自池）').toBe(1);
        expect(texts, '无星 ⇒ 空心文字档').toContain('☆☆☆');

        // `[WXG-T-1344]` 难度突出（bold 28 全墨）/ 其它信息弱化 / 提示最弱：同一命令取色定档。
        const diffCmd = cmds.find((c) => c.kind === 'text' && /^难度：/.test(c.text ?? ''));
        expect(diffCmd!.font, '难度字号 = bold 28').toBe(UI_FONT.detailDifficulty);
        expect(diffCmd!.fill, '难度 = 全墨').toBe(DEFAULT_PALETTE.plateTitleInk);
        const capCmd = cmds.find((c) => c.kind === 'text' && /^\d+色·\d+豆·约\d+分钟$/.test(c.text ?? ''));
        expect(capCmd!.font, '第三行 22').toBe(UI_FONT.cell);
        expect(capCmd!.fill, '第三行弱化墨').toBe(withAlpha(DEFAULT_PALETTE.plateTitleInk, LEVEL_DETAIL_TEXT_ALPHA.caption));
        const tipCmd = cmds.find((c) => c.kind === 'text' && LEVEL_DETAIL_TIPS.includes(c.text ?? ''));
        expect(tipCmd!.x, '提示行中心 = band.cx').toBe(levelDetailBand().cx);
        expect(tipCmd!.y, '提示行中线 = band.tipCy（最底）').toBe(levelDetailBand().tipCy);
        expect(tipCmd!.font, '提示 18').toBe(UI_FONT.detailHint);
        expect(tipCmd!.fill, '提示最弱墨').toBe(withAlpha(DEFAULT_PALETTE.plateTitleInk, LEVEL_DETAIL_TEXT_ALPHA.tip));

        // 板标题投影（Figma 95:59 DROP_SHADOW +9,+7 blur3）：单条文字命令携带 shadow。
        const titles = cmds.filter((c) => c.kind === 'text' && c.text === '关卡详情');
        expect(titles.length, '标题 = 单条带 shadow 的命令').toBe(1);
        const titleShadow = titles[0]!.shadow;
        expect(titleShadow, '标题必须带投影').toBeDefined();
        expect(titleShadow!.offsetX, '投影 x 偏移 = 稿面 +9').toBe(LEVEL_DETAIL_TITLE_SHADOW.dx);
        expect(titleShadow!.offsetY, '投影 y 偏移 = 稿面 +7（y-up 取负）').toBe(-LEVEL_DETAIL_TITLE_SHADOW.dyDown);
        expect(titleShadow!.blur, '投影 blur = 稿面 3').toBe(LEVEL_DETAIL_TITLE_SHADOW.blur);

        // `[WXG-T-1344]` 详情页不放道具信息：零库存标签（旧 `熨1 / 抖1 / 扫1` 退场）。
        expect(texts.some((t) => /^[熨抖扫]\d$/.test(t)), '零道具库存标签').toBe(false);
        // 关闭件 `[WXG-T-1220 §3.2-2]`：模版托管右上 ✕，`DIALOG_CLOSE` 统一档 44² / 臂 11，
        // 槽心改 tall 预设 closeCenter（625.5 / 1130： inset x 603.5 / y 1108）。
        const inset = cmds.find((c) => c.kind === 'rect' && c.x === 597 && c.y === 1124 && c.w === 44 && c.h === 44);
        expect(inset, '44² 凹槽外框（DIALOG_CLOSE 统一档）').toBeDefined();
        const inlay = cmds.filter((c) => c.kind === 'line' && c.lineWidth === 3 && c.x1 === 608 && c.x2 === 630);
        expect(inlay.length, '米白 ✕ 两笔').toBe(2);
        const under = cmds.filter((c) => c.kind === 'line' && c.lineWidth === 5 && c.x1 === 608 && c.x2 === 630);
        expect(under.length, '✕ 深色垫底两笔').toBe(2);
        expect(texts.includes('✕'), '✕ 走嵌线，不再是文字').toBe(false);
        expect(cmds.some((c) => c.kind === 'blit' && c.textureId === LEVEL_DETAIL_TEXTURES.plaque), '无位图 ⇒ 木牌不 blit').toBe(false);
    });

    it('`[WXG-T-1428 T-Fix-06]` detailHint 墨色对浅米纸面板 WCAG 对比度 ≥4.5:1', () => {
        // spec §3.3 正文阈值。tip 墨 = plateTitleInk × LEVEL_DETAIL_TEXT_ALPHA.tip，
        // 半透明墨先与面板色 alpha 合成（blend=ink*a+bg*(1-a)）再算 WCAG。
        const hex = (h: string): [number, number, number] => {
            const n = parseInt(h.slice(1), 16);
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        };
        const lin = (c: number): number => (c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        const lum = ([r, g, b]: [number, number, number]): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const ratio = (a: [number, number, number], b: [number, number, number]): number => {
            const l1 = lum(a); const l2 = lum(b);
            return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const ink = hex(DEFAULT_PALETTE.plateTitleInk);
        const a = LEVEL_DETAIL_TEXT_ALPHA.tip;
        // 面板候选：详情模态浅暖色（背景暖米纸 / 木面米白字底）。
        for (const bgHex of ['#F1E8D8', '#FFF6E8', '#E9D9BE']) {
            const bg = hex(bgHex);
            const composite = ink.map((v, i) => v * a + bg[i] * (1 - a)) as [number, number, number];
            expect(ratio(composite, bg), `tip@${a} vs ${bgHex} ≥ 4.5:1`).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('位图腿：木牌 / 开始 / 三枚空心星（放大 58×60）全部走 blit；详情页零道具图标', () => {
        setMenuBitmapResolver((id) => id === LEVEL_DETAIL_TEXTURES.dialogBg || id.startsWith('bitmap__detail_') || id.startsWith('bitmap__powerup_') || id === MENU_TEXTURES.btnCircle);
        const r = rig();
        openLevels(r.shell);
        openDetail(r.shell, 3);
        for (let i = 0; i < 40; i += 1) r.shell.update(1 / 60);

        const cmds = frame(r.shell);
        const blits = cmds.filter((c) => c.kind === 'blit');
        const ids = blits.map((c) => c.textureId);
        expect(ids, '木牌 = tall 预设底板 `dialogBg`（模版托管）').toContain(LEVEL_DETAIL_TEXTURES.dialogBg);
        expect(ids, '开始钮').toContain(LEVEL_DETAIL_TEXTURES.start);
        const stars = blits.filter((c) => c.textureId === LEVEL_DETAIL_TEXTURES.starEmpty);
        expect(stars.length, '零得星 ⇒ 三枚空心').toBe(3);
        for (const st of stars) expect([st.w, st.h], '星放大突出 58×60').toEqual([58, 60]);
        expect(ids.includes(LEVEL_DETAIL_TEXTURES.starFilled), '零得星 ⇒ 无实心').toBe(false);
        expect(ids.some((id) => (id ?? '').startsWith('bitmap__powerup_')), '⛔ 详情页不放道具（零道具图标 blit）').toBe(false);
    });

    it('`[WXG-T-1179/T-1344]` 第三行说明行「N色·M豆·约X分钟」：恰一条居中于 band.cx / captionCy，净空达标', () => {
        const r = rig();
        openLevels(r.shell);
        openDetail(r.shell, 8);
        for (let i = 0; i < 40; i += 1) r.shell.update(1 / 60);

        const cmds = frame(r.shell);
        const caps = cmds.filter((c) => c.kind === 'text' && /^\d+色·\d+豆·约\d+分钟$/.test(c.text ?? ''));
        expect(caps, '说明行恰一条（shell 投影 c/n 齐）').toHaveLength(1);
        const band = levelDetailBand();
        expect(caps[0]!.x, '中心 = 内容轴 band.cx').toBe(band.cx);
        expect(caps[0]!.y, '中线 = band.captionCy（橱窗底 + captionRise）').toBe(band.captionCy);
        // 几何净空（22px 字面半高 11）：第三行坐在难度行之下、提示行之上。
        expect(band.captionCy - 11 - (band.tipCy + 9), '距提示行顶净空').toBeGreaterThanOrEqual(5);
        expect(band.infoCy - 14 - (band.captionCy + 11), '距难度行底缘净空').toBeGreaterThanOrEqual(6);
    });

    it('[WXG-T-1344] 四行自上而下：星行 → 难度行 → 色豆·时长行 → 教学提示行，与开始钮不抢位', () => {
        const band = levelDetailBand();
        const cta = btn('level-detail', 'start-detail').box;
        const starBottom = band.starsTop - LEVEL_DETAIL_GEO.stars.h;
        expect(starBottom - (band.infoCy + 14), '难度行顶距星行底').toBeGreaterThanOrEqual(8);
        expect(band.infoCy - 14 - (band.captionCy + 11), '难度行底距第三行顶').toBeGreaterThanOrEqual(6);
        expect(band.captionCy - 11 - (band.tipCy + 9), '第三行底距教学提示行顶').toBeGreaterThanOrEqual(5);
        expect(band.tipCy - 9 - (cta.y + cta.h), '教学提示行底距开始钮顶').toBeGreaterThanOrEqual(12);
        expect(band.tipCy - 9 - band.showcaseY, '教学提示行底距橱窗底缘').toBeGreaterThanOrEqual(6);
    });

    it('[WXG-T-1344] 随机教学提示：每次开详情从池中抽一行，重开多次可抽到不同行；关闭详情即清', () => {
        const r = rig();
        openLevels(r.shell);
        const seen = new Set<string>();
        for (let i = 0; i < 24; i += 1) {
            openDetail(r.shell, 8);
            for (let k = 0; k < 40; k += 1) r.shell.update(1 / 60);
            const texts = frame(r.shell).filter((c) => c.kind === 'text').map((c) => c.text ?? '');
            const hitTips = texts.filter((t) => LEVEL_DETAIL_TIPS.includes(t));
            expect(hitTips, '每次打开恰一行池内提示').toHaveLength(1);
            seen.add(hitTips[0]!);
            const [cx, cy] = center(btn('level-detail', 'close-detail'));
            expect(r.shell.tapMeta(cx, cy), '✕ 关闭详情回选关页').toBe(true);
            for (let k = 0; k < 40; k += 1) r.shell.update(1 / 60);
        }
        expect(seen.size, '24 次重开应抽到不止一条（确实随机）').toBeGreaterThan(1);
    });

    it('[主界面边侧重排 v2] 关卡详情「看演示」辅助钮：零重叠、常态象牙白 / 卡关高亮暖金、零体力进演示', () => {
        const startBox = btn('level-detail', 'start-detail').box;
        const demoBox = btn('level-detail', 'demo-detail').box;
        expect(demoBox.x, '位于 start-detail 右侧不重叠').toBeGreaterThanOrEqual(startBox.x + startBox.w);
        expect(demoBox.h, '满足触控最小高 88').toBeGreaterThanOrEqual(88);

        const r = rig();
        openLevels(r.shell);
        openDetail(r.shell, 0);
        for (let k = 0; k < 40; k += 1) r.shell.update(1 / 60);
        const stamina = r.shell.meta!.stamina;
        const cmdsNormal = frame(r.shell);
        const demoTxtNormal = cmdsNormal.find((c) => c.kind === 'text' && c.text === '看演示');
        expect(demoTxtNormal, '常态显示「看演示」辅助钮').toBeDefined();
        expect(demoTxtNormal!.fill, '常态为象牙白 cancel 字色').toBe(WOOD_CONTROL_INK.cancelText);

        const bHi = new RenderModelBuilder(750, 1334);
        bHi.begin();
        const vdHi = {
            overlay: 'level-detail',
            detailLevel: LEVELS[0],
            detailLevelIndex: 0,
            starsByLevel: [0],
            detailDemoHighlight: true,
        } as unknown as MetaViewData;
        drawLevelDetailPage(bHi, vdHi, DEFAULT_PALETTE);
        const cmdsHi = bHi.end().commands as unknown as { kind: string; text?: string; fill?: string; stroke?: string }[];
        const demoTxtHi = cmdsHi.find((c) => c.kind === 'text' && c.text === '看演示');
        expect(demoTxtHi, '高亮态仍显示「看演示」').toBeDefined();
        expect(cmdsHi.some((c) => c.stroke === WOOD_CONTROL_INK.confirmHiStroke), '卡关高亮态应发出暖金 confirmHiStroke').toBe(true);

        const [dx, dy] = center(btn('level-detail', 'demo-detail'));
        expect(r.shell.tapMeta(dx, dy)).toBe(true);
        expect(r.shell.screen).toBe('replay');
        expect(r.shell.meta!.stamina).toBe(stamina);
    });
});
