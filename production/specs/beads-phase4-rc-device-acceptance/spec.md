# Phase 4 P4-C: 1 期 RC 统一真机验收总卡与提审 Runbook Spec

- **Feature**: `beads-phase4-rc-device-acceptance`
- **Task ID**: `WXG-T-1339`（阶段 4 交接包 `P4-C`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（QA 真机终验与提审流程轨 · 任意执行端 IDE）
- **Base Commit**: `58b4c297296bf7aa6898859d475004993909fc70`
- **Authoritative Sources**:
  - `my-skills/wxgame-qa-gates/SKILL.md`
  - `production/release/beads/wechat-device-acceptance-runbook.md`（云/好友榜/广告降级/性能既有总控）
  - `production/qa/beads/device/2026-12-14/execution-card.md`（`D-96..D-105`）
  - `production/qa/beads/phase2-juice-device-acceptance.md`（`JV-2` 2.8 全阶段终验卡）
  - `production/qa/beads/device-walkthrough.md`（核心与设备 Matrix 既有口径）
  - `memory/MEMORY.md`（L-A 鸿蒙 HDC base64 `.jpeg` 截图配方与非沙箱 `build:cocos` 限制）
  - `production/plans/2026-12-19-beads-phase4-launch-closure-plan.md`（Q1–Q4=甲）
  - `knowledge/INDEX.md`（命中条目：`K-035`、`K-044`、`K-111`、`K-198`、`K-243`、`K-250`、`K-251`、`K-259`、`K-260`）

## 1. Why

当前真机 `[R]` 验收项分散在 4 份旧文档中（且均早于阶段 3 与 `WXG-T-1336/1337` 侧钮切图收口）。在提审封版窗口需要一份**按玩家动线串起全量阶段 `[R]` 项、约 30 分钟一次扫码可跑完**的《1 期 RC 统一真机验收总卡》以及 6 步最终封版/VPS 上传/提审 Runbook，同时确保所有历史实测行与旧判据表完整保留不丢失。

## 2. What Changes

- 新增 `production/qa/beads/device/phase1-rc-master-acceptance.md`（严格控量 ≤ 6,500 tokens，远低于 `ctx` B 门 `8,000`）。
- 最小改动 3 份既有真机文档文首：各增加 1–2 行指向 `phase1-rc-master-acceptance.md` 的汇总承接指针（`wechat-device-acceptance-runbook.md` 顺带在 §0 预检命令示例补注 `--scheme-a` 与 `10 激励 + 1 插屏` 说明），**绝不删改任何历史实测行或旧判据表**。

## 3. 文档结构与判据契约

### 3.1 `production/qa/beads/device/phase1-rc-master-acceptance.md` 必含章节

1. **`§0 发包前 5 门预检`**：
   - `pnpm run verify` 全绿；
   - `node tools/scripts/build-cloud-gateway.mjs --check`（产物导出 `main`）；
   - `pnpm run preflight:wechat -- --strict --scheme-a --check-dist`（方案 A 无广告首发显式放行）；
   - **非沙箱** `pnpm run build:cocos`（默认即 release 档，判例 `K-111`；以产物 mtime + 当日日志体量双指标判真，判例 `K-260`）；
   - 核对产物 `version_label` 无「演示版」字样且 `pnpm run check:size` 达标（主包 ≤ `4096 KB` / 总包 ≤ `20480 KB`）。
2. **`§1 设备矩阵与取证通道`**：
   - 主测：`L-A` 华为鸿蒙（HarmonyOS NEXT `CHZ-AL00`，无 ADB，仅 `hdc`；**必须用 base64 拉取 `.jpeg`**，禁 `hdc file recv` 防 64 KiB 截断坑）；
   - 覆核位：iOS / Android（缺机时对应结论上限为 `PASS*`）；
   - ⛔ 模拟器读数严禁代替真机判据（`K-044`）。
3. **`§2 30 分钟按动线一次跑完真机清单（RC-01 ~ RC-10）`**（全部实测格强制为 **`[待实测]`**）：
   - `RC-01` 冷启首屏、双分包（`textures` + `audio`）加载与弱网回退（承接 `D-103..105`）；
   - `RC-02` 主菜单、厚木侧钮/关闭叉视觉与镇店猫「咪豆」首摸 5 豆互动（承接 `WXG-T-1334..1337`）；
   - `RC-03` 装扮馆「珠面 | 台面垫」双页签分页、5 款低饱和台垫与 4 款匠艺珠面双档切换及音振差异（阶段 3）；
   - `RC-04` 对局核心循环、2.8 打击/飞行/心流四阶连击/飞钟/300ms 亚麻卷帘与 `reduceMotion` 退化（承接 `JV-2`）；
   - `RC-05` 小喇叭外放听检：7 条新真采样 + `sfx_timeup`（`WXG-T-1185`）+ 组内换锚静默（`WXG-T-1188`）+ WebAudio 首响静音预热（`K-259` / `K-250`）；
   - `RC-06` 结算、工坊日历/每日备料单双页签、展厅/16 枚手艺印章双页签、海报分享与杀进程续进；
   - `RC-07` 开放数据域好友榜 `TODO-SOC-06`（真实同玩好友实帧 + 拒授权 `wx.openSetting` 兜底 + KV ≤ 1KB）；
   - `RC-08` 微信云开发闭环（`boot.sync`、`doc.batchSave`、公告热更、远端开关、昵称 `msgSecCheck` 放行/拦截、断网降级，承接 `D-96..99` & runbook §1.2–1.5）；
   - `RC-09` 方案 A 无广告空位降级与调试后门清零（vConsole **0 条** `no ad unit id`、无复活/2×/换任务广告钮、设置页无「导入」与 debugInfo，承接 `D-100..102`）；
   - `RC-10` 大盘性能与倒计时校准样本（32×32~48×48 缩放帧率 `TODO-DEV-01/02`、`ShellPerfProbe` 读数、首通 `t_act` 样本承接 `TODO-DEV-03`）。
