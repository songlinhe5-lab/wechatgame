/**
 * **封箱夹具 flow 自一致守卫（WXG-T-1182 · P3）**
 * ─────────────────────────────────────────────────────────────────────────────
 * 背景：`wxg-t-211-s3-seal.json` 的 `s3.frame78.flow` 曾与 `s3.frame78.sha` 漂移
 * （旧 flow 含 `fill:#2A2E43` 计时器旧值，sha 已按现码刷新 ⇒ `sha256(flow) ≠ sha`，
 * 且无任何判据引用 flow ⇒ 漂移长期无人发现）。本守卫钉夹具**内部自一致**：
 * `sha256(flow.join('\n')) === sha` ∧ `flow.length === total`。
 *
 * 后续复评批义务（K.5.1-补20）：凡 render 变更致 `frame78.sha` 变，`flow` 须**同批**经
 * 官方复取器（`WXG211_DUMP_FLOW=1`）刷新，⛔ 手改单行（K-053）。
 * 本文件只读不算基准 ⇒ 可进全量 `vitest run`。
 */

import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const SEAL = JSON.parse(
    readFileSync(new URL('__fixtures__/wxg-t-211-s3-seal.json', import.meta.url), 'utf8'),
) as { s3: { frame78: { total: number; sha: string; flow: string[] } } };

describe('封箱夹具自一致（WXG-T-1182 · P3 守卫）', () => {
    it('s3.frame78.flow 重算 sha ≡ 登记 sha 且长度 ≡ total', () => {
        const f = SEAL.s3.frame78;
        expect(f.flow, 'flow 必须随夹具入库（守卫前提）').toBeInstanceOf(Array);
        expect(f.flow.length, 'flow 行数 ≡ total（P3 型漂移：行数与计数脱钩）').toBe(f.total);
        const recomputed = createHash('sha256').update(f.flow.join('\n')).digest('hex');
        expect(recomputed, 'flow 内容与登记 sha 漂移 ⇒ 复评批未同批刷新 flow（补20 义务）').toBe(f.sha);
    });
});
