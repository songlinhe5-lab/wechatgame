# 《千面拼豆》阶段 4 首发封版、合规与提审总控规划（Launch Closure Plan）

- **创建日期**：2026-12-19 · **关联任务号**：**`WXG-T-1244`**（`P4-A`）/ **`WXG-T-1338`**（`P4-B`）/ **`WXG-T-1339`**（`P4-C`）/ **`WXG-T-1340`**（Wave 2 · RC1 体验包）
- **基线提交**：`58b4c297296bf7aa6898859d475004993909fc70`（`HEAD == origin/develop`）
- **关联文档**：
  - [2026-12-14 · 1 期上线总控路线图](2026-12-14-beads-phase1-launch-roadmap.md)（阶段 4）
  - [2026-12-18 · 阶段 3 三轨解耦规划](../archive/2026-12-18-beads-phase3-three-track-plan.md)（全 9/9 包已闭环 · 2026-12-24 归档）
  - [世界观与风格总纲](../../games/beads/design/worldview-bible.md) v1.0（§8 文案语气与五问护栏）
  - [发布清单](../release/beads/release-checklist.md) · [真机验收总控单](../release/beads/wechat-device-acceptance-runbook.md)
  - [跨 IDE 协同规划法](../../my-skills/wxgame-handoff-plan/SKILL.md)

---

## 0. 已拍板核心口径（2026-12-19 用户确认：`甲 / 甲 / 甲 / 甲`）

| # | 决策项 | 拍板结果 | 对规划与白名单的影响 |
|---|---|---|---|
| **Q1** | **小程序简介双源分叉** | **甲 · `launch-prerequisites §1.5` 唯一真源** | 统一采用「同色整组归位」玩法口径（≤ 60 字，统一称「豆子 / 豆币」，禁写「金币」与「一颗一颗」），由 `P4-B` 同步覆盖 `mini-program-intro.md` |
| **Q2** | **`preflight:wechat --strict` 适配方案 A** | **甲 · 新增显式 `--scheme-a` 开关** | `check-wechat-launch-preflight.mjs` 全空广告位放行 `PASS`；非空/半截/占位/非法 JSON 仍严判 `FAIL`；不传 `--scheme-a` 时 `--strict` 原样保留给 1.1 流量主 |
| **Q3** | **阶段 4 交接包落盘节奏** | **甲 · 一次落盘总控 + 全部 3 包** | `P4-A` / `P4-B` / `P4-C` 三包硬白名单零交集，立即支持并行执行 |
| **Q4** | **工作树现存 2 处历史改动** | **甲 · 保持原样不碰（K-243）** | 不暂存不触碰 `games/beads/package.json`（`1.0.292→1.0.295`）与 `wxg-t-298-ui-golden.json`（`capturedFrom` 行），本批仅精确暂存规划/台账与 `ctx` 索引 |

---

## 1. 阶段 0 诊断与现役工程基线

| 维度 | 2026-12-19 实测基线 | 发现的缺口 / 待收敛项 |
|---|---|---|
| **研发进展** | 阶段 2（核心玩法与 2.8 感官升级）与阶段 3（全 9/9 包：`WXG-T-1329..1335` + 侧钮视觉收口 `WXG-T-1336/1337`）代码 **100% 落码并盲审 PASS** | `2026-12-14-beads-phase1-launch-roadmap.md` 勾选项与 `BACKLOG.md` 9 条已收编项待对账闭环（归 `P4-B`） |
| **包体（`check:size`）** | 主包 **`3165.4 KB`**（135 文件，距 4096 KB 红线余量 **`930.6 KB`**）；分包 `subpackages/textures` **`1559.0 KB`**（185 文件）+ `subpackages/audio` **`1407.7 KB`**（4 文件）= 分包合计 **`2966.7 KB`**；总包 **`6132.1 KB / 20480 KB`** ✅ | `release-checklist.md` 仍停在旧版 `v1.0.34 / 3201 KB` 与旧测试号/无插件状态（归 `P4-B`） |
| **资产门（`check:assets`）** | 投放件 **94 件 / `2046.0 KB` / 94 条装载路径**，孤儿 `0` / 断链 `0` / 死登记 `0` ✅ | 无 |
| **静态预检（`preflight:wechat`）** | `PASS 4 / WARN 0 / BLOCKED 2 / FAIL 0`（`appid` `wxc4****c916`、`cloud-env` `clou****5817`、`cloud-schema` 5 集合、`opendata-source` 全 `PASS`；仅 `ad-rewarded` 10 位 & `ad-interstitial` 1 位 `BLOCKED`） | 方案 A 无广告首发下需显式 `--scheme-a` 放行全空广告位（归 `P4-B`） |
| **合规与文书** | `self-audit-report-draft.md` 停在 `v1.0.271`（缺阶段 3 核查项）；缺《用户隐私保护指引》底稿、beads 首发变更日志与回滚卡 | 简介双源分叉（Q1=甲）、缺合规 HTML 报告（`P4-A`）、缺首发三份底稿与 `WXG-T-1131` 结案（`P4-B`） |
| **真机终验** | `[R]` 项分散在 `execution-card.md`、`wechat-device-acceptance-runbook.md`、`phase2-juice-device-acceptance.md` 与阶段 3 新特性 | 缺一份按玩家动线串起全部 `[R]` 项的「一次扫码跑完」RC 总卡与 6 步提审 Runbook（归 `P4-C`） |
| **工作树隔离（K-243）** | 现存 2 处历史残留未提交：`games/beads/package.json`（`1.0.292→1.0.295`）与 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（`capturedFrom`） | 全部三包均禁止触碰上述两文件，提交一律精确 `git add` |

