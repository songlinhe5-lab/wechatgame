# Tasks: TODO-UX-03 · 32×32~48×48 大盘渲染耗时基线、热路径零分配收口与金样零漂移

> 关联 Spec：`production/specs/beads-ux-03-render-perf-baseline/spec.md` ｜ Task ID：`WXG-T-1162` ｜ Base Commit：`78c39be111b534222f29ab07a69f0b66cfb093b3`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-ux-03-render-perf-baseline/`：
1. 完整阅读 `production/specs/beads-ux-03-render-perf-baseline/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-051` / `K-089` / `K-144` / `K-183` / `K-193` / `K-241` / `K-243` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁 Math.random()）；绝对不触碰 `.scene/.prefab/.meta`、两份金样/封箱夹具及工作区并发脏文件（`games/beads/package.json` 及未跟踪 `.ts.meta`）。
4. 存量/环境红纪律（K-243）：跑全仓门禁若遇白名单外的存量/环境 FAIL，一律只记录回报，严禁顺手修改白名单外源码或删除资产。
5. 严格按 Task 1 → Task 2 → Task 3 → Task 4 顺序推进（务必先在未改 `play-page.ts` 前采一次 Base 优化前基线读数，再改 `play-page.ts` 采优化后读数并写入报告！），每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run ctx:build`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check`、`pnpm run cocos:check`、定向 vitest（含 `ui-golden` / `bead-style-seal`）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 编写可复跑大盘基准脚本并采集「优化前（Base Commit）」基线数据
  - [x] SubTask 1.1: 新增 `tools/scripts/beads-ux03-bench.mjs` 并在根 `package.json` 注册 `"bench:beads:ux03"`
    - **目标文件**：`tools/scripts/beads-ux03-bench.mjs`、`package.json`
    - **具体改法**：
      - 按 `spec.md §3.3` 实现确定性基准脚本（禁止 `Math.random()`，走 `node --expose-gc --import=./tools/scripts/lib/ts-js-resolve.mjs`）；
      - 覆盖 4 组盘面（真实 `L00016` 32×32、真实 `L00029` 48×48、全满合成 `SYN-32x32`、全满合成 `SYN-48x48`）× 5 组通道状态（`C0` 静态基线 / `C1` Focus Dim 满档 / `C2a` 32 槽盘→托 / `C2b` 32 槽落盘混合 / `C3` 三通道全开极限），均注入确定性 tint runtime mock；
      - 分层采样逻辑/快照层与视图建模层的 `p50 / p95 / mean ms`、命令数分项（`total / blit / rect / circle / dimmedBlit`）与 `--expose-gc` 稳态每帧堆增量；支持 `--warmup=30 --frames=120 --json`。
    - **验证命令**：`pnpm run bench:beads:ux03`
  - [x] SubTask 1.2: 在**尚未改动 `play-page.ts`** 的基线状态下跑一次完整基准，留存「优化前（Base `78c39be1`）」原始读数（供 Task 4 写入对照报告）
    - **目标文件**：终端记录（勿提交临时文件到仓库）
    - **具体改法**：运行 `pnpm run bench:beads:ux03 -- --warmup=30 --frames=120` 并保存输出供优化后对照。
    - **验证命令**：`pnpm run bench:beads:ux03 -- --warmup=30 --frames=120`

- [x] Task 2: 收口 `play-page.ts` 三处视图热路径热点（H1 / H2 / H3）并同步 Cocos 镜像
  - [x] SubTask 2.1: 按 `spec.md §3.1` 收口 H1（`drawGrid` filled `beadDraft` 循环外复用 + 全可选字段逐格显式复位）、H2（`drawGrid` 循环前一次扫 32 槽求落盘飞行数与目标行列包围盒短路 + `flightIndexForBoard` 跳过 `BOARD_TO_TRAY`）、H3（`drawTray` 槽循环外提 3 份草稿槽 + `trayLand` 复用 `flightPopScratch`）
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：严守 `spec.md §3.1` 字段复位表，不改任何几何/颜色/绘制序逻辑，确保输出命令流逐字节等价。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/play-page.test.ts tests/flight-fx.test.ts tests/flow-audit-regressions.test.ts`
  - [x] SubTask 2.2: 同步 Cocos 镜像并复核镜像一致性
    - **目标文件**：`games/beads/cocos/assets/scripts/game/view/play-page.ts`（自动生成）
    - **具体改法**：运行 `pnpm run framework:sync` 自动同步，⛔ 禁止手工编辑镜像文件。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run cocos:check`

- [x] Task 3: 新增常驻确定性 Vitest 守卫（覆盖 `spec.md §6` S1–S6）
  - [x] SubTask 3.1: 编写 `games/beads/tests/ux03-render-baseline.test.ts`
    - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
    - **具体改法**：
      - 按 `spec.md §6` 实现 S1（32×32 / 48×48 Focus Dim 零遮罩矩形 + alpha 精确调制 + 图集键不膨胀 + 默认帧无 alpha 键）、S2（32 槽满载 + 第 33 颗降级 + H2 短路与全扫逐条等价 + 120 帧数组引用不变）、S3（`trayActionableMask` 默认 0 点 + 组首槽准确 + 120 帧快照缓冲引用不变）、S4（H1/H3 混合紧邻格/槽零跨格字段泄漏，矢量臂 + tint 臂双测）、S5（`L00016`/`L00029` 默认帧无 `alpha` 键）、S6（源码级热路径零字面量回流静态守卫，带函数锚点定位前置腿防假绿）；
      - ⛔ 禁止在 Vitest 断言中写死墙钟毫秒阈值（防止 CI 机器波动假红）；禁止使用 `Math.random()`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts`

- [x] Task 4: 采集「优化后」基线数据、落盘 QA 对照报告并过全量门禁
  - [x] SubTask 4.1: 重跑 `pnpm run bench:beads:ux03 -- --warmup=30 --frames=120`，撰写 `production/qa/beads/ux03-large-board-perf-baseline.md`
    - **目标文件**：`production/qa/beads/ux03-large-board-perf-baseline.md`
    - **具体改法**：
      - 记清实验环境（Node 版本、OS/CPU、Base Commit `78c39be1` vs 优化后状态、复跑命令与参数）；
      - 给出 4 盘面 × 5 通道的优化前 vs 优化后 `p50 / p95 / mean ms`、命令数分项及 `--expose-gc` 逻辑层/视图层每帧堆增量对照表（所有数字必须来自真实脚本运行，⛔ 严禁编造或估算，守 K-051 / K-193）；
      - 说明框架 `RenderModelBuilder` 分配边界与三层零 GC 结论、封箱 S3 + UI 金样 13 态零漂移取证，以及与 `TODO-UX-04` 真机压测的分工界线；
      - 控制文件体积远低于 8,000 tokens（B 门硬上限，零豁免）。
    - **验证命令**：`pnpm run ctx:build && pnpm run ctx:check`
  - [x] SubTask 4.2: 全量自验与收尾核对
    - **目标文件**：`production/specs/beads-ux-03-render-perf-baseline/checklist.md`
    - **具体改法**：依次运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run framework:sync:check`、`pnpm run cocos:check`、`pnpm --filter @wxgame/beads exec vitest run` 与 `pnpm run verify`，勾选 `checklist.md` 并核对 `git status` 白名单干净（未误加并发脏文件）。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 1.2 depends on Task 1.1（必须先在未改 `play-page.ts` 前采集优化前读数）
- Task 2 depends on Task 1.2
- Task 3 depends on Task 2
- Task 4 depends on Task 1.2, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 当前无待修复项。
