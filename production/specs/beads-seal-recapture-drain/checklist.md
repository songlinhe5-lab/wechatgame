# Checklist: 封箱复取器与判据夹具同源根治（WXG-T-1181）

> 关联：`production/specs/beads-seal-recapture-drain/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1181`
> 施工会话：Qoder · 2026-12-06 ｜ Base `c600bf8c`（规划 base `d8baf462`）

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内
  - 实测 `git status` 改动面 = `games/beads/tests/{seal-fixture.ts(新增),bead-style-seal.test.ts,bead-style-seal-recapture.ts,bead-style-framediff.ts}` + `production/specs/beads-seal-recapture-drain/{spec,tasks,checklist}.md` + 台账/QA/T-1179 checklist 回写；⛔ 无 `src/`、无夹具 JSON、无 framework/镜像
- [x] 导出签名与 `spec.md §3` 一致（`sealHalfBoardHarness` / `sealEmptyHarness` / `serializeFlow` / `renderSealFlow`；`npx tsc --noEmit` exit 0）
- [x] 未触碰 §5 Out of Scope（空容器生产浪费、framediff ARMS、夹具 flow 字段自不一致 = 三条只登记不修）
- [x] ⚠️ **并发会话披露**：施工期间同一工作树有另一会话推进 WXG-T-1180（LV-04），已产生 `f1f5888c` / `c600bf8c` 两提交并暂存 `ctx/*` + 修改 `games/beads/src/{beads-game.ts,beads-game-types.ts,diagnostics/shell-perf-probe.ts}` ⇒ 本单提交必须**只带白名单路径**，⛔ 不得裹挟其改动（K-045 / K-137）

## 2. 工程红线（L1–L5）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（工作树里那个 `idle-hint.ts.meta` 属并发会话，已随 `f1f5888c` 由其提交）
- [x] L2/L3：本单只动 `games/beads/tests/**`，`src/**` 零改动 ⇒ 无新增 `cc` / DOM / `wx`
- [x] L4/L5：无 `Math.random()`；夹具只读 snapshot 出帧，不持游戏状态
- [x] 热路径/数据驱动：夹具参数沿用既有冻结值（13×12 / 78 / `advance(0.3)`），⛔ 无新增魔法数字、无裸 hex；调试用 `console.log` 仅保留复取器原有的单行结果播报

## 3. 测试覆盖与自动化门禁
- [x] 定向单测全绿（无跳过 / 无削弱）：`bead-style-seal` **12/12** · `ui-golden` **13/13** · `bead-size-tier` **25/25** · `bead-style-pool` **22/22**（盲审订正：原登记 34/34 为纸面值，见 §8 P2-1）
- [x] 复取器可再生自证：`frame78 total=1836`（container 1/1）· `frame0=1290` · `cases=96/45`
  - 与 `__fixtures__` 的 `s3` 节点**规范化（键序无关）深比较全等**：`frame0` / `legacyFlow` / `facetNonHoleLayers` / `facetHoleLayer` / `frame78`(excl `flow`) / `fixture` = SAME
  - `sha256(s3.frame78.flow.join('\n')) === s3.frame78.sha` ✓ · 工具内置两遍 `assert.deepEqual` ✓ ⇒ 确定性
- [x] 变异自证（`bash temp/t1181-mutate.sh`，跑完自动还原 = `restored: identical`）
  | 变异 | 结果 | 结论 |
  |---|---|---|
  | M1 去 `advance(0.3)` | **2 failed** · 抛「封箱夹具未回收飞行池（flightCount=32）」 | 静态门生效，丢排空不可能静默漂移 |
  | M2 `rows 12→11` | **3 failed** | 夹具参数被判据守 |
  | M3 摘 `polygonVertices` 解引用 | **2 failed** | 序列化值语义被判据守 |
  | M4 出帧入口退回 `buildBeadsView` | 12 passed | ⚠ 如实登记：playing 无面板帧两入口逐字节等价 ⇒ 判据不守入口选择，靠「同源单入口」结构性消除 |
