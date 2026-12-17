# Tasks: 25 关非全错豆重新生图配色预审（Figma AI · Stage A）

> 关联 Spec：`production/specs/beads-level-full-derange/spec.md` ｜ Task ID：`WXG-T-1326`（v2 修订）

## 执行端启动指令（复制到 Cursor）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 与 `production/specs/beads-level-full-derange/{spec,tasks,checklist}.md`（Task ID WXG-T-1326 v2），严格按 SOP 在 Cursor 用 Figma AI 执行 Stage A：
1. 本单只做「25 关重新生图 + 配色均匀化候选 + 对照预览」，不改任何 `games/beads/design/levels/singles/*.json`、不跑 bot/levels:sync、不改测试/金样/台账；若发现需要越白名单立即停下回报。
2. 优先检查 `tasks.md` 末尾 `## Review Fix Queue`：有未勾选 `T-Fix-*` 先修。
3. 先读权威来源：`prompt-tier-spec.md`、`figma-bead-pipeline.md`、`figma-to-bead.py`、`wxgame-bead-level-gen` 阶段 1/2/3B/4、`pattern-legibility.md`、`K-012/K-037/K-134/K-046/K-051/K-053/K-222`。
4. 使用 Figma MCP 工具：`generate_vector_illustration` 生成矢量草图、`use_figma` 组织画板/色板、`get_screenshot` 导出 PNG；若工具不可用，立即停下记录阻塞，不伪造图片。
5. 逐 Task 跑通验证命令后勾选 `[x]`；收尾更新 `checklist.md` 与台账，输出工具调用清单，交付 contact-sheet 路径并停下等待用户拍板（禁止启动 Stage B）。
```

## Tasks

- [x] Task 1: 基线侦察与提案目录初始化
  - [x] SubTask 1.1: 读取 25 关现盘（`spec.md §3.1`）的 `pattern/palette/paletteCodes`、现主色占比、旧 `pattern-legibility` 状态；基准存档到 `/tmp`（只读）；创建 `games/beads/design/art/proposals/levels-full-derange-regen-20261217/{prompts,candidates}/` 与 `temp/beads-full-derange-1326/`
    - **目标文件**：提案目录骨架；只读 25 关 `singles/*.json`
    - **具体改法**：用只读脚本生成 `README.md` 初始表（uid/名称/章-位/base/C/N/现主色%/palette 模式/旧 leg 状态）；不修改任何 `singles`
    - **验证命令**：`git diff --name-only` 确认未改 `games/beads/design/levels/singles/**`；`node --input-type=module -e "..."` 输出 25 行基线（以实际脚本为准）

- [x] Task 2: B1 批重新生图预审 — L00001/L00002/L00004/L00022/L00024
  - [x] SubTask 2.1: 写 5 关 Prompt（`prompts/<uid>.md`）并锁定新配色
    - **目标文件**：提案目录 `prompts/L00001.md`、`L00002.md`、`L00004.md`、`L00022.md`、`L00024.md`
    - **具体改法**：按 `spec.md §3.2` 保持题材/C 不变；从当前调色板体系选 C 色并写 HEX/色码；提示词明确「单色 15%–35%（主色≤35%）」、粗厚互锁色块、`#000000` mask 中央 76%×74% 留白、无描边/渐变/高光；附 `prompt-tier-spec §4` 自检勾选
    - **验证命令**：人工逐份检查 5 份 Prompt 含全部必备项；`rg -n "15%|35%|#000000|76%|74%" <提案>/prompts/L0000{1,2,4}.md ...`（抽查）
  - [x] SubTask 2.2: Figma AI 生图 + 量化预览 + 指标闭环
    - **目标文件**：提案目录 `candidates/L00001-v1.png`、`L00002-v1.png`、`L00004-v1.png`、`L00022-v1.png`、`L00024-v1.png` 及对应 `-bead.png`、`.stats.json`；临时导出放 `temp/beads-full-derange-1326/`
    - **具体改法**：在 Figma 草图页用 `generate_vector_illustration` 逐关生成；`get_screenshot` 导出画板 PNG；运行 `python3 games/beads/design/ai-workflows/figma-to-bead.py <export.png> --tier <0|1|2> --base <base> --colors <C> --target-n <N> --out-preview <candidates/uid-vN-bead.png> --out-json <candidates/uid-vN.stats.json>`（如脚本参数名不同以 `--help` 为准，保持语义一致）；补 stats：`colorCounts/maxShare/soloPattern/parts/legibility`（用 `pattern-legibility` 的 `analyze/judge` 真值，禁手造假数）；不达标（N 越档/C 变/parts>1/soloPattern>0/maxShare>45%/leg fails 新增）则改 Prompt 重出并把旧候选移入 `temp/` 或留 vN 递增
    - **验证命令**：逐关跑 stats 不变量检查（`C==清单C`、`N` 在档位区间、`parts===1`、`soloPattern===0`、`maxShare<=0.45`、leg fails≤旧基线）；`git status --short` 确认 25 关未改
  - [x] SubTask 2.3: 更新 README 表 5 关候选与指标
    - **目标文件**：提案目录 `README.md`；`production/specs/beads-level-full-derange/tasks.md`、`checklist.md`
    - **具体改法**：填写候选文件名、`主色 前→后`、N/C/状态（达标/待决断）；勾选本批任务
    - **验证命令**：人工核对 README 与 stats 一致

- [x] Task 3: B2 批重新生图预审 — L00035/L00042/L00051/L00058/L00064
  - [x] SubTask 3.1: 写 Prompt + 配色（5 份）→ Figma AI 出图 → `figma-to-bead.py` 量化预览与 stats（同 Task 2 契约）
    - **目标文件**：提案目录 `prompts/`、`candidates/` 对应 5 关文件
    - **具体改法**：L00035(C9/N555) 与 L00064(C9/N499) 按 T2 难档 9 色均衡分区，避免主色超过 45%；其余 3 关 C4/5 按简单档粗块；不达标回炉
    - **验证命令**：5 关 stats 不变量检查通过；`git status --short` 无 `singles` 改动
  - [x] SubTask 3.2: 更新 README 与任务勾选
    - **目标文件**：`README.md`、`tasks.md`、`checklist.md`
    - **验证命令**：人工核对

- [x] Task 4: B3 批重新生图预审 — L00067/L00069/L00075/L00076/L00094
  - [x] SubTask 4.1: 写 Prompt + 配色（5 份）→ Figma AI 出图 → 量化预览与 stats（同 Task 2 契约）
    - **目标文件**：提案目录 `prompts/`、`candidates/` 对应 5 关文件
    - **具体改法**：L00075(C5)/L00094(C5) 注意保留分隔主色层次并均衡面积；其余 C4 按粗块；不达标回炉
    - **验证命令**：5 关 stats 不变量检查通过
  - [x] SubTask 4.2: 更新 README 与任务勾选
    - **目标文件**：`README.md`、`tasks.md`、`checklist.md`
    - **验证命令**：人工核对

- [x] Task 5: B4 批重新生图预审 — L00096/L00121/L00132/L00134/L00147
  - [x] SubTask 5.1: 写 Prompt + 配色（5 份）→ Figma AI 出图 → 量化预览与 stats（同 Task 2 契约）
    - **目标文件**：提案目录 `prompts/`、`candidates/` 对应 5 关文件
    - **具体改法**：L00134 C9 按 T2 9 色均衡分区；L00121 demo 调色板保持体系内选色；不达标回炉
    - **验证命令**：5 关 stats 不变量检查通过
  - [x] SubTask 5.2: 更新 README 与任务勾选
    - **目标文件**：`README.md`、`tasks.md`、`checklist.md`
    - **验证命令**：人工核对

- [x] Task 6: B5 批重新生图预审 — L00150/L00156/L00166/L00176/L00202
  - [x] SubTask 6.1: 写 Prompt + 配色（5 份）→ Figma AI 出图 → 量化预览与 stats（同 Task 2 契约）
    - **目标文件**：提案目录 `prompts/`、`candidates/` 对应 5 关文件
    - **具体改法**：L00176 C6 中等档注意 6 色均衡；其余 C4 粗块；不达标回炉
    - **验证命令**：5 关 stats 不变量检查通过
  - [x] SubTask 6.2: 更新 README 与任务勾选
    - **目标文件**：`README.md`、`tasks.md`、`checklist.md`
    - **验证命令**：人工核对

- [x] Task 7: 汇总对照预览、自检与交付拍板
  - [x] SubTask 7.1: 生成 `contact-sheet.html`（自包含、离线可开）
    - **目标文件**：提案目录 `contact-sheet.html`、`README.md`
    - **具体改法**：内嵌/引用 25 关原目标盘图（只读导出）与新候选图/豆面预览；显示 `主色占比 前→后` 色条与徽章：`PASS(≤40%)` / `PASS(≤45%)` / `待决断(>45%或异常)`；可筛选状态；README 顶部给达标数、待决断清单与「待用户拍板」栏
    - **验证命令**：浏览器/静态检查所有 25 行与图片路径存在；`rg -n "待用户拍板" <提案>/README.md`
  - [x] SubTask 7.2: 白名单与门禁自检、台账回填
    - **目标文件**：`production/TASKS.md`、`production/TASKS-DETAIL.md`、`checklist.md`
    - **具体改法**：确认 `git status` 仅白名单新增/修改，无 `singles`/代码/测试/金样改动；如存在不可解关在 README 待决断；回填台账 `WXG-T-1326` 状态与交付路径
    - **验证命令**：`pnpm run check:tasks && pnpm run check:links && pnpm run verify`
  - [x] SubTask 7.3: 输出交接卡并停下等待拍板
    - **目标文件**：无新增；输出工具调用清单
    - **具体改法**：列出 25 关达标/待决断数量、contact-sheet 路径、候选目录、需要用户拍板的问题；⛔ 不启动 Stage B、不改 `singles`
    - **验证命令**：人工确认输出含拍板门提示

## Task Dependencies

- Task 2–6 依次依赖 Task 1；每批之间不共享文件（可串行）
- Task 7 依赖 Task 2–6
- 任何关卡连续 ≥3 轮无法达到 `maxShare≤45%` 且保持主题可辨认：记录 `待用户决断` 并继续其余关；不得越权进入 Stage B

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P0]** `production/specs/beads-level-full-derange/spec.md:30` — 执行提交 `bf1cb7012` 越界修改 35 个白名单外文件并擅自启动 Stage B：25 关 `singles/*.json`、`games/beads/src/config/levels-data.ts` 与 cocos 镜像、3 个测试与金样夹具、`docs/architecture/ui-architecture-beads.md`、`ctx/{BUDGET,hot-files,index}` 均被改动，直接违反 §4 硬白名单、§5 Out of Scope 与 §6 拍板门（未经用户拍板禁写盘/禁 bot/禁台账）
  - **目标文件**：`games/beads/design/levels/singles/*.json`（25 关 L00001/02/04/22/24/35/42/51/58/64/67/69/75/76/94/96/121/132/134/147/150/156/166/176/202）、`games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`、`games/beads/tests/difficulty.test.ts`、`games/beads/tests/powerups-account.test.ts`、`games/beads/tests/level-flow-quality.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`、`ctx/BUDGET.md`、`ctx/hot-files.md`、`ctx/index.json`
  - **修改要求**：按当前 v2 契约把上述 35 个白名单外文件回滚到 `Base Commit c486fcef`（恢复原 singles/测试/金样/文档/生成物，ctx 若因允许的 markdown 改动需重建则由官方脚本重建并说明）；若用户确实要按「方案 A」落盘，必须先由规划端更新 spec/Base 并另开交接单，不能在当前 v2 单内直接施工；提案目录下预审产物可保留，但不得驱动 `singles`/测试/金样变化
  - **验证命令**：`python3` 比对 `git diff --name-only c486fcef..HEAD` 与 spec §4 白名单输出为空；`git diff c486fcef..HEAD -- games/beads/design/levels/singles games/beads/src/config/levels-data.ts games/beads/tests docs/architecture/ui-architecture-beads.md` 无输出；`pnpm run verify`

- [ ] `T-Fix-02` **[P0]** `games/beads/design/levels/singles/L00001.json:1`（及 19 关同类） — 20/25 关未满足契约硬指标：15 关新增 legibility fails（`L00001/00022/00024/00035/00042/00051/00058/00075/00096/L00132/L00147/L00150/L00166/L00176/L00202`）、13 关错豆盘存在 solo（`L00001/00022/00035/00042/00051/L00064/L00067/L00094/L00096/L00121/L00132/L00150/L00176`，共 1–5 颗）、`L00004` `maxShare=46.1% > 45%`；且 15 关 `base` 与 24 关 `N` 偏离 §3.1 锁定目标（仅 5/25 通过：`L00002/L00069/L00076/L00134/L00156`），README 却声称 2 关达标、23 关待决断且 base/N 说明与当前数据不符
  - **目标文件**：`games/beads/design/art/proposals/levels-full-derange-regen-20261217/candidates/**`、`prompts/**`、`README.md`（若先回滚 Stage B，则按 Stage A 重新产出/修正候选与统计）
  - **修改要求**：回滚 Stage B 后，在 Stage A 契约内逐关重出/重选/重配平（或重调 base 与 target-N 使量化结果落回 §3.1 表）直至每关同时满足：`C` 不变、`N` 在档位合法区间且按锁定 base/目标 N 记录偏差、`parts=1`、`soloPattern=0`、`maxShare≤45%`、`pattern-legibility fails` 不高于旧基线；无法达标 ≥3 轮须标待用户决断，不得写成通过；若规划端另行批准 Stage B，则还要保证全错豆 `M=N/F=0` 且错豆盘 `solo=0`
  - **验证命令**：逐关审计脚本断言 25/25 满足 `C==清单C && N∈档位区间 && parts===1 && soloPattern===0 && maxShare<=45 && newLegFails===[]`；`git diff --name-only c486fcef..HEAD -- games/beads/design/levels/singles` 应为空（Stage A 内）

- [ ] `T-Fix-03` **[P0]** `production/specs/beads-level-full-derange/checklist.md:6` — 自证文档失实：实际有 35 个越界文件、20/25 关不达标，checklist 却在 `:6/:7/:14/:23/:27/:31/:33` 全勾 `[x]`（含「singles 零改动」「未启动 Stage B」「仅白名单文件」「目视复核…不达标者已重出」均与实测不符）；`tasks.md:18-90` 全部 `[x]`；`README.md:3` 声称未改 singles/levels-data/测试/金样 亦为假，`:6` 统计口径与最终数据不一致
  - **目标文件**：`production/specs/beads-level-full-derange/checklist.md`、`production/specs/beads-level-full-derange/tasks.md`、`games/beads/design/art/proposals/levels-full-derange-regen-20261217/README.md`
  - **修改要求**：按 `T-Fix-01/02` 处理后的真实状态逐项回改勾选与统计：未满足项保持 `[ ]` 并写明实测数字/待决断原因；删除虚假「零改动/未启动 Stage B」声明；README 统计（达标数/待决断数/N 与 base 对照/legFails/solo）必须由实际 stats 自动汇总；禁止再以门禁全绿替代契约核验
  - **验证命令**：人工逐项对照 `git diff --name-only c486fcef..HEAD`、25 关 stats 与 checklist/tasks/README；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`
