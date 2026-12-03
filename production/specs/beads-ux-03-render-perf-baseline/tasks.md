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

- [x] T-Fix-01 [P1] 修复 `tools/scripts/beads-ux03-bench.mjs` 合成盘 `C0` 空盘与 48 槽空托盘夹具失真，并重采 Base vs Post 补齐 QA 对照报告缺失列
  - **级别**：`P1`
  - **目标文件**：`tools/scripts/beads-ux03-bench.mjs`、`production/qa/beads/ux03-large-board-perf-baseline.md`
  - **具体修改要求**：
    1. **修复合成盘 `C0` 空盘失真**（`tools/scripts/beads-ux03-bench.mjs:119-129`）：`SYN-32x32` 与 `SYN-48x48` 走 `noBootAssembly: true` 起局全空，原 `if (ch !== 'C0')` 导致 `C0` 为 0 颗盘面珠空盘（`SYN-48x48` `C0` 仅 2,352 blit 而 `C1` 突增至 4,656 blit），违背 `spec.md §3.3`「全满 1024/2304 格合成盘」与 `§3.2`「Focus Dim 相对静态基线 blit 零增量」。改为：**所有通道（含 `C0`）在合成盘均预填全部非 void/非 locked 格为 `filled`**（错位珠或就位珠统一口径，确保 `C0` 与 `C1` 盘面珠数完全一致、`C1` 相对 `C0` 的 `rect`/`blit` 增量为精确 `0`）；真关 `L00016` / `L00029` 保持真实开局盘面或统一满盘口径（若改写盘面，须在 `C0..C3` 保持完全一致）。
    2. **修复 `SYN-48x48` 48 槽托盘全空失真**（`tools/scripts/beads-ux03-bench.mjs:82,106,119-187`）：`SYN-48x48` 虽调用两次 `expandTray()` 扩至 48 槽，但 48 槽全为 `'free'`，导致基准全程未覆盖 H3（`trayBeadDraft` + `trayFilledSocketOpts`），且 `C3` 的 `trayActionableMask = 0b111110` 产出 0 枚微光点（`circle` 恒为 3）。改为：在 `SYN-48x48`（`fullTray: true`）夹具中将 48 槽填充为持珠态（例如确定性循环色 1..6，`slot.state = 'holding'`，并在 `C1`/`C3` 设至少 1 个选中槽），使 H3 热路径与 `C3` 可直清微光点真实生效。
    3. **顺手清理两处 P2**：`BOARDS` 改用已导入的 `LEVELS.findIndex((l) => l.uid === ...)` 替代硬编码索引 `13`/`26`；清理 `logicStep` 第 209 行空调用 `tick(services, game, 0)`，并按飞行池空槽补齐目标满载度而非仅补 1 颗即 `break`。
    4. **同口径重采并补齐 QA 报告**（`production/qa/beads/ux03-large-board-perf-baseline.md`）：使用修复后的基准脚本分别在 Base（`78c39be1` 原始 `play-page.ts`）与 Post（当前优化后 `play-page.ts`）同机复跑 `--warmup=30 --frames=120`（采集 Base 时切勿污染或提交其他文件，采完立即还原并过 `framework:sync:check`）；在报告 §2 中补齐 `spec.md §6 S6` 明确要求的 **`p50/p95/mean ms`（含 `p95`）**、**`--expose-gc` 视图层/逻辑层每帧堆增量（B/帧）** 与 **逻辑层实测读数**，消除「表格显示 `C0→C1` 涨 +2,304 blit，正文却写零增量」的自相矛盾。
  - **验证命令**：`pnpm run bench:beads:ux03 -- --warmup=30 --frames=120 && pnpm run ctx:build && pnpm run ctx:check`

