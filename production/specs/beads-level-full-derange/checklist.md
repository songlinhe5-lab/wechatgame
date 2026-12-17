# Checklist: 25 关主色占比 ≤50% 全错豆改造

> 关联：`production/specs/beads-level-full-derange/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1326`

## 1. 契约与白名单
- [ ] 仅修改 `spec.md §4` 白名单内 25 关 `singles/*.json`，其余 182 关逐字节未变
- [ ] 每关 `cols/rows/base/N/C/palette/paletteCodes/swaps=[]` 与改前一致
- [ ] 每关 pattern 主色满足 `2 × maxColorCount ≤ N`（≤50%）
- [ ] 每关 pattern 正位独豆 0（未新增），其余 15 关既有正位独豆保留
- [ ] 每关 misplaced 每色守恒（K-222）、`.x` 掩码一致、每可填格均错（M=N/F=0）
- [ ] 每关错豆盘 8 邻零独豆（`marks.solo.length === 0`）
- [ ] 每关 `beads-bot` `cleared=true`、`pricing.source=bot`、档位不变
- [ ] 未触碰 `spec.md §5` Out of Scope（不生图、不改常量/阈值/工具/其他游戏）
- [ ] ledger 仅 25 关置 `refined` 并追加实测备注，其他条目语义不变

## 2. 工程红线（L1–L5 与数据驱动）
- [ ] L1：未编辑 `.scene` / `.prefab` / `.meta`
- [ ] 未使用 `Math.random()`；改色/错豆全为确定性静态数据
- [ ] 未修改 `packages/framework/src/core/**` 或 `games/beads/src/**` 业务代码（仅 levels:sync 生成物）
- [ ] 未调 `pattern-legibility` 门限或任何 `systems-index §3` 冻结常量（K-012）

## 3. 测试覆盖与自动化门禁
- [ ] `pnpm run levels:sync` 通过（硬门禁⑥/⑫等无新增；既有 WARN 不升级硬红）
- [ ] `pnpm run levels:check` 通过
- [ ] 定向测试全绿：`pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts tests/powerups-account.test.ts tests/ui-golden.test.ts`（如涉其他联动测试亦绿）
- [ ] 断言只重锚硬编码数据，未放宽任何既有断言
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `pnpm run verify` 27/27 PASS（无 FAIL/SKIP 未核实）

## 4. 视觉 / 金样本 / 镜像
- [ ] B1 批 A00 改色后已用官方脚本重抓 `wxg-t-298-ui-golden.json`（两遍确定性，禁手改 sha）
- [ ] `docs/architecture/ui-architecture-beads.md §12` 已登记视觉变更（sha/total/判据复核）
- [ ] `powerups-account` 108000 次同口径重跑并回填三数组，注释说明本批变更
- [ ] 若涉 framework 镜像：`pnpm run framework:sync` 且 `framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] 审阅页重生成：`notFull=0、lowRatio=0、tierViol=0、heartDev=0、soloPattern=15`；25 关 `solo=0`
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1326` 状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1326` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify`/强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
