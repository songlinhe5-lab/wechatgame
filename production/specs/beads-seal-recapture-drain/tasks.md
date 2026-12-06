# Tasks: 封箱复取器与判据夹具同源根治（WXG-T-1181）

> 关联 Spec：`production/specs/beads-seal-recapture-drain/spec.md` ｜ Task ID：`WXG-T-1181`
> 施工状态：**已在本会话（Qoder）全部完成并取证** ⇒ 本文既是执行清单，也是复跑脚本。

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 核验任务 `production/specs/beads-seal-recapture-drain/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 K-042 / K-051 / K-060 / K-243 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再复跑其余验证。
3. 严守 `spec.md §4` 白名单与 `AGENTS.md §3`（L1–L5）；⛔ 不得改 `games/beads/src/**`、⛔ 不得改封箱夹具 JSON、⛔ 不得削弱 `bead-style-seal.test.ts` 任何既有断言。
4. 复跑：`pnpm --filter @wxgame/beads exec vitest run tests/bead-style-seal.test.ts`、
   `WXG211_CAPTURE=s3 …node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/bead-style-seal-recapture.ts`、
   `pnpm run typecheck`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run verify`；更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 新建同源夹具唯一真源 `games/beads/tests/seal-fixture.ts`
  - [x] SubTask 1.1: 落 `sealLevel` / `sealHalfBoardHarness` / `sealEmptyHarness` / `serializeFlow` / `renderSealFlow`
    - **目标文件**：`games/beads/tests/seal-fixture.ts`（新增 77 行；文件名不带 `.test.ts` ⇒ 不进 vitest 采集）
    - **具体改法**：夹具参数照 §11.2 冻结值；`advance(0.3)` 随夹具一起搬；排空后 `if (snapshot.flightCount !== 0) throw` 作静态门；出帧一律 `buildBeadsFrame(builder, snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS)`；polygon 经 `polygonVertices` 解引用
    - **验证命令**：`cd games/beads && npx tsc --noEmit`
    - ⛔ 不复用 `tests/helpers.ts`：那会把渲染链拉进 150+ 测试的 import 图（先例 = `tests/ui-golden-scenes.ts` 独立件）

- [x] Task 2: 三个消费方删私有副本改 import
  - [x] SubTask 2.1: `bead-style-seal.test.ts` 走共享件
    - **目标文件**：`games/beads/tests/bead-style-seal.test.ts`
    - **具体改法**：删私有 `halfBoardHarness` / `renderModel` / `serialize`，`frameFixture()` 改调 `sealHalfBoardHarness` + `renderSealFlow`；判据、期望值、`SEAL.*` 引用一字未改
    - **验证命令**：`npx vitest run tests/bead-style-seal.test.ts` ⇒ **12 passed**
  - [x] SubTask 2.2: `bead-style-seal-recapture.ts` 走共享件 + 入口统一
    - **目标文件**：`games/beads/tests/bead-style-seal-recapture.ts`
    - **具体改法**：删私有夹具与 `renderModel` / `serialize`；`frameSeal()` 改 `sealHalfBoardHarness` + `renderSealFlow`；空盘腿改 `sealEmptyHarness`；单珠矩阵改调 `serializeFlow`（96/45 参数矩阵留本文件私有，K-051）；头注补 WXG-T-1181 同源说明
    - **验证命令**：见 Task 3 SubTask 3.2
  - [x] SubTask 2.3: `bead-style-framediff.ts` 走共享件
    - **目标文件**：`games/beads/tests/bead-style-framediff.ts`
    - **具体改法**：删私有 `halfBoardHarness` / `frameFlow` / `serialize`；两条整帧腿改 `sealHalfBoardHarness` / `sealEmptyHarness` + `renderSealFlow`；`perBead*` 改 `serializeFlow`；删 `buildBeadsView` / `DEFAULT_PALETTE` / `polygonVertices` 等已不需要 import；头注登记 ARMS 存量失效（⛔ 本单不修）
    - **验证命令**：`npx tsc --noEmit` + 临时把 `ARMS` 换成 `registeredStyleIds()` 跑通四臂（均 1836）后还原

- [x] Task 3: 双证与反证
  - [x] SubTask 3.1: 定向单测全绿（未跳过、未削弱）
    - **验证命令**：`npx vitest run tests/bead-style-seal.test.ts tests/ui-golden.test.ts tests/bead-size-tier.test.ts tests/bead-style-pool.test.ts` ⇒ 12 + 13 + 25 + 22 全绿（盲审订正：原写 34 为纸面值，pool 实为 22 例，见 checklist §8 P2-1）
  - [x] SubTask 3.2: 复取器可再生自证
    - **命令**：`WXG211_CAPTURE=s3 WXG211_SOURCE_REV=$(git rev-parse HEAD) WXG211_SOURCE_DESC='T-1181 同源工作树' node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/bead-style-seal-recapture.ts`
    - **实测**：`frame78 total=1836 kinds={"polygon":376,"rect":936,"line":353,"circle":159,"container":1,"containerEnd":1,"text":10} frame0=1290 cases=96/45`；与 `s3` 节点规范化深比较 = `frame0` / `legacyFlow` / `facetNonHoleLayers` / `facetHoleLayer` / `frame78`(excl flow) / `fixture` **全 SAME**；`sha256(flow) === s3.frame78.sha`；脚本内置两遍 `assert.deepEqual` 通过 ⇒ 确定性
  - [x] SubTask 3.3: 变异自证（K-060 反证腿）
    - **命令**：`bash temp/t1181-mutate.sh`（temp/ 属 gitignore；逐案改后自动还原，末行 `restored: identical`）
    - **实测**：M1 去 `advance(0.3)` → 2 红（抛「封箱夹具未回收飞行池（flightCount=32）」）；M2 `rows 12→11` → 3 红；M3 摘 `polygonVertices` 解引用 → 2 红；M4 入口退回 `buildBeadsView` → 绿（见 spec §6 如实登记）

- [x] Task 4: 登记与回写
  - [x] SubTask 4.1: `production/TASKS.md` 头注号段 + 主表新增 `WXG-T-1181` 行
  - [x] SubTask 4.2: `production/TASKS-DETAIL.md` 新增 `## WXG-T-1181` 小节（根因取证表 + 四副本清单 + 实测摘要）
  - [x] SubTask 4.3: `production/qa/beads/test-cases-k-ledger-2.md` §K.5.1 追加同源口径行（只追加）
  - [x] SubTask 4.4: `production/specs/beads-lv03-tier-badge-calm-timer/checklist.md` P2-3 行加 `→ WXG-T-1181` 交叉引用（不改判词）

## Task Dependencies

- Task 2 depends on Task 1（同源件先存在，消费方才可 import）
- Task 3 depends on Task 2
- Task 4 depends on Task 3（先有实测再登记）

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 追加。当前：**空**（首轮盲审 2026-12-06 CONCERNS ⇒ 收口 PASS：仅 P2-1 文档数值虚报已由盲审端小批订正，无返工项；见 checklist §8）。
