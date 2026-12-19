/**
 * **UI 金样本只读对拍（WXG-T-298 / UI-02）**
 * ─────────────────────────────────────────────────────────────────────────────
 * 正本 = `docs/architecture/ui-architecture-beads.md` §5 / §9.4 / §12 UI-02：
 * 「每界面 × 关键状态抓取现行 RenderModel 指令序列」；验收 = 覆盖十个单元 + 对拍工具可重复运行。
 * 覆盖集 = 十单元各一帧 + `level-select-mid`（选关页转场中点，不新增单元）+ `replay`（回放页，
 * 同属 `PlayPage`）+ `replay-pause`（回放模拟暂停面板，同属 `PauseModal` 模板族）。
 * 迁移纪律（ADR-0032 DEC-6）= 逐条对拍，**不得有无登记的差异**。
 *
 * 数据源 = `__fixtures__/wxg-t-298-ui-golden.json`（checked-in）。复取只能走
 * `tests/ui-golden-capture.ts` 在可复现锚重抓。
 *
 * ⛔ 本文件**只读不算基准**（不写夹具、不需 env 开关）⇒ 可进全量 `vitest run`。
 * ⛔ 任一腿红时先查是否有人改了 UI 渲染路径；**不得反向改夹具让它绿**（K-051 / K-053）。
 *    失败时 actual 全量流会 dump 到 `temp/ui-golden/<id>.actual.jsonl` 供逐条差分。
 */
