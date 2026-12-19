# Tasks: Phase 4 P4-A 五问护栏与宣发合规预审

> 关联 Spec：`production/specs/beads-phase4-compliance-precheck/spec.md` ｜ Task ID：`WXG-T-1244`（`TODO-P1-V3`）

## 执行端启动指令（复制到 Antigravity 或具备联网检索能力的执行端 IDE）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 和 `my-skills/game-material-precheck/SKILL.md`，严格按 SOP 执行任务 `production/specs/beads-phase4-compliance-precheck/`：
1. 完整阅读 `production/specs/beads-phase4-compliance-precheck/{spec,tasks,checklist}.md`、`games/beads/design/worldview-bible.md §8` 以及 `game-material-precheck/references/` 本地内置知识库与报告模板。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单（只产合规报告与摘要，零改动业务代码、发布四件套及 `.scene/.prefab/.meta`）；严守 Q4=甲，不触碰 `games/beads/package.json` 与 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`。
4. 按顺序完成 `## Tasks`，每项实证后勾选 `[x]`；收尾跑 `pnpm run check:links`、`pnpm run check:tasks`、`node tools/scripts/check-context-budget.mjs`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 加载本地知识库并完成全量上屏文案与五问护栏审计
  - [x] SubTask 1.1: 阅读 `my-skills/game-material-precheck/references/{knowledge-baseline,source-docs,report-template}.md` 及相关专题文档；无乐享权限则记录「使用本地内置知识库」
    - **目标文件**：只读参考，不改写
    - **具体改法**：整理本轮适用规则基线（中国大陆小游戏、休闲益智、无付费无广告、AI 生成素材与个人主体提审）
    - **验证命令**：无（人工核对引用条目列表）
  - [x] SubTask 1.2: 全量扫描上屏文案与 207 关名/主题，核查禁用词、旧名、写死数量词与玩法描述一致性
    - **目标文件**：只读扫描 `copy-tokens.ts`、`announcements.ts`、`arcs.ts`、`levels-data.ts`、`bead-styles/registry.ts`、`skins/registry.ts`、`meta-state.ts`、`launch-prerequisites.md §1.5`、`mini-program-intro.md`
    - **具体改法**：用脚本/正则精确抓取命中行号与原文，禁止猜测或漏扫；对照 `worldview-bible.md §8.2` 列出阶段 2+3 全特性五问护栏矩阵
    - **验证命令**：记录实际 grep/node 扫描命令与命中计数
    - **执行实证（2026-12-19）**：扫描上述 9 文件 + `tuning/{daily-challenge,menu,bead-style}.ts` + `games/beads/src/**` 非测试 TS 非注释行；命中：`copy-tokens.ts:20`（一颗一颗 休眠，P2）、`levels-data.ts:12832`（魔法药水瓶，P2）、`skins-content.ts:612`（免费，P3）；其余禁用词 0 命中；基线 `mini-program-intro.md` 的 P1 已由并行 P4-B 刷新关闭（当前工作树复核 0 命中，仅 §10 史证留档）。五问护栏 8/8 通过。

