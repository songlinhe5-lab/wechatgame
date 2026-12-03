# Checklist: 相机惯性贴边停滑与补间中途全景记忆修复

> 关联：`production/specs/beads-camera-glide-panorama-fixes/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1159` ｜ Base Commit：`c69ac3c942dc70ea64aa9c7f8e40e98ed1f3df08`

## 1. 契约与白名单
- [ ] `git diff --name-only c69ac3c9..HEAD` 与工作树改动仅含 `spec.md §4` 白名单路径（未夹带 `games/beads/package.json` 及未跟踪 `.meta`）
- [ ] `board-camera-controller.ts` 仅改三处（`step`、`centerOffscreenTarget`、`activatePanorama`）；公开签名零变化；`_panoramaMode === 2` 返回分支零改动
- [ ] `step(dt)` 按轴截断清零（`1e-6` 容差），残余速度 `< CAMERA_GLIDE_V_STOP` 当帧转 `idle`，仅在偏移实际变化时调 `_changed()`
- [ ] `centerOffscreenTarget()` 对 `_focusTo` 先做 `clampCamera` 且零分配；`activatePanorama()` 在 `_focusActive && (_tweenKind === 'focus' || _tweenKind === 'target')` 时记忆 `_focusTo` 且不调 `_snapFocus()`（零瞬跳）
- [ ] Cocos 镜像由 `pnpm run framework:sync` 产出且 `pnpm run framework:sync:check` 通过；`.meta` 零改动
- [ ] 所有既有测试文件零改动；未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 未改；`games/beads/src` 无 `import 'cc'`
- [ ] L4：源码与新测试零 `Math.random()`
- [ ] L5：`buildRenderModel()` 与视图层未改
- [ ] 热路径零分配：`step`、`centerOffscreenTarget`、`activatePanorama` 改动均不 `new` / 不造临时对象、数组或闭包
- [ ] 数据驱动：未新增常量；`systems-index.md §3` 零改动

## 3. 测试覆盖与自动化门禁
- [ ] TDD 红证据：Q1-1、Q1-2、Q1-3、Q2-1、Q2-2 在 Base Commit 源码上为红，失败摘要已记入回传报告（K-089）
- [ ] Q1-1..Q1-5 与 Q2-1..Q2-3 逐条有对应 `it`（标题含场景编号），全走 `gframe` 真输入链（K-038），无 `only` / `skip` / `todo`
- [ ] 相机测试组合（`camera-glide-panorama-fixes.test.ts` + `camera-feel.test.ts` + `camera-phase-gate.test.ts` + `board-camera.test.ts` + `flow-audit-regressions.test.ts`）全绿
- [ ] `pnpm --filter @wxgame/beads exec vitest run` 全绿，零新增失败
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 全部通过
- [ ] `pnpm run verify` 已运行并如实记录结果（若有环境红项，确认非本单引入且未越界修改）

## 4. 文档
- [ ] `games/beads/design/gdd/input-control.md` 第 30 行、第 32 行补述 + 版本头 `v2.19` + 修订表 `v2.19` 行已写入，旧口径未删改（K-053）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1159` 完成状态与实测摘要
- [ ] `production/specs/beads-ux-02-camera-feel-tests/spec.md §7 Q1/Q2` 与计划文档 `TODO-UX-02` 遗留注由收口方回填「已由 WXG-T-1159 修复」
- [ ] `pnpm run kb:sync -- --task=WXG-T-1159` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
