# Checklist: TODO-UX-01 相机双指焦点缩放与退单指状态切换全覆盖单测

> 关联：`production/specs/beads-ux-01-camera-tests/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1155` ｜ Base Commit：`ab73a016401731355584a52ca51bf0231cfabf14`

## 1. 契约与白名单
- [ ] `git diff --name-only ab73a016..HEAD` 与工作树改动只含 `games/beads/tests/board-camera.test.ts` 与本目录 `tasks.md` / `checklist.md`（无夹带 `games/beads/package.json` 等并发未提交改动）
- [ ] `games/beads/src/**`、`packages/framework/src/**`、其他测试文件零改动
- [ ] `board-camera.test.ts` 只追加 `[WXG-T-1155]` 段；既有 `describe` / `it` / 断言零删除、零放宽（K-036）
- [ ] 按 `spec.md §7` 裁定：A6（Q1）与 C6 tap 提交（Q3）已钉住现行为；未为 Q2 / D3 写断言、未改 `boardHeld`
- [ ] 未触碰 `spec.md §5` Out of Scope（UX-02~04、生产代码修复、注释措辞）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：本单不改 `src/`，`packages/framework/src/core/**` 与 `games/*/src` 状态与 Base Commit 一致
- [ ] L4：新增测试代码零 `Math.random()`（随机需求一律用固定序列或 `createRng(seed)`）
- [ ] L5：测试只经 `gridLayoutFor` / 控制器只读面读相机，不向视图层写状态；私有读取沿用 `(game as unknown as { _board })` 判例，未为测试扩公开 API
- [ ] 数据驱动：`CAMERA_ZOOM_MIN` / `CAMERA_ZOOM_MAX` / `MIN_VISIBLE_CELLS` / `BOARD_TAP_MOVE_THRESHOLD` / `BEAD_PITCH` / `DESIGN_W` / `PUZZLE_BAND` 全部 import，无冻结值字面量（K-089）

## 3. 测试覆盖与自动化门禁
- [ ] spec §6 A1–A6、B1–B5、C1–C6、D1–D2 逐条有对应 `it`，标题含场景编号
- [ ] 几何判据全部从 `gridLayoutFor` 取数（K-085）；集成腿全部经 `gframe` 真输入链（K-038）
- [ ] 能红自证（tasks 3.1）三处变红已记录、且已还原（K-089）
- [ ] `pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts` 全绿，无 `skip` / `only` / `todo` 遗留
- [ ] `pnpm --filter @wxgame/beads exec vitest run` 失败集与 Base Commit 逐条一致（零新增）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 不适用：未改 `packages/framework/src/**` 与 `games/*/src/**`，无需 `framework:sync`
- [ ] 不适用：未改 UI 几何/颜色/渲染流，无需重抓金样本

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1155` 完成状态与实测摘要（新增用例数、全量通过数）
- [ ] 计划文档 `TODO-UX-01` 勾选与落地记录由收口方回填
- [ ] `pnpm run kb:sync -- --task=WXG-T-1155` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
