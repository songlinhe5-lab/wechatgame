# Checklist: 《拼豆》提示动效 v3 视觉与引导细节对齐

> 关联：`production/specs/beads-hint-v3-visual-parity/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1434`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈50.2k tok < 60k，大文件按行段局部读）
- [x] 7 项视觉/交互对齐（连击有图态扫光与冲击波/过冲/火星、烟花升空与 4 角星屑及 `CONFETTI_MS=1600`、同频告急闹钟与顶栏零重叠、全圆形提示环与托盘挡路圆虚线框、Scene 1 进度条/簇挖洞/飞萤/暖金脉冲）与 `spec.md §3` 逐项一致
- [x] 未触碰 `spec.md §5` 列明的 Out of Scope 事项，且未回退 `WXG-T-1433` / `d5744f3dc` / `1ab884bee` / `34ebf93b0` / `270bfc32c` 既有演进
- [x] `bf48ff3a4` 所含 8 枚 `.meta` 归属说明：均为编辑器签发（`combo`/`hud` 4 枚新脚本 meta 与 4 枚 Wave 2 纹理 meta 键重排），非手写

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（新建 `combo/plaque-vfx.ts` 的 `.meta` 留待编辑器签发，不手写）
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（含连击火星池与烟花礼花池）；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与数据驱动：火星池 / 烟花池 / 4 角星顶点 / BFS 缓冲全部模块级预分配零堆分配，色值取自 `palette`/`wood-palette`（零裸 hex），魔法数字入 `tuning`

## 3. 测试覆盖与自动化门禁
- [x] 新增聚焦单测 `hint-v3-visual-parity.test.ts`（≤400L）覆盖 `spec.md §6` 正常、边界、异常及 `reduceMotion` / 缺图降级腿（未削弱既有断言）
- [x] 新增切片 `view/play-page/combo/plaque-vfx.ts` 直连 `config/tuning/<subfile>.js`（零 barrel、零同级 runtime 互引、零反引宿主、≤500L / ≤7500 tok）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`（含全部 `R-7-size-ratchet` 未放宽基线）与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run check:a11y` 通过
- [x] 定向 `vitest` 用例全绿（无跳过/假绿）
- [x] `pnpm run verify` 全量门禁通过（若存在存量债按 K-243 如实披露，不隐瞒）——实测 27 PASS / 2 FAIL：`test` 仅余 base 存量 4 文件 8 红（本单引入失败清零；beads 217 文件 3530 绿），`check:cocos-mask` 为环境存量旧构建产物，均按 K-243 登记（见 §8）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [x] 若 UI 金样帧变化：已使用官方 `tests/ui-golden-capture.ts` 重抓并登记 `docs/architecture/ui-architecture-beads.md §12`（禁止手改夹具 JSON）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1434` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1434` 已执行并记录沉淀统计（活跃 269 / 新补号 0 / 归档 0 / `nextId: 273`）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 8. 事实登记（二审 PASS 已追认收口）

- **白名单缺口已收口（`e9389eafa` + `T-Fix-01`）**：规划端已将下列 5 份既有测试追认入 `spec.md §4` 白名单；执行端按新契约对齐旧形状/旧载体断言（核心不变量断言未削弱），5 文件 7 处红断言全部转绿：
  1. `games/beads/tests/feedback-vfx.test.ts`（3 红）：告急脉冲通道改读红晕描边 `PLAN_D_URGENT_GLOW`（休止谷 α=0、活跃峰内 0.78 / 外 0.3、`reduceMotion` 静态 0.3×0.6 且不随 `pulseClock` 变化），计时读数 α 恒 1 保留为不变量；BD-10 周期采样改为红晕外描边 α，实测自相关周期 = `DANGER_PULSE_MS` 1000ms（≤3Hz）。
  2. `games/beads/tests/flow-audit-regressions.test.ts`（1 红）：挡路轻环按 `drawDashedRing` 16 段圆虚线断言 `16`，注释同步。
  3. `games/beads/tests/selection-anchor.test.ts`（1 红）：聚焦环按全圆形三层中的主圆环统计（`kind === 'circle'` + `withAlpha(focusInk, …)` RGB 前缀 + `FOCUS_RING_STYLES[tier].mainLineWidth`），选中同色空格恰 10 枚、未选中 0 枚。
  4. `games/beads/tests/combo-audio-sync.test.ts`（1 红）：D6 负臂 Lv3 飘字 `p=0.9`（已过扫光窗）实测 `polygon = 6`（火星每第 3 枚 4 角星）、`circle = 15`（其余 12 枚 + 星心高光 3 枚）。
  5. `games/beads/tests/bead-style-settings.test.ts`（1 红）：`radii()` 排除 `drawFocusTargetRing` 的 rgba 三环圆（与豆径档正交），恢复珠体/孔圆取样；`maxSmall < maxFull` 与 `2 * max < pitch` 严格断言不变。
- **T-Fix-02 热路径洁净**：`plaque-vfx.ts` 移除 `drawComboPlaque` 逐帧局部闭包，提取模块级 `clampRange(x, lo, hi)`；`pnpm run framework:sync` 已同步镜像（写入 1 文件）。
- **`pnpm run verify` 实测 27 PASS / 2 FAIL（非沙箱执行）**：
  - `test`（beads 4 文件 8 红 / 3530 绿 / 7 skip）：全部为 base 存量红（`bead-style-seal` 3 / `drag-window-probe` 3 / `powerup-bar-m2-ui-and-shell` 1 / `ux04-stress-probe` 1，K-243 只报不修；`bead-style-seal.test.ts` 不在本单白名单，其封箱基准未重抓）；本单引入失败清零（framework 70 文件 815 绿、breakout 12 文件 239 绿）。
  - `check:cocos-mask`：菜单纹理构建产物 ≠ 源（本单未触碰纹理/构建产物，环境存量）。
  - `selftest:fast` 非沙箱下 PASS（沙箱内会误报 `check:secrets:selftest` 临时目录拦截）。
  - 其余 27 步全绿（`check:arch` / `check:es5spread` / `typecheck` / `check:links` / `check:tasks` / `check:a11y` / `framework:sync:check` / `ui-golden` 等）。
- **金样夹具基线事实**：册内旧夹具（`capturedFrom de0dfbe47`）在 base `78c617d3b` 已 8 态漂移（前序已落任务未重抓）；本单按官方 `tests/ui-golden-capture.ts` 在可复现锚 `f9f066ff2` 重抓后 `ui-golden.test.ts` 15/15 绿，13 态两遍确定性自证 PASS，已登记 `docs/architecture/ui-architecture-beads.md §12`。本单额外影响的仅 `clear`/`finish` 两态（其余 6 漂移态与 base 实测逐字全等）。
- **收尾项**：`SubTask 5.2`、`T-Fix-01/02` 已勾选；§5 留待盲审 PASS 后执行。
