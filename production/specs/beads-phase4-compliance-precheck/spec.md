# Phase 4 P4-A: 五问护栏与宣发合规预审 Spec

- **Feature**: `beads-phase4-compliance-precheck`
- **Task ID**: `WXG-T-1244`（自 `BACKLOG.md` 激活 `TODO-P1-V3`；阶段 4 交接包 `P4-A`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（合规 / 宣发审计轨 · 建议 Antigravity 或具备联网检索能力的执行端）
- **Base Commit**: `58b4c297296bf7aa6898859d475004993909fc70`
- **Authoritative Sources**:
  - `my-skills/game-material-precheck/SKILL.md`（含内置知识库 `references/knowledge-baseline.md`、`references/source-docs*.md`、`references/report-template.md`）
  - `games/beads/design/worldview-bible.md §8`（文案语气、禁用词、全生命周期五问护栏）
  - `production/release/beads/launch-prerequisites.md §1.5`（外部称名与 Q1 简介唯一真源口径）
  - `production/release/beads/mini-program-intro.md`（待审计现有简介文案）
  - `production/plans/2026-12-19-beads-phase4-launch-closure-plan.md`（阶段 4 总控与 Q1–Q4=甲）
  - `knowledge/INDEX.md`（命中条目：`K-035` 规格≠实证、`K-064` 草案自报元数据须复核、`K-243` 存量只报不修）

## 1. Why

《千面拼豆》已进入阶段 4 首发封版窗口。提审前必须按 `game-material-precheck` 流程与中国大陆游戏合规基线，对全部上屏文案、23 大关/207 关名称主题、阶段 2+3 新增资产（咪豆、5 款台垫、4 款匠艺珠面、16 枚手艺印章、备料单、厚木侧钮）及对外简介执行系统性预审，并对照 `worldview-bible.md §8.2` 五问护栏出具可汇报、可追溯的 HTML 合规报告与 Markdown 摘要。

## 2. What Changes

- 新增 `production/release/beads/compliance-precheck-report.html`：完整 HTML 合规预审报告（遵 `report-template.md` 视觉与结构规范）。
- 新增 `production/release/beads/compliance-precheck-summary.md`：精炼 Markdown 摘要（≤ 4,000 tokens），沉淀风险统计、禁用词扫描实证、五问护栏结论与（如有）P0/P1 整改清单。
- 可选新增 `production/release/beads/compliance-assets/**`：仅存放报告引用的预览缩略图副本（若采用 base64 data URI 内嵌则可不建此目录）。

## 3. 审计范围与交付契约

1. **全量上屏文案审计清单**（逐文件只读扫描，记录命中文件路径与行号）：
   - `games/beads/src/config/copy-tokens.ts`、`games/beads/src/config/announcements.ts`
   - `games/beads/src/config/arcs.ts`（23 大关名）、`games/beads/src/config/levels-data.ts`（207 关名与主题）
   - `games/beads/src/config/bead-styles/registry.ts`（8 款珠面名与文案）
   - `games/beads/src/config/skins/registry.ts`（含 5 款台面垫名）
   - `games/beads/src/game/meta-state.ts`（咪豆气泡文案、16 枚手艺印章名与描述、每日备料单任务名）
   - `production/release/beads/launch-prerequisites.md §1.5` 与 `production/release/beads/mini-program-intro.md`
   - **必查禁用词与一致性**：旧名「拼豆小铺」、奇幻/魔法词、赌博/概率词（抽奖/手气/欧皇/转盘/暴击）、机械/战斗/夸大词（轰炸/爆破/摧毁/一键全清）、绝对化用语（最/第一/顶级/100%/免费/无限）、写死资产总数（如「共 4 款珠面 / 共 23 大关」）、玩法错述（如「一颗一颗」「金币」）。
2. **关键视觉素材与截图审计**：
   - 审阅 `games/beads/cocos/assets/textures/`、`games/beads/design/art/final/` 与 `games/beads/design/art/specs/shop-cat-spec.md` 中主菜单、装扮馆、签到备料、展厅印章、咪豆双套 3 姿态、4 款匠艺珠面及厚木侧钮视觉资产。
   - 排查 IP 相似性、文化/宗教/民族禁忌、国旗/军旗/真实地图/战争符号、低俗/暴力/恐怖元素、AI 生成常见畸变/水印/乱码风险（无授权证明的疑似第三方 IP 一律标「需确认/建议替换」，严禁捏造授权结论）。
