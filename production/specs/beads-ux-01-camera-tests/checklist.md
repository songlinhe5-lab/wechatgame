# Checklist: TODO-UX-01 相机双指焦点缩放与退单指状态切换全覆盖单测

> 关联：`production/specs/beads-ux-01-camera-tests/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1155` ｜ Base Commit：`ab73a016401731355584a52ca51bf0231cfabf14`

## 1. 契约与白名单
- [x] `git diff --name-only ab73a016..HEAD` 与工作树改动只含 `games/beads/tests/board-camera.test.ts` 与本目录 `tasks.md` / `checklist.md`（无夹带 `games/beads/package.json` 等并发未提交改动）
- [x] `games/beads/src/**`、`packages/framework/src/**`、其他测试文件零改动
- [x] `board-camera.test.ts` 只追加 `[WXG-T-1155]` 段；既有 `describe` / `it` / 断言零删除、零放宽（K-036）（diff = +460 / −0，含两行 import 追加）
- [x] 按 `spec.md §7` 裁定：A6（Q1）与 C6 tap 提交（Q3）已钉住现行为；未为 Q2 / D3 写断言、未改 `boardHeld`
- [x] 未触碰 `spec.md §5` Out of Scope（UX-02~04、生产代码修复、注释措辞）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：本单不改 `src/`，`packages/framework/src/core/**` 与 `games/*/src` 状态与 Base Commit 一致
- [x] L4：新增测试代码零 `Math.random()`（随机需求一律用固定序列或 `createRng(seed)`）
- [x] L5：测试只经 `gridLayoutFor` / 控制器只读面读相机，不向视图层写状态；私有读取沿用 `(game as unknown as { _board })` 判例，未为测试扩公开 API
- [x] 数据驱动：`CAMERA_ZOOM_MIN` / `CAMERA_ZOOM_MAX` / `MIN_VISIBLE_CELLS` / `BOARD_TAP_MOVE_THRESHOLD` / `BEAD_PITCH` / `DESIGN_W` / `PUZZLE_BAND` 全部 import，无冻结值字面量（K-089）

## 3. 测试覆盖与自动化门禁
- [x] spec §6 A1–A6、B1–B5、C1–C6、D1–D2 逐条有对应 `it`，标题含场景编号（新增 19 例）
- [x] 几何判据全部从 `gridLayoutFor` 取数（K-085）；集成腿全部经 `gframe` 真输入链（K-038）
- [x] 能红自证（tasks 3.1）三处变红已记录、且已还原（K-089）——A2 期望点改 M0 ⇒ `expected 9.609375 to be close to 11.484375`；B3 阈值 +1 ⇒ `expected 4 to be greater than or equal to 4.999999`；C2 期望改 panning ⇒ `expected 'idle' to be 'panning'`；还原后全绿
- [x] `pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts` 全绿，无 `skip` / `only` / `todo` 遗留（63/63）
- [x] `pnpm --filter @wxgame/beads exec vitest run` 失败集与 Base Commit 逐条一致（零新增）——本轮 150 文件 / 2074 passed / 7 skipped / 0 failed，两侧同为空失败集
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 通过（OK，1 条既有 L1 WARN 非本单引入）；⚠ `pnpm run check:es5spread` **FAIL（既有，非本单）**：2 处违规均在 Base 起零改动的 `games/beads/src/game/difficulty.ts:222` 与 `games/beads/src/view/meta-widgets.ts:178`（`base..HEAD` 与工作树对这两文件 diff 均为空），修复属 `src/` 白名单外，待另开单
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）——**FAIL 2 + SKIP 1，均既有**：`check:es5spread`（同上）；`check:assets`（4 个孤儿资产 `ui_menu_arrow_*`，资产接线问题与本单测试改动无关，相关文件 Base 起零改动）；`check:size` SKIP = beads 产物未覆盖（子命令自报，非已验）。除上述三项外其余 23 项全 PASS

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 不适用：未改 `packages/framework/src/**` 与 `games/*/src/**`，无需 `framework:sync`
- [ ] 不适用：未改 UI 几何/颜色/渲染流，无需重抓金样本

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1155` 完成状态与实测摘要（新增用例数、全量通过数）
- [x] 计划文档 `TODO-UX-01` 勾选与落地记录由收口方回填
- [x] `pnpm run kb:sync -- --task=WXG-T-1155` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证（收口提交）

## 6. 盲审记录（wxgame-handoff-review，2026-12-03）

- **结论**：PASS（0 P0 / 0 P1 / 3 P2），审阅范围 `fe6b9d7e..f07c2a61`（Base `ab73a016` 起的区间另含三个规划提交，单列不计）+ 工作树。
- **变异复核**（临时改坏 `src/systems/board-camera.ts::applyPinch`，验后 git 还原）：去掉中点跟随平移 ⇒ A1–A4、B4 红；去掉捏合后 `clampCamera` ⇒ B3–B5 红；不更新上一帧中点 ⇒ A3 红；次指抬起不清锚 ⇒ 新段不红，属等价变异（控制器退捏合会再清锚），由既有用例「2nd finger up drops the anchor」抓住。
- **门禁实测**：本文件在 WXG-T-1156 修复前后的控制器上均 63/63；beads 151 文件 / 2081 passed / 7 skipped；`typecheck` / `check:arch` / `check:frozen-values` / `check:links` / `check:tasks` 通过；`verify` 24 PASS / 0 SKIP / 2 FAIL（`check:es5spread` 两行出自 `219e16bd` / `2989ee06`，`check:assets` 4 个孤儿菜单箭头图标，均存量）。
- **P2-1**：D2（第 1080 行）断言文案「endGesture 可能瞬时置 gliding」在 WXG-T-1156 后已过时：手势在抬手帧先被取消，不再经过 gliding。断言本身仍成立，留待下次动该文件时顺改。
- **P2-2**：§1 第一条写 `ab73a016..HEAD` 只含测试文件，实际区间含三个规划提交；本单自身提交确实只改白名单文件，属措辞不精确。
- **P2-3**：§3 回报的 `check:size` SKIP 本次未复现（实测 0 SKIP）；另执行端提交的 `ctx/index.json` 删去 17 个被忽略的 Cocos 扩展 README 索引，属索引生成器随环境变化的工具问题（同 WXG-T-1156 P2-4）。
