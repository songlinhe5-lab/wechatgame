# Phase 4 P4-B: 发布文书刷新、方案 A 预检门与路线图对账 Spec

- **Feature**: `beads-phase4-release-docs-and-preflight`
- **Task ID**: `WXG-T-1338`（阶段 4 交接包 `P4-B`）
- **Target**: `beads + tools + framework-tests`
- **Orchestration Mode**: `跨域编排子包`（发布工程与文书轨 · 任意执行端 IDE）
- **Base Commit**: `58b4c297296bf7aa6898859d475004993909fc70`
- **Authoritative Sources**:
  - `my-skills/wxgame-release-checklist/SKILL.md`（发布四件套与双红线规范）
  - `games/beads/design/gdd/systems-index.md §3.9`（主包 `4096 KB` / 总包 `20480 KB` 真源）
  - `tools/scripts/check-wechat-launch-preflight.mjs` & `packages/framework/tests/core/wechat-launch-preflight.test.ts`
  - `production/release/rollback.md` & `production/release/version-strategy.md`
  - `production/plans/2026-12-19-beads-phase4-launch-closure-plan.md`（Q1–Q4=甲拍板）
  - `knowledge/INDEX.md`（命中条目：`K-035`、`K-053`、`K-111`、`K-142`、`K-174`、`K-243`）

## 1. Why

当前 `production/release/beads/` 下发布清单仍停留在旧测试号/旧包体（`v1.0.34 / 3201 KB`），自审草稿停留在 `v1.0.271`（缺阶段 3 事实核查），`mini-program-intro.md` 与 `launch-prerequisites.md §1.5` 存在简介双源分叉，缺少《用户隐私保护指引》底稿、beads 首发变更日志与回滚预案卡；同时 `preflight:wechat --strict` 尚无方案 A 无广告首发显式放行档，且 `2026-12-14` 路线图与 `BACKLOG.md` 尚有 9 条已被阶段 3 收编的旧行未对账。

## 2. What Changes

- `tools/scripts/check-wechat-launch-preflight.mjs`：新增显式 `--scheme-a` 参数与纯函数选项 `schemeA?: boolean`。
- `packages/framework/tests/core/wechat-launch-preflight.test.ts`：补充 `--scheme-a` 全套正反例断言（不削弱既有 8 用例）。
- `production/release/beads/{release-checklist,self-audit-report-draft,launch-prerequisites,mini-program-intro}.md`：刷新至 2026-12-19 实测基线并执行 Q1 简介统一。
- 新增 `production/release/beads/{privacy-guide-draft,changelog,rollback-plan}.md`：补齐首发提审必需三份底稿。
- `production/plans/2026-12-14-beads-phase1-launch-roadmap.md` & `production/BACKLOG.md`：勾销阶段 `2.8` / `3.1–3.6` 并清理 9 条已闭环旧行。

## 3. 接口、数据与数值契约

### 3.1 `check-wechat-launch-preflight.mjs` 方案 A 扩展（Q2=甲）

- **导出函数签名**：
  - `export function runWechatLaunchPreflight(options?: { rootDir?: string; envFile?: string; env?: Record<string, string | undefined>; strict?: boolean; checkDist?: boolean; schemeA?: boolean })`
- **返回对象字段**：
  - `{ ok: boolean, strict: boolean, schemeA: boolean, exitCode: 0 | 1, summary: { pass, warn, blocked, fail }, checks: Array<{ id, status, message }> }`（仅新增 `schemeA: boolean`，其余 100% 向后兼容）。
