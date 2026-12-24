# Spec: RC2 真机封版构建、预览码与提审文书刷新

- **Feature**: `beads-prelaunch-rc2-build-and-release-docs`
- **Task ID**: `WXG-T-1418`（Track F1 / C 前置 / A5 · 选项 A 续包）
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（构建发包、真机准备与提审文书同步轨 · 需非沙箱执行端 IDE）
- **Base Commit**: `951c78913294b7a8363636d3bc05296a81f0bf42`
- **Authoritative Sources**:
  - `production/plans/2026-12-24-beads-prelaunch-master-plan.md`（总控计划 Track A–F）
  - `production/qa/beads/device/phase1-rc-master-acceptance.md §0 / §4`（RC 预检与上传 Runbook）
  - `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md §0`（v4.6 开测前置）
  - `production/release/beads/release-checklist.md`（现 `v1.19`）
  - `production/release/beads/self-audit-report-draft.md`（现基准 `v1.0.271`）
  - `production/release/beads/changelog.md`（现 `[1.0.0-rc]`）
  - `my-skills/wxgame-minigame-bridge/SKILL.md`（CLI `preview` / `upload` 口径）
  - `docs/architecture/control-manifest.md §15`（上传/发布高影响动作人工确认闸）
  - `knowledge/lessons/engine-cocos-build.md`（`K-108`、`K-111`、`K-120`、`K-260`、`K-269`）
  - `knowledge/INDEX.md`（同域条目：`K-035`、`K-045`、`K-142`、`K-243`、`K-251`）

> **上下文读取预算声明**（`WXG-T-1400` 固化 · 合计 < 18k tok，零源码整读）：
> - `production/specs/beads-prelaunch-rc2-build-and-release-docs/{spec,tasks,checklist}.md` ≈ 3.2k tok
> - `production/plans/2026-12-24-beads-prelaunch-master-plan.md`（101L）≈ 2.5k tok
> - `production/qa/beads/device/phase1-rc-master-acceptance.md §0`（L1–35）≈ 0.9k tok
> - `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md §0`（L1–30）≈ 0.8k tok
> - `production/release/beads/self-audit-report-draft.md`（103L）≈ 2.2k tok
> - `production/release/beads/release-checklist.md`（§1.1–1.3、§7、§9 局部读）≈ 4.0k tok
> - `production/release/beads/changelog.md`（62L）≈ 1.6k tok
> - `games/beads/package.json`（39L）≈ 0.4k tok

## 1. Why

当前磁盘 release 产物（`v1.0.313`）早于已盲审闭合的 `WXG-T-1416`（动效与渲染热路径 P0/P1 修复，`ca001fdc8`）和 `WXG-T-1417`（内容品控、重名合规 `R-05` 与 A00 顺滑，`bf282574b`）；且镜像树新增文件 `games/beads/cocos/assets/scripts/framework/adapters/cocos/label-font-bucket.ts` 尚缺 Cocos CLI 自动签发的 `.meta`。同时，提审与真机验收相关的 6 份文书（自审报告草稿、发布清单、变更日志、双真机总卡 `§0`、一期总控计划）仍停留在 `v1.0.271` / `v1.0.295` / `v1.0.310` / `v1.0.313` 等旧读数。本单用于产出一份包含 `1416/1417` 的 **RC2 release·引擎分离真构建包**、自动签发缺失 `.meta`、产出新真机扫码预览码（`cli upload` 走人工确认闸），并统一刷新全部提审文书与双总卡 `§0`，直接解锁 30 分钟 RC + v4.6 真机验收与自审报告手签。

## 2. What Changes

- `games/beads/cocos/assets/scripts/framework/adapters/cocos/label-font-bucket.ts.meta`：由 Cocos Creator 3.8.8 CLI 无头构建自动签发（L1 严禁手写）。
- `games/beads/package.json`：仅限 `build-cocos.mjs` 单调递增 `version` 字段（预计 `1.0.313 → 1.0.314`）。
- 6 份发布/验收/总控文档同步至新 build 号、最新实测包体与 `WXG-T-1416/1417` 闭合状态（详见 `§3.4`）。
- `production/specs/beads-prelaunch-rc2-build-and-release-docs/{tasks,checklist}.md`：勾选并记录实证。

## 3. 执行契约与红线

### 3.1 非沙箱构建与 `K-260` 双指标判真
1. **前置核查**：确认 `git status -s` 干净，依次跑通：
   - `pnpm run framework:sync:check`
   - `node tools/scripts/build-cloud-gateway.mjs --check`
   - `pnpm run preflight:wechat -- --strict --scheme-a --check-dist`
