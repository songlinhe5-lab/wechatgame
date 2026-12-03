# Checklist: 相机与盘面触摸的跨相位门禁修复

> 关联：`production/specs/beads-camera-phase-gate/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1156` ｜ Base Commit：`8585c59ff18c80800713f74bc31532714e81e89c`

## 1. 契约与白名单
- [ ] `git diff --name-only 8585c59f..HEAD` 与工作树改动只含 `spec.md §4` 白名单路径（无夹带 `games/beads/package.json` 等并发未提交改动）
- [ ] `board-camera-controller.ts` 只改四处：新增 `_cancelGesture`、`boardHeld` 首条语句相位门、`sliderHeld` 相位门、`releaseTap` 提交条件；公开签名零变化
- [ ] `_cancelGesture` 未调用 `endGesture`，不会产生 gliding
- [ ] Cocos 镜像由 `framework:sync` 产出且与源码 `cmp` 一致；`.meta` 零改动
- [ ] `tests/board-camera.test.ts` 与其他既有测试文件零改动；未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 未改；`games/beads/src` 无 `import 'cc'`
- [ ] L4：源码与新测试零 `Math.random()`
- [ ] L5：相位门只读 `this._host.playing`，不向视图层写状态；`buildRenderModel()` 未改
- [ ] 热路径零分配：`_cancelGesture` 与三处相位门不 `new` / 不造数组或闭包
- [ ] 数据驱动：未新增魔法数字或常量；`systems-index.md §3` 零改动

## 3. 测试覆盖与自动化门禁
- [ ] P1–P5 在 Base Commit 源码上为红（输出摘要已记入回传报告），修复后转绿（K-089）
- [ ] P1–P8 逐条有对应 `it`，标题含场景编号，每条带 PLAYING 正向对照腿
- [ ] 集成腿全部经 `gframe` 真输入链（K-038）；P3/P4 前置断言按下点同时位于面板按钮矩形与 `PUZZLE_BAND` 内
- [ ] `pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts tests/board-camera.test.ts tests/flow-audit-regressions.test.ts` 全绿，无 `skip` / `only` / `todo`
- [ ] `pnpm --filter @wxgame/beads exec vitest run` 失败集与 Base Commit 逐条一致（零新增）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过
- [ ] 未改 UI 几何 / 颜色 / 渲染流；`ui-golden.test.ts` 零漂移，未重抓金样本

## 5. 文档
- [ ] `input-control.md` 第 124 行补述、版本头 v2.18、修订表 v2.18 行已写入，旧口径未删改（K-053）

## 6. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1156` 完成状态与实测摘要
- [ ] `production/specs/beads-ux-01-camera-tests/spec.md §7 Q2` 处理栏由收口方回填“已由 WXG-T-1156 修复”
- [ ] `pnpm run kb:sync -- --task=WXG-T-1156` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
