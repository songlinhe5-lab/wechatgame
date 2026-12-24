# Checklist: RC2 真机封版构建、预览码与提审文书刷新

> 关联：`production/specs/beads-prelaunch-rc2-build-and-release-docs/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1418`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（新增仅 `label-font-bucket.ts.meta`；零源码/测试/关卡/设计改动）
- [ ] `games/beads/package.json` 仅 `version` 字段随 release 构建单调递增（未手改、未倒退）
- [ ] 未触碰 `spec.md §5` Out of Scope（未改冻结常量、未跑未授权上传/提审）
- [ ] 未改动 `.env.local` 且输出中零未脱敏 AppID / envId / 私钥原文

## 2. 构建真新鲜、L1 与上传安全红线（`K-035` / `K-111` / `K-251` / `K-260` / `§15`）
- [ ] L1：`label-font-bucket.ts.meta` 由 Cocos Creator 3.8.8 CLI 自动签发（`importer: "typescript"`、`ver: 4.0.x`、UUID 唯一），未手写任何 `.scene` / `.prefab` / `.meta`；全 `games/beads/cocos/assets/` 缺失 `.ts.meta` 归 0
- [ ] 构建档为默认 release · 引擎分离档（未传 `--debug`），且在非沙箱环境执行（`COCOS_NO_SANDBOX=1`）
- [ ] `K-260` 双指标真新鲜已核：`assets/main/index.js` mtime ≥ 构建启动时刻，且当日 `cli-build-wechatgame-release.log` ≥ 100 KB 无启动层崩溃
- [ ] 产物 `assets/main/index.js` 中 `version_label` 含新 build 号且「演示版」出现 0 次
- [ ] `cli preview` 二维码已落盘 `temp/wxg-t-1418-rc2-preview-qr.png` 并记录平台包体读数
- [ ] `cli upload` 严守人工确认闸（未获确认则停步呈报，未静默上传）
- [ ] `phase1-rc-master-acceptance.md §2 RC-01..RC-10` 与 `v4.6-progression-wave-device-acceptance.md §0` 第 3–5 行 / `§1 V4-01..V4-13` 全保持 `[待实测]`

## 3. 文书同步核对
- [ ] `self-audit-report-draft.md` 正文 `L21`、`L71` 与核查表版本号行已覆写为新 build 号（正文其余条款零改）
- [ ] `release-checklist.md` 已升 `v1.20`（新包体表置顶、旧表留档、`§7` 保持 `NO-GO`、`§9` 补行）
- [ ] `changelog.md` 已补录 v4.6、`WXG-T-1416/1417` 与最新 build 号/包体基线
- [ ] `phase1-rc-master-acceptance.md §0` 与 `v4.6-progression-wave-device-acceptance.md §0` 第 1–2 行已刷新
- [ ] `production/plans/2026-12-24-beads-prelaunch-master-plan.md` 已勾选 `D1/D2/E1–E4` 并刷新基线 build/包体/预览码路径

## 4. 自动化门禁
- [ ] `pnpm run verify` 全绿（若沙箱阻塞须如实注明并补验）
- [ ] `node tools/scripts/build-cloud-gateway.mjs --check` 与 `pnpm run preflight:wechat -- --strict --scheme-a --check-dist` 全 PASS
- [ ] `pnpm run check:size`、`pnpm run check:assets`、`pnpm run check:cocos-mask`、`pnpm run framework:sync:check` 全绿
- [ ] `pnpm run check:tasks`、`pnpm run check:links`、`pnpm run check:secrets` 全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1418` 完成状态
- [ ] `pnpm run kb:sync -- --task=WXG-T-1418` 已执行并记录沉淀统计
- [ ] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
