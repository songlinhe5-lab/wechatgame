# FLOW-05 开工前置：既有红修复 + DEC-1/DEC-2 落地

## Context

用户令执行 v3 玩法蓝图 TODO-FLOW-05（正本 `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` L233）。范围：
- **DEC-1 (2A+2C) 取回入托盘减税**：2A=托盘空白背景即触发取回入槽（点 holding 珠仍互斥换选）；2C=二次轻点已抬起错位豆——盘面该色 0 空格⇒直飞托盘；有同色空格⇒闪烁提示直填；满槽部分收纳后剩余珠保留 boardSelected，再点⇒满槽呼吸告警+sfx_tray_full+高亮 trayActionableMask。
- **DEC-2 智能续选（默认开、设置可关）**：落子/取回露洞清空锚后延迟 160–200ms 软预选下一色（4 级决策树 + 取回露洞黄金连招），过关 level-clear/单色齐备光带期间禁用。
- **同步修订** input-control §8-6 同珠幂等裁定 + 对应单测迁移。

**阻塞**：HEAD 有 18 个既有失败用例（用户裁定顺手修再开工）。工作区有并行 Qoder 会话的 FLOW-04 在途改动（未提交，测试注释已引用 WXG-T-1149，但 TASKS.md 领号锚点仍停在 1148）——用户已裁定**等 FLOW-04 由原会话提交**，FLOW-05 中依赖飞行池的 2C 直飞部分后补。

**已定位根因**：
1. **debug 行泄漏族 8 用例**（settings-content 6 + architecture-features 1 + bead-style-settings 1）：提交 `1cd40764`（WXG-T-1136）给 `MENU_ORDER` 加 `'toggle-debug-playtest'`（10→11 行、`DEBUG_ACTIONS` 2→3 项）未迁测试。
2. **ui-golden 6 帧漂移**：提交 `14f4b768`（WXG-T-1115 描边冻结渲染改动）引入，需按锚重抓（K-051/053）。
3. **finish-panel / sprint 各 1**：提交 `47e102eb`（WXG-T-1136 星级校准 [1.0,0.8,0.6]）改过 `STAR_TIER_K`，测试数字未迁。
4. **arc-level-select / powerups ΔM 各 1**：长期红（`2989ee06` 即失败），疑与 A21/A22 关卡替换有关，待进一步定位。

## 实施计划

### Phase A · 既有红修复（先于 FLOW-05 开工）

**A1. debug 行泄漏族（8 用例）**
- 改 `tests/architecture-features.test.ts:161`：`full.length - 2` → `full.length - 3`（DEBUG_ACTIONS 现 3 项）。
- 改 `tests/settings-content.test.ts` 6 处：行 97/99/141/214/256/288 的数字 10→11、11→12、17→19。
- 改 `tests/bead-style-settings.test.ts:972` 附近：`11 钮` 期望 → `12 钮`。
- 验证：`pnpm --filter beads test tests/settings-content.test.ts tests/architecture-features.test.ts tests/bead-style-settings.test.ts` 全绿。

**A2. finish-panel / sprint 星级判据迁移（2 用例）**
- 读 `tests/finish-panel.test.ts:351` 与 `tests/sprint.test.ts:125-128` 的断言，对照 `src/config/tuning/gameplay.ts:525` `STAR_TIER_K = [1.00, 0.80, 0.60]` 与 `:547` `STAR_TIER_FLOOR`。
- 重算：`simpleTestLevel({ time: 300 })` 的 3★ 线 = `300 × 0.60 = 180`（elapsed 180 ⇒ remaining 120），2★ 线 = `300 × 0.80 = 240`（elapsed 240 ⇒ remaining 60）。
- 改 `finish-panel.test.ts:351` 注释 `205.8 ≤ 210` → `180 ≤ 180`（或调整夹具使 remaining 在 120 附近）。
- 改 `sprint.test.ts:125-128` 四点采样：`remaining: 91/89/46/44` → `remaining: 121/119/61/59`（对应 180/240 线两侧）。
- 验证：`pnpm --filter beads test tests/finish-panel.test.ts tests/sprint.test.ts` 全绿。

**A3. ui-golden 6 帧按锚重抓**
- 调用 `pnpm run ui:golden:capture`（或 `tests/ui-golden-capture.ts` 脚本）重抓 play/pause/clear/fail/sprint-settle/finish 六帧。
- 在 `docs/architecture/ui-architecture-beads.md §12` 登记：「2026-12-03 重抓批（14f4b768 描边冻结渲染改动后）」。
- 验证：`pnpm --filter beads test tests/ui-golden.test.ts` 全绿。

