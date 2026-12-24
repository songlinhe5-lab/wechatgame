/**
 * F5d 可见性守卫（WXG-T-1415 · spec §3.4.3）：锁住 Wave F5c 翻出的下划线外直面。
 *
 * 负向腿 = `@ts-expect-error`：收回成员（`protected`）若在宿主外可直访，tsc 将因
 * 「unused @ts-expect-error directive」报错 ⇒ 双向闭环（判例 K-144 / K-272 同族自证法）。
 * 正向腿 = 基线公开 5 名之一 `_gateRunStart` 与无下划线公共 API 仍可直访。
 *
 * ⛔ 本文件只验证编译期可见性；运行时读写白盒现场一律走既有 `as unknown as` 窄类型。
 */

import { describe, it, expect } from 'vitest';
import { createBeadsGame, BeadsGame } from '../src/index.js';

describe('WXG-T-1415 F5d · 宿主下划线面收回（编译期守卫）', () => {
  it('§3.4.3-① 收回成员外部直访被类型检查拒绝（@ts-expect-error 双向锁）', () => {
    const g = createBeadsGame();
    // 字段袋句柄（§3.2「三袋句柄」）
    // @ts-expect-error F5d: `_play` 已收回 protected，宿主外不可直访
    void g._play;
    // 可写字段（§3.2）
    // @ts-expect-error F5d: `_grid` 已收回 protected，宿主外不可直访
    void g._grid;
    // 探针 accessor（§3.2，get/set 成对收回）
    // @ts-expect-error F5d: `_levelIndex` 已收回 protected，宿主外不可直访
    void g._levelIndex;
    // 流程方法（§3.2，F5c 显式 public 翻出批）
    // @ts-expect-error F5d: `_openFailModal` 已收回 protected，宿主外不可直访
    void g._openFailModal;
    // 写面同样被拒（TS2445 与读面同腿；`_levelIndex` 为成对 accessor，赋值类型合法）
    // @ts-expect-error F5d: `_levelIndex` 已收回 protected，宿主外不可直写
    g._levelIndex = 0;
    expect(g).toBeInstanceOf(BeadsGame);
  });

  it('§3.4.3-② 基线公开 5 名保持：`_gateRunStart` 仍可从测试直访调用', () => {
    const g = createBeadsGame();
    // 未注入 `canStartRun` 回调 ⇒ gate 直放（run-flow-coordinator.ts §334-339 无副作用腿）。
    let proceeded = 0;
    expect(g._gateRunStart(() => { proceeded += 1; return true; })).toBe(true);
    expect(proceeded).toBe(0);
  });

  it('§3.4.3-③ 无下划线公共 API 零改动：`levelIndex` 与 `createBeadsGame` 照常可用', () => {
    const g = createBeadsGame();
    expect(typeof g.levelIndex).toBe('number');
    // 白盒腿：收窄后仍可读写已收回探针（断言语义 = spec §3.4.2 既有判例）。
    const probe = g as unknown as { _levelIndex: number };
    expect(probe._levelIndex).toBe(g.levelIndex);
  });
});