- [x] T-Fix-02 [P1] 修复 S2 假绿测试（K-089 / K-144），改为真实调用 `drawPlayPage` 验证 H2 生产代码等价性与 `C2b` 落盘目标格隐藏
  - **级别**：`P1`
  - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
  - **具体修改要求**：
    1. 删除第 180–215 行「测试内手抄 `guarded` 对拍手抄 `brute`、全程不调生产代码」的套套逻辑测试。
    2. 改为直接调用 `drawPlayPage` 对 `48×48` 大盘渲染 `C2a`（32 槽 `BOARD_TO_TRAY`）、`C2b`（16 槽 `TRAY_TO_BOARD` + 16 槽 `BOARD_TO_BOARD`）与 `C3`（三通道混合，覆盖盘面四角与中心目标格），以真实生产输出命令流核验：
       - **落盘目标格隐藏（不双画）**：对比无飞行基线帧，盘面网格容器/区域中所有在途落盘目标格（`flightProgress < 1`）的珠体 `blit` 命令均被跳过（隐藏坐标集合与暴力遍历 `0..31` 槽所得目标格集合 **100% 一致**），而非目标格与 `BOARD_TO_TRAY` 格均保持渲染不误伤；
       - **等价性前哨**：在 `reduceMotion = true` 或将全部落盘槽 `flightProgress` 置为 `1` 时，盘面所有格恢复绘制且 `flights` 容器仍成对闭合，证明 H2 包围盒精确命中真实渲染路径而非恒跳过。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts`

- [x] T-Fix-03 [P1] 补齐 S4 零跨格串漏守卫：覆盖 H3 托盘复用草稿槽（`trayBeadDraft`）与 H1 全部条件字段（`placeProgress` / `lodLayers` / `dimMix`）
  - **级别**：`P1`
  - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
  - **具体修改要求**：
    1. **补齐 H1 条件字段复位覆盖**（`ux03-render-baseline.test.ts:275-314`）：在首格 `(0,0)` 同时激活 `groupLift > 0`、`placeProgress > 0`（覆盖 `scale`/`contactAlpha`/`contactWidth`/`shadowAlpha`/`shadowDy`；且 `placeRow=0, placeCol=0`）、`dimMix > 0`（设 `activeColorIdx` 等于 `(0,1)` 珠色而异于 `(0,0)` 珠色，确保 `(0,0)` 被置暗而 `(0,1)` 不被置暗），并在 `vector` 与 `tint` 双臂下断言：`(0,0)` 命令流确有变化（前置定位腿），而紧邻静息格 `(0,1)` 的命令流与独立静息基线逐条全等。另补一组 `beadLodLayers > 0` 复位对照（或 `isWave` 列波浪首列 vs 非波浪紧邻列）证明 `lodLayers` 与 `scale`/`lift` 无跨格串漏。
    2. **新增 H3 托盘草稿槽零跨槽串漏用例**（`spec.md §6 S4` 必测项）：在同一帧托盘中紧邻排列槽 0（`state = 'selected'`，带 `liftProgress = 1` 触发 `lift`、`liftX` 与 `shadowAlpha = SELECTED_SHADOW_ALPHA`）与槽 1（`state = 'holding'`，未选中普通有珠槽），分别在 `vector` 与 `tint` 双臂下渲染，断言槽 0 命令流相对未选中基线确有差异（前置腿），且槽 1 发出的全部 `DrawCommand` 与将其单独置于静息托盘快照渲染的结果逐字段全等（确保 `lift`/`liftX`/`scale`/`shadowAlpha` 无跨槽残留）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts`

- [x] T-Fix-04 [P1] 补齐 S1 真关 `L00016` / `L00029` 对比与 S3 48 槽满托盘精准断言（含在途隐藏槽抑制）
  - **级别**：`P1`
  - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
  - **具体修改要求**：
    1. **S1 补真关与目标色反证**（`ux03-render-baseline.test.ts:148-176`）：将 `L00016`（32×32）与 `L00029`（48×48）纳入 S1 的 `C0` vs `C1` 对照循环（覆盖真实关卡的 void/空格/已填混合态），断言 `rect` 与 `blit` 数量严格相等、非目标色 `blit` 的 `alpha` 为 `1 - FOCUS_DIM_MIX`、目标色 `blit` 确有未置暗条目（`dimmed.length < blits(c1).length` 且不含 `alpha` 键）、且 `fx.base` 色集不膨胀。
    2. **S3 扩满 48 槽并收紧容器级精确断言**（`ux03-render-baseline.test.ts:248-263`）：调用两次 `h.game.expandTray()` 使 `snap.traySlots.length === 48` 并填满 48 槽（含多色同色重复槽 = 非组首槽）；切片提取 `container('tray') .. containerEnd` 内部命令，断言：
       - `trayActionableMask === 0` 时，托盘容器内可直清微光点 `circle` 精确为 `0`；
       - 多色可直清（如色 1..5）且均为可见组首槽时，微光点 `circle` 增量精确等于 `5`（非组首槽不重复发点）；
       - 将其中 1 个可直清色的组首槽挂上在途 `BOARD_TO_TRAY` 飞行（`flightProgress = 0.5`，触发 `flightHidden`）时，托盘微光点精确减 1 变为 `4`（验证在途隐藏槽抑制）。
    3. **顺手加强 S6 静态守卫（P2）**：在 `drawTray` 守卫中同步断言循环体内不含匿名 `drawEmptySocket(..., {` / `drawFilledBead(..., {` 字面量分配回流。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts && pnpm run verify`
