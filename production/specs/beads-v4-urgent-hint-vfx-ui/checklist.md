# Checklist: Wave 1-B · 告急宽光晕两段递进、E1–E3 增强与 M5 进度条

> 关联：`production/specs/beads-v4-urgent-hint-vfx-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1350`

## 1. 契约与白名单
- [x] 已确认 `WXG-T-1349` 已合并在当前 Base Commit 之前
- [x] 全部修改严格落在 `spec.md §4` 白名单内（零触碰 `game/**`、`systems/**`、`motion.ts`、`games/beads/package.json`、`detail-tips.ts.meta`）
- [x] 盘缘光环严格单通道互斥（`M2 预留 > U1 > Lv4 Fever > Lv3 Burst`）
- [x] 严禁金色靠近珠面；`RANK_DAILY_RULE_LINES` 每日榜 `4200` 文案完好无损
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L3/L5：`games/beads/src` 无 `import 'cc'`；视图只读快照不持状态
- [x] 真机 Blit 层序：`drawBoardRimHalo` 必打 `back: true`；多目标未做全盘暗罩
- [x] D1 `reduceMotion` 退化齐全；色值走 `palette.ts` 无新增裸 hex；热路径零分配

## 3. 测试与金样门禁
- [x] `tests/v4-urgent-hint-vfx-ui.test.ts` 覆盖优先级栈、双钳位、两段摇晃、色盲联动、D1 静退、M1 分流、M5 进度条
- [x] `ui-golden` 变更已先登 `ui-architecture-beads.md §12` 并由官方脚本重抓（禁手改夹具），菜单族态零漂移
- [x] `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks` 全绿
- [x] `pnpm run verify` 全量门禁通过

## 4. 框架镜像与收尾
- [x] `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [x] `TASKS.md` / `TASKS-DETAIL.md` 已回填 `WXG-T-1350`（并解锁 `WXG-T-1351` / `WXG-T-1353`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1350` 已执行并记录沉淀统计
- [x] 已 `commit` + `push` 并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 5. 执行端自验记录（Qoder / 2026-12-21 · base `320abb6f5`）

- 施工面（仅 `spec.md §4` 白名单）：`games/beads/src/view/{bead-outline,scene-vfx,play-page}.ts`、`games/beads/src/config/tuning/rank-panel.ts`、`games/beads/src/config/bead-material-feedback.ts`、新增 `games/beads/tests/v4-urgent-hint-vfx-ui.test.ts`、`games/beads/tests/bead-style-seal.test.ts`、官采夹具 `wxg-t-298-ui-golden.json` / `wxg-t-211-s3-seal.json`、`docs/architecture/ui-architecture-beads.md §12`、`tasks.md` / `checklist.md` + `framework:sync` 自动镜像 5 件；⛔ `game/**`、`systems/**`、`motion.ts`、`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`*.meta` 零触碰。
- 实现注记：① `systems/rank-panel.ts` 未改（`RANK_DAILY_RULE_LINES` 每日榜「品质分」规则行原文完好，原文本无字面「4200」）；② 托盘微光点描边取固定珠面墨 `BEAD_SHADOW_HEX`（守 EP12-S8 ④ 色盲安全）；③ M5 3px 进度条落 `drawHud` 计时胶囊底缘内嵌（轨道 + 嵌金填充两 rect，宽度按 `1 - remainingUnplaced / max(1, fillableTotal)` 派生）；封箱夹具 `noAssemble` ⇒ `remainingUnplaced = 0` ⇒ 两帧均 100% 宽 184；④ 新台账项不填 `qaAnchor`（QA 正本 `production/qa/beads/test-cases*.md` 不在本单硬白名单），归因正本见 `provenance.s3_frame_recheck_t1350`。
- 金样先登后采：`ui-architecture-beads.md §12` 已登 2026-12-21 · WXG-T-1350 登记行（含「判据复核」留痕）→ 官采 `ui-golden-capture.ts` 两遍确定性自证 PASS（13 帧）：对局六态 play 708→710 / pause 775→777 / clear 502→504 / fail 763→765 / sprint-settle 1940→1942 / finish 771→773（均 rect +2，sha 改写），菜单五态与回放两帧 sha 零漂移；s3 封箱官方复取器两遍自证 PASS：frame0 1408→1410、frame78 1954→1956（rect 1007→1009，唯一 hunk = 两帧各插 2 条 rect：轨道 + 嵌金填充），`legacyFlow 96/96` 与 `facet 45+45` 逐字节零变更；台账新项 `recheck-30-t1350-m5-progress`（+2/+2）。
- 测试：`tests/v4-urgent-hint-vfx-ui.test.ts` **23/23**（spec §6 全场景 + 纯函数/配置扩展）；定向 7 文件 **124 passed | 1 skipped**（`v4-urgent-hint-vfx-ui` 23 / `play-page` 16 / `rank-panel` 21 / `flow-hint-ui` 17 / `skin-system` 21+1 skipped / `ui-golden` 15 / `bead-style-seal` 12）；beads 全量 **204 文件 3142 passed | 7 skipped**。
- 门禁：`framework:sync` 写入 5 → `framework:sync:check` 全等；`typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks` 全绿；`pnpm run verify` **27/27 PASS**（0 WARN / 0 SKIP / 0 FAIL）。
- 他方脏件（按 K-045 不 add）：`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`cocos/.../detail-tips.ts.meta`、`cocos/.../flow-modifiers.ts.meta`。
- 收尾三行（TASKS 回填 / `kb:sync` / commit+push 取证）按 `wxgame-handoff-exec` SOP 留待盲审 PASS 后闭环。

