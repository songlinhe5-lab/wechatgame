# 《拼豆》提示与动效 v3 与双层引导框架落码 Spec

- **Feature**: `beads-hint-v3-tutorial-and-vfx`
- **Task ID**: `WXG-T-1428`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（代码实现端 · 双层引导框架 + 全部 v3 动效提示改造 + 5 枚 9-slice 资产接线与降级腿；可与 WXG-T-1427 并行施工，缺图自动走程序化降级腿，待 WXG-T-1427 切图与编辑器 .meta 入库后自动走位图腿）`
- **Base Commit**: `a72efe7c98a8f6a79680b307b164848b1dcc5013`
- **Authoritative Sources**:
  - 用户 2026-12-25 v3 确认定稿（`beads-hint-review-v3.html`）
  - 上游美术包：`production/specs/beads-hint-v3-art-assets/spec.md`（`WXG-T-1427`）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源，尤其 `§3.6` 道具、`§3.8` 动效 ≤3Hz）
  - `games/beads/design/art/specs/hint-feedback-art-spec.md`、`games/beads/design/ux/hint-feedback-ux-spec.md`
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）、`docs/architecture/ui-architecture-beads.md §12`
  - `knowledge/lessons/`：`K-012` / `K-051` / `K-052` / `K-053` / `K-186` / `K-253` / `K-258` / `K-243`
- **上下文读取预算声明**：本包三件套（≈6k）+ `systems/onboarding.ts`（≈3k）+ `game/beads-game/powerup-coordinator.ts`（分段读 L1–210，≈3k）+ `game/beads-game/run-flow-ops.ts`（L160–220，≈1k）+ `view/play-page/draw-grid/overlays-locate.ts`（≈4k）+ `view/play-page/draw-combo-vfx.ts`（L260–784，≈6k）+ `view/play-page/draw-hud.ts`（L310–430，≈2k）+ `view/toast-view.ts`（≈2k）+ `view/progressive-ui.ts`（≈3k）+ `view/scene-vfx/ui-motion-and-hints.ts`（≈3.5k）+ `view/scene-vfx/finale-and-confetti.ts`（≈3k）+ `config/tuning/motion-hint.ts` & `motion-flight.ts`（≈4k）≈ **总 40.5k tok**（<60k，大文件按行段局部读）。

## 1. Why

将用户 2026-12-25 定稿的 v3 提示/动效升级与双层引导框架正式落码：把一次性强引导（`TutorialDirector`，互斥、冻表不计星损、整场完成才落档）与常驻正反馈（零遮罩、不冻表）彻底解耦，并修复现行代码中 9 项体验/视觉痛点（挡路豆不再动珠、定位环全圆形去 `source=0`、抠窗 `1.30×`、Toast `28px` 去重、外框猫爪四向泡、4 档连击强区分与粒子爆裂、同频告急闹钟背板静止、`180ms` 错填抖动、空中烟花+双彩带炮、18 条 `24px` 详情提示）。

## 2. What Changes

- **新增域与视图切片**（隔离体量，守 `R-7-size-ratchet`）：
  - `games/beads/src/systems/tutorial-director.ts`：Layer A 强引导纯状态机与优先级裁决（引擎无关、零分配）。
  - `games/beads/src/view/tutorial-spotlight.ts`：4 矩形强遮罩挖洞（`α=0.58`）、气泡自动上下翻转与暗区误点脉冲。
- **核心接线与存档兼容**：`meta-save-schema.ts` / `shop-inventory.ts` / `crdt-merge.ts` / `state/*.ts` / `snapshot-shards.ts` / `beads-game/*` 协调器接入 Scene 1/3/4/4B/5 钩子与 4 个扁平布尔标记（老档缺失默认 `false`）。
- **提示与动效 v3 重做**：更新 `overlays-locate.ts`、`draw-combo-vfx.ts`、`draw-hud.ts`、`toast-view.ts`、`progressive-ui.ts`、`cell-filled-render.ts`、`finale-and-confetti.ts`、`ui-motion-and-hints.ts`、`detail-tips.ts`、`ui-theme.ts`、`wood-palette.ts` 与 `config/tuning/*`。
- **5 枚 9-slice 资产接线**：登记 `WXG-T-1427` 约定的 5 个纹理键至 `dialog.ts` / `menu-textures.ts`、`beads-blit-carrier.ts` 与 `dev/harness/main.ts`（缺图全走程序化降级腿）。

## 3. 接口、数据与数值契约（Hard Locked）

### 3.1 Layer A · `TutorialDirector`（`systems/tutorial-director.ts`）
- **场景枚举**：`export type TutorialSceneId = 'scene1_opening' | 'scene3_tray_expand' | 'scene4_stuck_powerup' | 'scene4b_urgent_hourglass';`
- **优先级与互斥**：`scene1_opening > scene3_tray_expand > scene4_stuck_powerup > scene4b_urgent_hourglass`；同一小局最多触发 **1 次**强引导；屏蔽 `mode === 'zen' || replaySandbox || assistActive`；已通关第 1 关重玩跳过 `scene1_opening`。
- **冻表口径**：Layer A 活跃期间冻结主钟，冻表时间计入既有 `_freezeTotalSec` 补偿，**不计入结算用时与判星**，且不触发告急红晕。
- **持久化 4 布尔字段**（`meta-save-schema.ts` + `crdt-merge.ts`，老档缺失默认 `false`；强引导步态只存内存，整场完成才落档）：
  - `trayExpandFirstFreeUsed: boolean`
  - `tutorialTrayExpandDone: boolean`
  - `tutorialPowerupDone: boolean`
  - `tutorialHourglassDone: boolean`
- **四场流程契约**：
  1. **Scene 1（含连片整组）7 步闭环**：① 时钟显示框（`1000ms` 自动推进，点击任意处跳过；右上角保留轻「跳过」）；② 左侧智能选豆钮 `LOCATE_HINT_RECT`（`找不到时，点这里选豆`）；③ 连片同色错位豆（`点一下，连片同色一起拿起`）；④ 底槽空槽（气泡**自动翻至框上方**，`放进底槽，先腾出空位`）；⑤ 盘面对应同色连片豆（`再点同色连片豆`）；⑥ 刚腾出的同色空位（`放回这里，一口气全归位！`）；⑦ 撤遮罩待落豆动画完全结束**才正式开表**并落档。保证 `LEVELS[0]` 含连片簇（`count >= 2`）且满足自落位交换环。
  2. **Scene 3（首次托盘快满 → 首次限免扩槽）**：`run-flow-ops.ts` 新增首次限免门——`!trayExpandFirstFreeUsed` 时**无论是否挂着激励广告位，均强制直显「首次限免」并跳过广告直触扩槽**；扩槽抽屉完成后写入 `trayExpandFirstFreeUsed=true` / `tutorialTrayExpandDone=true` 并恢复计时。
  3. **Scene 4（首次卡关前拦截 → 道具落地后再扣次）**：在 `stuck` / 卡关提示前拦截 → 冻表 → 仅选 `castable === true` 道具（托盘有珠且盘面有同色空洞优先 `trayRestore`，否则 `randomRestore` / `windowRestore`）→ 玩家点击后保持冻表播放归位动效 → **效果落地提交后再执行扣减次数**（默认消耗账号首用免费 1 次）与 `tutorialPowerupDone=true` → 恢复计时。
  4. **Scene 4B（条件可选 · 首次告急定格沙漏）**：首次 `remaining <= 15` 且持有沙漏库存、本局未触发过强引导时，冻表 1 步挖洞指引定格沙漏；点击开启冻结后写 `tutorialHourglassDone=true` 并恢复操作。
- **视图层 `view/tutorial-spotlight.ts`**：4 矩形零分配遮罩（`α = 0.58`）+ 挖洞框（暗区连点 ≥2 次脉冲高亮）+ `play_hint_bubble_9s`（字号 `≥28px`，底区自动翻框上方）+ `reduceMotion` 静态帧。**（2026-12-25 用户真机令覆盖）**：遮罩/前景改走 `tutorialMask` / `tutorialHud` 两个独立容器（Cocos 容器子树恒在默认 Graphics/BlitLayerUI/Labels 之上 ⇒ 真正盖住 HUD 文字/位图）；真机 `capsuleBottom > 0` 时遮罩在右上角按 `TUTORIAL_CAPSULE_CLEAR` 留空胶囊区（不压暗胶囊）；气泡朝向挖洞一侧加粗箭头（金轴 + 暗边三角头）直指目标；进关卷帘同步入 `levelCurtain` 容器保持最上层。

### 3.2 Layer B · 常驻正反馈（零遮罩、永不冻表）
- **Scene 5（每次触发加时强化）**：飞钟 `+Xs` 触钟瞬间触发 `timerBounceScale` + 暖金外晕 + 数字暖金高亮 `450ms` + 时钟下方紧凑轻标（`心流奖励 +Xs` / `连击加时 +Xs`，停 `1100ms`）；`1200ms` 内连发原地合并累加（`+5s → +10s`），不上下堆叠。
- **Toast 28px + 去重**：`toast-view.ts` `TOAST_FONT = 'bold 28px sans-serif'`；`run-flow-ops.ts` / `menu-start-coordinator.ts` 同文案连发原地刷新 TTL 去重。
- **外框猫爪四向通知泡**：`progressive-ui.ts::drawCatPawSpotlightBubble` 支持 `dir: 'up' | 'down' | 'left' | 'right'`、加粗大尾针、移除文案左侧行内猫爪图标、接 `MENU_TEXTURES.catPawBubble9s`（缺图回退深胡桃金边 + 外框左上/右下角缘雕刻猫爪浮雕）、估宽改用 `estimateLabelWidth`。

### 3.3 棋盘提示、四大动效与纹理键
- **挡路豆**（`overlays-locate.ts`）：珠子静止不动（零 `liftPx` 位移），仅上层覆盖**单色引导蓝（`palette.hintBlue`）**圆弧虚线框 + 单色上引双折符 `⌃⌃`。
- **定位环家族**（`overlays-locate.ts`）：主动寻珠 / 闲置蓝环 / 智能续选 / 空落点**全统一为圆形同心环**；迁移全部调用后删除 `source=0` 旧单环分支。
- **主动寻珠抠窗**（`config/tuning/motion-flight.ts`）：`LOCATE_CUTOUT_SCALE` 从 `1.35` 改为 **`1.30`**。
- **连击 4 档**（`draw-combo-vfx.ts` / `dialog.ts` / `wood-palette.ts`）：注册 `comboPlaqueLv1Wood` / `comboPlaqueLv2Bronze` / `comboPlaqueLv3Gold` / `comboPlaqueLv4Molten`（缺图走高保真程序化降级腿：Lv1 暖橡木 / Lv2 古铜+绿铜钉 `#6FB5A0` / Lv3 香槟耀金+斜扫光 / Lv4 赤金熔核+皇冠剪影+冲击波）；新增预分配 `Float32Array` 36 槽零分配火星粒子池（Lv1=6 / Lv2=10 / Lv3=18 / Lv4=36）。
- **告急闹钟同频**（`draw-hud.ts` / `ui-motion-and-hints.ts`）：背板木牌静止不晃；预警 `1000ms`、冲刺 `600ms` 由**单一节拍包络**同步驱动闹铃图标急摇（带声波弧）与红边光晕脉冲（100% 同频锁相）。
- **错填抖动**（`motion-hint.ts` / `cell-filled-render.ts`）：`DENIED_PRESS_MS` `120 → 180ms`，左右阻尼微抖（±6px）+ 珊瑚红瞬时描边闪 `×`（`reduceMotion` 静态红圈）。
- **空中烟花 + 双彩带炮**（`finale-and-confetti.ts` / `motion-hint.ts`）：预分配 ≤180 槽零分配确定性（黄金比/黄金角，零 `Math.random()`）物理粒子池——3 枚错峰升空菊花弹（闪光球+扩散环+24 长拖尾星芒+14 闪烁星屑）+ 左右双炮 54 枚翻滚彩纸条；`reduceMotion` 静退。
- **详情提示池**（`config/detail-tips.ts` / `view/ui-theme.ts`）：9 → 18 条（单条 ≤20 字）；`UI_FONT.detailHint` 从 `18px` 升至 **`24px`**（对比度 `≥4.5:1`）。
- **测试与切片契约**（`WXG-T-1400` 固化）：新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」（`tutorial-director.test.ts`、`hint-v3-vfx.test.ts`）；新增切片直连 `config/tuning/<subfile>.js`，⛔ `config/tuning.js` barrel 导入；严格守住 `R-7-size-ratchet`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/systems/tutorial-director.ts`
- `games/beads/src/view/tutorial-spotlight.ts`
- `games/beads/tests/tutorial-director.test.ts`
- `games/beads/tests/hint-v3-vfx.test.ts`

### 允许修改
- `games/beads/src/config/detail-tips.ts`、`wood-palette.ts`
- `games/beads/src/config/tuning/dialog.ts`、`menu-textures.ts`、`motion-flight.ts`、`motion-hint.ts`、`motion-feedback.ts`
- `games/beads/src/systems/onboarding.ts`
- `games/beads/src/game/meta-save-schema.ts`、`meta-state/shop-inventory.ts`、`cloud-sync/crdt-merge.ts`
- `games/beads/src/game/state/fx.ts`、`state/play.ts`、`snapshot-shards.ts`
- `games/beads/src/game/beads-game/board-interaction-coordinator.ts`、`feedback-fx.ts`、`feedback-fx/powerup-locate-fx.ts`、`input-router.ts`、`powerup-coordinator.ts`、`run-flow-coordinator.ts`、`run-flow-ops.ts`、`snapshot-projection.ts`、`step-hint-coordinator.ts`
- `games/beads/src/game/beads-shell/menu-start-coordinator.ts`
- `games/beads/src/ui/ui-root.ts`
- `games/beads/src/view/ui-theme.ts`、`toast-view.ts`、`progressive-ui.ts`、`meta-level-detail-page.ts`、`meta-menu.ts`、`play-page.ts`、`play-page/shared.ts`、`play-page/draw-hud.ts`、`play-page/draw-combo-vfx.ts`、`play-page/draw-grid/overlays-locate.ts`、`play-page/draw-grid/cell-filled-render.ts`、`scene-vfx/ui-motion-and-hints.ts`、`scene-vfx/finale-and-confetti.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（纹理键登记）
- `dev/harness/main.ts`（纹理键登记）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅经官方 `tests/ui-golden-capture.ts` 重抓）
- `docs/architecture/ui-architecture-beads.md`（§12 视觉变更登记）
- 既有受影响单测随迁（`meta-level-detail.test.ts`、`v4-urgent-hint-vfx-ui.test.ts`、`flow-hint-ui.test.ts`、`flow-combo-score-and-tray-fix.test.ts`、`progressive-ui-and-shell.test.ts` 等）
- `production/specs/beads-hint-v3-tutorial-and-vfx/tasks.md`、`checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/breakout/**`、`packages/framework/src/core/**`
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量；⛔ 手改金样 JSON

## 5. Out of Scope（明确不做）

- ❌ 不执行 Figma AI 生图 / 改图（归 `WXG-T-1427`）
- ❌ 不做 Wave 4 过关烫豆仪式与结算页五层信息架构重排（`#23/#32`）
- ❌ 不对大图双指缩放或大厅渐进开启入口加全屏强遮罩

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（双层引导与动效）
- **WHEN** 新档依次触发 Scene 1（7 步连片闭环）、Scene 3（托盘剩 ≤1 空槽）、Scene 4（首次卡关前）、Scene 4B（剩余 ≤15s 且有沙漏）与 Scene 5（连续加时）
- **THEN** Scene 1 步 1 `1000ms` 自动推进、步 4 气泡翻框上、步 7 落地后才开表；Scene 3 无视广告位直触首免扩槽；Scene 4 效果落地后再扣次；Scene 4B 冻表引导沙漏；Scene 5 不冻表原地合并 `+5s → +10s`。

### Scenario: 边界 / 空状态 / 越界输入
- **WHEN** 处于禅意模式 / 回放 / 托管、同局第二次满足强引导、暗区连续误点 ≥2 次、中途强退或 `reduceMotion=true`
- **THEN** 非法模式零强引导、同局最多 1 次强引导、暗区连点挖洞脉冲闪光、中途强退零脏档、`reduceMotion` 全静态可辨帧、`LEVELS[0]` 连片簇与交换环不变式通过。

### Scenario: 异常 / 不兼容状态
- **WHEN** 读取不含 4 新字段的老档、`trayRestore` 不可施放、或 5 枚新 9-slice 纹理未就绪
- **THEN** 老档安全默认 `false` 不清档、`trayRestore` 自动回退其他 `castable` 道具、缺图走程序化降级腿零报错且不出现无意义空白。
