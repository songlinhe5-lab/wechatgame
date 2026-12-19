# Checklist: Phase 4 P4-B 发布文书刷新、方案 A 预检门与路线图对账

> 关联：`production/specs/beads-phase4-release-docs-and-preflight/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1338`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零 `src/` 改动、未触碰 `games/beads/package.json` 与 `wxg-t-298-ui-golden.json`）
- [ ] `runWechatLaunchPreflight` 签名与返回值 `schemeA` 与 `spec.md §3.1` 完全一致，未削弱默认 `--strict` 行为
- [ ] `mini-program-intro.md` 已与 `launch-prerequisites.md §1.5` 统一（≤ 60 字、「同色整组归位」、豆子/豆币、旧版按 K-053 留档）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 文档与合规纪律（`K-035` / `K-053` / `K-174`）
- [ ] `release-checklist.md` 包体数据与 2026-12-19 实测一致（主包 `3165.4 KB` / 总包 `6132.1 KB`），且在真机与软著未齐前保持 `NO-GO`
- [ ] `self-audit-report-draft.md` 已补充阶段 3 核查依据并提醒按最新 `package.json` 覆写版本号
- [ ] `privacy-guide-draft.md`、`changelog.md`、`rollback-plan.md` 齐全且官方规则均注明「以官方入口为准」
- [ ] `BACKLOG.md` 已清理 9 条阶段 3 已收编旧行，`2026-12-14` 路线图已勾选 `2.8` / `3.1–3.6`
- [ ] 全部新建/修改文档未触发 `ctx` B 门超限（≤ 8,000 tokens）

## 3. 工程红线与自动化门禁
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] `pnpm --filter @wxgame/framework exec vitest run tests/core/wechat-launch-preflight.test.ts` 全绿
- [ ] `pnpm run preflight:wechat -- --strict --scheme-a` 退出码 `0`（全 `PASS`）且零密钥原文泄漏
- [ ] `pnpm run check:tasks`、`pnpm run check:links`、`pnpm run check:secrets` 全绿

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1338` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1338` 已执行并记录沉淀统计
- [ ] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