- [x] Task 2: 关键视觉素材审计与外部敏感日期 / 舆情核查
  - [x] SubTask 2.1: 审阅主菜单、装扮馆、咪豆双套 3 姿态、4 款匠艺珠面、厚木侧钮与阶段 3 规范图片资产
    - **目标文件**：只读审阅 `games/beads/cocos/assets/textures/`、`games/beads/design/art/final/`、`games/beads/design/art/specs/shop-cat-spec.md`
    - **具体改法**：逐项核查 IP 相似度、宗教/文化/军事/政治/地图/低俗元素及 AI 水印/畸变；无法确认授权的资产标「需确认/建议复核」
    - **验证命令**：列明实际审阅的文件清单
    - **执行实证**：逐图审阅 15 项（主菜单底图、咪豆 style2/style5 × 3 姿态、4 款匠艺珠面预览、厚木侧钮、每日豆袋、展厅印章、展窗底板；另阅 `ui_icon_ad.png`、`ui_rank_empty_cat.png`、`shop-cat-spec.md`、`skins-main-v4-s42.png`），预览副本落 `production/release/beads/compliance-assets/`；均无第三方 IP / 水印 / 畸变 / 国旗军旗地图宗教军事符号。
  - [x] SubTask 2.2: 联网检索通用敏感纪念日避让清单与近期微信小游戏/AI 素材合规舆情（若环境无网则在报告中明确标注限制）
    - **目标文件**：只读检索，不改写仓内文件
    - **具体改法**：输出通用严肃纪念日避让清单（不编造发布日期）及公开平台审核要点
    - **验证命令**：记录检索主题与核心公开来源名称
    - **执行实证**：联网检索 4 组主题（微信小游戏审核/简介一致/AI 素材、AI 素材合规舆情、适龄提示与未成年人保护、2026 敏感纪念日）；核心来源：微信开放文档（常见拒绝情形 / 运营规范 / 适龄提示设置指引）、中国政府网 & 纪念馆 2026-12 国家公祭日通告、上海知识产权法院 AI 著作权案、最高法涉 AI 纠纷意见、澎湃/网易《第五人格》AI 素材报道。

- [x] Task 3: 生成 HTML 报告与 Markdown 摘要
  - [x] SubTask 3.1: 产出 `production/release/beads/compliance-precheck-report.html`
    - **目标文件**：`production/release/beads/compliance-precheck-report.html`（及可选 `compliance-assets/**` 预览缩略图）
    - **具体改法**：严格遵循 `report-template.md` 与 `game-material-precheck §7–§8` 要求（白底卡片、风险色标 P0–P3/OK、9 维总览表、单素材明细、五问护栏表、知识库与外部检索依据、敏感日避让、综合结论、下一步清单与免责声明）
    - **验证命令**：检查 HTML 文件非空、无破损标签且嵌入/相对路径预览图有效
    - **执行实证**：HTML 29,005 字节；15 张 `src` 相对图全部存在；标签配对检查通过；含 9 维总览、风险表、单素材明细、五问护栏、知识库/外部依据、敏感日避让、综合结论、下一步、免责声明。
  - [x] SubTask 3.2: 产出 `production/release/beads/compliance-precheck-summary.md`（≤ 4,000 tokens）
    - **目标文件**：`production/release/beads/compliance-precheck-summary.md`
    - **具体改法**：沉淀风险分级统计、禁用词扫描实证、五问护栏矩阵、P0/P1 整改项（标精确 `文件:行号` + 建议改法）及结论；与 HTML 报告数据严格一致
    - **验证命令**：`node -e "const fs=require('fs');const s=fs.readFileSync('production/release/beads/compliance-precheck-summary.md','utf8');console.log('chars',s.length);"`
    - **执行实证**：5,504 字符（约 3.4–3.8k tokens，≤ 4,000）；与 HTML 统计一致（P0=0、P1=0[基线 1 已由 P4-B 关闭]、P2=3、P3=7）。

- [x] Task 4: 门禁自验与交付核对
  - [x] SubTask 4.1: 核对未越界改动任何代码或发布四件套，运行仓内文档门禁
    - **目标文件**：`production/specs/beads-phase4-compliance-precheck/{tasks,checklist}.md`
    - **具体改法**：逐项核验并勾选 `checklist.md`；不碰 `games/beads/package.json` 与 `wxg-t-298-ui-golden.json`
    - **验证命令**：`pnpm run check:links && pnpm run check:tasks && git status -s`
    - **执行实证（2026-12-19 盲审复测）**：`check:tasks` / `check:links` / `check:secrets` / `check:assets`（94/94 零孤儿）/ `kb:check` / `ctx:check` 全 PASS，此前并行瞬态红 `WXG-T-1235` 已消；并行 `P4-B` 已于 `ee8fe8989` / `4c375d393` 合入闭环。

## Task Dependencies

- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