2. **清理残留编辑器**：`pgrep -fl 'CocosCreator --project'`（有残留则先确认退出）。
3. **非沙箱构建**：在**非沙箱环境**执行 `COCOS_NO_SANDBOX=1 pnpm --filter @wxgame/beads run build:cocos`（默认 release · 引擎分离档，⛔ 禁止 `--debug`，`K-111`；`games/beads/package.json` 版本号由脚本单调递增，⛔ 不手改）。
4. **`K-260` 双指标判真**（缺一不可，⛔ 不信 `Done` / exit code）：
   - `games/beads/cocos/build/wechatgame/assets/main/index.js` 的 `mtime` ≥ 本次构建启动时刻；
   - 当日 `games/beads/cocos/temp/logs/cli-build-wechatgame-release.log` 体量 **≥ 100 KB**（参考近期真构建约 `250–300 KB / 3,000+` 行，远高于沙箱 `EACCES` 崩启动层的 `~3–8 KB` 假绿）且日志无启动层崩溃报错。
5. **门 5 产物核查**：
   - 核验产物 `assets/main/index.js` 中 `version_label` 含本次新 build 号且「演示版」出现 **0 次**；
   - `pnpm run check:size`（主包 ≤ `4096 KB`、总包 ≤ `20480 KB`）、`pnpm run check:assets`（0 孤儿 / 0 断链 / 0 死登记）、`pnpm run check:cocos-mask`（含 4 款匠艺 8 张 mask 齐张与菜单纹理源↔产物等值）全绿。

### 3.2 `label-font-bucket.ts.meta` L1 自动签发核验
- 构建完成后检查 `games/beads/cocos/assets/scripts/framework/adapters/cocos/label-font-bucket.ts.meta` 已由 Cocos Creator 3.8.8 CLI 自动生成，满足：`importer: "typescript"`、`ver` 为 `4.0.x`、UUID 与 `games/beads/cocos/assets/` 内其他 `.meta` 零冲突。
- 扫描整个 `games/beads/cocos/assets/` 目录确认缺失 `.ts.meta` 数量归 **0**。
- ⛔ 严禁手写、复制或篡改任何 `.meta` / `.scene` / `.prefab`（L1）。

### 3.3 真机扫码预览码与 `cli upload` 人工确认闸（`control-manifest §15`）
- **预览码（无需密钥，可直接执行）**：使用绝对路径调用微信开发者工具 CLI：
  ```bash
  /Applications/wechatwebdevtools.app/Contents/MacOS/cli preview \
    --project "$PWD/games/beads/cocos/build/wechatgame" \
    --qr-format image \
    --qr-output "$PWD/temp/wxg-t-1418-rc2-preview-qr.png" \
    --info-output "$PWD/temp/wxg-t-1418-rc2-preview-info.json"
  ```
  记录二维码文件字节数及 `info.json` 平台包体读数（`TOTAL` / `main` / `textures` / `audio`）。
- **`cli upload` 人工确认闸**：⛔ **严禁静默调用 `cli upload`**。出预览码后必须停步向用户呈报：「实际 build 号 / 拟填微信开发版号 / 上传描述 / 平台包体读数」，仅在用户明确回复确认后，才经 VPS 固定 IP 出口代理执行上传；未获确认则停在「预览码就绪 + 待用户确认上传」状态进入文书同步与收尾。

### 3.4 五份提审/验收文书与总控计划同步契约
1. **`production/release/beads/self-audit-report-draft.md`**：将报告正文两处版本号（`L21`「当前版本」与 `L71` 落款「版本号」，原 `v1.0.271`）覆写为本次实测新 build 号；更新核查依据表「版本号」行并保留「打印签署前以最新 release 现值为准」提示；其余正文条款零改动。
2. **`production/release/beads/release-checklist.md`**（升 **`v1.20`**）：更新版本头、`§1.1` 现值、`§1.2` 置顶 `2026-12-24` 实测包体表（原 `2026-12-19` 表降格留档，守 `K-053`）、`§1.3` `verify 28/28`、`§7` 维持 **`NO-GO`**（同步记录 `WXG-T-1416/1417` 已合入，未闭项保留真机双总卡 / 外部资质 / `WCA-01`）、`§9` 追加 `v1.20` 变更行。
3. **`production/release/beads/changelog.md`**：在开发者版补录 v4.6、`WXG-T-1416`、`WXG-T-1417` 与最新 build 号/包体基线；玩家版与「存档兼容性」段口径保持一致。
4. **`production/qa/beads/device/phase1-rc-master-acceptance.md`**：仅更新 `§0` 五门实测结果（新 build 号、包体、mtime、日志体量、新二维码路径 `temp/wxg-t-1418-rc2-preview-qr.png`）；⛔ 严禁修改 `§2 RC-01..RC-10` 任何 `[待实测]` 格（`K-035` / `K-251`）。
5. **`production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`**：仅更新 `§0` 第 1–2 行为最新 build 号与 `verify 28/28`；⛔ 严禁修改 `§0` 第 3–5 行与 `§1 V4-01..V4-13` 任何 `[待实测]` 格。
6. **`production/plans/2026-12-24-beads-prelaunch-master-plan.md`**：勾选已闭合的 `D1`、`D2`、`E1`、`E2`、`E3`、`E4`（附提交号 `ca001fdc8` / `bf282574b`），刷新文首基线 build 号、最新包体读数与预览码路径；其余未闭项（Track A/B/C/D3/D4/F）保持 `[ ]`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增（1 件，CLI 自动签发）
- `games/beads/cocos/assets/scripts/framework/adapters/cocos/label-font-bucket.ts.meta`（⛔ 仅限 Cocos Creator CLI 生成，禁手写）

