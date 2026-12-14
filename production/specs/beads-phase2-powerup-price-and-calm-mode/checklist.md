# Checklist: 阶段 2 首单——道具价格梯度落码（150/80/60）与从容一局

> 关联：`production/specs/beads-phase2-powerup-price-and-calm-mode/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1270`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，无夹带并发改动）
  （执行端审计 2026-12-14：`git status` 38 项 = 白名单 15 src + 4 文档 + 15 Cocos 镜像（一一对应）+ 3 既有测试随迁 + 1 新增专项测试；零白名单外文件）
- [x] `POWERUP_BUY_PRICE_WINDOW/RANDOM/TRAY`、`POWERUP_BUY_PRICES`、`CALM_MODE_FAIL_STREAK/TIME_MULTIPLIER/STAR_CAP`、`calmSecondsFor`、`computeClearStars` 等导出签名与 `spec.md §3` 完全一致（`check:frozen-values` A 面 6 原子全纳、STATUS OK）
- [x] `systems-index.md` v2.23 + `systems-index-changelog.md` + `powerups-v2.md` §5.3-h + 源码同批同步（K-190）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`save-schema.ts`、`meta-save-schema.ts`、关卡 JSON、金样夹具均零改动）

## 2. 工程红线（L1–L6 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`（`git status` 0 个 `.meta`；`check:arch` 仅既有 637 个编辑器产物 WARN，非违规）
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 热路径零分配：`failPanelLayout` 4 态缓存、`createTimeoutViewModel` 预分配 4 槽、快照投影原地写入、新增绘制全部走色板令牌与 `frame*` 换算（K-186），无裸 hex 与无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] `tests/powerup-price-and-calm-mode.test.ts` 真输入链（K-038）覆盖全部 6 个验收场景（含边界、跨模式隔离、1200s 钳制、崩溃恢复防绕过与老快照兼容），未削弱既有断言（17/17 绿；场景 6 金样腿由 `ui-golden.test.ts` 与门禁命令承担，文件头注已注明）
- [x] `pnpm run typecheck` 通过（framework / breakout / beads 三包全绿）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values` 通过（确认 6 个新标量常量全部进 A 面硬守，无 SKIP 盲区）
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过（links/tasks 随 verify；ctx:check 结构门 A/B/C/D/D2 与 E3 基线全过）
- [x] 定向 `vitest` 与 `tests/ui-golden.test.ts` 全绿（13/13 零漂移；另定向 13 套件 163 tests 全绿，含 revive/fail-confirm/dialog-center/camera-phase-gate/phase-input-realchain/timeout-view）
- [x] `pnpm run verify` 全量门禁通过（26/26 PASS、0 WARN、0 SKIP、0 FAIL）

## 4. Cocos 镜像
- [x] 已执行 `pnpm run framework:sync`（写入 15、未变 283、删除 0）且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（回填 `WXG-T-1232`）与 `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 2.1/2.2）已更新
- [ ] `pnpm run kb:sync -- --task=WXG-T-1270` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 执行端验证记录（2026-12-14，CodeBuddy）
- 定向测试：Task2/3/4 全部验证命令 + `powerup-price-and-calm-mode.test.ts`（17 tests）全绿。
- 过程发现并修复：`tests/revive.test.ts` tapFail 助手按旧单参布局取点、连败 ≥2 时与游戏 calmOnly 命中面脱靶（游戏行为按 spec 正确）→ 助手改读 `game.calmOfferAvailable` 双参同源（白名单内随迁）。
- 全量 `pnpm run verify`：26/26 PASS（SKIP 0，无虚报）。
- Review Fix Queue：空（无 `T-Fix-*`）。
