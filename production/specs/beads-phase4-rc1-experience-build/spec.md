# Phase 4 Wave 2: 清残留与 RC1 体验包构建上传准备 Spec

- **Feature**: `beads-phase4-rc1-experience-build`
- **Task ID**: `WXG-T-1340`（阶段 4 Wave 2 首单 `W2-1`）
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（构建发包与体验准备轨 · 需非沙箱执行端 IDE）
- **Base Commit**: `028a9fbbc13c6dbf439009671b207e39792a3a8f`
- **Authoritative Sources**:
  - `production/plans/2026-12-19-beads-phase4-launch-closure-plan.md §4`（Wave 2 四步路线）
  - `production/qa/beads/device/phase1-rc-master-acceptance.md §0 / §4`（5 门预检与上传流程）
  - `production/release/beads/launch-prerequisites.md`（正式 AppID、VPS 固定 IP 与上传通道）
  - `my-skills/wxgame-minigame-bridge/SKILL.md`（CLI `preview` 与 `upload` 适配层口径）
  - `docs/architecture/control-manifest.md §15`（上传/发布高影响动作人工确认闸）
  - `memory/MEMORY.md §已知限制`（非沙箱 `build:cocos`、清残留编辑器、release 默认档）
  - `knowledge/INDEX.md`（命中条目：`K-035`、`K-111`、`K-142`、`K-156`、`K-243`、`K-251`、`K-260`）

## 1. Why

阶段 4 Wave 1 仓内 3/3 包已全部盲审 PASS，`games/beads/cocos/assets/` 缺失 `.meta` 为 0，云函数产物自检 24.9 KB 已就位。在进入「最终封版提审」前，需要先处置工作树 2 处历史残留、跑通 §0 五门预检、用非沙箱构建出 **RC1 体验包**，并产出真机预览码（以及经人工确认后上传开发版供设体验版），以便用户并行开展真机体验与后续修复收口。

## 2. What Changes

- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`：仅 `git checkout --` 还原第 7 行 `capturedFrom` 噪声元数据。
- `games/beads/package.json`：保留单调构建号 `1.0.295` 为起点，由 `build-cocos.mjs` 合法递增 `version` 字段（预计 `1.0.296`）后入库对齐。
- `production/qa/beads/device/phase1-rc-master-acceptance.md`：仅回填 `§0 发包前 5 门预检` 实测结果（`§2 RC-01..RC-10` 恒留 `[待实测]`）。
- `production/specs/beads-phase4-rc1-experience-build/{tasks,checklist}.md`：勾选并记录实证。

## 3. 执行契约与人工确认闸

### 3.1 2 处工作树历史残留处置契约
- **`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`**：规划端已核实仅第 7 行 `capturedFrom` 从 `1bb1232ea` 变为 `1d6a18111`（11 态帧数与 SHA 零变动，属 `WXG-T-1337` 复核残留）⇒ 执行 `git checkout -- games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 还原，并运行 `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts` 验证 13/13 零漂移。
- **`games/beads/package.json`**：`1.0.292 → 1.0.295` 属 `WXG-T-1337` 期间真实 release 构建单调递增 ⇒ 保持不回退，执行 `build:cocos` 自动递增后随本单提交对齐，严禁手改其他字段。

### 3.2 RC1 体验包 §0 五门预检与非沙箱构建契约
- **门 1**：`pnpm run verify` 全绿（`FAIL 0`；若有环境阻塞须如实记明，不得当 PASS）。
- **门 2**：`node tools/scripts/build-cloud-gateway.mjs --check` 通过（产物导出 `main`）。
- **门 3**：`pnpm run preflight:wechat -- --strict --scheme-a --check-dist` 退出码 `0`（全 `PASS`）。
- **门 4（非沙箱构建 + `K-260` 双指标判真）**：先 `pgrep -fl 'CocosCreator --project'` 清残留编辑器 + `pnpm run framework:sync:check` → **非沙箱**执行 `pnpm --filter @wxgame/beads run build:cocos`（默认 release 引擎分离档，⛔ 禁 `--debug`，`K-111`）；判真必须同时满足：
  1. `games/beads/cocos/build/wechatgame/assets/main/index.js` 的 `mtime` ≥ 本次构建启动时刻；
  2. 当日 `games/beads/cocos/temp/logs/cli-build-wechatgame-release.log` 体量为 **MB 级**（真构建 ~2.9 MB，非 EACCES 崩在启动层的假绿 `Done`）。
- **门 5（版本标签与包体）**：核对产物 `assets/main/index.js` 内 `version_label` 含本次 build 号且「演示版」出现 **0 次**；跑 `pnpm run check:size`（主包 ≤ `4096 KB` / 总包 ≤ `20480 KB`）、`pnpm run check:assets`（0 孤儿/0 断链/0 死登记）与 `pnpm run check:cocos-mask` 全绿。

