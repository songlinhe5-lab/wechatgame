# Checklist: 相机惯性贴边停滑与补间中途全景记忆修复

> 关联：`production/specs/beads-camera-glide-panorama-fixes/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1159` ｜ Base Commit：`c69ac3c942dc70ea64aa9c7f8e40e98ed1f3df08`
> 执行端自验回填：Trae，2026-12-03（§5 收尾闭环留待盲审通过后）

## 1. 契约与白名单
- [x] `git diff --name-only c69ac3c9..HEAD` 与工作树改动仅含 `spec.md §4` 白名单路径（未夹带 `games/beads/package.json` 及未跟踪 `.meta`）——实测改动面 = src 控制器 + cocos 镜像 + `input-control.md` + 新增测试 + 本目录 tasks/checklist
- [x] `board-camera-controller.ts` 仅改三处（`step`、`centerOffscreenTarget`、`activatePanorama`）；公开签名零变化；`_panoramaMode === 2` 返回分支零改动
- [x] `step(dt)` 按轴截断清零（`1e-6` 容差），残余速度 `< CAMERA_GLIDE_V_STOP` 当帧转 `idle`，仅在偏移实际变化时调 `_changed()`
- [x] `centerOffscreenTarget()` 对 `_focusTo` 先做 `clampCamera` 且零分配（借 `_focusFrom` scratch，同构 `_startFocus`）；`activatePanorama()` 在 `_focusActive && (_tweenKind === 'focus' || _tweenKind === 'target')` 时记忆 `_focusTo` 且不调 `_snapFocus()`（零瞬跳）
- [x] Cocos 镜像由 `pnpm run framework:sync` 产出（写入 1 = 本镜像文件）且 `pnpm run framework:sync:check` 通过；`.meta` 零改动
- [x] 所有既有测试文件零改动；未触碰 `spec.md §5` Out of Scope

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 未改；`games/beads/src` 无 `import 'cc'`
- [x] L4：源码与新测试零 `Math.random()`（grep 自证 = 零命中）
- [x] L5：`buildRenderModel()` 与视图层未改
- [x] 热路径零分配：`step`、`centerOffscreenTarget`、`activatePanorama` 改动均不 `new` / 不造临时对象、数组或闭包（step 仅标量比较；centerOffscreenTarget 复用 `_focusFrom` scratch）
- [x] 数据驱动：未新增常量；`systems-index.md §3` 零改动

## 3. 测试覆盖与自动化门禁
- [x] TDD 红证据：Q1-1、Q1-2、Q1-3、Q2-1、Q2-2 在 Base Commit 源码上为红（5 failed / 3 passed；摘要：Q1-1/Q1-2 `expected 'gliding' to be 'idle'`、Q1-3 `expected 1739.97 ≤ 120`、Q2-1 `expected 1.0842 ≈ 1.15`、Q2-2 `expected 269.17 ≈ 408`），已记入回传报告（K-089）
- [x] Q1-1..Q1-5 与 Q2-1..Q2-3 逐条有对应 `it`（标题含场景编号），全走 `gframe` 真输入链（K-038），无 `only` / `skip` / `todo`。**偏差登记（用户 2026-12-03 裁定）**：Q1-4 原场景前提「某轴 `minOff === maxOff`」经数值证明在现行 `clampCamera` 公式下全域不可达（X 余量 = `DESIGN_W − 2·minVis + b.w` ≥ 300px、Y ≥ 884px，`z∈[0.2,2]`、盘幅 1–32 全域扫描；退化居中分支 = 死代码）⇒ 以「前提不可达」数值守卫例保留编号，待规划端修订 spec §6
- [x] 相机测试组合（`camera-glide-panorama-fixes.test.ts` 8 + `camera-feel.test.ts` 22 + `camera-phase-gate.test.ts` 7 + `board-camera.test.ts` 63 + `flow-audit-regressions.test.ts` 24）= 124 全绿
- [x] `pnpm --filter @wxgame/beads exec vitest run` 全绿（153 文件 / 2111 passed / 7 skipped 为存量豁免、非本单），零新增失败
- [x] `pnpm run typecheck`、`pnpm run check:arch`（OK，1 warning = 存量编辑器产物披露）、`pnpm run check:es5spread`、`pnpm run check:frozen-values`（OK，SKIP 为存量区间/派生式）、`pnpm run check:links`、`pnpm run check:tasks` 全部通过
- [x] `pnpm run verify` 已运行：**25 PASS / 0 FAIL / 1 SKIP**（SKIP = `check:size`，构建链存量环境项、非本单引入；本轮 `selftest:fast` 未出现 spec 预警的 `ctx:check` 索引抖动）；未越界改动

## 4. 文档
- [x] `games/beads/design/gdd/input-control.md` 第 30 行、第 32 行补述 + 版本头 `v2.19` + 修订表 `v2.19` 行已写入，旧口径未删改（K-053）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1159` 完成状态与实测摘要
- [x] `production/specs/beads-ux-02-camera-feel-tests/spec.md §7 Q1/Q2` 与计划文档 `TODO-UX-02` 遗留注由收口方回填「已由 WXG-T-1159 修复」
- [x] `pnpm run kb:sync -- --task=WXG-T-1159` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 盲审记录（wxgame-handoff-review，2026-12-03）

- **结论**：PASS（0 P0 / 0 P1 / 2 P2），审阅范围 `cd9263ef..655e1bea`（执行端自有提交 `655e1bea`；区间外 `ac09c18f` / `cd9263ef` 为规划提交）+ 工作树。
- **白名单**：仅含 `board-camera-controller.ts`、Cocos 镜像、`input-control.md`、新增测试、`tasks.md`/`checklist.md` 与钩子自动刷新的 `ctx/`；既有测试、`.meta`、`§3` 及工作区并发脏文件零触碰。
- **红证据与变异复现**：临时切回 `c69ac3c9` 版控制器跑新测试 ⇒ **5 failed / 3 passed**（Q1-1、Q1-2、Q1-3、Q2-1、Q2-2 必红）；变异把 `activatePanorama` 改为 `_snapFocus()` ⇒ **2 failed**（Q2-1、Q2-2 零瞬跳断言必红）；还原后 **8/8 绿**。
- **门禁实测**：相机组合 5 文件 **124/124**；beads 全量 **153 文件 / 2111 passed / 7 skipped**；`framework:sync:check` / `typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `check:links` / `check:tasks` 全部 exit 0；`verify` **25 PASS / 0 SKIP / 1 FAIL**（唯一 FAIL = `selftest:fast` 内 `ctx:check` 忽略目录抖动，归已立项工具单 `WXG-T-1160`，与本单零相关）。
- **P2-1**：Q1-1 的 `glideUntilAxisStops` 在 `now === prev`（撞边下一帧）退出，单靠 Q1-1 区分不出「撞边当帧」与「撞边下一帧」清零（Q1-2/Q1-3 已在抬手同帧实证当帧清零，不阻断）。
- **P2-2**：Q2-2 的 22×17 / zoom 1.5 夹具在居中左下角块时未触达 `clampCamera` 截断分支（变异删预夹取仍 8/8 绿），但源码预夹取逻辑逐行审计无误且 Q2-2 在 Base 与 `_snapFocus` 变异下均必红，不阻断。
- **规范偏差**：Q1-4 前提「某轴 `minOff === maxOff`」经数值证全域不可达，执行端经用户裁定改为全域数值守卫例并留档。

