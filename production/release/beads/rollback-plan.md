# 首发回滚预案卡 · 千面拼豆（beads）

> 填妥版首发回滚预案（WXG-T-1338 / P4-B，2026-12-19）。通用方法与模板引用 `production/release/rollback.md`；版本策略引用 `production/release/version-strategy.md`；门控引用 `production/release/beads/release-checklist.md`。
> 平台侧能力（版本回退 / 撤回 / 灰度回撤等）**以微信公众平台与[官方文档](https://developers.weixin.qq.com/minigame/dev/guide/)为准**，本卡不编造平台操作细节。

## 0. 卡片头

| 项 | 值 |
|---|---|
| 游戏 | 千面拼豆（beads，微信小游戏） |
| 版本 | 首发候选 `1.0.x`（⚠ 提审前按最新 release 产物 `version_label` 与 `games/beads/package.json` 现值回填；本批不改包，K-243） |
| 填表日 | 2026-12-19 |
| 负责人 | 决策 `USER` ｜ 操作 `OPS` ｜ 取证 `ENG` ｜ 验收 `QA` |
| 现状 | **预案（首发前）**；真机 RC 终验未跑、未提审发布（`release-checklist.md §7` 维持 `NO-GO`） |

## 1. 三种「回滚」先分清（同 `rollback.md §0`）

| 类型 | beads 适用性 |
|---|---|
| **A 版本回退** | 退回上一个线上版本；实际能力（能否回退、层级/时限/是否重审）以 mp 后台为准 |
| **B 修复版（主路径）** | 不回退版本，直接发一个修复版；无资源热更（`version-strategy.md §5`），更新一律走「重建 → 提审 → 发布」 |
| **C 存档回滚** | 处理新档不被旧包识别的风险，见 §4（`META_SAVE_VERSION = 3`） |
| **D 云端降级（本作新增）** | 不走发版：经云开发 `config` 集合热调 `remoteConfig.cloudSync`（Kill Switch）与 `announcements` 公告，见 §3 |

## 2. 触发条件（beads 本地化，判据同 `rollback.md §1`）

**Blocker（立即升级 USER 决策）**
- B-1 启动白屏 / 卡加载 / 黑屏无法进入主界面；
- B-2 高频崩溃（显著高于基线）；
- B-3 存档破坏：更新后进度 / 豆币 / 装扮 / 印章被清空或反复重置；
- B-4 审核或合规问题导致下架 / 被要求整改；
- B-5 主流程阻断（如某关必然无法通关、每日挑战无法结算）。

**非 Blocker（优先修复版）**：局部机型适配异常、文案/显示错误、不影响进度与通关的 bug。

## 3. 手段矩阵（按代价从低到高）

| 手段 | 做法 | 生效范围 | 风险 / 限制 | 证据 |
|---|---|---|---|---|
| **D1 云同步 Kill Switch（最快，无需发版）** | 云开发控制台 / 网关 `config` 集合修改 `cloudSync.mode`：`full` → `readonly`（只读不写云，本地照常存）或 `disabled`（完全停用云同步）；可同时收紧 `maxCallsPerSession`（4–500）、放宽 `debounceMs`（5000–300000 ms）、`minSyncIntervalMs`（3000–120000 ms） | 下次冷启 `boot.sync` 取回新 `config` 后生效（服务端 warm cache 按 TTL 刷新） | 仅能停云同步与调频率，不能修代码缺陷；本地存档不丢（`flushNow()` 拦截上传，本地 dirty 保留） | `games/beads/src/game/cloud-sync.ts::parseCloudSyncPolicy`（读 `remoteConfig['cloudSync']`；非法/缺失 fail-open 为 `'full'`）；`flushNow()` 在 `mode !== 'full'` 时返回 `false`、零云调用；`onQuotaGuardTriggered` 触发会话预算提示 |
| **D2 公告热更** | 修改云开发 `announcements` 集合条目（`boot.sync` 拉取） | 下次冷启/同步生效 | 只做告知与安抚，不改行为 | `cloud/gateway/src/router.ts`（`boot.sync` 聚合 `config` + `announcements`）；首版本地公告随包 `announcements.ts` |
| **B 修复版（主路径）** | 修代码 → `build:cocos`（默认 release 引擎分离档，K-111）→ `cli upload` → 提审发布 | 发版后全量 | 需重新审核；修复期间玩家看到的是线上问题 | `version-label` 版本腿递增；`release-checklist.md §2/§4` |
| **A 版本回退（最后手段）** | 以 mp 后台支持的形式退回上一版本 / 暂停放量 | 以平台能力为准 | **存档倒退风险（§4）**：已写入 `version=3` 的玩家被旧包读到会重置为出厂档；需提前公告 | 平台后台操作留痕 + 回退后抽机复验 |
| **下架** | 整款下架 | 全量 | 最重，只在合规/安全致命问题时考虑 | USER 书面决定 |

> 决策优先序：**D1/D2（止血）→ B（修复）→ A（仅当必须）**。任何 D1 改动都要记录「改哪项、旧值、新值、操作人、时间」到发布记录。

## 4. 存档兼容性矩阵（`META_SAVE_VERSION = 3`）

真源：`games/beads/src/game/meta-save-schema.ts`（`META_SAVE_VERSION = 3`、`META_MIGRATIONS[1]` v1→v2、`META_MIGRATIONS[2]` v2→v3、`normalizeBeadsMeta`）；加载器：`packages/framework/src/core/save/save-manager.ts::SaveManager.load()`。

| 场景 | 行为 | 玩家影响 |
|---|---|---|
| 存档 `version == 3` | 正常读取，合并默认字段 | ✅ 无损 |
| 存档 `version == 2` | 自动迁移 `META_MIGRATIONS[2]`（补 `dailyClearedDate` / `dailyStreak` / `dailyBestScore`）后读 | ✅ 无损 |
| 存档 `version == 1` | 链式迁移 v1→v2→v3 | ✅ 无损 |
| 阶段 3 新字段缺失（`cat*` / `unlockedStampIds` / `dailyPrep*` 等） | 扁平追加不升版，`normalizeBeadsMeta` 回落默认（空串 / 0 / 空数组 / `false` / `-1`） | ✅ 无损 |
| 字段脏 / 越界 | `normalizeBeadsMeta` 逐字段降级清洗，不抛错，必要时回写 | ✅ 不崩 |
| **存档 `version > 3`（旧包读到新档）** | `SaveManager.load()` 判 `current > version` ⇒ **重置为出厂档**（`wasReset = true`），不解析未知字段 | ⚠️ **进度清空** —— 回滚到旧包的隐藏代价 |
| 无 `version` / 无法识别 / 迁移函数缺失 | 重置为出厂档 | ⚠️ 清空（仅异常档） |

**云同步合并（`mergeBeadsMeta`）**：字段级 CRDT（集合并集、每日计数按日取新/同日取大、昵称按较新一端等）⇒ 正常两端不同步进度不互相覆盖；但**回滚重置后若立即上传，重置档会覆盖云端档**，因此回滚场景下应先做 §3 D1（`readonly` / `disabled`）再评估。

**发布纪律（前置防线，同 `rollback.md §3.4`）**：
1. 任何存档 schema 变更必须提供正向迁移 + 注册 `META_MIGRATIONS[n]`（漏注册 = 整档回落）；
2. 破坏性变更提 MAJOR 并在 `changelog.md`「存档兼容性」段显式标注；
3. 发版前注入「高版本存档」做降级测试（`release-checklist.md §3` 门控）；
4. 禁止「新版本读旧档直接重置」；降级路径只服务未知/损坏档。

## 5. 决策人与流程（同 `rollback.md §4`）

1. 发现人（QA / OPS / 玩家反馈）立即上报并留证（机型、时间、现象、是否可复现）；
2. `ENG` 初判级别（B / 非 B）与是否命中 D1/D2 止血条件；
3. `USER` 批准动作（D1 立即、或发修复版、或回退）；
4. `OPS` 执行并记录操作时间线；`ENG` 取证（日志 / 代理 / 云开发控制台读数）；`QA` 抽机复验；
5. `OPS` 在 24h 内输出复盘：触发原因、影响面、止损时点、后续防复发项。

时效目标（建议，同 `rollback.md §4.3`）：Blocker 判定 ≤ 1h，止血动作（D1/公告）≤ 2h，修复版提交 ≤ 24h。

## 6. 演练判据（上线前必做项，K-035 不假绿）

| # | 演练 | 判据（PASS 条件） | 状态 / 证据 |
|---|---|---|---|
| R-1 | **云同步 Kill Switch 热调** | 云端 `cloudSync.mode` 改 `disabled`（或 `readonly`）后冷启：`boot.sync` 仍可拿 config，`flushNow()` 拦截上传、零云写；本地改进度仍落盘；改回 `full` 后恢复同步 | ⚠ **待演练**（需真机 + 云环境；`release-checklist.md §6.2` 第 4 项） |
| R-2 | **高版本存档降级** | 注入 `version: 4`（及无 version / 脏字段）存档：启动不崩、不卡死、按设计降级；`version: 1/2` 迁移后数据无损 | ⚠ **待真机复核**（Node 侧由 `meta-save-schema` 相关单测覆盖，真机按 `release-checklist.md §3` 门控） |
| R-3 | **回退 / 撤回能力核对** | 在 mp 后台确认当期是否支持版本回退、可回退层级、是否重审，并记入本节 | ⚠ **待 USER 在后台核对**（以官方为准） |
| R-4 | **公告热更** | 修改 `announcements` 集合后冷启可见新公告；断网回退本地随包公告 | ⚠ **待演练**（云环境已开通） |
| R-5 | **抽机复验脚本** | 回滚/止血后抽 1 Android + 1 iOS 复跑启动与存档检查 | ⚠ 待 RC 阶段随 `release-checklist.md §3` 执行 |

> 规则：R-1..R-5 任一未落 PASS 前，本卡状态保持「预案」，不得在发布记录中宣称已具备可执行回滚能力。

## 7. 与其它文档的关系

- `production/release/rollback.md`：通用回滚方法、决策流程与模板正本；
- `production/release/version-strategy.md`：SemVer、热更边界（无热更）、变更日志规范；
- `production/release/beads/release-checklist.md`：§3 真机门控、§5 上线、§6.2 `cloudSync` 热调与熔断验证；
- `production/release/beads/changelog.md`：每次发版的「存档兼容性」强制段；
- 代码真源：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/cloud-sync.ts`、`packages/framework/src/core/save/save-manager.ts`、`cloud/gateway/src/router.ts`。

## 8. 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v1.0 | 2026-12-19 | 初版填妥（P4-B / WXG-T-1338）：引用 `rollback.md`；新增云同步 Kill Switch（`remoteConfig.cloudSync` mode/debounceMs/minSyncIntervalMs/maxCallsPerSession）与 `META_SAVE_VERSION=3` 兼容矩阵、演练判据 R-1..R-5 |
