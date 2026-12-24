# Checklist: RC2 真机封版构建、预览码与提审文书刷新

> 关联：`production/specs/beads-prelaunch-rc2-build-and-release-docs/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1418`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（新增仅 `label-font-bucket.ts.meta`；零源码/测试/关卡/设计改动）
- [x] `games/beads/package.json` 仅 `version` 字段随 release 构建单调递增（未手改、未倒退；实测 `1.0.313 → 1.0.315`，见 §8 说明）
- [x] 未触碰 `spec.md §5` Out of Scope（未改冻结常量、未跑未授权上传/提审）
- [x] 未改动 `.env.local` 且输出中零未脱敏 AppID / envId / 私钥原文

## 2. 构建真新鲜、L1 与上传安全红线（`K-035` / `K-111` / `K-251` / `K-260` / `§15`）
- [x] L1：`label-font-bucket.ts.meta` 由 Cocos Creator 3.8.8 CLI 自动签发（`importer: "typescript"`、`ver: 4.0.24`、UUID 唯一），未手写任何 `.scene` / `.prefab` / `.meta`；全 `games/beads/cocos/assets/` 缺 `.ts.meta` 归 0（419 个 `.ts` / missing=0）
- [x] 构建档为默认 release · 引擎分离档（未传 `--debug`），且在非沙箱环境执行（`COCOS_NO_SANDBOX=1`，41.6s）
- [x] `K-260` 双指标真新鲜已核：`assets/main/index.js` mtime `2026-12-24 13:52:58` ≥ 构建启动 `13:52:15`，且当日 `cli-build-wechatgame-release.log` `313,948 B`（3438 行，≥100 KB）无启动层崩溃
- [x] 产物 `assets/main/index.js` 中 `version_label` = `v1.0.315` 且「演示版」出现 0 次
- [x] `cli preview` 二维码已落盘 `temp/wxg-t-1418-rc2-preview-qr.png`（47,316 B）并记录平台包体读数（TOTAL `6,595,986 B` / main `3,541,036 B` / textures `1,613,621 B` / audio `1,441,329 B`）
- [x] `cli upload` 严守人工确认闸（未获确认已停步呈报，未静默上传；Task 2.2 待用户确认）
- [x] `phase1-rc-master-acceptance.md §2 RC-01..RC-10` 与 `v4.6-progression-wave-device-acceptance.md §0` 第 3–5 行 / `§1 V4-01..V4-13` 全保持 `[待实测]`（实测计数：RC 10 项 / V4 12 项）

## 3. 文书同步核对
- [x] `self-audit-report-draft.md` 正文 `L21`、`L71` 与核查表版本号行已覆写为新 build 号（`v1.0.315` / `1.0.315`；正文其余条款零改）
- [x] `release-checklist.md` 已升 `v1.20`（新包体表置顶 2026-12-24、旧 v1.19 表留档、`§7` 保持 `NO-GO`、`§9` 补行）
- [x] `changelog.md` 已补录 v4.6、`WXG-T-1416/1417` 与最新 build 号/包体基线（玩家版 / 存档兼容性结论保持一致，未升 `META_SAVE_VERSION`）
- [x] `phase1-rc-master-acceptance.md §0` 与 `v4.6-progression-wave-device-acceptance.md §0` 第 1–2 行已刷新（新 build 号 / 包体 / mtime / 日志 / 新二维码路径）
- [x] `production/plans/2026-12-24-beads-prelaunch-master-plan.md` 已勾选 `D1/D2/E1–E4` 并刷新基线 build/包体/预览码路径

## 4. 自动化门禁
- [x] `pnpm run verify` 全绿（非沙箱补跑 `PASS 28｜WARN 0｜SKIP 0｜FAIL 0`；沙箱内 `selftest:fast` 的 `check:secrets:selftest` 写临时文件被拒单次 FAIL，与改动无关）
- [x] `node tools/scripts/build-cloud-gateway.mjs --check` 与 `pnpm run preflight:wechat -- --strict --scheme-a --check-dist` 全 PASS（29.4 KB / `exports.main` 就位；`PASS 7｜WARN 0｜BLOCKED 0｜FAIL 0`）
- [x] `pnpm run check:size`（主包 3521.9 KB / 135 文件，总包 6505.9 KB）、`pnpm run check:assets`（95 件 / 2060.8 KB，孤儿 0/断链 0/死登记 0）、`pnpm run check:cocos-mask`（OK）、`pnpm run framework:sync:check`（一致）全绿
- [x] `pnpm run check:tasks`、`pnpm run check:links`、`pnpm run check:secrets` 全绿（`check:secrets` 19 处历史 WARN 仅提示、无密钥入仓）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1418` 完成状态
- [x] `pnpm run kb:sync -- --task=WXG-T-1418` 已执行并记录沉淀统计
- [x] 已精确 `git add` + `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 8. 实测记录与待确认项（WXG-T-1418）