- **CLI 开关**：`--scheme-a`（输出模式行标明 `strict 发布硬门 + 方案A 无广告首发` / `dev 开发态 + 方案A`）。
- **精确判定规则（仅作用于 `ad-rewarded` 与 `ad-interstitial` 两项）**：
  - `allowed.length === 0` → 无论是否 `schemeA`，一律 `FAIL`（动态真源守卫永不关闭，K-174）。
  - `schemeA === false`（默认）→ 100% 保持原逻辑与原提示文案。
  - `schemeA === true`：
    - 环境变量未设或为空串（`!raw`）→ `PASS`，文案写明「方案 A 无广告首发显式放行（`${allowed.length}` 个逻辑位空位降级；1.1 接入流量主须撤去 `--scheme-a`）」。
    - 环境变量非空 → 先 `JSON.parse` 并校验为 plain object（非法 JSON / 数组 / 非对象 → `FAIL`）；若为空对象 `{}` → `PASS`（空映射显式放行）；若 `Object.keys(parsed).length > 0` → `FAIL`（提示「方案 A 无广告首发模式禁止非空广告位配置；若已接入流量主请撤去 `--scheme-a`」）。
  - 全部脱敏红线不变（零原文 AppID / envId / adUnitId 泄漏）。

### 3.2 简介唯一真源契约（Q1=甲）

- 以 `production/release/beads/launch-prerequisites.md §1.5` 玩法口径（「同色整组归位」+「暖木工坊 / 珠面台垫装扮 / 咪豆陪伴」；统一称「豆子 / 豆币」，禁写「金币」「一颗一颗」「共 X 款」等，严格 **≤ 60 字**）为唯一真源，同步刷新 `mini-program-intro.md` §2/§3/§4/§5/§8/§9。旧版本按 `K-053` 移入留档段标明作废，不静默删除史证。

### 3.3 发布四件套与 3 份新增底稿（实测基线真源）

- **统一实测包体数据（2026-12-19 现包）**：主包 **`3165.4 KB`**（135 文件，距 `4096 KB` 红线余量 **`930.6 KB`**）；`subpackages/textures` **`1559.0 KB`**（185 文件）+ `subpackages/audio` **`1407.7 KB`**（4 文件）= 分包合计 **`2966.7 KB`**；总包 **`6132.1 KB / 20480 KB`**；`check:assets` 投放件 94 件 / `2046.0 KB` / 孤儿 0 / 断链 0 / 死登记 0。
- `release-checklist.md`：刷新 §1.1/§1.2/§7；§6.1 结案 `WXG-T-1131`（P-1/P-2 已修、P-3 永禁接线上远端、P-4 首发不上改走 P-5 微信数据助手零代码基线）；§7 **保持 `NO-GO`** 直到软著备案 + 真机 RC 终验 + 合规 P0/P1 清零 + 隐私指引提审（K-035）。
- `self-audit-report-draft.md`：核查依据表补齐阶段 3（咪豆首摸 5 豆、5 款台垫、4 款匠艺珠面、16 枚印章、每日备料单及无广告位级守卫）零付费/零广告/零额外隐私事实；版本号注明「打印签署前以最新 release 的 `games/beads/package.json` 现值覆写」。
- `launch-prerequisites.md`：刷新 §0/§1.1/§1.2/§1.4/§2（正式 AppID `wxc4****c916` 已就位、Cocos 引擎插件已授权、云开发 `clou****5817` 已开通、VPS 固定 IP 上传已通；未闭 = 软著 + ICP/小游戏备案 + 主体认证 + 提审）。
- **新增** `privacy-guide-draft.md`：微信后台《用户隐私保护指引》填写底稿（仅 OpenID + 云同步游戏进度 + 可选玩家昵称经 `msgSecCheck` + 可选好友榜 `scope.WxFriendInteraction`；明确不采手机号/位置/相册/麦克风/广告 ID；标注以官方入口为准）。
- **新增** `changelog.md`：`[1.0.0-rc]` 首发变更日志（分「玩家版」与「开发者版」，遵 `wxgame-release-checklist §3`）。
- **新增** `rollback-plan.md`：填妥版首发回滚预案卡（引用 `production/release/rollback.md`，明确版本回退 vs `remoteConfig.cloudSync` Kill Switch 降级、`META_SAVE_VERSION=3` 存档兼容性矩阵与演练判据）。

