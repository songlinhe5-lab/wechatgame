# Checklist: 《拼豆》提示动效 v3 视觉与引导细节对齐

> 关联：`production/specs/beads-hint-v3-visual-parity/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1434`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `spec.md` 文首含「上下文读取预算声明」（≈50.2k tok < 60k，大文件按行段局部读）
- [ ] 7 项视觉/交互对齐（连击有图态扫光与冲击波/过冲/火星、烟花升空与 4 角星屑及 `CONFETTI_MS=1600`、同频告急闹钟与顶栏零重叠、全圆形提示环与托盘挡路圆虚线框、Scene 1 进度条/簇挖洞/飞萤/暖金脉冲）与 `spec.md §3` 逐项一致
- [ ] 未触碰 `spec.md §5` 列明的 Out of Scope 事项，且未回退 `WXG-T-1433` / `d5744f3dc` / `1ab884bee` / `34ebf93b0` / `270bfc32c` 既有演进

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（新建 `combo/plaque-vfx.ts` 的 `.meta` 留待编辑器签发，不手写）
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（含连击火星池与烟花礼花池）；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与数据驱动：火星池 / 烟花池 / 4 角星顶点 / BFS 缓冲全部模块级预分配零堆分配，色值取自 `palette`/`wood-palette`（零裸 hex），魔法数字入 `tuning`

## 3. 测试覆盖与自动化门禁
- [ ] 新增聚焦单测 `hint-v3-visual-parity.test.ts`（≤400L）覆盖 `spec.md §6` 正常、边界、异常及 `reduceMotion` / 缺图降级腿（未削弱既有断言）
- [ ] 新增切片 `view/play-page/combo/plaque-vfx.ts` 直连 `config/tuning/<subfile>.js`（零 barrel、零同级 runtime 互引、零反引宿主、≤500L / ≤7500 tok）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch`（含全部 `R-7-size-ratchet` 未放宽基线）与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run check:a11y` 通过
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（若存在存量债按 K-243 如实披露，不隐瞒）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] 若 UI 金样帧变化：已使用官方 `tests/ui-golden-capture.ts` 重抓并登记 `docs/architecture/ui-architecture-beads.md §12`（禁止手改夹具 JSON）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1434` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1434` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
