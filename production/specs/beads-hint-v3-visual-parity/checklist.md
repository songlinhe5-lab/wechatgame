# Checklist: 《拼豆》提示动效 v3 视觉与引导细节对齐

> 关联：`production/specs/beads-hint-v3-visual-parity/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1434`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈50.2k tok < 60k，大文件按行段局部读）
- [x] 7 项视觉/交互对齐（连击有图态扫光与冲击波/过冲/火星、烟花升空与 4 角星屑及 `CONFETTI_MS=1600`、同频告急闹钟与顶栏零重叠、全圆形提示环与托盘挡路圆虚线框、Scene 1 进度条/簇挖洞/飞萤/暖金脉冲）与 `spec.md §3` 逐项一致
- [x] 未触碰 `spec.md §5` 列明的 Out of Scope 事项，且未回退 `WXG-T-1433` / `d5744f3dc` / `1ab884bee` / `34ebf93b0` / `270bfc32c` 既有演进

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
- [ ] `pnpm run verify` 全量门禁通过（若存在存量债按 K-243 如实披露，不隐瞒）——实测 FAIL 3（见 §8，含白名单外旧断言 5 文件 / base 存量红 4 文件 / 环境 2 步），待规划端扩展白名单与预存环境后复跑

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [x] 若 UI 金样帧变化：已使用官方 `tests/ui-golden-capture.ts` 重抓并登记 `docs/architecture/ui-architecture-beads.md §12`（禁止手改夹具 JSON）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1434` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1434` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 8. 事实登记（待规划端追认）

- **白名单缺口（未改白名单外文件，按 SKILL Step 2 停下回报）**：本单契约变更导致 5 个既有测试文件与既有断言失配，均不在 `spec.md §4` 随迁清单内，实测如下：
  1. `games/beads/tests/feedback-vfx.test.ts` 3 红：告急计时文字现恒 `alpha=1`（旧断言期望 0.6）；D1 静态化期望旧 0.6；BD-10 告急与满槽同频周期公式（`estPeriod` 916.67 > 50）。
  2. `games/beads/tests/flow-audit-regressions.test.ts` 1 红：挡路折角旧 `4 角 × 2 线 = 8` 线，现 `drawDashedRing` 16 段虚线。
  3. `games/beads/tests/selection-anchor.test.ts` 1 红：聚焦环旧 rect 计数，现三层圆形 `circle`。
  4. `games/beads/tests/combo-audio-sync.test.ts` 1 红：D6 断言 Lv3 斜扫光 1 枚，现 6 枚 polygon（1 扫光 + 火星每第 3 枚 4 角星）。
  5. `games/beads/tests/bead-style-settings.test.ts` 1 红：`drawFocusTargetRing` 内衬改圆后半径 14.4 进入盘面 `radii()` 最大值 ⇒ `maxSmall < maxFull` 等值（base `78c617d3b` 实测 40/40 绿；属本单契约变更必然随迁，建议按「珠体圆」口径过滤或排除提示环）。
- **`pnpm run verify` 实测 FAIL 3**：
  - `test`（beads 9 文件 15 红 / 3523 绿 / 7 skip）：白名单外 5 文件 7 红（见上）；另有 base 存量红 4 文件 8 红（`bead-style-seal` 3 / `drag-window-probe` 3 / `powerup-bar-m2-ui-and-shell` 1 / `ux04-stress-probe` 1，K-243 只报不修；`bead-style-seal.test.ts` 亦不在本单白名单，其封箱基准未重抓）。
  - `check:cocos-mask`：菜单纹理构建产物 ≠ 源（本单未触碰纹理/构建产物，环境存量，`.meta` 脏件属编辑器未提交状态，未纳入本单改动）。
  - `selftest:fast`：`check:secrets:selftest` 因沙箱拦截临时目录密钥文件（环境层）。
  - 其余 26 步全绿（`check:arch` / `check:es5spread` / `typecheck` / `check:links` / `check:tasks` / `check:a11y` / `framework:sync:check` / `ui-golden` 等）。
- **金样夹具基线事实**：册内旧夹具（`capturedFrom de0dfbe47`）在 base `78c617d3b` 已 8 态漂移（前序已落任务未重抓）；本单按官方 `tests/ui-golden-capture.ts` 在可复现锚 `f9f066ff2` 重抓后 `ui-golden.test.ts` 15/15 绿，13 态两遍确定性自证 PASS，已登记 `docs/architecture/ui-architecture-beads.md §12`。本单额外影响的仅 `clear`/`finish` 两态（其余 6 漂移态与 base 实测逐字全等）。
- **收尾项**：SubTask 5.2 未勾选（`pnpm run verify` 未全绿，交规划端裁决白名单缺口后复跑）；§5 留待盲审 PASS 后执行。
