/**
 * [WXG-T-1417] 一期上线前内容品控守卫：
 * ① 全 23 章每章内关卡 name 唯一（无同章重名）；
 * ② 全库 207 关 name 零命中禁用词 `/魔法|教堂|十字架/`；
 * ③ A00「初见集」前 3 关全为 tier 0，首关 L00001，Boss L00009；
 * ④ L00088 总豆数 359、用色数 6、'3' 色恰好 20 颗。
 *
 * 判据只吃生成物 `LEVELS_DATA` / `ARCS`（与运行时同源，`levels:check` 守 JSON↔产物同步）。
 */
import { describe, expect, it } from 'vitest';
import { LEVELS_DATA } from '../src/config/levels-data.js';
import { ARCS, type ArcEntry } from '../src/config/arcs.js';
import { difficultyOf } from '../src/game/difficulty.js';

const levelOfId = (id: number) => LEVELS_DATA.levels.find((lv) => lv.id === id)!;

function chapterLevels(arc: ArcEntry) {
    return arc.levelRefs.flatMap(([from, to]) =>
        Array.from({ length: to - from + 1 }, (_, i) => levelOfId(from + i)),
    );
}

describe('WXG-T-1417 内容品控守卫', () => {
    it('全 23 章每章内所有关卡 name 唯一（无同章重名）', () => {
        expect(ARCS).toHaveLength(23);
        for (const arc of ARCS) {
            const names = chapterLevels(arc).map((lv) => lv.name);
            expect(names.length, `${arc.id} 关卡数`).toBe(9);
            expect(new Set(names).size, `${arc.id} 存在同章重名: ${names.join(',')}`).toBe(names.length);
        }
    });

    it('全库 207 关 name 零命中禁用词正则 /魔法|教堂|十字架/', () => {
        expect(LEVELS_DATA.levels).toHaveLength(207);
        const hit = LEVELS_DATA.levels
            .filter((lv) => /魔法|教堂|十字架/.test(lv.name))
            .map((lv) => `${lv.uid}:${lv.name}`);
        expect(hit).toEqual([]);
    });

    it('A00「初见集」前 3 关全为 tier === 0，首关 L00001，Boss L00009', () => {
        const mandala = ARCS.find((a) => a.id === 'mandala')!;
        const a00 = chapterLevels(mandala);
        expect(a00.map((lv) => lv.uid)).toEqual([
            'L00001', 'L00002', 'L00004', 'L00003', 'L00005', 'L00006', 'L00007', 'L00008', 'L00009',
        ]);
        expect(a00.slice(0, 3).map((lv) => difficultyOf(lv).tier)).toEqual([0, 0, 0]);
        expect(a00[0]!.uid).toBe('L00001');
        expect(a00[a00.length - 1]!.uid).toBe('L00009');
    });

    it('L00088 总豆数 359、用色数 6、\'3\' 色恰好 20 颗', () => {
        const lv = LEVELS_DATA.levels.find((l) => l.uid === 'L00088')!;
        expect(lv.cols).toBe(37);
        expect(lv.rows).toBe(37);
        let beads = 0;
        let count3 = 0;
        const colors = new Set<string>();
        for (const row of lv.pattern) {
            for (const ch of row) {
                if (ch === '.' || ch === 'x') continue;
                beads += 1;
                colors.add(ch);
                if (ch === '3') count3 += 1;
            }
        }
        expect(beads).toBe(359);
        expect(colors.size).toBe(6);
        expect(count3).toBe(20);
    });
});
