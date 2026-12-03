# Checklist: TODO-UX-02 相机惯性 / 刹停 / 低倍放行 / 全景记忆边界单测

> 关联：`production/specs/beads-ux-02-camera-feel-tests/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1157` ｜ Base Commit：`a754f6a44e0da973f306fe39e9f8c051b81a62dc`
>
> 执行端自验勾选口径（2026-12-03）；§5 收尾闭环留待盲审 PASS 后执行。

## 1. 契约与白名单
- [x] 本单提交只含 `games/beads/tests/camera-feel.test.ts` 与本目录 `tasks.md` / `checklist.md`（钩子生成的 ctx 文件除外；无夹带 `games/beads/package.json` 等并发未提交改动）
- [x] `games/beads/src/**`、`packages/framework/src/**`、既有测试文件、GDD 零改动（本单只新增一个测试文件）
- [x] 按 `spec.md §7` 裁定：未为 Q1 / Q2 现行为写断言；B 组每条有贴边约束前置断言（B1 经 `glideUntilBrakeWindow`、B2–B5 经 `glideStepNotClamped`〔T-Fix-04〕，按下前一帧断言 offsetX 相对上一帧仍变化）；G1/G2 甩速改为不贴边（总滑行距离 v₀/ln(1/KEEP) < 抬手时 clamp 余量，G2 逐帧 offsetX 断言兜底〔T-Fix-01〕）；M 组未在聚焦补间中点胶囊（`enterPanorama` 前置断言 `_focusActive === false`〔T-Fix-02〕）；M6 钉住 Q3（任何盘面点击取消、拖动不取消）
- [x] 未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：本单不改 `src/`，状态与 Base Commit 一致
- [x] L4：新测试零 `Math.random()`
- [x] L5：测试只读控制器状态；私有读取沿用 `(game as unknown as { _board })` 判例，未为测试扩公开 API
- [x] 数据驱动：`spec.md §3` 所列常量全部 import（`CAMERA_*` / `ZOOM_FOCUS_*` / `PANORAMA_*` / `MIN_VISIBLE_CELLS` / `BEAD_PITCH` / `BOARD_TAP_MOVE_THRESHOLD` / `DESIGN_W` / `PUZZLE_BAND`），无冻结值字面量

## 3. 测试覆盖与自动化门禁
- [x] spec §6 G1–G5、B1–B5、Z1–Z6、M1–M6 逐条有对应 `it`（共 22 例），标题含场景编号；无 `skip` / `only` / `todo`
- [x] 几何一律从 `gridLayoutFor` 取数（K-085，`tapCell` / Z5 / Z6 落点）；集成腿全部经 `gframe` 真输入链（K-038，含 `capsuleTap` / `pinchSpread` / `flingAt`）
- [x] 能红自证（tasks 5.1）四处变红已记录且已还原（K-089）——G2 n*→gliding（实测 idle）、B1 pendingTap→brakeSwallow（实测 pendingTap）、Z3 放行腿 false→true（实测 false）、M1 模式 1→2（实测 1），四处均按真实值变红后逐条还原为绿
- [x] 第 1 轮返工自证（T-Fix）：① Q1 修法模拟（临时改 `board-camera-controller.ts` 滑行步为「clamp 后 offset 未变 ⇒ 清零转 idle」）下定向 22/22 仍全绿 ⇒ G1/G2 未钉 Q1 现行为，`git checkout -- games/beads/src` 已还原（工作树 src 零改动）；② T-Fix-02 前置临时置 `_focusActive=true` ⇒ M 组 4 例变红（expected true to be false），已还原为绿
- [x] `pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts` 全绿（22/22）
- [x] `pnpm --filter @wxgame/beads exec vitest run` 失败集与 Base Commit 逐条一致（零新增）——实测 2103 passed / 7 skipped / 0 failed（较 Base 2081 净增 22 = 本单用例）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run verify` 已跑（第 1 轮返工后复跑）：25 PASS / 1 SKIP / 0 FAIL——存量红（`check:es5spread` 两行、`check:assets` 孤儿图标）已随另单修复清零；`check:size` 包体校验 SKIP（未全覆盖，非本单）。本单引入面零失败

## 4. 视觉 / 金样本 / 框架镜像
- [x] 不适用：未改生产代码，无需 `framework:sync`、无需重抓金样本

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1157` 完成状态与实测摘要（新增用例数、全量通过数）
- [x] 计划文档 `TODO-UX-02` 勾选与落地记录由收口方回填
- [x] `pnpm run kb:sync -- --task=WXG-T-1157` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