- [x] `npx tsc --noEmit`（`games/beads`，include = `src/**/*.ts` + `tests/**/*.ts`）exit 0
- [x] `pnpm run verify` 全量门禁 ⇒ **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（本轮跑在含并发会话 `src/` + Cocos 镜像在改的工作树上）
  - ⚠ **归属披露**：首跑 `framework:sync:check` 红一项；单跑立刻绿，且 `git status` 显并发会话刚刚重跑了 `framework:sync`（镜像 5 件 mtime 在 20min 内）⇒ 定性为**并发写入瞬态**，非本单引入（本单零 `src/` / `packages/framework/` 改动）；事后再跑全量 26/26 全绿
  - 复跑取证（verify 全绿后的工作树）：`WXG211_CAPTURE=s3 …bead-style-seal-recapture.ts` 仍读 `frame78 total=1836` / `frame0=1290` / `cases=96/45`；`git status -- games/beads/tests/__fixtures__` 空 ⇒ 夹具零改动
- [x] `pnpm run check:links` / `check:tasks`（含在 verify 项 4/5，均 PASS）· `pnpm run ctx:check` ⇒ OK（结构门 A/B/C/D/D2 + E3 全部通过）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 不适用：未改 `packages/framework/src/**`（免 `framework:sync`）；未改 UI 几何/颜色/渲染流 ⇒ 金样本无需重抓（`ui-golden` 13/13 已实证）
- [x] 封箱夹具 JSON 未改 ⇒ 无需第二十九次复评（`recheckLedger` 保持 28 次）

## 5. 收尾闭环
- [x] `production/TASKS.md` 头注改「已分配至 1181 / 下一可用 1182」+ 主表新增 `WXG-T-1181` 行
- [x] `production/TASKS-DETAIL.md` 新增 `## WXG-T-1181`（根因取证表 + 四副本清单 + 实测摘要）
- [x] `production/qa/beads/test-cases-k-ledger-2.md` §K.5.1-补19 追加同源口径行（只追加，声明「非复评批 · 基线数值零改动」）
- [x] `production/specs/beads-lv03-tier-badge-calm-timer/checklist.md` P2-3 行末加 `→ WXG-T-1181` 交叉引用（原判词逐字未改）
- [x] `pnpm run kb:sync -- --task=WXG-T-1181` ⇒ **沉淀统计：新增 0 / 修改 0 / 激活 0 / 归档 0**（输出「写入：无，工作树与产物一致」；`nextId` = 250）——本单不改 `knowledge/**`（不在 §4 白名单），候选列于 §7 待汇编
- [x] `commit`（仅白名单路径）+ `push` + `git ls-remote` / `git reflog show origin/develop` 取证
  - **已交 `d1f77646`**（父 `c48715f8`，并发会话期间又推了 `b78f91a5` / `c48715f8` 两笔 WXG-T-1180 加线 ⇒ 干净 fast-forward，无冲突）
  - 内容复核：`git show --stat` = 本单 5 件 tests + 3 件交接包 + 4 件台账/QA，**另含 `ctx/{BUDGET.md,hot-files.md,index.json}` 三件** = pre-commit 钩子自动刷新件（仿 WXG-T-1179 盲审口径「ctx×3 钩子自动件」）⇒ 其内容基于混合工作树生成（含他方在途 `src/`），无害且属生成物，他方提交会自行覆盖
  - ⛔ 未裹挟他方实质件：`games/beads/src/**`（5 件）、Cocos 镜像（5 件）、`tests/architecture-features.test.ts`、`tests/timing-sample-probe.test.ts`、`tools/scripts/calibrate-level-timing.mjs` 均留在工作树
  - 推送取证：`git push origin develop` ⇒ `c48715f8..d1f77646`；`git ls-remote origin develop` = `d1f7764693dbbb0e…`；`git reflog show origin/develop` @{0} = `d1f77646 … update by push`；`git rev-parse HEAD origin/develop` 两数相等

## 6. 遗留给规划端的三条（本单只报不修）
1. **P2-A** `play-page.ts:764`：`flightCount > 0` 时 `toTray` 路无条件成对发 `flightsTray` 空容器 ⇒ 生产每帧多 2 条命令；修法需 `src/` 改动 + 封箱第二十九次复评。 → WXG-T-1182
2. **P2-B** `bead-style-framediff.ts::ARMS` 陈旧：池收敛后 `lineart-18` / `dual-tone-13` 不在 `registeredStyleIds()`，现池 matte/jelly/pearl 与 facet-4 同构 ⇒ 脚本既红在「未注册」又红在「臂间必互异」⇒ 差分对象需重定。 → WXG-T-1182
3. **P3** 夹具 `s3.frame78.flow` 与其 `sha` 自不一致（仅 1 行计时器色值旧）⇒ 该字段无判据引用；若要刷新须走「重抓 + 登记」，⛔ 手改。 → WXG-T-1182

