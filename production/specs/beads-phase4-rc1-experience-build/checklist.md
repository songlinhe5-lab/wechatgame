# Checklist: Phase 4 Wave 2 清残留与 RC1 体验包构建上传准备

> 关联：`production/specs/beads-phase4-rc1-experience-build/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1340`

## 1. 契约与白名单
- [ ] 全部修改文件严格落在 `spec.md §4` 白名单内（零 `src/` 改动、零改 `self-audit-report-draft.md`、零触碰 `.env.local`）
- [ ] `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 已还原且 `ui-golden.test.ts` 13/13 零漂移
- [ ] `games/beads/package.json` 仅 `version` 字段随 release 构建单调递增（未倒退）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 构建真新鲜与上传安全红线（`K-035` / `K-111` / `K-251` / `K-260` / `§15`）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] 构建档为默认 release 引擎分离档（未传 `--debug`），且在非沙箱环境执行
- [ ] `K-260` 双指标真新鲜已核：`assets/main/index.js` mtime ≥ 本次启动时刻 且 当日构建日志为 MB 级
- [ ] 产物 `assets/main/index.js` 中 `version_label` 含新 build 号且「演示版」为 0 次
- [ ] `cli upload` 严格遵守人工确认闸（获用户明确确认后才执行，或停步待确认）
- [ ] `phase1-rc-master-acceptance.md` 仅回填 `§0`，`§2 RC-01..RC-10` 全数保留 `[待实测]`（零预填 `PASS`）

## 3. 自动化门禁
- [ ] `pnpm run verify` 全绿（`FAIL 0`）
- [ ] `node tools/scripts/build-cloud-gateway.mjs --check` 通过
- [ ] `pnpm run preflight:wechat -- --strict --scheme-a --check-dist` 退出码 `0`
- [ ] `pnpm run check:size`、`pnpm run check:assets`、`pnpm run check:cocos-mask`、`pnpm run framework:sync:check` 全绿
- [ ] `pnpm run check:tasks`、`pnpm run check:links`、`pnpm run check:secrets` 全绿（零密钥原文回显）

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1340` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1340` 已执行并记录沉淀统计
- [ ] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
