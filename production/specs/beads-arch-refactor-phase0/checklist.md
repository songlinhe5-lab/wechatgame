# Checklist: 《千面拼豆》架构重构 Phase 0（WXG-T-1368）

> 关联：[spec.md](./spec.md) ｜ [tasks.md](./tasks.md) ｜ Base Commit：`71aa7f9b94e33ad9fe9e3a12e78addc0e539e220`

## §1 契约与硬白名单

- [x] 全部新增/修改文件 100% 落在 `spec.md §4` 白名单内（4 新增 + 2 状态更新）
- [x] `git diff --name-only -- games/beads/src packages/framework` 严格为空（D1=A）
- [x] 未触碰 `package.json`、`.ignore`、`.cursorignore`、`check-architecture.mjs`、`selftests.mjs`、`beads-ux03-bench.mjs`、`ctx/**`、`AGENTS.md`
- [x] 未触碰/暂存任何并发工作树脏件（K-045 / K-224：`build-cocos.mjs`、真机验收卡等）
- [x] 未落盘 `ctx/code-map.md` 入库（D2=A / K-266）
- [x] 未顺手修复 Phase 0 核验发现的任何业务 bug（均已登记至报告 §8）

## §2 工程红线（L1–L5 与工具链契约）

- [x] L1：零改动 `.scene` / `.prefab` / `.meta`
- [x] L4：`bench-beads-phase0.mjs` 使用 `createRng(seed)`，零 `Math.random()`
- [x] K-181 / K-189：`analyze-beads-arch.mjs` 不暴露 `--selftest` 标志，测试独立走 `analyze-beads-arch.test.mjs`
- [x] K-218：`execFileSync` 显式配置 `maxBuffer`（≥16 MB）
- [x] `production/plans/beads-refactor-baseline.md` 实测 `estimateTokens <= 14500`（严守 `ledger <= 16000`）

## §3 报告完备性与实证核查

- [x] `beads-refactor-baseline.md` 齐备 `§1–§8` 全部 8 节，数字均来自工具实测 stdout（无臆造）
- [x] `§4` 既有线索逐条注明「确认存在 / 已修复 / 另有新位置 / 误判」与最新行号
- [x] `§6` 明确区分 `[N]` Node 端实测与 `[R]` 真机留白，未混同口径
- [x] `§8` 每张建议子单含单一类型、精确白名单、前置依赖、工作集 tok 降幅、验证命令与回滚方案

## §4 实测门禁工具调用报告（执行端回填）

| 检查项 | 命令 | 实测结果 | 备注 |
|---|---|---|---|
| 分析脚本 JSON | `node tools/scripts/analyze-beads-arch.mjs --json` | exit 0；17 个顶层字段齐备；181 文件 / 93,867 行 / 1,211,981 tok；cycles=0、tokenBombs=3、layerViolations=10、siblingSliceEdges=36、generatedPayloadDirectImports=21、tuningBarrelFanIn=105 | |
| 代码地图预览 | `node tools/scripts/analyze-beads-arch.mjs --code-map` | exit 0；2,903 行（meta outputLines=2904）/ 106,636 字符；估算 tok=28,402（meta=28,379） | 仅 stdout，未落盘 |
| 脚本单测 | `node --test tools/scripts/analyze-beads-arch.test.mjs` | tests 4 / pass 4 / fail 0 | 含 `summary.over5000Tokens` 精确断言与 `over500Tokens` 键不存在断言（T-Fix-02） |
| 细分性能采样 | `node --expose-gc --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/bench-beads-phase0.mjs --json` | exit 0；L00016 idle frame p50 0.043ms / ops p95 3.147ms；L00029 idle frame p50 0.075ms / ops p95 1.659ms | `[N]` Node 端，`[R]` 留白 |
| 大盘既有基准 | `pnpm run bench:beads:ux03 -- --json` | exit 0；24 组（L00016/L00029/SYN-32/SYN-48×C0–C4）；真关 C4 view p50 0.211/0.365ms | `[N]` |
| 报告体积门 | `estimateTokens(beads-refactor-baseline.md)` | 8,751 tok <= 14,500（hard cap 16,000） | PASS（T-Fix-01/03/04 返工后实测） |
| 架构守卫 | `pnpm run check:arch` | OK — 0 violations（1 warning：827 个编辑器生成 `.meta/.scene` 只读提示） | exit 0 |
| 链接与台账 | `pnpm run check:links && pnpm run check:tasks` | check:links OK（agents=7 skills=56）；check:tasks OK（主表 589 行 / 详情 615 节配对完整） | exit 0 |
| 全量门禁 | `pnpm run verify` | PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0 | 含 typecheck/test(45.9s)/selftest:fast 19 项等；T-Fix-04 复验通过 |
| 返工源码核验（T-Fix-01） | `rg -n "showLocateHint\|panel\\.hitTest" games/beads/src/game/beads-game/{control-map,hud-router,panel-router}.ts` | 命中 `control-map.ts:136`、`hud-router.ts:43/80`、`panel-router.ts:163` | 确认两处漂移均未修；已更正报告 §4 并新增 B6 `bugfix` 子单与文末 ⑩ 登记 |
| 返工残留检查（T-Fix-02/03/04） | `rg -n "L276/L332\|>500tok\|pnpm -r run test -- \|over500Tokens" production/plans/beads-refactor-baseline.md` | 0 命中（exit 1）；`analyze-beads-arch.mjs --json` 输出 `summary.over5000Tokens=51` 且无 `over500Tokens` 键 | `§8` 已重构为 20 张子单并全部替换为有效定向命令 |

## §5 收尾闭环（盲审 PASS 后执行）

- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1368` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1368` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
