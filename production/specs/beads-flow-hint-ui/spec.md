# 拼豆心流视觉微态与免费寻珠钮 Spec

- **Feature**: `beads-flow-hint-ui`
- **Task ID**: `WXG-T-1206`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 2/2：托盘微标 + 挡路豆双向透视 + 目标收拢脉冲 + 免费寻珠钮；强前置依赖包 1 WXG-T-1205 合入）`
- **Base Commit**: `待 WXG-T-1205 盲审 PASS 合入后由执行端锁定最新 HEAD（规划基线锚点 3ad0a0955765c0aafe96dba8c45d8551bbba763d）`
- **Authoritative Sources**:
  - 用户 2026-12-07 拍板（Q1–Q4 全选推荐项）：免费短冷却「寻珠指路」图标钮 + 托盘可落位静态微标 + 挡路豆双向透视 + 目标瞬时收拢脉冲（禁 Focus Dim、禁文字气泡、禁代打）
  - 前序依赖包：`production/specs/beads-flow-hint-core/spec.md`（`WXG-T-1205` 提供 `pickActiveLocateTarget`、`pickBestNextHint`、`focusCell`、`locatePulse*`）
  - `games/beads/design/gdd/systems-index.md §3`（本单**不修改**任何 §3 冻结常量；`TOUCH_MIN = 88`、`PANORAMA_RECT` 同源对齐）
  - `games/beads/design/ux/ux-spec.md`（§1 原则 3：0 文字教学；按 K-053 同步微态与寻珠钮口径）
  - `games/beads/src/view/palette.ts`（仅复现 `palette.hintBlue`、`palette.text`、`palette.panel`、`TRAY_DOT_INK` 等既有 token，⛔ 禁新裸 hex）
  - 命中教训：`K-052`（表现层时长不进 §3）、`K-053`（旧口径划线不改标题行）、`K-082`/`K-114`（金样更新必须走官方脚本、禁止手改）、`K-110`（渲染字段核对 Canvas2D 与 Cocos 双端）、`K-144`（测试覆盖双路径）、`K-243`（存量改动只报不碰）

## 1. Why

在包 1（`WXG-T-1205`）补齐智能续选连招、选中态防卡壳、残局加速与托盘二次点击聚焦后，玩家仍缺少低噪且立即可读的视觉承接与显式免费寻路入口：
1. **托盘状态失明**：常态下看不出底槽哪些颜色此刻在盘面已有空洞可直接清（`WXG-T-1173` 将圆点锁死在满槽告警 500ms 内）。
2. **盘面选珠缺挡路透视**：盘面选中错位珠且 0 空洞时，看不出占据它目标格的「挡路豆」在哪，且既有托盘挡路环 α 过低（`0.18–0.42`）在浅珠面难辨认。
3. **定位/续选缺瞬时落点聚焦**：包 1 产出的 `locatePulse*` 需在盘面以单次柔和收拢脉冲渲染，让切色、二次点击定位与停顿兜底一帧抓眼且绝不形成全盘闪烁。
4. **缺一键免费寻珠入口**：当玩家无头绪时，需在托盘上方左侧净空带提供对称于右侧「全景」胶囊的免费「寻珠指路」纯图标钮（4s 短冷却，只定位/软选不代打，与三件付费道具清晰分层）。

## 2. What Changes

- `games/beads/src/config/tuning/board.ts`：新增 `LOCATE_HINT_RECT`（与 `PANORAMA_RECT` 左右对称）与 `LOCATE_HINT_HIT_RECT`（满足 `TOUCH_MIN = 88` 且零重叠托盘/盘面）。
- `games/beads/src/config/tuning/motion.ts`：新增 `LOCATE_HINT_COOLDOWN_MS = 4000`；适度抬升 `FOCUS_BLOCK_RING_ALPHA_MIN / MAX / STATIC`（`0.32 / 0.68 / 0.55`）提升挡路豆辨识度（均不进 `§3`）。
- `games/beads/src/game/beads-game/hit-test.ts`、`control-map.ts`、`hud-router.ts`、`board-camera-controller.ts`：新增 `hitLocateHintButton`、`ControlMap.hitUi` 与 `HudRouter.route` 逐条同序接入 `'locateHint'`（全模式可用含 `zen`）；屏外箭头 `_armArrowAt` 增加对 `LOCATE_HINT_RECT` 的上移避让。
- `games/beads/src/game/state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`、`beads-game.ts`：新增 `locateHintCooldown`（0..1，归 `PLAY_SHARD_FIELDS`）与 `BeadsGame.triggerLocateHint()`（4s 冷却，复用包 1 `pickActiveLocateTarget` / `pickBestNextHint` / `focusCell` / `armLocatePulse`，绝不代落珠）。
- `games/beads/src/view/play-page.ts`：
  1. 绘制左侧「寻珠指路」纸质胶囊纯矢量图标钮（含冷却进度指示，0 文字）；
  2. 恢复托盘可落位组首槽**常态静态**微光点（`TRAY_DOT_ALPHA_STATIC`，不闪烁；满槽告警 `alert > 0` 保留放大强化）；
  3. `blockCueOn` 去掉 `snap.traySelected >= 0` 单侧限制，实现托盘/盘面选珠双向挡路豆透视；
  4. 消费 `snap.locatePulse*` 绘制单次收拢定位环（`reduceMotion` 退化为静态环，常态 0 零图元）。
- `games/beads/design/ux/ux-spec.md`：按 `K-053` 回写寻珠钮、托盘常态静态微标与挡路豆口径（严禁改任何 `##` / `###` 标题行）。
- `games/beads/tests/flow-hint-ui.test.ts`（新增）及受影响既有渲染断言更新（`play-page.test.ts`、`ux03-render-baseline.test.ts`、`flow-audit-regressions.test.ts`、`control-map` / `hud` 相关用例）；按官方脚本重抓 `wxg-t-298-ui-golden.json` 并同步 `pnpm run framework:sync`。