**A4. arc-level-select / powerups ΔM 长期红（2 用例）**
- 读 `tests/arc-level-select-page.test.ts:257-286` 与 `tests/powerups-account.test.ts:102-129/177-188`，定位根因：
  - arc-level-select：图案腿绘制段序异常，疑与 skins-geometry 改动有关。
  - powerups ΔM：L00010 夹具 1.27 vs 实测 1.01，疑与 A21/A22 关卡替换（1141/1140）有关。
- 若根因明确（夹具需重校准或代码回归），就地修；若需进一步定位，登记为独立单（WXG-T-1152+）不阻塞 FLOW-05 开工。

**A5. 提交既有红修复**
- **领号**：1149 已被并行会话 FLOW-04 占用（测试注释已引用），本单领 **WXG-T-1150**（修红批）+ **WXG-T-1151**（FLOW-05）；开工前 `git fetch` 复核 TASKS.md 锚点行。
- commit message：`fix(beads): 既有红修复（debug 行泄漏 + 星级判据迁移 + 金样重抓）(WXG-T-1150)`。
- push + `git ls-remote` 取证。

### Phase B · FLOW-05 本体（DEC-1 + DEC-2 + §8-6 修订）

**B1. DEC-1 2A 托盘空白热区扩大**
- 改 `src/game/beads-game/board-tap-router.ts:60-88`：托盘点击路由从「仅命中空槽」扩展为「命中托盘面板任意空白背景」。
- 托盘面板几何：复用 `play-page.ts` 的 `trayPoint` / `powerupCardRects` / `gridLayoutFor`，判断点击 y 坐标在托盘带内且未命中 holding 珠槽 ⇒ 触发 `retrieveSelectedGroup()`。
- 验证：新增单测 `tests/board-tap-router.test.ts`「托盘空白背景点击触发取回」。

**B2. DEC-1 2C 二次轻点智能入槽（⛔ 依赖 FLOW-04 飞行池，后补）**
- 当前工作区有 FLOW-04 在途改动（未提交），2C 直飞托盘需调用飞行池 API。
- **策略**：等 FLOW-04 由原会话提交后，再实现 2C 直飞逻辑（`beads-game.ts` 二次轻点已抬起错位豆 → `feedback-fx.ts` 飞行池 → `play-page.ts` 顶层 blit）。
- **本次先做**：2C 的「闪烁提示直填」分支（不依赖飞行池）——当盘面有同色空格时，二次轻点触发 `effects-dispatch.ts` 的闪烁事件（复用 `_maybeColorCue` 或新增 `bead:hint-direct-fill`）。

**B3. DEC-1 满槽部分收纳告警闭环**
- 改 `src/game/beads-game.ts:1564-1595` `retrieveSelectedGroup`：满槽部分收纳后剩余珠保留 `boardSelected`；若托盘已满（0 空槽）且玩家再次轻点，触发：
  - 满槽呼吸告警：复用 `play-page.ts:401-407` 的 `trayFullAlpha` 动画。
  - `sfx_tray_full`：查 `audioAssets.ts` 是否已有；若无，新增 `AUDIO_CLIP_TRAY_FULL`（或复用现有 `sfx_error` / `sfx_warning`）。
  - 高亮 `trayActionableMask`：复用 FLOW-01 已落码的 `trayActionableMask`（`snapshot-projection.ts:311-316`）。
- 验证：新增单测「满槽再点触发告警」。

**B4. DEC-2 智能续选决策树（默认开、设置可关）**
- 改 `src/game/beads-game.ts` 锚点收尾路由：落子/取回露洞清空 `boardSelected` 后，延迟 160–200ms（复用 `_colorWavePendingIdx` 延时队列模式或新增 `_smartSelectPending` 标志位），执行 4 级决策树：
  1. 同色残余保持。
  2. 托盘可落位顺延（`actionableColors` 取距刚落子最近空格）。
  3. 收尾单组软提示（托盘全空且全盘仅剩 1 组错位珠）。
  4. 无确定下家回 `none`。
  - 路径 B 黄金连招：取回露洞底色 `C_hole` 恰在托盘 ⇒ 入槽飞行结束瞬间软预选 `C_hole`。
  - 禁用门：过关 `level-clear` 或单色齐备光带期间禁止预选。
- 新增设置项 `toggle-smart-select`：
  - 改 `src/game/beads-game/game-settings.ts`：新增 `smartSelect: boolean` 字段（默认 `true`），持久化方式复用现有 `bgmMuted` / `sfxMuted` 模式。
  - 改 `src/view/settings-content.ts`：`MENU_ORDER` 加 `'toggle-smart-select'`（11→12 行），`SettingsAction` 类型加 `'toggle-smart-select'`。
  - 改 `src/view/meta-widgets.ts` / `meta-types.ts`：接线 `setSmartSelect(on)` 到 `BeadsGame`。
  - 验证：新增单测 `tests/smart-select.test.ts`「4 级决策树 + 黄金连招 + 禁用门」。

