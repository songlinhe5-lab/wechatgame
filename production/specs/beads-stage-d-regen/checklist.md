# Stage D 25 关重绘生珠面 · Checklist

> 执行端逐项勾选并回报；盲审端按本清单零信任核验。拍板门（T6）与写盘门（T7）必须有用户确认记录。

## 1. 契约与红线

- [ ] Base Commit `2cc324bcf` 已记录；`git diff 2cc324bcf..HEAD` 范围 = 白名单
- [ ] 仅触碰 spec §4 白名单；⛔ `.scene/.prefab/.meta` 零伪造（L1）；⛔ framework/core 零改动（L2/L3）；无 `Math.random`（L4，生图/换色全确定性种子）；UI 无状态（L5 不适用则注明）
- [ ] `systems-index.md §3` 冻结常量、`prompt-tier-spec.md`、色板 JSON、`figma-to-bead.py` 等工具正本零改动
- [ ] 除 §3.1 的 25 关外，其余 182 关 singles 零改动（`git diff --name-only` 核对）

## 2. 生图与断言（逐批）

- [ ] T0 自检：FIGMA_API_KEY 可用、技能与 lesson（K-227/229/232–236/238/239）已读
- [ ] T1 D1 批 5 关：Prompt 含主色 ≤45% + 零孤珠 + 既有自检；A1–A4 全过或 `blocked` 申报
- [ ] T2 D2 批 5 关：同上；`L00035` 甲片分区、`L00042` 尾屏多色实测 `m ≤ floor(N/2)`
- [ ] T3 D3 批 5 关：同上；旧独豆坐标位（24 颗清单见 spec §3.1）新盘零复现
- [ ] T4 D4 批 5 关：同上；`L00044/L00168` 贴线关 share ≤0.45
- [ ] T5 D5 批 5 关：同上；demo 色板三关（L00133/135/144）不写 `palette` 字段、字符集映射核对
- [ ] 每候选归档：PNG + `candidates/<uid>.stats.json` + 断言 JSON + Figma 画板节点链接

## 3. 拍板与写盘

- [ ] T6 contact-sheet 离线可开、可筛选、含 blocked 单列；用户拍板记录（导出 JSON 或对话确认）已存
- [ ] T7 写盘关全部：`derangeCell full` ⇒ `M=N/F=0`、K-222 守恒、misplaced 独豆=0
- [ ] `beads-bot --patch` 逐关 `cleared=true/blockers=[]`；日志归档
- [ ] 门禁⑥ DI 全池唯一；门禁⑫ 章内跃迁 ≤2.0×（贴边候选有读数佐证）；门禁⑧/⑪ 无新增硬红
- [ ] `pnpm run levels:sync` + `framework:sync` 已跑，两镜像一致
- [ ] `difficulty`/`powerups-account` 夹具按新真源重录（非放宽断言，注释注明 Stage D 重录）
- [x] **（T-Fix-01 补记）金样重抓两遍确定性自证读数**（2026-12-18 · HEAD `59b9d9833`，`ui-golden-capture.ts --dump` 实跑）：脚本内置两遍 `runAllUiGoldenStates()` 逐态 sha 全等断言 = PASS；十一态 total/sha 与在库夹具（capturedFrom `01aedebd5`）逐条全等，仅 capturedFrom 行漂移 ⇒ 已 `git checkout` 还原，夹具本体零改动。读数：main-menu 2701 / level-select 11245 / level-select-mid 11245 / settings 2755 / signin 2762 / play 708 / pause 775 / clear 502 / fail 763 / sprint-settle 1940 / finish 771。K-051 视觉变更登记见 `docs/architecture/ui-architecture-beads.md` §12（随 25 关数据漂移，非 UI 代码变更）。
- [x] **（T-Fix-01 补记）`menu-thumb-primitives.test.ts` 参照流改动归因**：改动仅测试参照流复算（`fullGeo` 由名义盘幅改为按有墨包围盒 contain-fit），判据源 `levelThumbInkBounds` 为 **Base `2cc324bcf` 已有导出**（`menu-signage.ts` L458，`git show` 核对），本阶段 `menu-signage.ts` 零改动（`git diff 2cc324bcf..HEAD --stat` 仅测试文件 +14/−8）⇒ 非新增 src API，属随 25 关数据漂移的最小联动。验证：`vitest run tests/ui-golden.test.ts tests/menu-thumb-primitives.test.ts tests/level-flow-quality.test.ts` = 3 files / 50 tests PASS（2026-12-18）。

## 4. 自动化门禁与收尾

- [ ] `pnpm --filter @wxgame/beads exec vitest run tests/misplaced-assembler.test.ts tests/difficulty.test.ts tests/powerups-account.test.ts` PASS
- [ ] `pnpm run levels:check` OK（WARN 存量不新增硬违规）
- [ ] `pnpm run verify` **27/27 PASS**
- [ ] `pnpm run check:tasks` / `check:links` PASS
- [ ] 全库终扫：①正位独豆=0、①错豆独豆=0、③非全错豆=0（脚本计数留档）
- [ ] `face-review.json` 25 关置 `refined` + `【重绘生珠面 WXG-T-1327 Stage D …】` 备注；`updatedAt` 刷新
- [ ] `production/TASKS.md` 主表行 + `TASKS-DETAIL.md` 详情节回填（完成态 + 取证）
- [ ] commit + push；`git ls-remote` + `git reflog show origin/develop` 取证回传
- [ ] 工具调用清单随会话回传（wxgame-handoff-exec 纪律）
