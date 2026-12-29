# WXG-T-1466 验收清单（`beads-vfx-flight-start-boost`）

> 标注说明：`[A]` = 自动化测试/静态门禁可验证；`[R]` = 须人工在 Cocos 模拟器或微信真机目检签字。

---

## 1. 静态门禁与架构红线 `[A]`

- [x] `[A]` 白名单零越界：`git diff --name-only` 相对施工前仅改动 `vfx-pool-runner.ts`、双主题 `flight-trail.plist`、`vfx-flight-start-polish.test.ts` 及本单台账/规格文件，未触碰仓内既有脏文件（K-045 / K-243）
- [x] `[A]` `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts` 行数严格 **≤ 320 行**（实测 **312 行**）
- [x] `[A]` 零新增 `.ts` 文件、零手工编辑 `.meta` 文件、零 `Math.random`、零裸 `wx.`/`tt.`
- [x] `[A]` `pnpm run typecheck` 本单白名单文件 0 报错（整体 Exit 2 仅剩无关脏文件 `tests/table-mat-phase1-closeout.test.ts(36,10): TS6133 'parseAlpha'`，按 K-045 未触碰）
- [x] `[A]` `pnpm run check:es5spread` 通过（453 shipped source file(s), Exit 0）
- [x] `[A]` `pnpm run framework:sync:check` 通过（Exit 0）
- [x] `[A]` `pnpm run check:tasks` 与 `pnpm run check:links` 通过（Exit 0）

## 2. 自动化单测验证 `[A]`

- [x] `[A]` `tests/vfx-flight-start-polish.test.ts` 全绿（**11/11**；覆盖 `emissionRate` 公式、`dur + 640ms` 回收窗口、丝带宽度 `[22, 32]` 与 `peakAlpha <= 0.86`、120ms 起飞闪光、随弧彗星头光核纯向上贝塞尔轨迹、`beadCount >= 3` 批量光核节流、双主题 `flight-trail.plist` 新参数）
- [x] `[A]` 其余 7 套 GPU VFX 回归单测全绿（总计 **8/8 files, 41/41 passed**, Exit 0）：`vfx-dual-themes-static`、`vfx-m3-full-cutover`、`vfx-workshop-classic-lab`、`vfx-1d-lut-ramp`、`vfx-m4-wiring-and-sakura-atlas`、`powerup-gpu-vfx-polish`、`vfx-gpu-foundation-static`

## 3. 真机 / 模拟器视觉目检 `[R]`（执行端保留未勾，由人工实测签核）

- [ ] `[R]` **单颗飞豆（经典工坊）**：能清晰看到起飞瞬闪、宽而饱满的彗星拖尾、随豆移动的头部光核，以及沿弧线撒出的明显星尘粒子（不再只像一条单薄弧线）
- [ ] `[R]` **单颗飞豆（窗边樱花）**：花瓣粒子明显更大、向侧下方飘散更久且无中途突然截断感
- [ ] `[R]` **批量连飞（4–6 颗豆同时起飞）**：多豆同飞有饱满的流星群氛围，同时次珠节流生效、不糊成白块、帧率无掉帧卡顿
- [ ] `[R]` **多珠面材质对照**：在至少 2 种珠面材质下观察，丝带与光核仍能清晰分辨珠色，无过曝发白或遮挡落位预览
