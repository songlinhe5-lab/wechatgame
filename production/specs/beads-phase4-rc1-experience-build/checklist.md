# Checklist: Phase 4 Wave 2 清残留与 RC1 体验包构建上传准备

> 关联：`production/specs/beads-phase4-rc1-experience-build/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1340`

## 1. 契约与白名单
- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（零 `src/` 改动、零改 `self-audit-report-draft.md`、零触碰 `.env.local`）
- [x] `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 已还原且 `ui-golden.test.ts` 13/13 零漂移
- [x] `games/beads/package.json` 仅 `version` 字段随 release 构建单调递增（未倒退）——`1.0.295 → 1.0.296`（首次受限会话假绿误增）`→ 1.0.297`（非沙箱真构建）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 构建真新鲜与上传安全红线（`K-035` / `K-111` / `K-251` / `K-260` / `§15`）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] 构建档为默认 release 引擎分离档（未传 `--debug`），且在非沙箱环境执行（`COCOS_NO_SANDBOX=1`）
- [x] `K-260` 双指标真新鲜已核：`assets/main/index.js` mtime `12:04:02` ≥ 启动 `12:02:57`；当日构建日志 `255,490 B`（≈249.5 KB / 2976 行；实测未复现规格预期 ~2.9 MB，但远高于受限会话假绿 ~8 KB，且引擎产物全量刷新并打号 `v1.0.297`，已如实回填 `§0`）
- [x] 产物 `assets/main/index.js` 中 `version_label` = `v1.0.297`（含新 build 号）且「演示版」0 次
- [x] `cli upload` 严格遵守人工确认闸（用户 2026-12-19 明确确认后经 `127.0.0.1:10808` 代理执行，返回 `✔ upload`；开发版 `0.2.0`）
- [x] `phase1-rc-master-acceptance.md` 仅回填 `§0`，`§2 RC-01..RC-10` 全数保留 `[待实测]`（零预填 `PASS`）

## 3. 自动化门禁
- [x] `pnpm run verify` 全绿（`PASS 27｜WARN 0｜SKIP 0｜FAIL 0`）
- [x] `node tools/scripts/build-cloud-gateway.mjs --check` 通过（产物 24.9 KB，`exports.main` 就位）
- [x] `pnpm run preflight:wechat -- --strict --scheme-a --check-dist` 退出码 `0`（`PASS 7｜WARN 0｜BLOCKED 0｜FAIL 0`）
- [x] `pnpm run check:size`、`pnpm run check:assets`、`pnpm run check:cocos-mask`、`pnpm run framework:sync:check` 全绿
- [x] `pnpm run check:tasks`、`pnpm run check:links`、`pnpm run check:secrets` 全绿（零密钥原文回显；`check:secrets` 19 处存量 WARN 均不在本单改动文件）

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1340` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1340` 已执行并记录沉淀统计
- [ ] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