- **版本号实测递增两档（已追认）**：`games/beads/package.json` 本轮由 `1.0.313` 连续递增至 **`1.0.315`**（`spec.md §2` 预计 `1.0.313 → 1.0.314`）；`games/beads/cocos/temp/builder/log/` 存在 `wechatgame12-24-2026 13-51.log`（13:51:36–13:52:05）与 `wechatgame12-24-2026 13-52.log`（13:52:15–13:52:58）两次 release 构建日志，最终产物与 `version_label` 取后一次 **`v1.0.315`**。仅 `version` 字段由脚本递增，未手改、未倒退。〔2026-12-24 盲审 P2-2 予以追认，不回改〕
- **`.meta` 自动签发记录**：`games/beads/cocos/assets/scripts/framework/adapters/cocos/label-font-bucket.ts.meta` 在开工时（13:45:23）已由残留 Cocos 进程自动签发（`ver: 4.0.24` / `importer: typescript` / UUID `16f227cf-…` 唯一）；按 spec 清理残留编辑器进程后执行 release 构建，构建保留该 CLI 产物；全 `cocos/assets/` 扫描 419 个 `.ts` 缺失 `.meta` = 0，全程未手写 `.meta`。
- **预览二维码格式**：`temp/wxg-t-1418-rc2-preview-qr.png` 为微信开发者工具 CLI 输出（470×470 JPEG 数据、47,316 B；后缀 `.png` 沿用 spec 路径），非空可用。
- **`cli preview` 输出**：`✔ preview`；使用正式 AppID（已脱敏 `wxc4****c916`）；平台包体读数 TOTAL `6,595,986 B`（6.3 MB）/ main `3,541,036 B`（3.4 MB）/ textures `1,613,621 B`（1.5 MB）/ audio `1,441,329 B`（1.4 MB）。
- **[待用户确认] `cli upload`（Task 2.2）**：已按 `control-manifest §15` 停步呈报，待用户明确确认「build 号 `v1.0.315` / 拟填微信开发版号 `1.0.315` / 上传描述 / 平台包体读数」后才执行；当前未调用 `cli upload`。

## 9. 盲审结论（2026-12-24）
- **总体结论**：`CONCERNS`（零 P0 / 零 P1，2 项不阻断 P2 记注），予以闭合。
- **审阅范围**：`c77e4d131..HEAD`（空）+ 工作树 10 件（9 修改 + 1 未追踪 `.meta`），严格 10/10 吻合 `spec.md §4` 硬白名单，零源码/测试/关卡/设计越界。
- **专项核查**：`K-260` 双指标真新鲜（`assets/main/index.js` mtime `2026-12-24 13:52:58`、`2,299,926 B`；`cli-build-wechatgame-release.log` `313,948 B` ≥ 100 KB）、`version_label = v1.0.315`、「演示版」0 次；`label-font-bucket.ts.meta` 为合法 CLI 产物（`ver: 4.0.24` / `importer: typescript` / UUID `16f227cf-fb9b-4624-8e7b-3f686a642fd5`），全 `games/beads/cocos/assets/` 599 `.meta` UUID 零重复、419 `.ts` 缺失 `.meta` = 0；预览码 `temp/wxg-t-1418-rc2-preview-qr.png`（47,316 B）与 `info.json`（TOTAL `6,595,986 B` / main `3,541,036 B` / textures `1,613,621 B` / audio `1,441,329 B`）完好；`cli upload` 严守人工确认闸未静默执行；双总卡 `[待实测]` 零预填。
- **P2-1（文档措辞）**：`production/release/beads/release-checklist.md:16,202` 仍沿用旧文句「合规 P0 / P1 未清零（归 `P4-A`）」，而 `P4-A`（`WXG-T-1244`）早已 0 P0 / 0 P1 收口且 `WXG-T-1417` 已清零唯一 P2 `R-05`；另 `§7` 未闭项未同步列明 `WCA-01` 云保底待控制台确认。〔2026-12-24 已处理：`release-checklist.md` 升 **v1.21**（前置声明 #2 与 §7 措辞更正、§7 补列 `WCA-01` 云保底并记 `P4-A` 合规收口），随同批提交入库〕
- **P2-2（追认）**：`games/beads/package.json:3` 版本号由 `1.0.313` 递增两档至 `1.0.315`（`spec.md §2` 预计 `1.0.314`），系 13:51/13:52 两次 release 构建单调递增，与最终产物 `version_label = v1.0.315` 一致且已在 `§8` 如实披露，予以追认。
- **门禁复核**：`pnpm run verify`（沙箱）27/28 PASS、0 WARN、0 SKIP、1 FAIL（仅 `test` 因沙箱 `ENOTFOUND localhost`；关键项 `selftest:fast` PASS 18.5s）；`pnpm run test`（非沙箱全量补验）EXIT 0：`packages/framework` 70/70（813/813）、`games/breakout` 12/12（239/239）、`games/beads` 217/217（3473 passed | 7 skipped）、`node --test` 45/45。合并等效 **28/28 全绿**。`build-cloud-gateway --check`（29.4 KB）、`preflight:wechat -- --strict --scheme-a --check-dist`（7/7 PASS）、`check:size`（主包 3521.9 KB / 总包 6505.9 KB）、`check:assets`（95 件 0/0/0）、`check:cocos-mask`（18/18 OK）、`framework:sync:check`、`check:tasks`、`check:links`、`check:secrets`（OK，19 处历史 WARN）全绿。
- **`kb:sync` 沉淀统计**：活跃条目 269（本次新补号 0），归档条目 0，nextId 273，写入：无。
