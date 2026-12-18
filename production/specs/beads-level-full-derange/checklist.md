# Checklist: 25 关非全错豆重新生图配色预审（Figma AI · Stage A）

> 关联：`production/specs/beads-level-full-derange/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1326`（v2 修订）

## 1. 契约与白名单
- [x] 只新增提案目录 `levels-full-derange-regen-20261217/**` 与 `temp/beads-full-derange-1326/**`；仅改本交接包与台账
- [x] `games/beads/design/levels/singles/*.json`、`chapters/manifest/face-review/levels-data/测试/金样/工具/源码` 全部零改动；`docs/architecture/ui-architecture-beads.md` 仅 §12 保留 `spec.md §4` 明文唯一例外的一条 `2092ceaaa` Stage B 复原登记行（满足 `pre-commit` 金样机械门，其余部分零改动）
- [x] 25 关 Prompt 均含：题材不变、纯黑 `#000000` 背景与 76%×74% 留白、平涂无描边/无渐变/无高光/无透明、单色 15%–35%（主色≤35%）、C 色 HEX/色码（与 `stats.paletteCodes` 一一对应）、`prompt-tier-spec §4` 自检（25/25 审计脚本 PASS）
- [x] 配色未引入新色板文件，保持该关当前色板体系与 C（25/25 `C === paletteCodes.length === refined_metrics.c === specC`，含 `L00121` 沿用 demo `16` 与 `L00150` 保 5 色）；T0/T1 近色对 ΔE≥28、全档≥22
- [x] 25 关各有 1 份锁定候选 PNG + 豆面预览 PNG + `.stats.json`，stats 数值来自真实量化与 `pattern-legibility`（非手填）
- [ ] 候选逐关满足：`C` 与清单一致、`N` 在档位区间、`parts===1`、`soloPattern===0`、`maxShare≤45%`、legibility fails 不高于旧基线（实测 **9/25** 全量达标：`L00002/00067/00069/00076/00094/00121/00132/00156/00166`；**16/25** 已试 3 轮变体仍未全量达标，已标 `待用户决断`：`L00004` 主色 `45.7% > 45%` + `T2+T3`，其余 15 关新增 `legibility fails`；25/25 均已实现 `C` 不变、`N∈档位区间`、`parts===1`、`soloPattern===0`）
- [x] 不达标候选已回炉/递增版本；失败 ≥3 轮或不可解关已标 `待用户决断` 并写明原因
- [x] 未用 Token Plan、未触碰 `.scene/.prefab/.meta`、未使用 `Math.random()`
- [x] **拍板门**：Stage A 完成后已停下；未改 `singles`、未跑 bot/levels:sync、未启动 Stage B

## 2. 工程红线（L1–L5）
- [x] L1：未编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：未改 `packages/framework/src/core/**` 与 `games/beads/src/**`
- [x] L4：脚本/数据未用 `Math.random()`；确定性量化
- [x] L5：未改渲染/UI 状态代码；未改冻结常量/门限

## 3. 自动化门禁与自检
- [x] 逐批 stats 不变量脚本检查通过（25/25 均有记录）
- [x] `pnpm run check:tasks` 通过
- [x] `pnpm run check:links` 通过
- [x] `pnpm run verify` 27/27 PASS（无 SKIP/FAIL 未说明）
- [x] `git status --short` 仅白名单文件；无未追踪废稿落入 `singles/`、`tools/`、`src/`

## 4. 视觉 / 预览产物
- [x] `contact-sheet.html` 自包含离线可开，覆盖 25 关原图 vs 新候选 + 豆面预览 + 主色占比前后对比 + 状态徽章
- [ ] 目视复核：25 关主题仍可辨认、色块厚实连续；其中 9 关全量达标，16 关因 AI 矢量量化仍有 `T1–T4` 碎块/细丝或主色 `>45%` 已如实标 `待用户决断`（未硬凑通过）
- [x] `README.md` 顶部含 25 关达标统计、待决断清单、候选索引与「待用户拍板」栏
- [x] 未手改/伪造任何生成图、stats、legibility 判读

