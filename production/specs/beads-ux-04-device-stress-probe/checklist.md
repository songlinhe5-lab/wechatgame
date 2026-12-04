# Checklist: TODO-UX-04 · 真机大倍率触控采样率与 ShellPerfProbe 压测仪表与取证规程

> 关联：`production/specs/beads-ux-04-device-stress-probe/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1163`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰并发脏文件 `games/beads/package.json` 及两枚未跟踪 `.ts.meta`）
- [x] `InputManager.moveEventCount`、`BeadsGame.gliding`、`ShellPerfProbe` 压测会话与 `globalThis.__ux04` 签名与 `spec.md §3` 完全一致
- [x] 未触碰 `packages/framework/src/contracts/**`（`check:contracts` 通过）、未改 `wechat.ts` 节流、未改 `play-page.ts`、未改任何金样/封箱夹具

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/beads/src/**` 无 `import 'cc'`
- [x] L4/L5：零 `Math.random()`；`debugInfo === false` 时 `ShellPerfProbe` 零实例化；`debugAllowed === false` 时 `globalThis.__ux04` 未挂载；`dispose()` 彻底清理
- [x] 热路径零分配：`moveEventCount` 单标量自增；压测窗口 `MotionRecorder(600)` 与 16 槽短震时间戳环定长零每帧分配

## 3. 测试覆盖与自动化门禁
- [x] `packages/framework/tests/core/input-manager.test.ts` 覆盖 S1（多 `move` 累计、无主忽略、双指累计、`reset()` 归零）
- [x] `games/beads/tests/ux04-stress-probe.test.ts` 覆盖 S2–S4（大倍率触控率、惯性+32 槽飞行+短震叠加、尖刺判定、空/超窗/回退边界、`debugAllowed`/`dispose` 门控）
- [x] 既有 `drag-window-probe.test.ts`、`beads-diagnostics-plugins.test.ts`、`ui-golden.test.ts`、`bead-style-seal.test.ts` 零修改全绿
- [x] `production/qa/beads/ux04-device-stress-protocol.md` 完备（远低于 8,000 tok B 门）；iOS / Android 实测格保持 `[待真机回填]`，HarmonyOS 首轮读数为后续提交 `0feba30c` 的真实回填（零伪造数据）
- [x] `pnpm run typecheck`、`pnpm run check:contracts`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run ctx:build && pnpm run ctx:check` 通过
- [x] `pnpm run verify` 全量门禁通过（2026-12-04 最终复验：26 PASS / 0 FAIL / 0 SKIP；framework 701、breakout 239、beads 2179 passed + 7 skipped；beads 包体达标余量 533.1KB）。首次复验曾因并发音频/反馈源码造成 4 份镜像瞬时漂移而 25 PASS / 1 FAIL；并发会话同步完成后复跑转绿，按 K-243 未越界修复。

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 同步全部 5 份 Cocos 镜像，且 `pnpm run framework:sync:check` 与 `pnpm run cocos:check` 通过
- [x] UI 金样 13 态与 S3 封箱四腿零漂移

## 5. 收尾闭环（盲审 PASS 后由盲审端执行）
- [x] 第 1 轮独立零信任盲审（2026-12-04，目标提交 `5ac6e1dd`）结论：**`PASS`**（`0 P0 / 0 P1 / 4 P2` 非阻断观察项；15 项变更文件 100% 落在 `spec.md §4` 白名单内）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1163` 完成状态（并明确标注真机实测表待物理机回填）
- [x] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` 如实标注 `TODO-UX-04` 仪表与规程已落地、真机实测回填待物理机执行（未拿仪表完成冒充真机通过，K-036）
- [x] `pnpm run kb:sync -- --task=WXG-T-1163` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
