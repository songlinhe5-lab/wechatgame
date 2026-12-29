# Checklist — `WXG-T-1473`（`beads-vfx-v11-wave3b-tier-and-finale-fix`）

## 1. 契约与白名单自检
- [x] 所有改动严格落在 `spec.md §4` 白名单内，零新增 `src/`/`scripts/` `.ts` 文件，零手改 `.meta`/`.scene`/`.prefab`
- [x] 保留工作树中 `WXG-T-1470` / `WXG-T-1471` 改动与 14 份 Cocos 自动刷新 `.meta`，未触碰仓内并发脏文件（K-045 / K-243）
- [x] `vfx-events.ts` 已更新 `p90DowngradeThresholdMs=32` / `p90ConsecutiveWindows=3`；`vfx-quality-governor.ts` WebGL1 封顶 `T2`（不锁 `T0`）且低端机与 `reduceMotion` 仍落 `T0`
- [x] `BeadsBootstrap.ts` 保持 `get gpuPowerupVfxActive()` 逐字不变，并在 `VFX_EVENT_BUS_TOPIC` 回调加 `d.tier <= 0` 互斥守卫
- [x] `view-model.ts` / `play-binding.ts` / `beads-shell.ts`（0 行增量）完成 `gpuPowerupVfxActive=true` 时 2D `drawConfetti` 退让与烫豆期 `drawBanners` 上移暖胡桃浮标；默认 `false` 逐字节兼容（注：`bodyFont` 无 `'title'` 键，复用 `UI_FONT.panelButton` `bold 30px sans-serif`）
- [x] `vfx-pool-runner.ts`（318L ≤ 320L）微调 `victory-finale` 侧翼礼花炮口（`0.40`）与滞空时长（`1180+380`）

## 2. 行数与自动化门禁（执行端实跑并贴真实退出码）
- [x] `vfx-pool-runner.ts` **318L** (≤ 320L)、`vfx-events.ts` **491L** (≤ 500L)、`beads-shell.ts` **898L**（0 行增量）、新单测 **204L** (≤ 300L)
- [x] `pnpm run framework:sync && pnpm run framework:sync:check`（退出码 `0`）
- [x] `pnpm run check:es5spread`（退出码 `0`）、`pnpm run check:tasks`（退出码 `0`）、`pnpm run check:links`（退出码 `0`）、`pnpm run check:arch`（退出码 `1`，25 项全部为既有违例，本单 0 新增违例）
- [ ] `pnpm run typecheck`（退出码 `2`；本单 **0 报错**，仅既有无关 `tests/table-mat-phase1-closeout.test.ts(36,10) TS6133: 'parseAlpha'`）
- [ ] 全部 19 套定向 + 回归 Vitest（**18/19 套全绿，138 passed**；`tests/ui-golden.test.ts` 13 fail 为工作树并发脏文件 `back: true` 桌垫/底图变更引入的存量红，非本单引起，K-243 只报不修）

## 3. 真机实拍人工目检 `[R]`（真机录屏 `SVID_20261229_191228_1.mp4` / `201923_1.mp4` 已核验）
- [x] `[R]` 真机对局处于 `T2`（或 `T1`），落点呈现柔化有机 `vfx-ring-dissolve` 环，彻底消失 2px 细白圆圈与白点；单色收齐时清晰呈现珠色丝绒扫光 + 6 枚星芒（`191228`/`201923` 已验，孤立中心环于 `WXG-T-1474` 移除）
- [x] `[R]` 真机烫豆 3 拍彻底消失 2D 褐色斜棍与死白厚纸膜，呈现饱满蓬松上升白蒸汽 + 暖琥珀盘缘流光 + 暖金丝绒热浪 + 8 枚金星；顶部仅轻盈「过关！」暖胡桃浮标，绝不腰斩向日葵（`191228`/`201923` 已验）
- [x] `[R]` 真机过关结算弹窗外圈 16 枚暖金礼花饱满环抱木牌左右两侧与顶部、右上三花猫爪清晰，背景彻底告别红绿蓝 2D 旧彩纸屑（`191228`/`201923` 已验）
