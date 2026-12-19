# Checklist: Phase 4 P4-A 五问护栏与宣发合规预审

> 关联：`production/specs/beads-phase4-compliance-precheck/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1244`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零业务代码、零发布四件套、未触碰 `games/beads/package.json` 与 `wxg-t-298-ui-golden.json`）
- [ ] `compliance-precheck-report.html` 与 `compliance-precheck-summary.md` 双交付物齐全且统计口径完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 合规审核质量红线（`game-material-precheck` + `worldview-bible §8`）
- [ ] 覆盖全部 9 个审核维度，风险等级严格采用 `P0` / `P1` / `P2` / `P3` / `OK`
- [ ] 已执行全量上屏文案 + 207 关名/主题 + 阶段 3 资产禁用词与一致性扫描（含实证路径与行号）
- [ ] 已完成 `worldview-bible.md §8.2` 五问护栏复核矩阵
- [ ] 已明确标注知识库来源（本地内置知识库 / 乐享如用）及外部检索依据；未编造发布日期或第三方授权证明
- [ ] HTML 报告含免责声明、白底圆角卡片与风险色标，无外部断裂链接
- [ ] Markdown 摘要控量 ≤ 4,000 tokens（远离 B 门 8,000 上限）

## 3. 工程红线与自动化门禁
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] `pnpm run check:links` 通过
- [ ] `pnpm run check:tasks` 通过
- [ ] `ctx` 预算校验通过（无超限红灯）

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1244` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1244` 已执行并记录沉淀统计
- [ ] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