3. **五问护栏复核矩阵（`worldview-bible.md §8.2`）**：
   - 逐项对阶段 2+3 新特性（心流连击、匠人订单、咪豆轻陪伴、5 款低饱和台垫、4 款匠艺珠面、16 枚印章、每日备料单、厚木侧钮）打分并写依据：场域问 / 层级问 / 物性问 / 情绪问 / 寿命问。
4. **敏感日期与外部舆情核查**：
   - 遵 `game-material-precheck` Step 4，如具备联网检索能力则交叉核查通用严肃纪念日避让清单与近期微信小游戏/AI 素材合规舆情；**发布日期尚未定死 ⇒ 严禁编造具体发布日期**，必须输出通用敏感日期避让表。
   - 若环境无乐享空间权限，按 SKILL 规定直接走本地内置知识库并在报告中显式标注「使用本地内置知识库」。
5. **风险分级与双交付物格式**：
   - 风险等级统一用 `P0 红线风险` / `P1 高风险` / `P2 中风险` / `P3 低风险` / `OK 未见明显风险`。
   - `compliance-precheck-report.html`：白底圆角卡片、中文无衬线字体（PingFang SC / Microsoft YaHei）、风险色标徽章、风险总览表、单素材/文案明细表、五问护栏表、知识库与外部检索依据、敏感日期避让、综合结论（可上线 / 修改后上线 / 不建议上线 / 需法务复核）、下一步清单与免责声明。
   - `compliance-precheck-summary.md`：精炼结构化汇总（≤ 4,000 tokens）；若发现 P0/P1 项，逐条附 `文件路径:行号 + 问题 + 建议改法`，供主理人单独派修。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `production/release/beads/compliance-precheck-report.html`
- `production/release/beads/compliance-precheck-summary.md`
- `production/release/beads/compliance-assets/**`（可选，仅报告预览缩略图副本）

### 允许修改
- `production/specs/beads-phase4-compliance-precheck/tasks.md`
- `production/specs/beads-phase4-compliance-precheck/checklist.md`

### 明确禁止触碰
- ⛔ 任何业务代码与测试（`games/**`、`packages/**`、`tools/**`、`cloud/**`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `production/release/beads/{release-checklist,self-audit-report-draft,launch-prerequisites,mini-program-intro,privacy-guide-draft,changelog,rollback-plan,wechat-device-acceptance-runbook}.md`（归 `P4-B` / `P4-C`）
- ⛔ 工作树既有历史改动 `games/beads/package.json` 与 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（Q4=甲，K-243）

## 5. Out of Scope（明确不做）

- ❌ 不直接修改任何业务文案、配置、代码或美术资产（检出 P0/P1 只登记建议，另开修复单）。
- ❌ 不代替法务、出版监管或微信审核平台出具最终法律意见。
- ❌ 不为未提供授权证明的第三方 IP 编造「已授权/安全」结论。
- ❌ 不编造具体上线发布日期。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常全量审计路径
- **WHEN** 执行端按 `game-material-precheck` 流程完成文案扫描、关键素材审阅、五问护栏矩阵与敏感日期排查
- **THEN** 生成结构完整的 `compliance-precheck-report.html` 与 ≤ 4,000 tok 的 `compliance-precheck-summary.md`，报告涵盖全部 9 大审核维度、风险总览表、单素材明细、知识库/检索依据、综合结论与免责声明。

### Scenario: 命中禁用词 / 分叉文案边界路径
- **WHEN** 扫描到 `mini-program-intro.md` 尚未被 `P4-B` 刷新的「一颗一颗 / 金币」或任一文件出现旧名/魔法/绝对化/写死数量词
- **THEN** 如实以当前工作树（Base `58b4c2972`）实况登记为 `P1`/`P2` 风险项并精确标注 `文件:行号`，注明与 Q1（`P4-B`）的关系，绝不擅自改写他人白名单文件。

### Scenario: 无乐享权限 / 未定发布日异常路径
- **WHEN** 当前环境无法连接乐享知识库或用户未给定具体发布日
- **THEN** 自动降级使用本地内置知识库并在报告中显式标注，敏感日期章节输出通用严肃纪念日避让表而不编造日期。
