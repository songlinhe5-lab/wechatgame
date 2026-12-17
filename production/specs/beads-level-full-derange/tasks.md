# Tasks: 25 关主色占比 ≤50% 全错豆改造

> 关联 Spec：`production/specs/beads-level-full-derange/spec.md` ｜ Task ID：`WXG-T-1326`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-level-full-derange/`：
1. 完整阅读 `production/specs/beads-level-full-derange/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-012`/`K-051`/`K-053`/`K-222`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、禁止 Math.random()、色值/数值真源不动）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件或某关不可解，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run levels:sync`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 基线侦察与验收脚本（只读 + `/tmp` 临时脚本）
  - [ ] SubTask 1.1: 确认 `Base Commit=34eb756e36a242c318cf8cfb416b09196fe46ae4` 与工作树干净；读取 `spec.md §3.1` 25 关现状，备份 25 关原始 JSON 到 `/tmp`（便于逐关对比）；记录其余 182 关文件哈希基线
    - **目标文件**：`games/beads/design/levels/singles/*.json`（只读）
    - **具体改法**：写 `/tmp` 校验脚本，对单关断言：pattern 可填 N 与 C 不变、`2*max(pattern色计数) <= N`、`misplaced` 与 pattern 每色计数相等且每格不同（M=N/F=0）、错豆盘 8 邻无独豆、正位盘无独豆、`swaps=[]`
    - **验证命令**：`node /tmp/<check-full-derange>.mjs games/beads/design/levels/singles/<uid>.json`

- [ ] Task 2: B1 批（mandala/A02，含 A00 金样联动）— L00001/L00002/L00004/L00022/L00024
  - [ ] SubTask 2.1: 本地重排 5 关目标图颜色（仅既有色字符间改色，保持题材轮廓、N/C/base/palette 不变），使主色占比 ≤50% 且不新增正位独豆；逐关检查 `pattern-legibility` fails 不劣化
    - **目标文件**：`games/beads/design/levels/singles/L00001.json`、`L00002.json`、`L00004.json`、`L00022.json`、`L00024.json`
    - **具体改法**：按语义色块把主导色部分区域并入既有配色（优先保持边界一致、色块连通），pattern 仅改既有字符合法色；可读性失败集合不得大于改前
    - **验证命令**：`/tmp` 校验脚本 + `node --test tools/scripts/level-face-review.test.mjs`
  - [ ] SubTask 2.2: 按新 pattern 重建全错豆 `misplaced`（每色守恒、每格错、错豆面零独豆、`swaps=[]`）；逐关跑 bot 重定价
    - **目标文件**：上述 5 个 singles JSON
    - **具体改法**：用既有 `derangeCell` 甲档或 `/tmp` 搜解脚本生成确定性 misplaced（⛔ `Math.random()`），再执行 `--patch` 写回 time/pricing
    - **验证命令**：`for u in L00001 L00002 L00004 L00022 L00024; do node --experimental-transform-types --import=./games/beads/design/forensics/g3/g3-hooks.mjs tools/scripts/beads-bot.ts games/beads/design/levels/singles/$u.json --patch; done`
  - [ ] SubTask 2.3: A00 三关联动重锚与官采
    - **目标文件**：`games/beads/tests/difficulty.test.ts`、`games/beads/tests/powerups-account.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：按实测重锚 `EXPECT_DI/主序`；运行 `node --experimental-transform-types --import=./games/beads/design/forensics/g3/g3-hooks.mjs tools/scripts/beads-powerup-account.mjs --levels=18 --caps=12,24,48 --trials=2000` 取 `ACCOUNT_JSON` 更新 `DW_12/DW_CAP/DM_12`；官采命令 `WXG298_SOURCE_REV=$(git rev-parse --short HEAD) WXG298_SOURCE_DESC="2026-12-17 全错豆目标图配色重做批" node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts` 重抓并两遍复验；§12 补视觉变更登记（sha/total 来自夹具）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/difficulty.test.ts tests/powerups-account.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 2.4: 更新 ledger 5 关为 refined + 备注；同步产物与门禁
    - **目标文件**：`games/beads/design/levels/review/face-review.json`、levels:sync 产物
    - **具体改法**：note 追加 `【全错豆改造 2026-12-17】主色 a%→b%；M=N/F=0；错豆独豆 0；time A→Bs`；仅改此 5 关 ledger
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`