### 允许修改（9 件）
- `games/beads/package.json`（仅限 `build-cocos.mjs` 单调递增 `version` 字段）
- `production/release/beads/self-audit-report-draft.md`
- `production/release/beads/release-checklist.md`
- `production/release/beads/changelog.md`
- `production/qa/beads/device/phase1-rc-master-acceptance.md`（仅限 `§0`）
- `production/qa/beads/device/v4.6-progression-wave-device-acceptance.md`（仅限 `§0` 第 1–2 行）
- `production/plans/2026-12-24-beads-prelaunch-master-plan.md`
- `production/specs/beads-prelaunch-rc2-build-and-release-docs/tasks.md`
- `production/specs/beads-prelaunch-rc2-build-and-release-docs/checklist.md`

### 明确禁止触碰
- ⛔ 任何业务源码、测试、关卡或设计文档（`games/beads/src/**`、`games/beads/tests/**`、`games/beads/design/**`、`packages/framework/**`、`cloud/**`、`tools/**`）
- ⛔ 任何 `.scene` / `.prefab` 及除 `label-font-bucket.ts.meta` 外的任何 `.meta`（L1）
- ⛔ `phase1-rc-master-acceptance.md §2 RC-01..RC-10` 与 `v4.6-progression-wave-device-acceptance.md §0` 第 3–5 行 / `§1 V4-01..V4-13`
- ⛔ `.env.local`、私钥及任何未脱敏 AppID / envId（禁入仓、禁在日志/对话回显原文）

## 5. Out of Scope（明确不做）

- ❌ 不改动任何业务逻辑、动效代码或 `systems-index.md §3` 冻结常量。
- ❌ 不执行物理真机测试、不填写 `RC-01..RC-10` / `V4-01..V4-13`。
- ❌ 未获用户明确回复前不执行 `cli upload`；不执行微信提审或发布上线。
- ❌ 不处理 86 关 `refined` 目检或 `dirtyGate` 限频优化（属后续独立任务）。

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 正常 RC2 真构建 + `.meta` 自动签发 + 预览码 + 文书同步
- **WHEN** 非沙箱完成 `build:cocos`、`cli preview` 与 6 份文档同步
- **THEN** `package.json` 版本号合法递增、`index.js` mtime 与当日日志体量过 `K-260` 双指标、`version_label` 无「演示版」、`label-font-bucket.ts.meta` 为合法 CLI 产物且全仓缺失 `.ts.meta` 归零、预览码落 `temp/wxg-t-1418-rc2-preview-qr.png`、6 份文书全部对齐最新 build 号与实测包体，且 `verify`、`preflight`、`check:size`/`check:assets`/`check:cocos-mask`/`check:tasks`/`check:links`/`check:secrets` 全绿。

### Scenario 2: 沙箱 EACCES 假绿拦截（`K-260`）
- **WHEN** `build:cocos` 返回 0 但 `assets/main/index.js` mtime 未更新或当日日志体量 < 100 KB / 含启动层崩溃
- **THEN** 必须判为构建失败并立即停步回报（提权非沙箱重跑或清残留编辑器），严禁继续出码或刷文书。

### Scenario 3: `cli upload` 人工确认闸停步
- **WHEN** 未收到用户明确确认「版本号 / 开发版号 / 描述 / 上传指令」
- **THEN** 停步呈报待确认清单，绝不调用 `cli upload`。

### Scenario 4: 零凭证泄漏、零越界与零预填真机项
- **WHEN** 核对 `git status -s`、`git diff` 与工具输出
- **THEN** 变更严格落在 `§4` 白名单内，`RC-01..RC-10` 与 `V4-01..V4-13` 全保持 `[待实测]`，`.env.local` 未改、无敏感凭证回显。
