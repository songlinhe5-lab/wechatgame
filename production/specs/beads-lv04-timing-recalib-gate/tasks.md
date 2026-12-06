# Tasks · beads-lv04-timing-recalib-gate（WXG-T-1180）

## 执行端启动指令（一键复制给 Trae / Qoder / Cursor / CodeBuddy）

```
触发 wxgame-handoff-exec，承接 production/specs/beads-lv04-timing-recalib-gate/ 交接包（WXG-T-1180，Base Commit 74e273fd）。
先读 spec.md §3 契约与 §4 硬白名单、§5 Out of Scope；按 tasks.md T1→T5 拓扑施工。
红线：L1–L5（AGENTS.md §3）；⛔ 改 §3/tuning 冻结值/207 关 time·starTierK·pricing；⛔ 跑 --apply；⛔ 实测前预填数字（K-036/K-051）；
⛔ 触碰白名单外文件与工作树外部在途改动（spec 头部披露）；commit 一律 git commit -- <白名单路径>。
每 SubTask 完成跑其验证命令；收尾跑 pnpm run verify + check:links + check:tasks + check:frozen-values + framework:sync:check + cocos:check，
回填 checklist.md 与 production/TASKS.md / TASKS-DETAIL.md，commit + push 并回传工具调用清单（命令 + 退出码 + 关键读数）。
```

---

## T1 · t_act 样本采集通道（beads 侧，零框架改动）

- **目标文件**：`games/beads/src/game/beads-game-types.ts`、`beads-game.ts`、`features/analytics-feature.ts`、`diagnostics/shell-perf-probe.ts`、`game/beads-shell.ts`
- **改法**：
  1. 类型：`level:cleared` 增 `elapsedMs/taps/actions/timeTotal/firstClear`；`level:failed` 增前四（spec §3.1）。
  2. 两 `_emit`（:2732 / :2753）取 `game.elapsedPlayingMs / tapsThisLevel / actionsThisLevel`、`level.time`；cleared 处 `firstClear = prevStars === 0`。⛔ 不加 filledRatio。
  3. `shell-perf-probe.ts` 新增 `TimingSampleRing`（`TIMING_SAMPLE_RING_MAX=64` 预分配、push 仅事件驱动、满覆盖最旧、`rows()` JSONL、`count()/clear()`；诊断常量 ⛔ 不进 §3）。
  4. `beads-shell.ts` 订阅两事件入环；`debugAllowed` 挂 `globalThis.__lv04 = { rows(), count(), clear() }`（仿 `__ux04` :690-707）；dispose 对称 delete（仿 :821）。
  5. `analytics-feature.ts` 透传新字段（`?? 0` / `?? false` 兜底）。
- **测试**：新增 `games/beads/tests/timing-sample-probe.test.ts`（环容量/覆盖序、首通判定复刷 false、失败截尾样本、payload 与 getter 逐值一致、debugAllowed=false 零柄、dispose 删柄）；更新 `architecture-features.test.ts:135-136` track 精确断言（其余 cleared 测试为 emit 侧旧形状，映射兜底 ⇒ 不受影响，核对结论登记 checklist）。
- **镜像**：`pnpm run framework:sync`（仅既有文件改写，零新 `.meta`）。
- **验证**：`pnpm run typecheck` + `pnpm --filter @wxgame/beads exec vitest run tests/timing-sample-probe.test.ts tests/architecture-features.test.ts` + `pnpm run framework:sync:check` + `pnpm run cocos:check`

## T2 · 样本台账 + 真机采集规程

- **目标文件**：`production/qa/beads/timing-samples.jsonl`（新增）、`production/qa/beads/lv04-timing-sample-protocol.md`（新增）
- **改法**：
  1. jsonl 迁入既有内部样本：A01 九关（`source:'internal'`，真源注记 `config/tuning/gameplay.ts §SEC_PER_TAP_BY_TIER 注`）+ 2026-12-02 四档 36 条读数（levels-spec §5.0.1:452-464，含 trayCap/run）；字段按 spec §3.3；⛔ 不新造数据。
  2. 规程仿 `ux04-device-stress-protocol.md`：§0 BLOCKED 表（AppID + 开发成员权限 + iOS/Android 各 ≥1 台）与解除条件；采集脚本（逐关首通 → `__lv04.rows()` 单行抄录回 jsonl）；空白回填表（⛔ 预填）；样本充分性判据（spec §3.5 n 规则）；上线后被动通道说明（wx.reportEvent 后台注册 = 解除项，本批不建后端）。