---

## 2. 阶段 4 三包零交集解耦拓扑

| 包号 | Task ID | 轨道 / 负责端 | 核心交付物 | 硬白名单（零交集证明） | 依赖 |
|---|---|---|---|---|---|
| **P4-A** | **`WXG-T-1244`**（自 `BACKLOG` 激活） | 合规 / 宣发审计轨 · Antigravity 或具备联网检索的执行端 | 全量上屏文案 + 207 关 + 阶段 3 资产预审、五问护栏复核、敏感日期/舆情核查 → `compliance-precheck-report.html` + `compliance-precheck-summary.md` | 新增 `production/release/beads/compliance-precheck-{report.html,summary.md}`、`compliance-assets/**`；改本包 `tasks.md`/`checklist.md`（零代码/零发布四件套） | — |
| **P4-B** | **`WXG-T-1338`** | 发布工程与文书轨 · 任意执行端 IDE | `check-wechat-launch-preflight.mjs` `--scheme-a` 开关与 Vitest + 发布四件套刷新（含 Q1 简介统一）+ 新增隐私指引/变更日志/回滚卡 + 路线图/`BACKLOG.md` 9 条对账 + `WXG-T-1131` 结案 | `tools/scripts/check-wechat-launch-preflight.mjs`、`packages/framework/tests/core/wechat-launch-preflight.test.ts`、`production/release/beads/{release-checklist,self-audit-report-draft,launch-prerequisites,mini-program-intro,privacy-guide-draft,changelog,rollback-plan}.md`、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`、`production/BACKLOG.md`、本包 `tasks.md`/`checklist.md` | — |
| **P4-C** | **`WXG-T-1339`** | QA 真机终验与提审流程轨 · 任意执行端 IDE | 合并 4 份旧真机单 + 阶段 3 新特性 → 《1 期 RC 统一真机验收总卡》（`RC-01..RC-10`）+ 最终封版/VPS 上传/提审 6 步 Runbook + 3 份旧真机文档联动指针 | 新增 `production/qa/beads/device/phase1-rc-master-acceptance.md`；改 `wechat-device-acceptance-runbook.md`、`phase2-juice-device-acceptance.md`、`execution-card.md` 文首指针、本包 `tasks.md`/`checklist.md` | — |

```text
Wave 1（即刻并行 · 白名单零交集）:
  P4-A (WXG-T-1244) 合规 HTML 预审与五问护栏     ║
  P4-B (WXG-T-1338) 发布文书 + --scheme-a + 对账 ║
  P4-C (WXG-T-1339) RC 真机总卡 + 提审 Runbook   ║
                           │
Wave 2（人工与真机门）:
  盲审 PASS ──▶ 修正 P4-A 检出的 P0/P1（如有）──▶ 非沙箱 build:cocos + RC 扫码实测回填 ──▶ 软著/备案/自审手签/VPS upload → 体验版 → 人工提审
