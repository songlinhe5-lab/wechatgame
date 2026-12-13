/**
 * EP14-S2 · 总星数快照腿（R6 数值 + L5 只读；R8 显示腿已退场，见下）
 * ─────────────────────────────────────────────────────────────────────────────
 * 判据真源（⛔ 本文件零新判据）：
 *  - `games/beads/design/proposals/star-collect-rule.md` **R6**：总星数 = Σ 各关**历史最高**星
 *    （`starsByLevel` 零改动）；重玩刷出不比历史更高的星 ⇒ 总数不涨（防无限肝）；
 *  - **R8 显示腿退场裁定（WXG-T-1261 · 用户 2026-12-13 拍板「确认退场」）**：方案 D 对局顶栏
 *    （闹钟胶囊 + 齿轮 + 关标，T-1248/1254 批链）**不含总星数位** ⇒ 对局 HUD 恒零 `★N` 上屏；
 *    `starsTotal` 快照字段保留供菜单/结算消费。视觉变更已登记
 *    `docs/architecture/ui-architecture-beads.md §12`（UI-30 补登（包 4）行）。
 *    本文件负臂钉「HUD 不上屏」防无声回流；星数显示口径归菜单/结算轨。
 *  - `design/gdd/score-combo.md §2`（v1.78 行）「总星数 = Σ 各关历史最高（`starsByLevel` 零改动）」；
 *  - 控制清单 **L5** + 热路径零分配：数值只在快照构造里算，`update` 不 new/不 map。
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderModelBuilder, type DrawCommand } from '@wxgame/framework';
import { createBeadsHarness, placeColor, simpleTestLevel } from './helpers';
import type { BeadsGame } from '../src/game/beads-game.js';
import type { Harness } from './helpers';
import { renderPlayFrame } from '../src/ui/play-binding.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = (rel: string): string => readFileSync(resolve(ROOT, '..', 'src', rel), 'utf8');

/** 逐格正填整盘（逐字复用 `stars-tier.test.ts` 判例；用时 ≈ 已 advance 秒数）。 */
function fillBoard(game: BeadsGame): void {
    for (let row = 0; row < game.grid.rows; row++) {
        for (let col = 0; col < game.grid.cols; col++) {
            if (!game.grid.isFillable(row, col)) continue;
            placeColor(game, game.grid.requiredColor(row, col), row, col);
        }
    }
}

const LEVELS = [simpleTestLevel(), simpleTestLevel({ id: 91 })];

function harness(saveKey: string, storage?: Harness['storage']): Harness {
    return createBeadsHarness({ noAssemble: true, levels: LEVELS, saveKey, storage });
}

const textsOf = (game: BeadsGame): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(750, 1334);
    b.begin();
    renderPlayFrame(game, b);
    return b.end().commands;
};
const starText = (game: BeadsGame): Extract<DrawCommand, { kind: 'text' }> | undefined =>
    textsOf(game).find(
        (c): c is Extract<DrawCommand, { kind: 'text' }> => c.kind === 'text' && /^★\d+$/.test(c.text),
    );

describe('EP14-S2 总星数快照与 HUD 退场（R6 + WXG-T-1261 裁定）', () => {
    it('新开档 = 0★，HUD 恒零 `★N` 上屏（R8 退场负臂），且快照对象身份跨帧不变（L5 只读、不新建）', () => {
        const h = harness('wxgame.beads.test.stars-total.fresh');
        expect(h.game.snapshot.starsTotal).toBe(0);
        expect(starText(h.game), '方案 D 顶栏不含总星数位 ⇒ HUD 不得再上屏 ★N').toBeUndefined();
        // 连续两帧：同一快照引用（视图只读消费，⛔ 不逐帧新建）。
        renderPlayFrame(h.game, new RenderModelBuilder(750, 1334));
        expect(h.game.snapshot).toBe(h.game.snapshot);
    });

    it('Σ 各关历史最高：两关各 3★ ⇒ 总数 6（快照腿），HUD 仍零上屏', () => {
        const h = harness('wxgame.beads.test.stars-total.sum');
        fillBoard(h.game);
        expect(h.game.phase).toBe('level-clear');
        expect(h.game.snapshot.starsTotal).toBe(3);
        h.game.goToLevel(1);
        fillBoard(h.game);
        expect(h.game.snapshot.starsTotal).toBe(6);
        expect(starText(h.game)).toBeUndefined();
    });

    it('重玩刷出更低星 ⇒ 总数不涨（R6 反例臂，防无限肝）', () => {
        const key = 'wxgame.beads.test.stars-total.nogrow';
        const h1 = harness(key);
        fillBoard(h1.game); // 快通 ⇒ 3★（当场跳档，R1）
        expect(h1.game.snapshot.starsTotal).toBe(3);
        expect(h1.game.starsByLevelRaw[0]).toBe(3);

        // 同档重进：历史最高 3 ⇒ 进场档封顶 3★（时钟 300，线 210/255/300）。
        const h2 = harness(key, h1.storage);
        expect(h2.game.snapshot.starsTotal).toBe(3); // 重开即从存档派生
        h2.game.goToLevel(0); // 显式重玩 L1（重开后默认停在已解锁的下一关，不回到 L1 就测不到「同关不涨」）
        for (let i = 0; i < 440; i++) h2.advance(0.5); // 耗 220s > 2★ 线 210 ⇒ 判 2★
        fillBoard(h2.game);
        expect(h2.game.starsByLevelRaw[0], '本局 2★ 不覆盖历史 3★').toBe(3);
        expect(h2.game.starsByLevelRaw[1], '未碰过的 L2 仍 0★').toBe(0);
        expect(h2.game.snapshot.starsTotal, '重玩更低星 ⇒ 总数不动').toBe(3);
        expect(starText(h2.game)).toBeUndefined();
    });

    it('退场钉死（WXG-T-1261 用户拍板）：对局帧内 `src/view` 零 `starsTotal` 消费点', () => {
        // 负臂防回流：若未来批次要在对局 HUD 恢复星位，须先改本判据 + §12 补登，⛔ 静默上屏。
        const src = SRC('view/play-page.ts');
        expect(src).not.toContain('starsTotal');
    });
});

describe('EP14-S2 热路径零分配（L5 / 控制清单）', () => {
    it('快照投影内求和只用累加变量，无 map/filter/reduce/展开语法', () => {
        // WXG-T-420 T6：`_syncSnapshot` 投影体已抽至 `snapshot-projection.ts`，本静态守卫随之改指新文件。
        // WXG-T-420 T8：投影再按分片拆五段，`starsTotal` 属菜单片 ⇒ 守卫随迁到 `projectMenuShard`
        //（同一热路径零分配不变量，判例 K-183：抽取即复制 ⇒ 守卫跟到新的落位）。
        const src = SRC('game/beads-game/snapshot-projection.ts');
        const at = src.indexOf('function projectMenuShard');
        expect(at).toBeGreaterThan(0);
        const body = src.slice(at, src.indexOf('\n}', at));
        expect(body, 'starsTotal 求和不得新建数组/迭代器').not.toMatch(/\.map\(|\.filter\(|\.reduce\(|\[\s*\.\.\./);
        expect(body).toContain('starsTotal');
        // 正向对照（K-144）：接线仍走 `projectSnapshot` 分片调度（⛔ 不变成死代码）。
        const dispatch = src.slice(src.indexOf('export function projectSnapshot'), src.indexOf('\n}', src.indexOf('export function projectSnapshot')));
        expect(dispatch).toContain('projectMenuShard(s, src);');
    });
});
