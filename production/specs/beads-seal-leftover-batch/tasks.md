# Tasks: WXG-T-1181 遗留三条修复批（空容器对 / framediff ARMS / 夹具 flow）

> 关联 Spec：`production/specs/beads-seal-leftover-batch/spec.md` ｜ Task ID：`WXG-T-1182` ｜ Base `4346d2fd`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-seal-leftover-batch/`：
1. 完整阅读 `production/specs/beads-seal-leftover-batch/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 K-042/K-051/K-053/K-060/K-167/K-243 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
5. ⚠ 并发披露：规划时（2026-12-06）工作树有他方在途件（ctx×3 已暂存 + wxgame-minigame-bridge/SKILL.md；台账两件当时仅含本单 hunk）；执行端提交前须重新 `git status` 核对归属，若有他方 hunk 混入白名单文件，按 T5.2 隔离法只提本单改动，⛔ 不得裹挟。
```

## Tasks

- [ ] Task 1: P2-A 空容器对修复（src + 镜像）
  - [ ] SubTask 1.1: `drawFlights` toTray 路条件开容器
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：按 spec §3.1 在 L764 `beginContainer('flightsTray')` 前加预扫（`kind === FLIGHT_KIND_BOARD_TO_TRAY && progress < 1`，标量循环 + break，零分配），零活跃 ⇒ 整路 `return`；订正 L740-763 注释（「无条件成对」→「本路有活跃珠才成对」，保留 T-1149/T-1154/T-1169 归属注，加 `[WXG-T-1182]` 标记）。⛔ toGrid 路 / 早退口径 / 循环体过滤不动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flight-fx.test.ts tests/flow-audit-regressions.test.ts`（M3/S7 存在性腿须仍绿；ux03 前哨此时预期红，T2 翻转）
  - [ ] SubTask 1.2: 同步 Cocos 镜像
    - **目标文件**：`games/beads/cocos/assets/scripts/game/view/play-page.ts`（脚本生成）
    - **具体改法**：`pnpm run framework:sync`（⛔ 手改镜像；⛔ 不得顺手同步他方在途 src——若 sync 裹挟并发改动，只暂存本单镜像 hunk，其余留工作树并披露）
    - **验证命令**：`pnpm run framework:sync:check`

