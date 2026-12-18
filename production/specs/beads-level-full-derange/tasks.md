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

- [x] `T-Fix-01` **[P0]** `production/specs/beads-level-full-derange/spec.md:30` — 已将 35 个白名单外文件回滚至 `Base Commit c486fcef`；原问题：执行提交 `bf1cb7012` 越界修改 35 个白名单外文件并擅自启动 Stage B
  - **目标文件**：`games/beads/design/levels/singles/*.json`（25 关 L00001/02/04/22/24/35/42/51/58/64/67/69/75/76/94/96/121/132/134/147/150/156/166/176/202）、`games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`、`games/beads/tests/difficulty.test.ts`、`games/beads/tests/powerups-account.test.ts`、`games/beads/tests/level-flow-quality.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`、`ctx/BUDGET.md`、`ctx/hot-files.md`、`ctx/index.json`
  - **修改要求**：按当前 v2 契约把上述 35 个白名单外文件回滚到 `Base Commit c486fcef`（恢复原 singles/测试/金样/文档/生成物，ctx 若因允许的 markdown 改动需重建则由官方脚本重建并说明）；若用户确实要按「方案 A」落盘，必须先由规划端更新 spec/Base 并另开交接单，不能在当前 v2 单内直接施工；提案目录下预审产物可保留，但不得驱动 `singles`/测试/金样变化
  - **验证命令**：`python3` 比对 `git diff --name-only c486fcef..HEAD` 与 spec §4 白名单输出为空；`git diff c486fcef..HEAD -- games/beads/design/levels/singles games/beads/src/config/levels-data.ts games/beads/tests docs/architecture/ui-architecture-beads.md` 无输出；`pnpm run verify`

- [x] `T-Fix-02` **[P0]** `games/beads/design/levels/singles/L00001.json:1`（及 19 关同类） — 已回到 Stage A 用 `figma-to-bead.py` 重算 25 关候选与 `pattern-legibility`：25/25 满足 `C` 不变、`N∈档位区间`、`parts=1`、`soloPattern=0`，**9/25 全量达标**，**16/25 已试 3 轮变体仍未全量达标**（`L00004` `maxShare=45.7%>45%` + `T2+T3`，其余 15 关新增 `legibility fails`）已如实标 `待用户决断`；原问题：20/25 关未满足契约硬指标：15 关新增 legibility fails（`L00001/00022/00024/00035/00042/00051/00058/00075/00096/L00132/L00147/L00150/L00166/L00176/L00202`）、13 关错豆盘存在 solo（`L00001/00022/00035/00042/00051/L00064/L00067/L00094/L00096/L00121/L00132/L00150/L00176`，共 1–5 颗）、`L00004` `maxShare=46.1% > 45%`；且 15 关 `base` 与 24 关 `N` 偏离 §3.1 锁定目标（仅 5/25 通过：`L00002/L00069/L00076/L00134/L00156`），README 却声称 2 关达标、23 关待决断且 base/N 说明与当前数据不符
  - **目标文件**：`games/beads/design/art/proposals/levels-full-derange-regen-20261217/candidates/**`、`prompts/**`、`README.md`（若先回滚 Stage B，则按 Stage A 重新产出/修正候选与统计）
  - **修改要求**：回滚 Stage B 后，在 Stage A 契约内逐关重出/重选/重配平（或重调 base 与 target-N 使量化结果落回 §3.1 表）直至每关同时满足：`C` 不变、`N` 在档位合法区间且按锁定 base/目标 N 记录偏差、`parts=1`、`soloPattern=0`、`maxShare≤45%`、`pattern-legibility fails` 不高于旧基线；无法达标 ≥3 轮须标待用户决断，不得写成通过；若规划端另行批准 Stage B，则还要保证全错豆 `M=N/F=0` 且错豆盘 `solo=0`
  - **验证命令**：逐关审计脚本断言 25/25 满足 `C==清单C && N∈档位区间 && parts===1 && soloPattern===0 && maxShare<=45 && newLegFails===[]`；`git diff --name-only c486fcef..HEAD -- games/beads/design/levels/singles` 应为空（Stage A 内）