## 5. 收尾闭环（Stage A，等待拍板）
- [x] 本交接包 `tasks.md` 已勾选完成项，`checklist.md` 已回填
- [x] `production/TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1326` 进度（仍为规划/预审阶段，不改业务状态）
- [x] 输出工具调用清单 + 交付卡（contact-sheet 路径、达标/待决断清单）
- [x] 明确提示用户「请拍板新图；确认后才开 Stage B 写盘/全错豆/bot/门禁/金样」，并等待用户指令

## 6. Stage B（2026-12-18 用户拍板放行 · 仅 15 关采用项）

> 用户拍板：采用新图 15 关 / 待定 10 关 / 保持原图 0 关，留档 `temp/beads-full-derange-1326/user-decisions.json`；随后用户令「仅对 15 关采用项启动 Stage B」并裁定 7 关带 `legFails` 候选「写盘前结构精修」。10 关待定 `singles` 未动。

- [x] 范围：仅 `L00067 L00069 L00075 L00076 L00094 L00096 L00121 L00132 L00134 L00147 L00150 L00156 L00166 L00176 L00202` 写盘；`L00001 L00002 L00004 L00022 L00024 L00035 L00042 L00051 L00058 L00064` 零改动
- [x] 7 关结构精修清空 `T1–T4`（`L00075/L00096/L00134/L00147/L00150/L00176/L00202`），且 `fails=[]`、`parts=1`、`solo=0`、C 不变；精修变更日志留在 `temp/beads-full-derange-1326/`
- [x] 15 关全错豆写盘：`derangeCell full` → `misplaced`，`M=N=225/264/260/221/285/280/258/243/523/228/288/264/261/391/253`、`F=0`、K-222 守恒、零固定点
- [x] 编码正确：`artkal-s` 带 `palette/paletteCodes`；`L00121` 走 demo 色板 16（无 `palette` 字段，字符 `1/2/4/7`）
- [x] 门禁修正：`L00067` 225→224 减 1 珠（消 DI 与 L00103 并列）；`L00134` `S122→S143`、`L00166` `S139→SE05`（消 ΔE<22/<28 硬闸色对）；`L00134` 精修 Ceff 7.03、maxShare 25.05%（≤28%）
- [x] `beads-bot --patch` 15/15 `cleared=true`、`blockers=[]`（日志 `temp/beads-full-derange-1326/stage-b-bot/`）
- [x] `pnpm run levels:sync` + `pnpm run framework:sync` 生成 `levels-data.ts` 并同步 Cocos 镜像（`framework:sync:check` 通过）
- [x] `face-review.json` 15 关置 `refined` 并追加 `【重绘 WXG-T-1326 Stage B 2026-12-18】` 备注；其余 192 关未改
- [x] 已知软 WARN 如实记录：`L00147` 精修后 maxShare 50%（仍满足全错豆 F=0）；`L00150` 40.97%、`L00166` 41.38% 且 N=261>T0 软目标 240；门禁⑪ 存量 WARN 136 关与门禁⑧ 存量 WARN 33 关为仓库存量，非本次新增硬违规
- [x] 工程红线：未改 `packages/framework/src/**`、`games/beads/src/**`（`levels-data.ts` 生成物除外）、测试、金样、工具、冻结常量；10 关待定与其余关卡未动
- [x] 门禁：`levels:check` OK；定向 vitest（`difficulty/level-flow-quality/powerups-account`）51/51 PASS；`pnpm run verify` 27/27 PASS；`check:tasks` / `check:links` PASS
- [ ] 用户复核新豆面：15 关已在 `face-review.json` 置 `refined` 待目视确认，确认后按 SOP 转 `confirmed`

## 7. Stage C（2026-12-18 用户令 · 全库错豆独豆程序化修复）