## 3. 接口、数据与数值契约

### 3.1 布局与动效常量（不入 `systems-index.md §3`）

- `games/beads/src/config/tuning/board.ts`：
  ```ts
  /** 免费「寻珠指路」胶囊视觉矩形（与右侧 PANORAMA_RECT 严格左右对称）。 */
  export const LOCATE_HINT_RECT = {
    x: PANORAMA_RIGHT, // 20
    y: TRAY_BAND.yMax + PANORAMA_TRAY_GAP, // 466
    w: PANORAMA_W, // 72
    h: PANORAMA_H, // 48
  } as const;

  /** 寻珠指路合规热区（TOUCH_MIN = 88；底缘贴 TRAY_BAND.yMax=450 不抢托盘，顶缘 538 < PUZZLE_BAND.yMin=560）。 */
  export const LOCATE_HINT_HIT_RECT = {
    x: Math.max(0, LOCATE_HINT_RECT.x - (TOUCH_MIN - LOCATE_HINT_RECT.w) / 2), // 12
    y: TRAY_BAND.yMax, // 450
    w: TOUCH_MIN, // 88
    h: TOUCH_MIN, // 88
  } as const;
  ```
- `games/beads/src/config/tuning/motion.ts`：
  - `export const LOCATE_HINT_COOLDOWN_MS = 4000;`
  - 挡路豆环透明度调整（仍严格低于空槽呼吸环 `0.45..0.90`，维持视觉主次）：
    - `FOCUS_BLOCK_RING_ALPHA_MIN = 0.32;`（原 `0.18`）
    - `FOCUS_BLOCK_RING_ALPHA_MAX = 0.68;`（原 `0.42`）
    - `FOCUS_BLOCK_RING_ALPHA_STATIC = 0.55;`（原 `0.30`）

### 3.2 命中、路由与 `BeadsGame.triggerLocateHint()`