**B5. §8-6 同珠幂等裁定修订**
- 改 `games/beads/design/gdd/input-control.md` §8-6：明确「二次轻点已抬起错位豆」的行为（2C 直填优先 / 0 空格直飞托盘）。
- 改 `tests/selection-anchor.test.ts`：迁移与 §8-6 同珠幂等相关的既有用例（如「同珠再点不得重复触发」断言），适配 2C 新行为。

**B6. FLOW-05 提交**
- commit message：`feat(beads): TODO-FLOW-05 DEC-1(2A+2C 部分)+DEC-2 智能续选+§8-6 修订 (WXG-T-1151)`。
- push + `git ls-remote` 取证。
- 回填蓝图 `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md:233` TODO-FLOW-05 勾选。

### Phase C · 门禁与收尾

**C1. 全量验证**
- `pnpm run verify`（全链：test + typecheck + check:arch + build:cocos）。
- `pnpm run check:links`（链接门）。
- 金样零漂移：`pnpm --filter beads test tests/ui-golden.test.ts` 全绿（A3 已重抓）。

**C2. 提交总结**
- 回传提交总结（commit hash + push 取证 + 既有红修复数 + FLOW-05 落地面）。
- 回填蓝图 TODO-FLOW-05 勾选 + 台账 `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §7`。

**C3. 知识库沉淀**
- 收尾回传 0–3 条沉淀候选（如「debug 行泄漏族迁移模式」「星级判据迁移公式」）。

## 关键文件清单

### 既有红修复
- `tests/architecture-features.test.ts:161`
- `tests/settings-content.test.ts:97/99/141/214/256/288`
- `tests/bead-style-settings.test.ts:972`
- `tests/finish-panel.test.ts:351`
- `tests/sprint.test.ts:125-128`
- `tests/ui-golden-capture.ts`（重抓脚本）
- `docs/architecture/ui-architecture-beads.md §12`（登记）

### FLOW-05 本体
- `src/game/beads-game.ts:1427-1470`（selectBoardBead）、`:1564-1595`（retrieveSelectedGroup）
- `src/game/beads-game/board-tap-router.ts:60-88`（托盘点击路由）
- `src/game/beads-game/game-settings.ts`（新增 smartSelect 字段）
- `src/view/settings-content.ts:116-139`（MENU_ORDER 加 toggle-smart-select）
- `src/view/meta-widgets.ts` / `meta-types.ts`（接线 setSmartSelect）
- `src/game/beads-game/snapshot-projection.ts:311-316`（emptyColorMask/trayActionableMask 复用）
- `src/view/play-page.ts:810-825/401-407/1641-1653`（Focus Dim/满槽告警呼吸复用）
- `games/beads/design/gdd/input-control.md §8-6`（裁定修订）
- `tests/selection-anchor.test.ts`（§8-6 用例迁移）
- `tests/board-tap-router.test.ts`（新增 2A 用例）
- `tests/smart-select.test.ts`（新增 DEC-2 用例）

## 验证方法

1. **既有红修复**：`pnpm --filter beads test tests/settings-content.test.ts tests/architecture-features.test.ts tests/bead-style-settings.test.ts tests/finish-panel.test.ts tests/sprint.test.ts tests/ui-golden.test.ts` 全绿。
2. **FLOW-05 本体**：新增单测 `tests/board-tap-router.test.ts`（2A 托盘空白热区）、`tests/smart-select.test.ts`（DEC-2 决策树）全绿。
3. **全量门禁**：`pnpm run verify` + `pnpm run check:links` 通过。
4. **金样零漂移**：`tests/ui-golden.test.ts` 全绿（A3 已重抓）。

## 风险与降级

- **FLOW-04 在途冲突**：若原会话迟迟未提交 FLOW-04，2C 直飞托盘部分无法实现（依赖飞行池 API）。降级策略：本次先做 2A + 2C 闪烁提示 + 满槽告警 + DEC-2，2C 直飞等 FLOW-04 落库后补（蓝图 TODO-FLOW-05 勾选时注明「2C 直飞后补」）。
- **arc-level-select / powerups ΔM 长期红**：若根因不明确或修复复杂，登记为独立单（WXG-T-1152+）不阻塞 FLOW-05 开工。
- **金样重抓**：需确认 `pnpm run ui:golden:capture` 脚本可用；若不可用，手动调用 `tests/ui-golden-capture.ts`。