> 用户令「现在正位独豆都暂不处理，程序性修正错豆独豆」，范围确认选「全库 106 关一起修」。目标 `pattern` 零改动。

- [x] 全库扫描：207 关 `misplaced` 8邻独豆 → 106 关共 198 颗（错豆孤立 197 + `L00035` 正确位孤珠 1；全错豆 101 + 非全错豆 5）
- [x] 程序化修复：106 关错豆独豆清零（仅错位珠换色、K-222 守恒、mask/目标盘零改、全错豆 M=N/F=0 保持）；修复后全库错豆孤立=0，仅 `L00035` 保留 1 颗正确位孤珠（`M_max=554` 固定点约束，正位独豆暂不处理）
- [x] 特例：`L00035` 仅修 1 颗错豆独豆，M 保持 554（保留 1 颗正确位孤珠）；`L00067` 原无独豆仅因 DI 并列修正换 2 格；合计 107 关、364 格换色；`misplaced-assembler` 全过（含 `M_max` 守恒）
- [x] 门禁⑥ DI 并列：`L00030` G21→22、`L00028` G49→50、`L00067` G22→23、`L00099` G37→38，全库 DI 唯一
- [x] 门禁⑫ 跃迁硬闸：`L00176` 采用候选 `(8,18)↔(15,22)`，bot `time=278`、`t2=222=111×2` 通过 A19（边界 2.00×）
- [x] 重定价与同步：107 关 `beads-bot --patch` `cleared=true/blockers=[]`；`levels:sync` + `framework:sync`
- [x] 夹具重录：`difficulty.test.ts` 第一章重锚 L1/L3/L8/L9；`powerups-account.test.ts` 同口径 108000 次重录 `DW_12`/`DW_CAP`/`DM_12`（首 18 关 10 关变读、8 关复现；三档 9.42/16.13/26.38 → 9.47/16.45/27.21）
- [x] 台账与文档：`face-review.json` 107 关追加 Stage C 备注（状态保留），README/本交接包/TASKS 回填
- [x] 门禁：`levels:check` OK；定向 vitest 51/51 PASS；`pnpm run verify` 27/27 PASS；`check:tasks` / `check:links` PASS；`pattern` 相对 HEAD 零改动（正位独豆保持原状）

## 8. Stage D（2026-12-18 用户令 · 25 关重新生图生珠面计划）

> 用户令「①错豆独豆 1 / ①正位独豆 15 / ③非全错豆 10 重新生图生珠面，提示词要设计避免正位独豆和非全错豆」。本轮交付 = 计划（spec §9 + 本清单），执行待拍板。

- [x] 精修无效判定：非全错 10 关 `m/N=0.50–0.68` ⇒ 鸽笼原理全错不可达（M 已钉 `M_max`）；`L00035` 强制固定点迁移/借色/beam 均 0 解；正位独豆 15 关 24 颗为单珠点缀/细丝造型缺陷
- [x] 清单锁定：并集 25 关（D1–D5 五批，`L00035` 双命中），主题/档位/章内位置保持
- [x] 提示词硬约束成文：主色占比 ≤45%（防非全错）、零孤珠拓扑+点缀 ≥3 珠簇（防正位独豆）、沿用 `prompt-tier-spec.md` §4 既有自检
- [x] preflight 机械断言成文：`pattern` 8邻独豆=0、`m ≤ floor(N/2)`、`derangeCell full` M=N/F=0、`misplaced` 独豆=0
- [x] 管线与归档：Token Plan（Stage B 先例）；候选归档 `proposals/levels-struct-regen-20261218/`；调用记 `token-plan-usage-ledger.md`
- [ ] D1–D5 批生图执行（待用户拍板开工）
- [ ] contact-sheet 预审 + 用户拍板（⛔ 未拍板不覆盖 singles）
- [ ] 写盘收口（bot 重定价 / DI / sync / 夹具重录 / 台账 refined）
- [ ] 终验：全库三类清零 + `verify` 27/27 + commit/push 取证