4. **`§3 P0 阻断线 vs P1 观察线与缺陷登记表`**：
   - 明确哪些 `FAIL` 直接判 `NO-GO`（如崩溃/白屏/存档丢失/`D-100` 噪音/调试后门泄漏/`msgSecCheck` 故障/好友榜崩），哪些可判 `CONCERNS` 带单放行；附标准 Bug 登记模板。
5. **`§4 最终封版、VPS 上传与提审 6 步 Runbook`**：
   1. 非沙箱 `pnpm run build:cocos` 出 RC 包并核对 `check:size` 与产物 mtime；
   2. 按最新 `games/beads/package.json` 版本号覆写 `self-audit-report-draft.md` 打印手签；
   3. 核对云函数 `128 MB / 5s`、`60% / 80%` 配额告警与 15 天到期策略（`WCA-01`）；
   4. 经已通国内轻量 VPS 固定 IP 代理执行 `cli upload` 上传开发版；
   5. 在微信后台设为体验版并按 `RC-01..RC-10` 扫码实测回填证据；
   6. 人工登录微信公众平台挂载软著/备案/自审报告/隐私指引并提交审核发布。

### 3.2 旧文档联动指针契约

- 在以下 3 份文档文首各自添加 1–2 行汇总承接提示，指向 `production/qa/beads/device/phase1-rc-master-acceptance.md`：
  - `production/release/beads/wechat-device-acceptance-runbook.md`（并顺带在 §0 预检命令示例补注 `--scheme-a` 与 `10 激励 + 1 插屏` 说明，修正原 `9 激励 + 1 插屏` 滞后计数）
  - `production/qa/beads/phase2-juice-device-acceptance.md`
  - `production/qa/beads/device/2026-12-14/execution-card.md`
- ⛔ 禁止删改上述 3 份文档的任何历史实测记录、编号或判据表。
- ⛔ 全文所有未实测格一律强制写 **`[待实测]`**，禁止预填 `PASS` 或模拟数据（`K-035` / `K-251`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `production/qa/beads/device/phase1-rc-master-acceptance.md`

### 允许修改
- `production/release/beads/wechat-device-acceptance-runbook.md`
- `production/qa/beads/phase2-juice-device-acceptance.md`
- `production/qa/beads/device/2026-12-14/execution-card.md`
- `production/specs/beads-phase4-rc-device-acceptance/tasks.md`
- `production/specs/beads-phase4-rc-device-acceptance/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.ts` / `.js` / `.mjs` 代码与测试文件
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `production/release/beads/{release-checklist,self-audit-report-draft,launch-prerequisites,mini-program-intro,privacy-guide-draft,changelog,rollback-plan,compliance-*}.md`（归 `P4-A` / `P4-B`）
- ⛔ 工作树既有历史改动 `games/beads/package.json` 与 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（Q4=甲，K-243）

## 5. Out of Scope（明确不做）

- ❌ 不执行真机扫码测试，不伪造或预填任何 `PASS` / 帧率 / 截图数据。
- ❌ 不执行 `build:cocos`、`cli upload` 或任何微信后台操作。
- ❌ 不修改 `release-checklist.md` 或合规报告（归 `P4-B` / `P4-A`）。

## 6. 验收场景（WHEN / THEN）

### Scenario: 全部 10 个 RC 区块无遗漏映射
- **WHEN** 审阅 `phase1-rc-master-acceptance.md`
- **THEN** 完整涵盖 `RC-01..RC-10`、发包前 5 门预检、鸿蒙 `hdc` base64 截图配方、P0/P1 阻断线与 6 步提审 Runbook，所有旧真机关键项（`D-96..105`、`JV-2`、`1185/1188`、`TODO-SOC-06`、`TODO-DEV-01..03`、`WCA-01`）均有明确承接编号。

### Scenario: 零预填 PASS 守卫（`K-035` / `K-251`）
- **WHEN** 检查新总卡实测结果列
- **THEN** 全部实测项均为 `[待实测]`，无任何未经物理机取证的 `PASS` 或编造读数。

### Scenario: 联动指针最小化与预算门禁
- **WHEN** 检查 3 份旧真机文档的 diff 与仓内门禁
- **THEN** 旧文档仅增加文首指针（及 runbook §0 注释校正），历史行零丢失；新总卡 ≤ 6,500 tokens；`check:links`、`check:tasks` 与 `ctx` 预算校验全绿。