```

---

## 3. 提审 Go / No-Go 最终收口门控

1. **仓内机械门（全绿方可出 RC 封版包）**：
   - `pnpm run verify` 全绿；
   - `pnpm run preflight:wechat -- --strict --scheme-a --check-dist` 退出码 `0`（全 `PASS`）；
   - `pnpm run check:size` 达标（主包 ≤ `4096 KB`、总包 ≤ `20480 KB`）且 `pnpm run check:assets` 零孤儿/断链/死登记；
   - `P4-A` 合规预审报告 **零未关闭 P0 / P1 红线风险**。
2. **真机 RC 终验门（严守 `K-035` / `K-251`，未测恒标 `[待实测]`）**：
   - `P4-C` 总卡 `RC-01..RC-10` 中全部 **P0 阻断项**在物理真机（L-A 鸿蒙主测，缺 iOS/Android 最高判 `PASS*`）实测回填 `PASS` 并留证据；
   - `D-100` vConsole **0 条** `no ad unit id`；`TODO-SOC-06` 真实同玩好友榜实帧与拒授权兜底通过；`WCA-01` 云函数 `128MB / 5s` 与 `60% / 80%` 配额告警确认。
3. **外部资质与人工审批门（USER 独占）**：
   - 软著登记证书（全称 `千面拼豆游戏软件 V1.0`、简称 `千面拼豆`）+ ICP 与小游戏备案 + 主体认证；
   - 按最新 release `games/beads/package.json` 版本号覆写 `self-audit-report-draft.md` 打印手签；
   - 经已通 VPS 固定 IP 代理执行 `cli upload` → 设体验版内测 → **人工审批提交微信审核并发布**。

---

## 4. Wave 2 分步推进路线（RC1 体验 → 修复收口 → 最终封版提审）

> 2026-12-19 核查确认：Wave 1 仓内 3/3 包已全部盲审 PASS；`games/beads/cocos/assets/` 缺失 `.meta` = **0**；`build-cloud-gateway.mjs --check` = **24.9 KB** 就位；历史残留 `wxg-t-298-ui-golden.json` 仅 `capturedFrom` 元数据行（待还原）、`package.json` `1.0.292→1.0.295` 为真实构建号单调递增（保留续增）。

| 步骤 | 负责端 | 核心动作与边界 | 交付 / 交接包 |
|---|---|---|---|
| **Step W2-0**（并行立即） | **USER 独占** | 推进外部行政线（软著 `千面拼豆游戏软件 V1.0` / 简称 `千面拼豆` + ICP/小游戏备案 + 主体认证 + 后台定稿称名与 55 字简介）；云开发控制台锁 `game-gateway` 为 `128 MB / 5s`、开 `60% / 80%` 配额告警、核对免费环境到期（`WCA-01`） | 外部审核回执与控制台配置留档 |
| **Step W2-1**（立即启动） | **执行端 IDE**（非沙箱） | **`WXG-T-1340`**：还原 `ui-golden.json` 噪声行 + 保留 `package.json` 单调号 → 跑通 `phase1-rc-master-acceptance.md §0` 5 门预检 → 非沙箱 `pnpm --filter @wxgame/beads run build:cocos` 出 **RC1 体验包**（`K-111`/`K-260` 双指标判真）→ 出 `cli preview` 二维码并在 **USER 人工确认版本号与描述后** 经 VPS 固定 IP 执行 `cli upload` 上传开发版供设体验版 → 仅回填总卡 `§0`（`§2 RC-01..RC-10` 恒留 `[待实测]`） | `production/specs/beads-phase4-rc1-experience-build/*` |
| **Step W2-2**（体验与集中修复） | **USER 真机 + 执行端 IDE** | 扫码按 `phase1-rc-master-acceptance.md §2` 完整体验 `RC-01..RC-10` 并回填缺陷表；将真机检出问题与拍板要修的 `P4-A` P2 项（如 `R-03` 魔法药水瓶、`R-05` 教堂十字架）合并为集中修复交接包施工并盲审闭环 | 缺陷清单与后续修复单 |
| **Step W2-3**（全部修完后 · 终封提审） | **执行端 IDE + USER 人工审批** | 出最终 RC release 包 → 上传体验版复验回归并回填全部 P0 `PASS` → 用最终 `package.json` 版本号覆写 `self-audit-report-draft.md` **打印手签** → 微信后台填报 `privacy-guide-draft.md` → 挂载资质由 **USER 人工提交微信审核并发布** | 另立终封单 |

```text
[Step W2-0 · USER 行政与云保底] 软著/备案/主体/称名55字 + WCA-01(128MB/5s/告警) ──────┐
[Step W2-1 · IDE · WXG-T-1340]  清残留 → §0五门 → build:cocos → preview/人工确认upload │
                                      │                                                │
                                      ▼                                                │
[Step W2-2 · USER+IDE]          真机 RC-01..10 体验回填 → 集中修复单 & 盲审 PASS        │
                                      │                                                │
                                      ▼                                                ▼
[Step W2-3 · 终封提审]          最终 build → 复验回归全 P0 PASS → 覆写手签/隐私指引 → 人工提审发布
```