- `hit-test.ts` 导出：`export function hitLocateHintButton(x: number, y: number): boolean`（读 `LOCATE_HINT_HIT_RECT`）。
- `ControlMap.hitUi`（`phase === 'playing'`）与 `HudRouter.route` 逐条同序在 `navigationHit` 之后、`hitGear` 之前判定：
  - `hitLocateHintButton(x, y)` ⇒ `ControlMap` 返回 `'locateHint'`；`HudRouter` 若 `h.takeOverFromBot()` 返回 `'swallowed'`，否则调用 `h.triggerLocateHint()` 并返回 `'consumed'`（冷却期点击仍吞掉不透传到盘面/托盘，避免误触）。
  - **全模式可用**：位于 `if (h.mode === 'zen') return 'pass'` 之前，确保禅意/普通/每日/冲刺模式均可使用免费寻珠。
- `BeadsGame.triggerLocateHint(): boolean`：
  - 前置门：非 `playing` / `grid.isComplete()` / `_locateCooldownMs > 0` / 烫熨演出期（`fx.waveActive`）⇒ 返回 `false`（零副作用）。
  - 执行优先级（复用包 1 决策器，**绝不写 grid/tray，绝不消耗道具/豆子，不上报录制指令**）：
    1. 若当前有选中（`activeColor > 0`）且 `pickActiveLocateTarget(...)` 命中 `(row, col)`：
       - `fx.armLocatePulse(row, col, activeColor)`；
       - 放大且目标在带外（`cam.zoom > fitZoom + PANORAMA_SHOW_DELTA && !isPickInBand(layout, row, col)`）⇒ `board.focusCell(row, col)`；
    2. 否则调用 `pickBestNextHint(grid, tray, 0, scratch)`：
       - 无解 ⇒ 返回 `false`（不进入冷却）；
       - 命中 `kind === 'tray'` ⇒ `this.selectTraySlot(t.slot, true)`（软选，不计动作不进录像），再查 `pickActiveLocateTarget` 命中该色空格后 `fx.armLocatePulse(e.row, e.col, t.colorIdx)` + 放大带外时 `board.focusCell(e.row, e.col)`；
       - 命中 `kind === 'board'` ⇒ `this.selectBoardBead(t.row, t.col, true)`（软选），`fx.armLocatePulse(t.row, t.col, t.colorIdx)` + 放大带外时 `board.focusCell(t.row, t.col)`；
  - 成功后：`_locateCooldownMs = LOCATE_HINT_COOLDOWN_MS`，`this._sfx(AUDIO_CLIP_UI_TAP)`，重置 `_selectedIdleMs = 0`，返回 `true`。
  - `update(dt)` 在 `playing` 步进递减 `_locateCooldownMs = Math.max(0, _locateCooldownMs - dt * 1000)`；离开 `playing` / 换关 / 重试时归零。

### 3.3 快照分片扩展（`state.ts`、`snapshot-shards.ts`、`snapshot-projection.ts`）

- `BeadsSnapshot` 与 `PLAY_SHARD_FIELDS` 新增：`locateHintCooldown: number`（初值 `0`；投影写 `src.machine.current === 'playing' ? src.locateHintCooldown : 0`，范围 `[0, 1]`）。
- `projectPlayShard` 保持单行签名且行末 `{`，在函数体内直接赋值 `s.locateHintCooldown`。

### 3.4 视图渲染契约（`games/beads/src/view/play-page.ts`，遵守 L5 只读与热路径零分配）

1. **免费「寻珠指路」左胶囊钮**：
   - 在 `drawCameraNavigation`（或紧邻其后同层）仅 `snap.phase === 'playing' && !ironOn` 时绘制（面板期由 scrim 盖住口径同既有控件）；
   - 外框复用 `drawButton(builder, palette, r.x, r.y, r.w, r.h, 'paper', 16, '', UI_FONT.hudSmall)`（**0 文字**）；
   - 内部矢量准星/放大定位标（1 圆 + 4 短刻度线，中心 `(r.x + r.w / 2, r.y + r.h / 2)`，色读 `palette.hintBlue`；冷却中 `cd > 0` 时 α 降至 `0.4` 并在胶囊底部绘制 3px 宽进度条 `w * (1 - cd)` 使用 `withAlpha(palette.hintBlue, 0.7)`；`reduceMotion` 仅做静态降透与进度条）。
