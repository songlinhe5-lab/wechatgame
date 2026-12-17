# Checklist: 25 关非全错豆重新生图配色预审（Figma AI · Stage A）

> 关联：`production/specs/beads-level-full-derange/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1326`（v2 修订）

## 1. 契约与白名单
- [x] 只新增提案目录 `levels-full-derange-regen-20261217/**` 与 `temp/beads-full-derange-1326/**`；仅改本交接包与台账
- [x] `games/beads/design/levels/singles/*.json` 零改动；`chapters/manifest/face-review/levels-data/测试/金样/工具/源码` 全部零改动（Stage B 越界改动已随 `2092ceaaa` 独立回滚落库至 `c486fcef`；按用户 2026-12-18 拍板「选项 A」，仅 `docs/architecture/ui-architecture-beads.md` §12 保留一条金样复原登记以满足 `pre-commit` 机械门）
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
