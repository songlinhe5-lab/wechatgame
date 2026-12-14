# Checklist: 阶段 2 首单——道具价格梯度落码（150/80/60）与从容一局

> 关联：`production/specs/beads-phase2-powerup-price-and-calm-mode/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1270`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，无夹带并发改动）
- [ ] `POWERUP_BUY_PRICE_WINDOW/RANDOM/TRAY`、`POWERUP_BUY_PRICES`、`CALM_MODE_FAIL_STREAK/TIME_MULTIPLIER/STAR_CAP`、`calmSecondsFor`、`computeClearStars` 等导出签名与 `spec.md §3` 完全一致
- [ ] `systems-index.md` v2.23 + `systems-index-changelog.md` + `powerups-v2.md` §5.3-h + 源码同批同步（K-190）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`save-schema.ts`、`meta-save-schema.ts`、关卡 JSON、金样夹具均零改动）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [ ] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 热路径零分配：`failPanelLayout` 4 态缓存、`createTimeoutViewModel` 预分配 4 槽、快照投影原地写入、新增绘制全部走色板令牌与 `frame*` 换算（K-186），无裸 hex 与无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [ ] `tests/powerup-price-and-calm-mode.test.ts` 真输入链（K-038）覆盖全部 6 个验收场景（含边界、跨模式隔离、1200s 钳制、崩溃恢复防绕过与老快照兼容），未削弱既有断言
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values` 通过（确认 6 个新标量常量全部进 A 面硬守，无 SKIP 盲区）
- [ ] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [ ] 定向 `vitest` 与 `tests/ui-golden.test.ts` 全绿（13/13 零漂移）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项如实核实原因，不按 `PASS` 虚报，K-243）

## 4. Cocos 镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（回填 `WXG-T-1232`）与 `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 2.1/2.2）已更新
- [ ] `pnpm run kb:sync -- --task=WXG-T-1270` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