import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
    UI_GOLDEN_PIXEL_RATIO,
    UI_GOLDEN_SEED,
    UI_GOLDEN_STEP,
    runUiGoldenState,
    uiGoldenStateIds,
    type UiGoldenStateRecord,
} from './ui-golden-scenes.js';
import { checkUiContainerOrder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning.js';

/**
 * 容器边界口径（`[WXG-T-437/438]`，ADR-0033 DEC-1）：**每个态必须发哪些容器**。
 *
 * 口径 = **id 多重集**（排序后比对，⛔ 不比数量）：同 id 重复开也进判据 ⇒ 谁把三枚角标
 * 合并成一个容器、或多开一次，这里当场红。容器**先后与配对**由 `checkUiContainerOrder`
 * 结构门与夹具 sha（命令流全量）锁，本表不重复管序。
 *
 * 有面板 / 弹窗 ⇒ 弹窗容器 + `{name}:scrim`（`[WXG-T-1029/1097/1170/1222]` 蒙版上楼平级前置）；
 * 纯页面 ⇒ 页面本身走默认层（恒在容器树之下），只列页面内**有意容器化**的局部。
 *
 * ⛔ 改这张表 = 改层级契约（要先过 ADR 与 UX 登记），不是「让测试变绿」的手续（K-051）。
 * 它同时是「相位面板搬栈（`WXG-T-440`）后仍必须包容器」的机械替身：谁绕过路由表直接发面板
 * 命令、或让页面路由也去包容器，这里当场红。
 */
const CONTAINER_EXPECT: Readonly<Record<string, readonly string[]>> = {
    'main-menu': [],
    // `[WXG-T-503]` 选关改回弹窗 ⇒ 整页/转场中点都自持一个容器。
    // `[WXG-T-1029]` 蒙版上楼独立 `{overlay}:scrim` 容器（T-1028 层序翻转后蒙版须在背板之下）
    // ⇒ 四个 meta 弹窗态 = scrim 容器 + 弹窗容器。
    'level-select': ['levels', 'levels:scrim'],
    'level-select-mid': ['levels', 'levels:scrim'],
    settings: ['settings', 'settings:scrim'],
    signin: ['signin', 'signin:scrim'],
    // `[WXG-T-1096 · 用户 2026-11-26 令「槽底走 tint，面板保持压盘面珠」破层序互斥]`
    // 对局六态 +1 = `tray` 渲染容器（托盘空槽 mask blit 容器化：同容器通道序 blit < graphics
    // ⇒ 容器 BlitLayerUI 压过默认 Graphics 面板；非 modal 面板容器，层级契约变更已在
    // docs/architecture/ui-architecture-beads.md §12 登记）。
    // `[9220cc45 · WXG-T-1248 方案 D 暖木位图腿]` 对局六态再 +4 = `hudClock`（闹钟位图压在
    // Graphics 计时带之上）+ `powerupBadge` ×3（三枚道具角标各自成容器，防被卡片 blit 遮挡；
    // 同 id 在道具循环内逐枚开闭）。该批漏 §12 登记 ⇒ 本笔补登，⛔ 合并/拆分容器须再走裁定。
    // `[WXG-T-1097]` fail/clear 再 +1 = `{name}:scrim` 平级前置蒙版容器（位图木牌/结算板
    // 在容器 BlitLayerUI，容器 Graphics 内联蒙版会罩暗位图 ⇒ 蒙版上楼，同 T-1029 先例）；
    // `[WXG-T-1222]` 包 3：sprint-settle / finish 迁模版时撤内联 `drawModalScrim`，
    // 遮罩上收平级前置 `{name}:scrim` 路由容器 ⇒ 同族再各 +1。
    // `[WXG-T-1170]` pause 改木板位图腿 ⇒ 同族再 +1（`{pause}:scrim`）。
    play: ['hudClock', 'powerupBadge', 'powerupBadge', 'powerupBadge', 'tray'],
    pause: ['hudClock', 'pause', 'pause:scrim', 'powerupBadge', 'powerupBadge', 'powerupBadge', 'tray'],
    clear: ['clear', 'clear:scrim', 'hudClock', 'powerupBadge', 'powerupBadge', 'powerupBadge', 'tray'],
    fail: ['fail', 'fail:scrim', 'hudClock', 'powerupBadge', 'powerupBadge', 'powerupBadge', 'tray'],
    'sprint-settle': [
        'hudClock',
        'powerupBadge',
        'powerupBadge',
        'powerupBadge',
        'sprint-settle',
        'sprint-settle:scrim',
        'tray',
    ],
    finish: ['finish', 'finish:scrim', 'hudClock', 'powerupBadge', 'powerupBadge', 'powerupBadge', 'tray'],
    // `[WXG-T-1344]` 回放页（复用对局页场景的 `tray` 托盘容器，无 HUD/道具角标容器）+
    // 回放模拟暂停面板（与对局暂停同族：面板 + 平级前置蒙版）。
    replay: ['tray'],
    'replay-pause': ['replay-pause', 'replay-pause:scrim', 'tray'],
};

interface GoldenFixture {
    _readme: string;
    task: string;
    unit: string;
    spec: string;
    codeBaseline: string;
    capturedFrom: string;
    fixture: {
        viewport: { width: number; height: number; pixelRatio: number };
        seed: string;
        clock: number;
        step: number;
        level: string;
        menuSeed: { staminaCur: number; maxUnlockedLevel: number };
        stepPolicy: string;
    };
    states: UiGoldenStateRecord[];
}

const GOLDEN = JSON.parse(
    readFileSync(new URL('./__fixtures__/wxg-t-298-ui-golden.json', import.meta.url), 'utf8'),
) as GoldenFixture;

/** §5 的十个界面单元（字面量：夹具少一个 / 多一个 / 改名都当场红）。 */
const TEN_UNITS = [
    'ClearResultModal',
    'FailResultModal',
    'FinishModal',
    'LevelSelectPage',
    'MainMenuPage',
    'PauseModal',
    'PlayPage',
    'SettingsModal',
    'SigninModal',
    'SprintSettleModal',
].sort();

/**
 * 失败诊断：把 actual 全量命令流写到 temp（gitignored），返回带处置指引的断言文案。
 * 只在真要红的时候写，绿态零副作用。
 */
function actualDump(id: string, flow: readonly string[]): string {
    const dir = new URL('../../../temp/ui-golden/', import.meta.url);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const file = new URL(`${id}.actual.jsonl`, dir);
    writeFileSync(file, `${flow.join('\n')}\n`);
    return fileURLToPath(file);
}

function failMessage(want: UiGoldenStateRecord, what: string, flow: readonly string[]): string {
    const path = actualDump(want.id, flow);
    return (
        `⛔ ${want.unit}（${want.id}）${what}与金样本不符。actual 流已 dump：${path}\n` +
        '处置：① 确认改动有 UX 裁定且在 docs/architecture/ui-architecture-beads.md §12 登记；' +
        '② 仅可由 tests/ui-golden-capture.ts 在可复现锚重抓；⛔ 不得手改夹具（K-051 / K-053）。'
    );
}

/** 记录逐项等值（序列化比较足够：字段全是 JSON 值）。 */
function recordDiffers(a: UiGoldenStateRecord, b: UiGoldenStateRecord): boolean {
    return (
        JSON.stringify([a.proof, a.total, a.kinds, a.background, a.transform, a.sha]) !==
        JSON.stringify([b.proof, b.total, b.kinds, b.background, b.transform, b.sha])
    );
}

describe('WXG-T-298 UI-02 金样本（十界面 × 关键状态整帧对拍）', () => {
    it('覆盖腿：十个界面单元齐全且唯一，夹具顺序 ≡ 场景顺序，夹具参数未漂移', () => {
        expect(GOLDEN.task).toBe('WXG-T-298');
        expect(GOLDEN.unit).toBe('UI-02');
        expect(GOLDEN._readme).toContain('ui-golden-capture.ts');
        expect(GOLDEN.states.map((s) => s.id)).toEqual(uiGoldenStateIds());
        expect(GOLDEN.states).toHaveLength(13);
        expect([...new Set(GOLDEN.states.map((s) => s.unit))].sort()).toEqual(TEN_UNITS);
        // 复现参数必须与驱动常量同源（改夹具参数而不改驱动 = 不可复现的基准）。
        expect(GOLDEN.fixture.viewport).toEqual({ width: DESIGN_W, height: DESIGN_H, pixelRatio: UI_GOLDEN_PIXEL_RATIO });
        expect(GOLDEN.fixture.seed).toBe(UI_GOLDEN_SEED);
        expect(GOLDEN.fixture.step).toBe(UI_GOLDEN_STEP);
        expect(GOLDEN.fixture.menuSeed).toEqual({ staminaCur: 8, maxUnlockedLevel: 9 });
        // 场景自证必须记全（防「抓到的其实是另一屏」）。
        for (const s of GOLDEN.states) expect(s.proof.screen).toMatch(/^(menu|play|replay)$/);
    });

    it('容器边界口径：十三帧结构门全空，且容器 id 多重集与口径表逐一对齐', () => {
        // 口径表必须与场景集逐一对齐（少一态 / 多一态 ⇒ 当场红，不会静默漏覆盖）。
        expect(Object.keys(CONTAINER_EXPECT).sort()).toEqual([...uiGoldenStateIds()].sort());
        for (const id of uiGoldenStateIds()) {
            const { commands } = runUiGoldenState(id);
            // DEC-8① 结构门覆盖**全部十三帧**（含对局面板容器与回放暂停容器）。
            expect(checkUiContainerOrder(commands), `${id} 结构门`).toEqual([]);
            const containers = commands
                .filter((c) => c.kind === 'container')
                .map((c) => (c as { id?: string }).id ?? '')
                .sort();
            expect(containers, `${id} 容器集`).toEqual([...CONTAINER_EXPECT[id]].sort());
        }
    });

    for (const want of GOLDEN.states) {
        it(`对拍：${want.unit}（${want.id}）`, () => {
            const { record, flow } = runUiGoldenState(want.id);
            // 绿态零副作用：只有真要红时才 dump actual 全量流。
            const msg = recordDiffers(record, want) ? failMessage(want, '记录', flow) : `⛔ ${want.unit}（${want.id}）与金样本不符`;
            // 先比 proof：场景跑偏（进错屏/相位）时，后面 sha 的差异只是噪声。
            expect(record.proof, `${msg} [proof]`).toEqual(want.proof);
            expect(record.total, `${msg} [total]`).toBe(want.total);
            expect(record.kinds, `${msg} [kinds]`).toEqual(want.kinds);
            expect(record.background, `${msg} [background]`).toBe(want.background);
            expect(record.transform, `${msg} [transform]`).toEqual(want.transform);
            expect(record.sha, `${msg} [sha]`).toBe(want.sha);
        });
    }
});