### 3.4 路线图与 `BACKLOG.md` 对账

- `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`：勾选 `2.8`、`3.1–3.6` 并标注对应闭环单号（`WXG-T-1329..1337`），刷新顶部工程基线至 `3165.4 KB / 6132.1 KB / verify 27/27`。
- `production/BACKLOG.md`：移除已被阶段 3 `WXG-T-1329..1335` 完整收编闭环的 **9 条记录**：`WXG-T-1224`、`WXG-T-1225`、`WXG-T-1226`、`WXG-T-1227`、`WXG-T-1234`、`WXG-T-1235`、`WXG-T-1236`、`WXG-T-1237`、`WXG-T-1243`（注意 `WXG-T-1244` 已由规划批迁出，勿重复动它）；跑 `pnpm run check:tasks` 确认无孤儿、最大号锚点不回退。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `production/release/beads/privacy-guide-draft.md`
- `production/release/beads/changelog.md`
- `production/release/beads/rollback-plan.md`

### 允许修改
- `tools/scripts/check-wechat-launch-preflight.mjs`
- `packages/framework/tests/core/wechat-launch-preflight.test.ts`
- `production/release/beads/release-checklist.md`
- `production/release/beads/self-audit-report-draft.md`
- `production/release/beads/launch-prerequisites.md`
- `production/release/beads/mini-program-intro.md`
- `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`
- `production/BACKLOG.md`
- `production/specs/beads-phase4-release-docs-and-preflight/tasks.md`
- `production/specs/beads-phase4-release-docs-and-preflight/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/src/**`、`packages/framework/src/**`、`systems-index.md §3`
- ⛔ 工作树既有历史改动 `games/beads/package.json` 与 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（Q4=甲，K-243）
- ⛔ `production/qa/beads/**` 与 `production/release/beads/wechat-device-acceptance-runbook.md`（归 `P4-C`）
- ⛔ `production/release/beads/compliance-*`（归 `P4-A`）

## 5. Out of Scope（明确不做）

- ❌ 不执行真机扫码实测或改写真机实测回填表（归 `P4-C`）。
- ❌ 不产出 HTML 合规审计报告（归 `P4-A`）。
- ❌ 不修改任何游戏运行时代码、冻结数值或 `package.json` 版本号。
- ❌ 不操作微信公众平台后台或执行上传/提审。

## 6. 验收场景（WHEN / THEN）

### Scenario: `--strict --scheme-a` 全空或空对象 `{}` 广告位
- **WHEN** `WECHAT_APPID`、`WECHAT_CLOUD_ENV_ID` 合规且 `WECHAT_AD_UNIT_IDS_JSON` 与 `WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON` 均为空或 `{}`，并传 `strict: true, schemeA: true`
- **THEN** 两项均返回 `PASS`（文案含「方案 A 无广告首发显式放行」），`exitCode === 0` 且零原文密钥泄漏。

### Scenario: `--scheme-a` 下出现非空配置 / 占位 / 非法 JSON
- **WHEN** `schemeA: true` 且任一广告位变量含非空键（如 `{"fail-continue":"adunit-1"}`）或非法 JSON / 数组
- **THEN** 对应项返回 `FAIL` 且 `exitCode === 1`，提示撤去 `--scheme-a` 或修复配置。

### Scenario: 不传 `--scheme-a` 时保持 1.1 严门
- **WHEN** `strict: true` 且 `schemeA` 为 `false`/省略、广告位为空
- **THEN** 两项仍返回 `BLOCKED` 且 `exitCode === 1`（既有行为零回归）。

### Scenario: 文书对账与预算门禁
- **WHEN** 完成 4 改 3 新发布文档及路线图/`BACKLOG.md` 对账
- **THEN** `mini-program-intro.md` 采用版严格 ≤ 60 字且含「同色整组归位」、零「金币/一颗一颗」；`check:tasks`、`check:links`、`ctx` 预算校验全绿（无新增文件超 8,000 tok）。