- **验证**：`node -e "逐行 JSON.parse"` + `git check-ignore production/qa/beads/timing-samples.jsonl`（exit 1 = 可入库）

## T3 · 校准分析器升级（`tools/scripts/calibrate-level-timing.mjs`）

- **目标文件**：`tools/scripts/calibrate-level-timing.mjs`、`tools/scripts/calibrate-level-timing.test.mjs`（新增）、根 `package.json`（仅 test 脚本）、`production/qa/beads/level-timing-recalib-baseline-20261206.md`（报告产物）
- **改法**（spec §3.4）：
  1. 样本装载：默认读 T2 jsonl（`--samples` 覆写）；缺失回落内嵌 `A01_PLAYTEST_TACT`（保留，K-053）；外部样本按 uid 首通中位数覆盖。
  2. 导出纯函数 `aggregateSamples / thresholdVerdict / tierRateProposal / capFeasibility`；`main()` 加 ESM 入口守卫（`import.meta.url` 对比 `process.argv[1]`）。
  3. `--apply` 无 `--samples-confirmed` ⇒ exit 1（防误写全库；本批 ⛔ 跑 `--apply`）。
  4. `--write-report production/qa/beads/level-timing-recalib-baseline-20261206.md` 首版基线（显式标「不定案·样本不足」）；既有 §1–§3 输出与门禁体检零回归。
  5. selftest（node --test）：中位数聚合、25%/15% 触发边界、n 规则三档、cap 越界计数、`--apply` 闸；追加进根 `package.json` test 脚本。
- **验证**：`node --test tools/scripts/calibrate-level-timing.test.mjs` + `node tools/scripts/calibrate-level-timing.mjs --write-report production/qa/beads/level-timing-recalib-baseline-20261206.md` + `git status --short games/beads/design/levels/singles/`（零改动）

## T4 · §3 变更单草案（只提案，不落值）

- **目标文件**：`games/beads/design/proposals/sec3-5-level-time-cap-draft.md`（新增，命名仿 `sec3-5mm32-render-base-change*.md`）
- **改法**（spec §3.5）：候选值 600/1200 + `LEVEL_TIME_MAX` 角色改结构硬顶 + `isBossLevelId` 谓词；推导证据（569/864、零越界、480s 门禁⑦、最紧 BOSS 12 槽 583s）；样本门槛 n 规则三档 + capFeasibility=0 定案前置；下游影响清单（定案批施工面）；存档兼容 K-151 登记。
- **验证**：`pnpm run check:links` + `pnpm run check:frozen-values`（§3 未动）

## T5 · 文档同步、台账与收尾

- **目标文件**：`games/beads/design/levels/levels-spec.md`（§5.0.1 新小节）、`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（LV-04 行进度注，不勾框）、`production/TASKS.md`、`production/TASKS-DETAIL.md`、本包 `checklist.md`
- **改法**：levels-spec 追加「样本通道与门槛」小节（历史读数表零改动）；计划文件补「开闸批已落 / 定案待样本」注；台账领号 1180 回填；`pnpm run kb:sync -- --task=WXG-T-1180` 沉淀统计摘入结论；每任务完成即 `git commit -- <白名单路径>` + push，`git ls-remote` + `git reflog show origin/develop` 双取证（K-142）。
- **验证**：`pnpm run verify`（⛔ SKIP 当 PASS）+ `check:links` + `check:tasks` + `check:frozen-values` + `levels:check` 退出码全 0。

---

## Dependencies

T1 → T2（规程引用 `__lv04` 柄）→ T3（分析器吃 T2 jsonl）→ T4（草案引 T3 capFeasibility 读数）→ T5。T1 内五文件同批提交（类型/发射/透传/环/柄互为依赖）。

## Review Fix Queue

（盲审端追加 T-Fix-01..N 占位；执行端 ⛔ 自填自勾）