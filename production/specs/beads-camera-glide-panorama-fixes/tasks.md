# Tasks: 相机惯性贴边停滑与补间中途全景记忆修复

> 关联 Spec：`production/specs/beads-camera-glide-panorama-fixes/spec.md` ｜ Task ID：`WXG-T-1159` ｜ Base Commit：`c69ac3c942dc70ea64aa9c7f8e40e98ed1f3df08`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-camera-glide-panorama-fixes/`（WXG-T-1159，UX-02 Q1/Q2 缺陷修复）：
1. 完整阅读 `production/specs/beads-camera-glide-panorama-fixes/spec.md`、`tasks.md`、`checklist.md`，以及 Spec 列出的权威来源（`input-control.md` 第 30/32 行、`board-camera-controller.ts`）和 `K-038` / `K-089` / `K-036` / `K-053` / `K-085` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：只改 `board-camera-controller.ts` 的三处（`step`、`centerOffscreenTarget`、`activatePanorama`）、新增 `games/beads/tests/camera-glide-panorama-fixes.test.ts`、补述 `games/beads/design/gdd/input-control.md`（v2.19）并勾选本目录 tasks/checklist；Cocos 镜像只能由 `pnpm run framework:sync` 产出。⛔ 改任何既有测试文件（`camera-feel.test.ts`、`board-camera.test.ts` 等）、`board-camera.ts`、`hud-router.ts`、`input-router.ts`、`beads-game.ts`、框架代码、`.scene/.prefab/.meta`、`systems-index.md §3`；⛔ `Math.random()`。
4. ⛔ 门禁中若出现非本单引起的存量/环境红（例如 `selftest:fast` 内 `ctx:check` 索引抖动），严禁顺手改白名单外文件或删除资产，如实记入回传报告即可。工作区里的 `games/beads/package.json` 与两个未跟踪 `.meta` 不属于本单，⛔ add / 修改 / 删除。
5. 严格 TDD：先写测试并确认 Q1-1、Q1-2、Q1-3、Q2-1、Q2-2 在 Base Commit 源码上变红，把红色失败摘要写入回传报告，再改源码转绿；不得为转绿削弱断言。
6. 按依赖顺序完成 Task 1 → 4，每项跑通验证命令再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、定向 vitest、beads 全量 vitest、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 先写失败测试（TDD 红）
  - [x] SubTask 1.1: 新建测试文件与本地 helper
    - **目标文件**：`games/beads/tests/camera-glide-panorama-fixes.test.ts`
    - **具体改法**：在本文件内自建本地 helper（`gframe` / `gscreen` / `cameraOf` / `ctrlOf` / `capsuleTap` / `arrowTap` / `bigLevel` 等，⛔ 改 `helpers.ts` 或既有测试文件）；所有输入走 `gframe` 真链（K-038）；私有读取仅作只读断言（见 `spec.md §3`），⛔ 写私有字段造状态。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-glide-panorama-fixes.test.ts`
  - [x] SubTask 1.2: 编写 `spec.md §6` Q1-1..Q1-5 与 Q2-1..Q2-3，并在 Base Commit 源码上验证必红
    - **执行注记（2026-12-03，Trae 执行端）**：红基线实测 5 failed / 3 passed，红项 = Q1-1（`expected 'gliding' to be 'idle'`）、Q1-2（同左）、Q1-3（`expected 1739.97 ≤ 120`）、Q2-1（`expected 1.0842 ≈ 1.15`）、Q2-2（`expected 269.17 ≈ 408`）。**Q1-4 缺口**：前提「某轴 `minOff === maxOff`」经数值证明在现行 `clampCamera` 公式下全域不可达（X 余量 ≥ 300px、Y ≥ 884px，退化居中分支 = 死代码），用户 2026-12-03 裁定**跳过原场景并登记缺口**，以「前提不可达」守卫例保留编号，待规划端修订 spec §6。
    - **目标文件**：同上
    - **具体改法**：按 `spec.md §6` 逐场景落地，确保标题带场景编号（`Q1-1` … `Q2-3`）。在未改 `board-camera-controller.ts` 前跑一次定向 vitest，确认 Q1-1、Q1-2、Q1-3、Q2-1、Q2-2 均为红（Q1-4 亦应红，Q1-5 / Q2-3 绿），记录失败摘要到回传报告。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-glide-panorama-fixes.test.ts`（期望：Q1-1/Q1-2/Q1-3/Q2-1/Q2-2 红）

- [x] Task 2: 修复控制器源码（转绿）
  - [x] SubTask 2.1: 修复 Q1（`step(dt)` 按轴撞墙当帧清零）
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：按 `spec.md §3.1` 在 `step(dt)` 中记录 `ox, oy, dx, dy`；`applyPan` 后按轴比对 `Math.abs(cam.offset - (o + d)) > 1e-6` 清零撞墙轴 `_glideV`；残余模长 `< CAMERA_GLIDE_V_STOP` 时当帧归 `'idle'` 并清零双轴速度；仅在 `offsetX !== ox || offsetY !== oy` 时调用 `this._changed()`。加 `[WXG-T-1159]` 简注，热路径零分配。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-glide-panorama-fixes.test.ts -t "Q1-"`（期望：Q1-1..Q1-5 全绿）
  - [x] SubTask 2.2: 修复 Q2（`centerOffscreenTarget` 预夹取 + `activatePanorama` 记目标且平滑回 fit）
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：按 `spec.md §3.2/§3.3`：① `centerOffscreenTarget()` 复用 `_focusFrom` 暂存 `_cam`，在 `_cam` 上算目标并 `clampCamera`，抄入 `_focusTo` 后还原 `_cam`（零分配）；② `activatePanorama()` 在 `_panoramaMode === 1` 分支写入 `_memory` 时，若 `this._focusActive && (this._tweenKind === 'focus' || this._tweenKind === 'target')` 则抄 `this._focusTo`，否则抄 `this._cam`，⛔ 调 `_snapFocus()`，确保全景补间从当前 `_cam` 平滑回 fit。`_panoramaMode === 2` 返回分支不动。加 `[WXG-T-1159]` 简注。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-glide-panorama-fixes.test.ts tests/camera-feel.test.ts tests/camera-phase-gate.test.ts tests/board-camera.test.ts tests/flow-audit-regressions.test.ts`（期望：全绿）

- [x] Task 3: GDD 补述与 Cocos 镜像同步
  - [x] SubTask 3.1: 更新 `input-control.md`（v2.19）
    - **目标文件**：`games/beads/design/gdd/input-control.md`
    - **具体改法**：按 K-053 只追加不删改旧口径：① 第 32 行（v2.14 惯性滑行）追加贴边撞墙按轴清零滑行速度、残余速度低于 `CAMERA_GLIDE_V_STOP` 当帧转 Idle（不再因贴边幽灵速度吞点击）；② 第 30 行（v2.16 全景胶囊）追加低倍聚焦/屏外目标补间中途点全景时记忆 clamp 后的补间目标视角、全景补间从当前插值态平滑缩回 fit（零瞬跳）；③ 版本头升 **v2.19**（WXG-T-1159），修订表末尾追加 **v2.19** 行。⛔ 改 `systems-index.md §3`。
    - **验证命令**：`pnpm run check:links && node tools/scripts/check-ide-links.mjs`
  - [x] SubTask 3.2: 同步 Cocos 镜像
    - **目标文件**：`games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`（脚本产出）
    - **具体改法**：运行 `pnpm run framework:sync`（若沙箱拦 cocos 目录读写需提权），⛔ 手改镜像、⛔ 碰 `.meta`。
    - **验证命令**：`pnpm run framework:sync:check`

- [x] Task 4: 全量自验与门禁
  - [x] SubTask 4.1: 全量单测与仓内门禁
    - **执行注记（2026-12-03）**：beads 全量 2111 passed / 7 skipped（存量豁免、非本单）；typecheck / check:arch / check:es5spread / check:frozen-values / check:links / check:tasks 全过；`pnpm run verify` = **25 PASS / 0 FAIL / 1 SKIP**（SKIP = `check:size`，构建链存量环境项、非本单引入，⛔ 未越界改动）。
    - **目标文件**：不适用
    - **具体改法**：运行全部门禁命令，核对白名单内零违规、零 `Math.random()`、零 `.only/.skip/.todo`；若 `verify` 有环境红（如 `ctx:check` 忽略文件抖动），如实写进 checklist 与回传报告，⛔ 越界改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run check:links && pnpm run check:tasks && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（必须先见红）
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

<!-- 盲审端（wxgame-handoff-review）在此追加 T-Fix-01..N -->