- [ ] Task 2: 测试适配 + 新回归 + 变异自证
  - [ ] SubTask 2.1: ux03 前哨断言翻转
    - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
    - **具体改法**：L310-323「等价性前哨」：L322 改断言**零** `flightsTray` 容器（`cmds.some(...)).toBe(false)`），标题与 L321 注释改「珠全落座 ⇒ 本路零活跃 ⇒ 零容器对（WXG-T-1182）」；L320 成对计数断言保留。⛔ 其余用例不动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts`
  - [ ] SubTask 2.2: S7 新增回归例（M1 的牙）
    - **目标文件**：`games/beads/tests/flow-audit-regressions.test.ts`
    - **具体改法**：S7 describe 内新增 1 例「flightCount>0 但本路零活跃 ⇒ 零 flightsTray 命令」：`new FeedbackFx({playing:true})` + `fx.pushTrayToBoard(0,0,0,1,0,1)` + `stepFx(fx,0.05)` ⇒ `writeSnapshot` ⇒ `render` 断言 `flightCount===1` 且零 `flightsTray` container/containerEnd（矢量臂 `setBeadTintRuntime(undefined)`，同 S7 既有例口径）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts`
  - [ ] SubTask 2.3: 变异自证 M1/M2（跑完还原，`restored: identical`）
    - **目标文件**：临时变异 `play-page.ts`（脚本或手工，还原后 `git diff` 核对）
    - **具体改法**：M1 还原无条件开容器 ⇒ 记录红例数与报错原文（期望 ≥2 红：新回归 + ux03 前哨）；M2 预扫去掉 `progress<1` ⇒ ux03 前哨必红。结果记入 checklist §3。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts`

- [ ] Task 3: P2-B framediff 重定 + 差分义务回写
  - [ ] SubTask 3.1: ARMS 真源派生 + 同构护栏
    - **目标文件**：`games/beads/tests/bead-style-framediff.ts`
    - **具体改法**：按 spec §3.2：`ARMS = registeredStyleIds()`、`BASELINE = ARMS[0]`；L149-153 护栏改「frame78 total 全等 ∧ sha 全等」（frame0 护栏保留）；头注 L55-60「存量失效」段替换为池收敛新口径登记（含「异构入池 ⇒ 全等护栏红 = 强制重评」句）；`driveStyleTo` / 闭合机制 / perBeadSmall / 输出路径不动。
    - **验证命令**：`node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/bead-style-framediff.ts`（四臂全等 + 闭合 holds + 逐臂 beadStyle 断言过）
  - [ ] SubTask 3.2: 变异自证 M3
    - **目标文件**：临时变异 `bead-style-framediff.ts`（跑完还原）
    - **具体改法**：护栏改回「臂间必互异」⇒ 工具跑必红，记录报错原文；还原后复跑绿。
    - **验证命令**：同 3.1
  - [ ] SubTask 3.3: spec §11.2-e 追加 + C7 指针
    - **目标文件**：`games/beads/design/proposals/bead-visual-style-spec.md`
    - **具体改法**：§11.2-d 后追加 §11.2-e「池收敛后重取（2026-12-06 · WXG-T-1182）」：四臂同构 Δ=0 实测读数（取 3.1 实跑输出，⛔ 纸面值 K-051）、护栏语义翻转裁定（用户拍板 A）、证据路径、绝对量引用纪律同 -d；§12.2 C7 义务行加一句「池收敛后差分记录形态见 §11.2-e」。⛔ -a/-b/-c/-d 历史节一字不动。
    - **验证命令**：`pnpm run check:links`

- [ ] Task 4: 第二十九次复评 + P3 flow 刷新（依赖 T1–T3 已提交）
  - [ ] SubTask 4.0: flow 自一致守卫（红基线先行）
    - **目标文件**：`games/beads/tests/seal-fixture-consistency.test.ts`（新增）
    - **具体改法**：1 例：读夹具 JSON，断言 `sha256(s3.frame78.flow.join('\n')) === s3.frame78.sha` 且 `flow.length === s3.frame78.total`。**先跑 = 红**（实证 P3，记录报错原文），T4.2 刷新后转绿。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/seal-fixture-consistency.test.ts`
  - [ ] SubTask 4.1: 干净锚复取两遍
    - **目标文件**：无（取证；临时 worktree 用后清理）
    - **具体改法**：T1–T3 提交后 `git worktree add --detach <tmp> <该提交>`；在锚内跑官方复取器两遍 `WXG211_CAPTURE=s3 WXG211_DUMP_FLOW=1 node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/bead-style-seal-recapture.ts`；核对 spec §3.3 期望读数逐字不变、两遍 sha 相同（K-167 单变量：若漂移 ⇒ 停下归因，⛔ 改夹具迁就）。
    - **验证命令**：同上（两遍）；`pnpm --filter @wxgame/beads exec vitest run tests/bead-style-seal.test.ts tests/ui-golden.test.ts`（12/12 + 13/13 零重抓）
  - [ ] SubTask 4.2: 夹具 flow 整段替换 + provenance 登记
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`
    - **具体改法**：用 4.1 dump 的 frame78 flow **整段替换** `s3.frame78.flow`（脚本搬运，⛔ 手改单行）；新增 `provenance.s3_frame_recheck_t1182`（要素见 spec §3.3）；⛔ 其余节点 / `recheckLedger.entries` 零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/seal-fixture-consistency.test.ts tests/bead-style-seal.test.ts`（守卫转绿 + 12/12）；变异 M4：手改 flow 任一行 ⇒ 守卫必红，还原。
  - [ ] SubTask 4.3: QA 台账 + 交叉引用
    - **目标文件**：`production/qa/beads/test-cases-k-ledger-2.md`、`production/specs/beads-seal-recapture-drain/checklist.md`
    - **具体改法**：追加 §K.5.1-补20（第二十九次复评：命令集合/计数/sha 零改动 + flow 字段刷新 + 后续复评批 flow 同批刷新义务）；1181 checklist §6 三条行末各加 `→ WXG-T-1182`（⛔ 原判词不动）。
    - **验证命令**：`pnpm run check:links && pnpm run check:tasks`

- [ ] Task 5: 收尾闭环
  - [ ] SubTask 5.1: 全量门禁
    - **目标文件**：无
    - **具体改法**：`pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、定向 vitest（ux03 / flow-audit / flight-fx / bead-style-seal / ui-golden / bead-style-pool / bead-size-tier / seal-fixture-consistency）、`pnpm run verify` 全绿；瞬态红先单跑复核归属（1181 判例）。
    - **验证命令**：`pnpm run verify`
  - [ ] SubTask 5.2: 台账回填 + 隔离提交 + 推送取证
    - **目标文件**：`production/TASKS.md`、`production/TASKS-DETAIL.md`、本包 `checklist.md`
    - **具体改法**：头注「已分配至 1182 / 下一可用 1183」+ 主表行回填实测摘要 + DETAIL 成对小节。**并发隔离（K-045）**：提交前 `git status` + `git diff` 逐文件核对 hunk 归属（规划时台账两件仅含本单改动，他方在途 = ctx×3 已暂存 + minigame-bridge SKILL.md，⛔ 不入本单提交）；若施工期台账混入他方未提交 hunk ⇒ 用「HEAD 版本 + 仅本单编辑」构造暂存内容（`git show HEAD:<path>` → 施加本单改动 → `git hash-object -w` → `git update-index --cacheinfo`），工作树保留他方 hunk；其余文件 `git commit -- <白名单路径>`（pathspec 提交不裹挟他方已暂存件）。⛔ 禁 `--no-verify` / 强推。
    - **验证命令**：`pnpm run kb:sync -- --task=WXG-T-1182`（沉淀统计摘入结论）；`git push origin develop` 后 `git ls-remote origin develop` + `git reflog show origin/develop` 取证（K-142）。

## Task Dependencies

- Task 2 depends on Task 1（前哨翻转以预扫修复为前提）
- Task 3 独立于 Task 1/2（可并行施工，同包提交）
- Task 4 depends on Task 1–3 **已提交**（复评锚 = 干净 worktree）
- Task 5 depends on Task 1–4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`