### 3.3 真机扫码与开发版上传（含人工确认闸）
- **通道 A（立即出预览码，无需上传密钥）**：执行微信开发者工具 CLI：
  - `/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview --project "$PWD/games/beads/cocos/build/wechatgame" --qr-format image --qr-output "$PWD/temp/wxg-t-1340-rc1-preview-qr.png" --info-output "$PWD/temp/wxg-t-1340-rc1-preview-info.json"`（必须绝对路径）；若未登录或报错则如实汇报阻塞，禁止伪造成功。
- **通道 B（`cli upload` 开发版 → 体验版，高影响动作人工确认闸 · `control-manifest §15`）**：
  - ⛔ **禁止静默执行上传**。执行端必须先停步向用户展示：「实际 build 版本号（如 `1.0.296`）、拟填微信开发版版本号（如 `0.2.0`）、上传描述（如 `RC1 体验包（WXG-T-1340）`）与包体读数」。
  - 仅在用户明确回复确认后，经已通 VPS 固定 IP 代理执行 `cli upload`；未获确认则保留在「预览码就绪 + 待用户确认上传」状态结束本轮。

### 3.4 总卡 §0 回填契约
- 仅回填 `production/qa/beads/device/phase1-rc-master-acceptance.md §0` 5 门结果（含实际 build 号、主包/分包/总包 KB、mtime 与日志体量）。
- ⛔ 严禁修改 `§2 RC-01..RC-10` 任何 `[待实测]` 格（`K-035` / `K-251`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无入仓新增文件（预览二维码与 info JSON 仅落 `.gitignore` 下的 `temp/wxg-t-1340-*`）。

### 允许修改
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅限 `git checkout --` 还原第 7 行噪声）
- `games/beads/package.json`（仅限 `build-cocos.mjs` 合法递增的 `version` 字段）
- `production/qa/beads/device/phase1-rc-master-acceptance.md`（仅限回填 `§0` 5 门实测结果）
- `production/specs/beads-phase4-rc1-experience-build/tasks.md`
- `production/specs/beads-phase4-rc1-experience-build/checklist.md`

### 明确禁止触碰
- ⛔ 任何业务源码与测试（`games/beads/src/**`、`packages/framework/src/**`、`cloud/**`、`tools/**`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `production/release/beads/self-audit-report-draft.md`（版本号覆写与打印手签归最终封版 `W2-3`）
- ⛔ `production/qa/beads/device/phase1-rc-master-acceptance.md §2 RC-01..RC-10`（严禁预填 `PASS`）
- ⛔ `.env.local` 及任何本机私钥/凭证（严禁入仓、严禁在输出中打印原文）

## 5. Out of Scope（明确不做）

- ❌ 不修复 `P4-A` 检出的业务侧 P2 项（`R-03` 魔法药水瓶、`R-04` `app_slogan`、`R-05` 教堂十字架归 `W2-2` 集中修复单）。
- ❌ 不执行物理真机测试、不填写 `§2 RC-01..RC-10`。
- ❌ 不覆写自审报告版本号、不引导提前打印手签。
- ❌ 不执行微信提审或发布上线。

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常 RC1 完整构建 + 5 门全绿 + 预览码
- **WHEN** 还原 `ui-golden.json` 噪声行、非沙箱执行 `build:cocos` 且 5 门与 `cli preview` 全部成功
- **THEN** `ui-golden` 13/13 零漂移，`package.json` 版本号合法递增，产物 `version_label` 含新 build 号且「演示版」为 0 次，`mtime` 与日志体量双指标真新鲜，二维码落 `temp/wxg-t-1340-rc1-preview-qr.png`，总卡 `§0` 5 门已回填且 `§2` 仍全 `[待实测]`。

### Scenario: 沙箱 EACCES 假绿拦截（`K-260`）
- **WHEN** `build:cocos` 返回 0 但 `assets/main/index.js` 的 `mtime` 未刷新或当日构建日志远小于 MB 级
- **THEN** 必须判为构建失败并停步回报（提权非沙箱重跑或排查僵尸编辑器），严禁继续执行 `preview` / `upload`。

### Scenario: `cli upload` 人工确认闸未确认
- **WHEN** 未取得用户明确确认版本号、描述与上传指令
- **THEN** 停步输出待确认清单（版本号 / 开发版号 / 描述 / 包体），绝不调用 `cli upload`。

### Scenario: 零凭证泄漏与零越界
- **WHEN** 检查 `git diff` 与工具输出
- **THEN** 全部改动严格落在 `§4` 白名单内，`.env.local` 未改动、无完整 AppID/envId/私钥回显。