- [x] `T-Fix-03` **[P0]** `production/specs/beads-level-full-derange/checklist.md:6` — 已按 25 关真实 `.stats.json` 自动重算汇总 `README.md`，回改 `checklist.md`、`tasks.md` 与 `TASKS*.md` 真实勾选与状态（9/25 PASS、16/25 待用户决断，Stage B 未启动）
  - **目标文件**：`production/specs/beads-level-full-derange/checklist.md`、`production/specs/beads-level-full-derange/tasks.md`、`games/beads/design/art/proposals/levels-full-derange-regen-20261217/README.md`
  - **修改要求**：按 `T-Fix-01/02` 处理后的真实状态逐项回改勾选与统计：未满足项保持 `[ ]` 并写明实测数字/待决断原因；删除虚假「零改动/未启动 Stage B」声明；README 统计（达标数/待决断数/N 与 base 对照/legFails/solo）必须由实际 stats 自动汇总；禁止再以门禁全绿替代契约核验
  - **验证命令**：人工逐项对照 `git diff --name-only c486fcef..HEAD`、25 关 stats 与 checklist/tasks/README；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`

- [x] `T-Fix-04` **[P0]** `games/beads/design/art/proposals/levels-full-derange-regen-20261217/candidates/L00150-v2.stats.json:1`、`candidates/L00121-v1.stats.json:1` — 已重算：`L00150` 切至 `v2`（`b=25, N=288`）保 5 色 `C=5 === paletteCodes.length === refined_metrics.c === specC`（`S146/S39/S66/S86/ST4`），因新增 `T1+T2+T3+T4` 标 `待用户决断`；`L00121` 改用 `--palette 16`（demo 默认色板 `16`，`paletteCodes=["1","2","4","7"]`、`N=258`、`maxShare=40.7%`、`solo=0`、`newLegFails=[]`）全量达标；25/25 `C` 与色板审计脚本 PASS
  - **目标文件**：`games/beads/design/art/proposals/levels-full-derange-regen-20261217/candidates/L00150-v1.{png,stats.json,bead.png}`、`candidates/L00121-v1.{png,stats.json,bead.png}`、`prompts/L00150.md`、`prompts/L00121.md`、`README.md`（如需重出则替换为 `vN` 并同步全部引用）
  - **修改要求**：`L00150` 重新量化/精修，保持 5 个可区分色（不得让 refin 合并/丢弃颜色），使 `C=5 === paletteCodes.length === refined_metrics.c === spec C`，并让 prompt 锁定 HEX/色码与 stats 最终色码一一对应；若 3 轮仍无法保色，必须标 `待用户决断` 并写明“C 从 5 退化/无法保 5 色”阻塞原因，不得写成 C 达标。`L00121` 必须沿用原关 demo 默认色板（C=4，颜色对应 prompt 的 demo 色 2/7/1/4 及其 HEX；stats 不得写 `palette:"artkal-s"` 或 S 系列色码）重新量化；同样与 prompt 对齐，无法达标则如实标待决断。禁止修改任何 palette 定义或关卡文件
  - **验证命令**：node 审计 25 关 stats 断言 `st.C===st.paletteCodes.length && st.C===st.refined_metrics.c && st.C===清单C`；`L00150` 必须 `C=5`；`L00121` 必须为 demo 色板且色码/HEX 与 prompt 一致；prompt 锁定色码集合 === stats `paletteCodes` 集合；`pnpm run verify`

- [x] `T-Fix-05` **[P1]** `games/beads/design/art/proposals/levels-full-derange-regen-20261217/prompts/L00035.md:11` — 已按 `spec §3.2` 重写全部 25 份 `prompts/*.md`（纯黑 `#000000`、中央 `76%×74%`、≥12% 黑边、无描边/无渐变/无高光/无透明、单色 15%–35%/≤35%/禁>40%、色码/HEX 与 `stats.paletteCodes` 一一对应、`§4` 逐项展开），25/25 审计脚本 PASS（含零 `#FFFFFF`/纯白）
  - **目标文件**：上述 20 份 `prompts/<uid>.md`（并顺带核正 `L00002/L00004` 等所有 25 份的色码/HEX 与目标参数）
  - **修改要求**：按 `spec.md §3.2` 重写/补齐全部 25 份 prompt：`#000000` 纯黑背景 + 中央 `76%×74%` + 四边 ≥12% 黑边；纯平涂、无描边/无渐变/无高光/无透明/无烟雾；显式写「单色目标 15%–35%、主色 ≤35%、禁止任何单色 >40%」（C>6 无法均分到 15% 下限时，须明写均分目标并至少保留 ≤35% 与禁止 >40% 硬约束）；每色绑定最终候选 stats 的真实 HEX/色码与部位；`§4` 自检逐项展开且真实勾选；目标参数栏写清 `spec` 锁定 base/N 与最终实测 base/N（或直接更新为最终实测并注明偏差点），确保 prompt 与选定候选一一对应。禁止改调色板文件
  - **验证命令**：node/rg 逐份断言 25 关 prompt 均含 `#000000`、`76%`、`74%`、`15%`、`35%`、`无描边`、`无渐变`、`无高光`、`§4`，且不含「纯白」「#FFFFFF」作为背景；25 关 prompt 声明色码集合 === stats `paletteCodes` 集合；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`

- [x] `T-Fix-06` **[P1]** `production/specs/beads-level-full-derange/checklist.md:8` — 已由真实 25 份 `.stats.json` 重算 `README.md` 并同步回改 `checklist.md`（`checklist:7` 保持 `[ ]` 直到 `T-Fix-07` 提交落库）与 `tasks.md`（9/25 PASS、16/25 待用户决断、25/25 `C` 与 `Prompt §3.2` 合规）
  - **目标文件**：`production/specs/beads-level-full-derange/checklist.md`、`production/specs/beads-level-full-derange/tasks.md`、`games/beads/design/art/proposals/levels-full-derange-regen-20261217/README.md`（可选同步 `README` contact-sheet 摘要）
  - **修改要求**：在完成 `T-Fix-04/05` 重算后，用真实 stats 重新生成 README 汇总与 checklist：如实写明逐项达标数（C/palette、N∈档位、parts、solo、maxShare、legFails、prompt 合规数）；任何未满足项保持 `[ ]` 并列出 uid 与实测值；删除/改写虚假「25/25 C」「25 关 Prompt 均含」声明；`T-Fix-02/03` 备注改为真实口径（含 `L00150`/`L00121` 修正结果与待决断清单）；确认 16 关待决断仍逐关有阻塞原因与 ≥3 轮证据（`temp/beads-full-derange-1326/`），不把待决断写成通过；返工完成后把现有暂存的 Stage B 回滚与提案修正一并 `commit`（不得再混入白名单外文件；`spec.md` 与 `ctx/*` 为 v2 规划提交 `4aa35e781` 变更，执行端仅可保留既有规划差异并说明）
  - **验证命令**：人工逐项复核 `README.md`/`checklist.md`/`tasks.md`/25 关 stats 一致；`git diff --name-status c486fcef -- .` 除 `games/beads/design/art/proposals/levels-full-derange-regen-20261217/**`、`production/specs/beads-level-full-derange/{spec,tasks,checklist}.md`、`production/TASKS*.md`、`ctx/*` 外无输出（`spec.md`/`ctx/*` 属 v2 规划提交）；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`

- [x] `T-Fix-07` **[P0]** `production/specs/beads-level-full-derange/tasks.md:98`、`checklist.md:7` — 已按用户 2026-12-18 拍板「选项 A」将 Stage B 回滚独立提交落库（`2092ceaaa`），`git diff --name-only c486fcef..HEAD -- games/beads/design/levels/singles games/beads/src games/beads/cocos games/beads/tests` 为空，仅 `docs/architecture/ui-architecture-beads.md` §12 按 `pre-commit` 金样机械门要求补一条复原登记行；`checklist.md:7` 已复核勾选 `[x]`
  - **目标文件**：暂存区待提交的回滚改动（`games/beads/design/levels/singles/**`、`games/beads/src/config/levels-data.ts`、`games/beads/cocos/assets/scripts/game/config/levels-data.ts`、`games/beads/tests/**`、`docs/architecture/ui-architecture-beads.md` 等 32 个文件的回滚提交）、`production/specs/beads-level-full-derange/tasks.md`、`checklist.md`
  - **修改要求**：把已完成的白名单外改动回滚以独立提交落库（⛔ 不得混入 `T-Fix-04/05/08` 的提案修正以外文件，确保最终 `HEAD` 树相对 `c486fcef` 无上述 32 个越界文件）；回填 `T-Fix-01` 的真实验证结果；`checklist.md:7` 在提交落地并复核后再勾选
  - **验证命令**：`git diff --name-only c486fcef..HEAD -- games/beads/design/levels/singles games/beads/src games/beads/cocos games/beads/tests` 输出为空；`git diff c486fcef..HEAD -- docs/architecture/ui-architecture-beads.md` 仅含 §12 与 `2092ceaaa` 同笔的一条复原登记行（`spec.md §4` 明文唯一例外）；`git diff --name-status c486fcef..HEAD` 仅含 spec §4 白名单 + 既有规划提交 `spec.md`/`ctx/*`；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`

- [x] `T-Fix-08` **[P1]** `games/beads/design/art/proposals/levels-full-derange-regen-20261217/contact-sheet.html:1` — 已按定稿后的 25 关 `candidates/*.stats.json` 与图重建 `contact-sheet.html`（3.08 MB，自包含离线可开，零已删旧候选引用，25/25 审计脚本 PASS）
  - **目标文件**：`games/beads/design/art/proposals/levels-full-derange-regen-20261217/contact-sheet.html`（及生成脚本/临时产物，如存在）
  - **修改要求**：在 `T-Fix-04/05/06` 候选与 stats 定稿后，用真实当前 `candidates/` 与 stats 重新生成 `contact-sheet.html`（25 关逐关为当前选定变体 vN 的图与实测数值：`N/C/maxShare 前→后/parts/solo/newLegFails/状态`，支持状态筛选，自包含离线可开；不得残留已删除的 `v1/v2` 旧候选引用与旧百分比）；顺带控制体积（当前 80MB，建议仅内嵌必要预览图或压缩尺寸）
  - **验证命令**：node 脚本断言 contact-sheet 内 25 关的 uid/变体/指标与 `candidates/*.stats.json` 逐项一致、不含已删除候选文件名（如 `L00067-v2`）；`rg -n "待用户拍板|待用户决断" contact-sheet.html` 存在；浏览器离线打开可筛选；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`

- [x] `T-Fix-09` **[P0]** `docs/architecture/ui-architecture-beads.md:609`、`production/specs/beads-level-full-derange/spec.md:109`、`tasks.md:128-131`、`checklist.md:7` — 已按方案 ① 收口：在 `spec.md §4` 增设明文唯一例外（仅允许 `docs/architecture/ui-architecture-beads.md` §12 与 `2092ceaaa` 同笔保留一条 Stage B 复原登记行以满足 `pre-commit check-golden-registration` 机械门），同步将 `T-Fix-07` 验证命令与 `checklist.md:7` 更新为该一致口径；`git diff --name-only c486fcef..HEAD -- games/beads/design/levels/singles games/beads/src games/beads/cocos games/beads/tests` 为空，`git diff c486fcef..HEAD -- docs/architecture/ui-architecture-beads.md` 仅含该条登记行；`pnpm run check:tasks && pnpm run check:links && pnpm run verify` 全绿
  - **目标文件**：`production/specs/beads-level-full-derange/spec.md` §4、`production/specs/beads-level-full-derange/tasks.md`（T-Fix-07/09）、`production/specs/beads-level-full-derange/checklist.md:7`、`docs/architecture/ui-architecture-beads.md`（取决于裁定）
  - **修改要求**：由规划端/用户先二选一裁定并落文档，执行端再按裁定收口（⛔ 只用说明文字默认豁免、⛔ 用 `--no-verify` 绕钩子）：① 推荐——在 `spec.md §4` 为本单开唯一明文例外（仅允许 §12 与 `2092ceaaa` 同笔补一条 Stage B 复原登记行，以满足 `.githooks/pre-commit` 的 `check-golden-registration` 机械门），同步把 `T-Fix-07` 验证命令的 docs 范围改为「仅允许该登记行（`git diff c486fcef..HEAD -- docs/architecture/ui-architecture-beads.md` 只含该行）」并回填 `checklist.md:7`；② 若坚持该文件零改动，则由规划端给出不触发金样门且不合规绕钩的替代回滚方案后再回退登记行、重跑验证。
  - **验证命令**：按裁定后的 spec §4 白名单逐项比对 `git diff --name-status c486fcef..HEAD` 无未列项（方案①为仅该登记行例外；方案②为 `docs/architecture/ui-architecture-beads.md` 无输出）；`git show 2092ceaaa --stat` 中非白名单文件与豁免一致；`pnpm run check:tasks && pnpm run check:links && pnpm run verify`

## Stage B Tasks（2026-12-18 用户拍板放行 · 仅 15 关采用项）

- [x] **B1 拍板留档与范围锁定**：读取用户导出 `derange-review.json`（采用 15 / 待定 10 / 保持 0），留档 `temp/beads-full-derange-1326/user-decisions.json`；10 关待定 `singles` 零改动。
- [x] **B2 7 关结构精修**：`L00075/L00096/L00134/L00147/L00150/L00176/L00202` 在写盘前以 `pattern-legibility` 为靶做结构精修（吞孤点/并细丝 + 同色碎块/块数合并），7/7 清空 `T1–T4`、`parts=1`、`solo=0`、C 不变；`L00134` 按均衡上限 0.24 重做（maxShare 25.05%、Ceff 7.03）。
- [x] **B3 15 关写盘与全错豆**：8 关原样 / 7 关精修后写入 `singles`；`L00121` 按 demo 色板 16 编码（pattern 字符 `1/2/4/7`，不写 palette 字段）；15 关 `derangeCell full` 生成 `misplaced`，`M=N`、`F=0`、K-222 守恒、零固定点；`L00067` 减 1 珠消除 DI 并列；`L00134`/`L00166` 色码换码过 ΔE 硬闸。
- [x] **B4 重定价与同步**：15 关 `beads-bot --patch` 全部 `cleared=true`、`blockers=[]`；`pnpm run levels:sync` 写出 `games/beads/src/config/levels-data.ts`；`pnpm run framework:sync` 同步 Cocos 镜像。
- [x] **B5 台账与文档回填**：`face-review.json` 15 关置 `refined` 并追加 Stage B 备注；`README.md` 记录拍板结果与 Stage B 明细；本交接包与 `TASKS*.md` 回填。
- [x] **B6 门禁自证**：`pnpm run levels:check` OK；`pnpm run typecheck` OK；`games/beads` 定向 vitest（difficulty/flow/powerups）51/51 PASS；`pnpm run verify` 27/27 PASS；软 WARN（`L00147` maxShare 50%、`L00150` 40.97%、`L00166` N=261 等）如实记录于 README/checklist。

## Stage C Tasks（2026-12-18 用户令 · 全库错豆独豆程序化修复）

- [x] **C1 全库扫描**：207 关 `misplaced` 8邻独豆扫描 → 106 关共 198 颗（错豆孤立 197 + `L00035` 正确位孤珠 1；全错豆 101 + 非全错豆 5）；目标 `pattern` 正位独豆**不处理**。
- [x] **C2 程序化修复**：106 关错豆独豆清零（仅错位珠换色，0 新增固定点、K-222 守恒、mask/目标盘零改动）；`L00035` 仅修 1 颗错豆独豆，M 保持 554（保留 1 颗正确位孤珠=`M_max` 固定点约束，属正位独豆暂不处理）。
- [x] **C3 门禁⑥/⑫ 修正**：4 组 DI 并列由 `L00030`/`L00028`/`L00067`/`L00099` 换色消除（G 21→22 / 49→50 / 22→23 / 37→38；`L00067` 原无独豆仅 DI 修正，共 107 关/364 格）；`L00176` 改候选换色使 `time=278`、`t2=222=111×2` 通过 A19 跃迁硬闸。
- [x] **C4 重定价与同步**：107 关 `beads-bot --patch` 全部 `cleared=true/blockers=[]`；`pnpm run levels:sync` + `framework:sync`；`levels:sync` 软警告与既有 WARN 属实无新增硬违规。
- [x] **C5 夹具重录与台账文档**：`difficulty.test.ts` 第一章重锚 `L1/L3/L8/L9`；`powerups-account.test.ts` 重跑 108000 次重录 `DW_12`/`DW_CAP`/`DM_12`；`face-review.json` 107 关追加 `【错豆独豆程序化修复 WXG-T-1326 Stage C 2026-12-18】` 备注（状态保留）；README/本交接包/TASKS 回填。
- [x] **C6 门禁自证**：`pnpm run levels:check` OK；定向 vitest 51/51 PASS；`pnpm run verify` 27/27 PASS；`check:tasks` / `check:links` PASS；全库 `misplaced` 错豆独豆=0（仅 `L00035` 保留 1 颗正确位孤珠）、`pattern` 相对 HEAD 零改动、`misplaced-assembler` 全过（含 `M_max` 守恒）。

## Stage D Tasks（2026-12-18 用户令 · 25 关重新生图生珠面 —— 本轮只落计划，D2 起待拍板执行）

- [x] **D1 计划落盘**：精修无效判定（非全错 10 关 `m/N=0.50–0.68` 鸽笼不可达；`L00035` 强制固定点 beam 无解；正位独豆 15 关为造型缺陷）+ 25 关清单（D1–D5 五批）+ 提示词硬约束（主色 ≤45%、零孤珠拓扑、点缀 ≥3 珠簇）+ preflight 机械断言，写入本交接包 `spec.md §9`。
- [ ] **D2 D1 批生图**（非全错·前期小盘 `L00001/L00002/L00004/L00022/L00024`）：按 §9 提示词硬约束写 Prompt（主题/档位不变）→ `dashscope-generate.py --profile token-plan` 生图（记台账）→ `level-art-preflight.py` 量化 + 新断言（pattern 零独豆、`m ≤ floor(N/2)`）→ 候选归档 `proposals/levels-struct-regen-20261218/`。
- [ ] **D3 D2 批生图**（非全错·中大盘 `L00035/L00042/L00051/L00058/L00064`）：同 D2；`L00035` 海龟重点拆主色（现 share=0.50 恰卡线）。
- [ ] **D4 D3 批生图**（正位独豆·第一章组 `L00003/L00017/L00028/L00030/L00033`）：同 D2；点缀全部改 ≥3 珠簇/2×2 块。
- [ ] **D5 D4 批生图**（正位独豆·中期组 `L00044/L00062/L00111/L00126/L00168`）：同 D2。
- [ ] **D6 D5 批生图**（正位独豆·恐龙/后期组 `L00133/L00135/L00144/L00188/L00208`）：同 D2；`L00133/L00135/L00144` 为 demo 色板关（不写 `palette` 字段、pattern 用实际 demo 索引，`L00121` 先例）。
- [ ] **D7 contact-sheet 预审与拍板**：汇总 25 关候选（逐关 N/C/share/独豆/断言结果）出预审页，同步 `/temp/level-face-review/index.html` 供用户整体拍板；未拍板 ⛔ 不覆盖 `singles`。
- [ ] **D8 拍板后写盘收口**（逐批）：`derangeCell full`（M=N/F=0）→ `misplaced` 独豆 Stage C 管线清零 → `beads-bot --patch` 重定价（过门禁⑥/⑫，DI 全池唯一）→ `levels:sync` + `framework:sync` → `difficulty`/`powerups-account` 夹具按新真源重录 → 台账置 `refined`。
- [ ] **D9 终验**：全库 ①正位独豆=0、①错豆独豆=0、③非全错豆=0；`levels:check` 无新增硬红；`pnpm run verify` 27/27 PASS；`check:tasks`/`check:links` PASS；commit + push 取证。