2. **托盘可落位静态微标**：
   - `drawTray` L2058 条件由 `dotOn && alert > 0 && ...` 改为 `dotOn && !idleTray && isGroupHead && !tlHidden && !flightHidden && (snap.trayActionableMask & colorBit) !== 0`；
   - `alert === 0` 时固定静态绘制：`r = TRAY_DOT_RADIUS_PX`、`fill = withAlpha(TRAY_DOT_INK, TRAY_DOT_ALPHA_STATIC)`（**不调用 `breathe`、不闪烁**）；
   - `alert > 0` 时保留原有 `boost` 放大 + 外环强化。
3. **挡路豆双向透视**：
   - `blockCueOn` 改为 `dimOn && activeColor <= 30 && (snap.emptyColorMask & (1 << activeColor)) === 0`（移除 `snap.traySelected >= 0` 单侧限制）；
   - 盘面 `filled` 格绘制条件保留 `blockCueOn && cell.colorIdx === activeColor && (cell.beadColorIdx || cell.colorIdx) !== activeColor` ⇒ 无论是托盘选中还是盘面选中，0 空格时均高亮占据目标格的挡路豆。
4. **目标瞬时收拢定位脉冲**：
   - 仅当 `snap.locatePulseProgress > 0 && snap.locatePulseRow >= 0 && snap.locatePulseCol >= 0` 时，在盘面格循环外（珠体与状态环之上）一次性绘制单目标环（O(1) 零循环开销）：
     - 先查目标格心是否在 `PUZZLE_BAND` 内（`0..DESIGN_W` × `PUZZLE_BAND.yMin..yMax`），带外跳过（交给屏外箭头）；
     - `!snap.reduceMotion`：令 `p = snap.locatePulseProgress`（0..1），ease-out 收拢半径 `r = snap.gridCell * (1.15 - 0.59 * (1 - (1 - p) * (1 - p)))`，透明度 `a = 0.9 * Math.sin(p * Math.PI)`，调 `builder.circle(cx, cy, r, { stroke: withAlpha(palette.hintBlue, a), lineWidth: 2.5 })`；
     - `snap.reduceMotion`：静态环 `r = snap.gridCell * 0.58`、`a = 0.9`（零往复）。
   - 常态（`locatePulseProgress === 0`）零新增图元。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/flow-hint-ui.test.ts`

### 允许修改
- `games/beads/src/config/tuning/board.ts`
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/hit-test.ts`
- `games/beads/src/game/beads-game/control-map.ts`
- `games/beads/src/game/beads-game/hud-router.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/design/ux/ux-spec.md`（仅 K-053 口径更新，严禁改标题行）
- `games/beads/tests/play-page.test.ts`（同步常态静态微标断言 + 保留满槽强化断言）
- `games/beads/tests/ux03-render-baseline.test.ts`（同步 S3 常态微标计数断言）
- `games/beads/tests/flow-audit-regressions.test.ts`（同步 S2 常态微标与坐标断言）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方 `ui-golden-capture.ts` 重抓产物，禁止手改；仅含对局页左胶囊变化，菜单各帧须逐字节不变）
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动镜像产物，禁止手改）
- `production/specs/beads-flow-hint-ui/tasks.md`
- `production/specs/beads-flow-hint-ui/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，含存量 `themes.meta`）
- ⛔ `games/beads/package.json`（工作树存量改动只报不碰）
- ⛔ `games/beads/src/view/palette.ts`（零新增裸 hex，复用既有 token）
- ⛔ `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`
- ⛔ `games/beads/src/game/save-schema.ts`、`packages/framework/**`、`games/breakout/**`

## 5. Out of Scope（明确不做）

- ❌ 重开 `Focus Dim` 全盘压暗（`dimMix` 维持恒 0，尊重 WXG-T-1176）
- ❌ 给寻珠钮或盘面增加任何文字气泡/教学文案
- ❌ 将寻珠钮接入激励视频或消耗豆子（严格保持免费短冷却）
- ❌ 新增或修改图片/音频资产文件（复用矢量图元与 `AUDIO_CLIP_UI_TAP`）
- ❌ 托盘爆槽预警（剩 ≤2 槽边框提醒）与收纳上限数字标（本轮未选入）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 左侧「寻珠指路」免费按钮全链路（含冷却与禅意可用）
- **WHEN** `playing` 相位（分别测 `normal` 与 `zen`）点击 `LOCATE_HINT_HIT_RECT` 中心：
  - ① 当前无选中、托盘有可落位色；
  - ② 当前已选中某色、盘面有同色空格（含放大态在带外）；
  - ③ 4s 冷却期内再次点击
- **THEN**
  - ① 自动软选最优托盘槽、`locatePulse` 指向目标空洞、不增 `tapsPlaying`、不扣豆/道具、`locateHintCooldown` 进入 1→0 倒计时；
  - ② 保持当前选中、触发 `locatePulse` 并在放大带外时平滑居中目标；
  - ③ 冷却期内点击被吞掉不透传盘面/托盘、零状态写；4000ms 后自动恢复可点；托管中点击仅接管退出托管。

### Scenario 2: 寻珠钮热区几何零重叠与屏外箭头避让
- **WHEN** 校验 `LOCATE_HINT_HIT_RECT` 与 `TRAY_BAND` / `PUZZLE_BAND` / `PANORAMA_RECT`；以及左下角存在屏外目标触发边缘箭头
- **THEN** 热区宽高 `≥ 88`、与托盘带及盘面带净空零重叠；箭头落点若与 `LOCATE_HINT_RECT` 相交则自动上移 `h + 12` 避让；`ControlMap.hitUi` 与 `HudRouter.route` 命中同源。

### Scenario 3: 托盘可落位静态微标（常态静态、告警强化、空盘零图元）
- **WHEN** ① 托盘含可落位色组且 `trayFullAlertProgress === 0`（不同 `pulseClock` 两帧对照）；② `trayFullAlertProgress > 0`；③ 托盘为空或全色均无洞
- **THEN** ① 仅组首槽右上角绘制静态暖白点（不同 `pulseClock` 半径与 α 完全一致，零闪烁）；② 告警期点放大并叠加细外环；③ 零圆点绘制。

### Scenario 4: 挡路豆双向透视（盘面选中 + 托盘选中）
- **WHEN** 分别通过**托盘选中**与**盘面选中**选定 A 色，且盘面 A 色 `0` 空洞、存在占据 A 目标格的 B 色错位豆
- **THEN** 两种选中形态下，该 B 色挡路豆均绘制 `focusInk` 状态环（α 落在新区间 `0.32..0.68`），且 `dimMix` 仍恒 `0`（无任何 `fx.dim` 键）。

### Scenario 5: 目标瞬时收拢定位脉冲（正常态 + `reduceMotion` + 离带裁剪）
- **WHEN** `locatePulseProgress = 0.25` 与 `0.75`（对比正常态与 `reduceMotion = true`）；以及目标格在 `PUZZLE_BAND` 之外；以及 `locatePulseProgress = 0`
- **THEN** 正常态半径随进度单调收拢且 0 文字新增；`reduceMotion = true` 半径与 α 跨进度恒定；带外与常态 `0` 均产出 0 枚定位环图元。

### Scenario 6: 官方重抓金样本与双端同步门禁
- **WHEN** 使用官方脚本重抓 `wxg-t-298-ui-golden.json` 并执行 `pnpm run framework:sync` 与全量门禁
- **THEN** 菜单/选关/设置等非对局金样帧逐字节不变，`ui-golden.test.ts` 全绿、`snapshot-shards` 全绿、`framework:sync:check` 与 `pnpm run verify` 全绿。