- [ ] Task 3: B2 批 — L00035/L00042/L00051/L00058/L00064
  - [ ] SubTask 3.1: 重排 5 关目标图配色至主色 ≤50%、不新增正位独豆；重建全错豆且错豆面零独豆；逐关 `beads-bot --patch` 重定价
    - **目标文件**：`games/beads/design/levels/singles/L00035.json`、`L00042.json`、`L00051.json`、`L00058.json`、`L00064.json`
    - **具体改法**：同 Task 2.1/2.2；L00035(C9/N555) 只微调主色占比 50.1%→≤50% 即可，优先最小改动
    - **验证命令**：`/tmp` 校验脚本逐关；每条 bot `--patch` 输出 `cleared:true`
  - [ ] SubTask 3.2: ledger 5 关 refined + 备注；levels:sync + 定向测试
    - **目标文件**：`games/beads/design/levels/review/face-review.json` + levels:sync 产物
    - **具体改法**：仅 5 关 ledger 更新
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`

- [ ] Task 4: B3 批 — L00067/L00069/L00075/L00076/L00094
  - [ ] SubTask 4.1: 重排 5 关目标图配色/重建全错豆零独豆/重定价
    - **目标文件**：`games/beads/design/levels/singles/L00067.json`、`L00069.json`、`L00075.json`、`L00076.json`、`L00094.json`
    - **具体改法**：同 Task 2.1/2.2；L00076(C4/N217) 仅需主色 51.6%→≤50%
    - **验证命令**：`/tmp` 校验脚本逐关 + bot `--patch`
  - [ ] SubTask 4.2: ledger 5 关 refined + 备注；levels:sync + 定向测试
    - **目标文件**：`games/beads/design/levels/review/face-review.json` + levels:sync 产物
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`

- [ ] Task 5: B4 批 — L00096/L00121/L00132/L00134/L00147
  - [ ] SubTask 5.1: 重排 5 关目标图配色/重建全错豆零独豆/重定价
    - **目标文件**：`games/beads/design/levels/singles/L00096.json`、`L00121.json`、`L00132.json`、`L00134.json`、`L00147.json`
    - **具体改法**：同 Task 2.1/2.2；L00096(C4/N219) 仅需主色 50.2%→≤50%
    - **验证命令**：`/tmp` 校验脚本逐关 + bot `--patch`
  - [ ] SubTask 5.2: ledger 5 关 refined + 备注；levels:sync + 定向测试
    - **目标文件**：`games/beads/design/levels/review/face-review.json` + levels:sync 产物
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`

- [ ] Task 6: B5 批 — L00150/L00156/L00166/L00176/L00202
  - [ ] SubTask 6.1: 重排 5 关目标图配色/重建全错豆零独豆/重定价
    - **目标文件**：`games/beads/design/levels/singles/L00150.json`、`L00156.json`、`L00166.json`、`L00176.json`、`L00202.json`
    - **具体改法**：同 Task 2.1/2.2；L00176 为 C6 中等档，保持 C6/N399 不变
    - **验证命令**：`/tmp` 校验脚本逐关 + bot `--patch`
  - [ ] SubTask 6.2: ledger 5 关 refined + 备注；levels:sync + 定向测试
    - **目标文件**：`games/beads/design/levels/review/face-review.json` + levels:sync 产物
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`

- [ ] Task 7: 收尾全量验收与交付
  - [ ] SubTask 7.1: 重生成审阅页并核对 25 关零 F/零独豆、其余 182 关未变
    - **目标文件**：`temp/level-face-review/index.html`（交付物，不入库）
    - **具体改法**：`node tools/scripts/level-face-review.mjs`；核对统计 `notFull=0、lowRatio=0、tierViol=0、heartDev=0、soloPattern=15`，且 25 关 `solo=0`；对其余 182 关做 git diff 确认未改
    - **验证命令**：`node --test tools/scripts/level-face-review.test.mjs`
  - [ ] SubTask 7.2: 全量门禁、镜像、提交与远端取证
    - **目标文件**：按白名单提交
    - **具体改法**：`pnpm run verify` 27/27；`git add` 仅白名单文件后 `commit` + `push origin develop`；`git ls-remote origin refs/heads/develop` 与 `git reflog show origin/develop -n 1` 取证
    - **验证命令**：`pnpm run verify && pnpm run framework:sync:check`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3, 4, 5, 6 依次依赖前一批完成（避免同章邻关同时变动导致门禁⑫交叉干扰；实际按列分批串行施工）
- Task 7 depends on Task 2–6
- 若某关不可解：立即停在对应批次并上报 `spec.md §6` 异常场景，不进入后续任务

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
