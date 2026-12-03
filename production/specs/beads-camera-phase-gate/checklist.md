# Checklist: 相机与盘面触摸的跨相位门禁修复

> 关联：`production/specs/beads-camera-phase-gate/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1156` ｜ Base Commit：`8585c59ff18c80800713f74bc31532714e81e89c`
>
> 执行端自验勾选口径（2026-12-03）；§6 收尾闭环留待盲审 PASS 后执行。

## 1. 契约与白名单
- [x] `git diff --name-only 8585c59f..HEAD` 与工作树改动只含 `spec.md §4` 白名单路径（无夹带 `games/beads/package.json` 等并发未提交改动）——工作树仅：源码 + Cocos 镜像 + 新测试 + `input-control.md` + 本单 tasks/checklist；两个未跟踪 `.meta` 未 add
- [x] `board-camera-controller.ts` 只改四处：新增 `_cancelGesture`（L579–602）、`boardHeld` 首条语句相位门、`sliderHeld` 相位门、`releaseTap` 提交条件；公开签名零变化
- [x] `_cancelGesture` 未调用 `endGesture`，不会产生 gliding
- [x] Cocos 镜像由 `framework:sync` 产出且 `framework:sync:check` ✅（`cmp` 差异 = 脚本预期的 `.js` 后缀剥离 + framework barrel 改写）；`.meta` 零改动
- [x] `tests/board-camera.test.ts` 与其他既有测试文件零改动；未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 未改；`games/beads/src` 无 `import 'cc'`
- [x] L4：源码与新测试零 `Math.random()`
- [x] L5：相位门只读 `this._host.playing`，不向视图层写状态；`buildRenderModel()` 未改
- [x] 热路径零分配：`_cancelGesture` 与三处相位门不 `new` / 不造数组或闭包
- [x] 数据驱动：未新增魔法数字或常量；`systems-index.md §3` 零改动

## 3. 测试覆盖与自动化门禁
- [x] P1–P5 在 Base Commit 源码上为红（红证据摘要已记入回传报告），修复后转绿（K-089）
- [x] P1–P7 逐条有对应 `it`（P8 为回归门禁项，以命令验证覆盖，非用例），标题含场景编号，每条带 PLAYING 正向对照腿
- [x] 集成腿全部经 `gframe` 真输入链（K-038）；P3/P4 前置断言按下点同时位于面板按钮矩形与 `PUZZLE_BAND` 内。⚠ 两处偏差注记：P4 落点取 retry∩band 交集（`reviveAvailable=true` 档中心在带外，spec 侦察的 555–692 是 retryOnly 档）；P5 因 `ZOOM_CONTROLS_VISIBLE=false` 真链不可达滑轨，以私有写 `_zoomSliderDrag=true` 钉拖拽态（文件头 ⚠ 已注明）
- [x] `pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts tests/board-camera.test.ts tests/flow-audit-regressions.test.ts` 全绿（94/94），无 `skip` / `only` / `todo`
- [x] `pnpm --filter @wxgame/beads exec vitest run` 失败集与 Base Commit 逐条一致（零新增）——实测 2081 passed / 7 skipped / 0 failed（7 skip 为既有）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 通过；`check:es5spread` **存量红非本单引入**——`difficulty.ts:222` 与 `meta-widgets.ts:178` 两行在 Base Commit `8585c59f` 即存在且文件自 `1cd40764` 未动，白名单外 ⛔ 不修，建议另开返工单
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run verify` 全量门禁：23 PASS / 1 SKIP / 2 FAIL——SKIP = `check:size` 子命令自报（非本单）；FAIL = `check:es5spread`（存量红，见上条）+ `check:assets`（4 个孤儿 `ui_menu_arrow_*` 图标，并行会话存量，与本单零相关）；本单引入面零失败

## 4. 视觉 / 金样本 / 框架镜像
- [x] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过
- [x] 未改 UI 几何 / 颜色 / 渲染流；`ui-golden.test.ts` 零漂移，未重抓金样本

## 5. 文档
- [x] `input-control.md` 第 124 行补述、版本头 v2.18（顺带补记 v2.17 头未随迁）、修订表 v2.18 行已写入，旧口径未删改（K-053）

## 6. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1156` 完成状态与实测摘要
- [x] `production/specs/beads-ux-01-camera-tests/spec.md §7 Q2` 处理栏由收口方回填“已由 WXG-T-1156 修复”
- [x] `pnpm run kb:sync -- --task=WXG-T-1156` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证（收口提交）

## 7. 盲审记录（wxgame-handoff-review，2026-12-03）

- **结论**：PASS（0 P0 / 0 P1 / 4 P2），审阅范围 `f07c2a61..4ea779a7`（区间内 `f07c2a61` 属 WXG-T-1155，单列不计）+ 工作树。
- **红证据复现**：把控制器临时换回 `f07c2a61` 版跑新测试 ⇒ P1–P6 红、P7 绿（P3/P4 旧代码相位直接回 `playing`，泄漏实锤）；还原后 7/7 绿。
- **门禁实测**：定向 3 文件 94/94；beads 全量 151 文件 / 2081 passed / 7 skipped；`typecheck` / `check:arch` / `check:frozen-values` / `check:links` / `check:tasks` / `framework:sync:check` 通过；`verify` 23 PASS / 0 SKIP / 3 FAIL，三项均与本单无关（见 P2-4）。
- **P2-1**：滑杆门在生产中暂不可达（`ZOOM_CONTROLS_VISIBLE=false`），P5 以私有写拖拽态钉前置，属防御腿，已在测试文件头披露。
- **P2-2**：P4 只断言 `phase` 与 `remaining`，未逐项断言 spec 列的 `stageIndex` / 盘面；`phase === 'game-over'` 已足以证明未重开，不阻断。
- **P2-3**：spec §1 侦察写的失败面板「重试」y 555–692 是 retryOnly 档；复活可用档中心在带外，执行端改取「重试 ∩ 盘面带」交集点并加前置断言，偏差合理。
- **P2-4**：`verify` 三项失败均为存量或环境问题：`check:es5spread` 两行出自 `219e16bd` / `2989ee06`，Base 即在；`check:assets` 4 个孤儿菜单箭头图标；`selftest:fast` 内 `ctx:check` 判索引过期 17 个新文件，全是被 `.gitignore` 忽略的 `games/*/cocos/extensions/**` README，三个提交在干净工作树里均新鲜 ⇒ 索引生成器随运行环境把忽略文件算进去。执行端回报的「1 SKIP / 2 FAIL」与本次实测不符，已以实测为准。