## 7. 沉淀候选（本单未写 `knowledge/**`，待主理人汇编入账）

1. 【测试/测试守卫】**同一测试夹具在多份工装里各写一遍，是读数漂移的温床**——正解不是「四处同步改」，而是抽唯一真源 + 入口统一；本例一次排空策略变更（WXG-T-1149）只改了判据腿，复取器 / 差分器两处漏改 ⇒ 基准不可再生。适用边界：任何「工具与判据共用夹具」的场景（封箱 / 金样 / 快照）。
2. 【测试守卫】**前置条件用静态门守，不用期望值守**——夹具排空后 `if (flightCount !== 0) throw`：丢了前置当场红，而非静默多 2 条命令再去查「1838 ≠ 1836」。反证（K-060）必备：去掉前置必须看到红例数与报错原文（M1 ⇒ 2 红）。
3. 【流程台账】**并发会话共用一个工作树时，领号与提交都要重读台账**——规划期读到的「下一可用号」在施工期可能已被占（本例 1180 被占 ⇒ 整体改号 1181）；领号动作应在施工起点而非规划终点；提交一律 `git commit -- <白名单路径>`（--only 语义）以免裹挟他方 staged 内容；全量门禁瞬态红（如 `framework:sync:check`）先用 `mtime` + 单跑复核归属再定性。

## 8. 盲审记录（2026-12-06 · Qoder · wxgame-handoff-review）

- **范围**：`c48715f8..10dc491d`（`d1f77646` 施工 + `10dc491d` 取证回填）；Review Fix Queue 空 ⇒ 首轮盲审。
- **结论**：**CONCERNS ⇒ 收口 PASS**（仅 P2-1 文档数值虚报，盲审端小批订正，仿 T-1179 P2-1 判例；代码与门禁零缺陷）。
- **独立复核实测**（不信任执行端勾选，全部亲跑）：
  - 定向 vitest = **72 passed**（12+13+25+22），0 skip；`typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` 全 OK；`pnpm run verify` = **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（含 check:links / check:tasks）。
  - 复取器重跑 = `frame78 total=1836`（container 1/1）/ `frame0=1290` / `cases=96/45`；盲审端自写规范化深比较脚本：`frame0` / `legacyFlow`96 / `facetNonHoleLayers`45 / `facetHoleLayer`45 / `frame78`(excl flow) / `fixture` 全 SAME，`sha256(flow) === s3.frame78.sha`（febe50e7…）。
  - 变异自证亲跑 `bash temp/t1181-mutate.sh`：M1 **2 红** / M2 **3 红** / M3 **2 红** / M4 绿，`restored: identical`；M1 另单独补验抛错原文「封箱夹具未回收飞行池（flightCount=32）…」✓。
  - 白名单：范围内 15 件全在 §4；`ctx×3` = pre-commit 钩子强制暂存生成物（`.githooks/pre-commit` L15–16 实证）；夹具 JSON / `src/` / framework diff = 0 行；无断言削弱（`assert.equal(filled, FILLED_EXPECT)` 仅搬入 `frame78()`）、无 `it/test` 删除、无 `Math.random` / 裸 hex / 新增 console。
  - `kb:sync --task=WXG-T-1181` 复核 = 写入：无（新增 0 / 修改 0 / 激活 0 / 归档 0）。
- **P2-1（已订正）**：本件 §3、`tasks.md` SubTask 3.1、`TASKS-DETAIL.md` 原登记 `bead-style-pool` **34/34** 为纸面值——实测 **22/22**（该文件自 `cbcdb5d9` 起即 22 例，无动态生成 / 无 skip；疑误抄 `bead-render` 34/34）。三处已改 22 并留订正注。
- **并发隔离（K-045）**：审阅期间 T-1180 又推 `3c8be4fc` / `5b47042b`；复核范围内 4 件 tests 在 `10dc491d` 后零改动，结论不受污染。盲审收尾提交只带白名单路径。
- **推送取证**：`git reflog show origin/develop` @{2} = `10dc491d update by push`；`git ls-remote` 现值包含审阅范围。