## 6. 独立盲审复审裁决（Antigravity · 2026-12-21）

- **裁决**：**PASS**（二轮复审区间 `dc877c322..c72cf0f68`，0 P0 / 0 P1 / 2 P2）
- **`T-Fix-01..05` 核验**：全部到位并附单测回归（`drawBoardRimHalo` 去 `fill` + 密盘 `invZoom` + 移至 `drawBoardOutline` 之前；`locatePulseScreenRadius` 密盘 `26→12` 单调收拢；`drawUrgentUTopRim` 改锚 `PUZZLE_BAND` 三边；盘缘优先级栈四级显式互斥；`play-page.ts` 4 处提示环显式透传 `snap.hintStyleTier`）。
- **独立复验**：`pnpm run verify` **27/27 PASS**；9 套定向 Vitest **182/182 PASS**（`v4-urgent-hint-vfx-ui` 29 / `idle-hint` 29 / `scene-vfx` 26 / `ui-golden` 15 / `bead-style-seal` 12 / `play-page` 16 / `rank-panel` 21 / `flow-hint-core` 17 / `flow-hint-ui` 17）；静态 7 门全绿。
- **闭环统计**：`pnpm run kb:sync -- --task=WXG-T-1350` → 活跃 265 / 归档 0 / 新补号 0 / `nextId` 269（`knowledge/CHANGELOG.md` 因 0 新增误截断已还原）；Wave 1（`1349` + `1350`）全部闭合，解锁 `WXG-T-1351` 与 `WXG-T-1353`（可基于 `c72cf0f68` 落包）。

### P2 口径备案（不改码 · 执行端 2026-12-21 回执）

- **P2-1**：禅意模式 `drawHud` 走 `snap.mode === 'zen'` 分支仅绘「禅意模式」木牌、跳过 M5 3px 进度条（禅意局无倒计时胶囊语境）⇒ 备案不改码。
- **P2-2（K-045 并发工作树披露）**：未提交脏/未跟踪项均未触碰：`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`games/beads/cocos/assets/scripts/game/config/detail-tips.ts.meta`、`games/beads/cocos/assets/scripts/game/systems/flow-modifiers.ts.meta`（编辑器生成，合规未入库）；并行音频轨 `WXG-T-1355`（`3221994a6..259797b76`）仍待单独盲审。