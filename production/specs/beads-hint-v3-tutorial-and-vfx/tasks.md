# Tasks: 《拼豆》提示与动效 v3 与双层引导框架落码

> 关联 Spec：`production/specs/beads-hint-v3-tutorial-and-vfx/spec.md` ｜ Task ID：`WXG-T-1428`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-hint-v3-tutorial-and-vfx/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：存在未勾选 `T-Fix-*` 时先修复再继续未完任务。
3. 严守 `spec.md §4` 白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 `palette`/`wood-palette`、禁 `Math.random()`）；新切片直连 `config/tuning/<subfile>.js`（禁 barrel）；不触碰 `§5 Out of Scope`；需改白名单外文件先停下回报。
4. 按依赖逐项完成 `## Tasks`，每项跑通定向单测后勾选 `[x]`；收尾执行 `pnpm run framework:sync`、官方 `tests/ui-golden-capture.ts`（如有帧漂移并登记 `§12`）、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 与 `pnpm run verify`，更新 `checklist.md` 并回传工具调用清单。
```

## Tasks

- [x] Task 1: Layer A 强引导导演（`TutorialDirector` + 存档/CRDT 4 字段 + Scene 1/3/4/4B + `tutorial-spotlight.ts`）
  - [x] SubTask 1.1: 新建纯状态机与存档 4 字段兼容迁入
    - **目标文件**：`games/beads/src/systems/tutorial-director.ts`、`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/meta-state/shop-inventory.ts`、`games/beads/src/game/cloud-sync/crdt-merge.ts`
    - **具体改法**：实现单槽优先级互斥、同局最多 1 次、模式屏蔽、4 个扁平布尔字段（老档默认 `false`）与 CRDT 合并（或集语义）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/save-schema.test.ts`
  - [x] SubTask 1.2: 接入 Scene 1（7 步连片闭环 / `1000ms` 步 1 / 落豆后开表）、Scene 3（无视广告位首次限免扩槽）、Scene 4（卡关前拦截 / 效果落地后扣次）、Scene 4B（`≤15s` 且有沙漏）与 `tutorial-spotlight.ts`
    - **目标文件**：`games/beads/src/view/tutorial-spotlight.ts`、`games/beads/src/systems/onboarding.ts`、`games/beads/src/game/beads-game/{board-interaction-coordinator,powerup-coordinator,run-flow-coordinator,run-flow-ops,input-router,snapshot-projection,step-hint-coordinator}.ts`、`games/beads/src/game/state/play.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/view/play-page.ts`
    - **具体改法**：冻表走 `_freezeTotalSec` 补偿；Scene 1 步 4 气泡翻上；暗区连点 ≥2 次脉冲提示；整场完成才落档
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts`

- [x] Task 2: Layer B 常驻正反馈（Scene 5 落钟叠加轻标 + Toast 28px 去重 + 外框猫爪四向泡）
  - [x] SubTask 2.1: 实现 Scene 5 每次加时落钟弹跳/数字金闪/时钟下轻标（`1200ms` 原地合并累加）与 Toast `bold 28px` + 同文案去重续命
    - **目标文件**：`games/beads/src/view/toast-view.ts`、`games/beads/src/config/tuning/motion-feedback.ts`、`games/beads/src/game/beads-game/run-flow-ops.ts`、`games/beads/src/game/beads-shell/menu-start-coordinator.ts`、`games/beads/src/view/play-page/draw-hud.ts`、`games/beads/src/ui/ui-root.ts`
    - **具体改法**：零堆分配、不冻表、不遮挡操作
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts`
  - [x] SubTask 2.2: 升级 `drawCatPawSpotlightBubble` 为外框猫爪浮雕 + 四向大尾针（`up/down/left/right`）并接 `MENU_TEXTURES.catPawBubble9s`
    - **目标文件**：`games/beads/src/view/progressive-ui.ts`、`games/beads/src/view/meta-menu.ts`、`games/beads/src/config/tuning/menu-textures.ts`
    - **具体改法**：撤除行内猫爪图标；估宽改用 `estimateLabelWidth`；缺图走程序化外框猫爪浮雕降级腿
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/progressive-ui-and-shell.test.ts`

- [x] Task 3: 棋盘提示与四大动效重做 + 5 枚 9-slice 注册
  - [x] SubTask 3.1: 挡路豆覆盖式单色蓝圆框 + 定位环全圆形去 `source=0` + `LOCATE_CUTOUT_SCALE = 1.30`
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/overlays-locate.ts`、`games/beads/src/config/tuning/motion-flight.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game/feedback-fx/powerup-locate-fx.ts`
    - **具体改法**：挡路豆撤 `liftPx` 位移；迁移并移除 `source=0` 旧单环分支
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-ui.test.ts`
  - [x] SubTask 3.2: 连击 4 档牌面与 36 槽火星粒子池 + 同频告急闹钟（背板静止）+ `180ms` 错填抖动 + 180 槽空中烟花礼花 + 18 条 `24px` 详情提示
    - **目标文件**：`games/beads/src/config/{detail-tips,wood-palette}.ts`、`games/beads/src/config/tuning/{dialog,motion-hint}.ts`、`games/beads/src/view/ui-theme.ts`、`games/beads/src/view/meta-level-detail-page.ts`、`games/beads/src/view/play-page/{shared,draw-hud,draw-combo-vfx}.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`、`games/beads/src/view/scene-vfx/{ui-motion-and-hints,finale-and-confetti}.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`dev/harness/main.ts`
    - **具体改法**：严格使用模块级预分配 `Float32Array` 粒子池与黄金比/黄金角确定性轨迹（零 `Math.random()`、零分配）；登记 5 枚新 9-slice 键且缺图全走高保真程序化降级腿
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts tests/meta-level-detail.test.ts tests/v4-urgent-hint-vfx-ui.test.ts tests/flow-combo-score-and-tray-fix.test.ts`

- [x] Task 4: 聚焦测试、镜像同步、金样重抓与全量门禁
  - [x] SubTask 4.1: 新增聚焦单测 `tutorial-director.test.ts` 与 `hint-v3-vfx.test.ts`（各 ≤400L）并随迁既有受影响断言
    - **目标文件**：`games/beads/tests/tutorial-director.test.ts`、`games/beads/tests/hint-v3-vfx.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部正常、边界、异常及 `LEVELS[0]` 连片簇不变式
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts tests/hint-v3-vfx.test.ts`
  - [x] SubTask 4.2: 同步框架镜像、官方 `ui-golden-capture.ts` 重抓（如有帧变化）并登记 `ui-architecture-beads.md §12`，跑通全量门禁
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：禁止手改夹具 JSON；确认 `typecheck` / `check:arch` / `check:es5spread` / `framework:sync:check` / `verify` 全绿
    - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（共享部分快照字段）
- Task 3 depends on Task 1（`overlays-locate` / `draw-hud` 无冲突串行合入）
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] T-Fix-01 [P0]: 修正 Layer A 强引导 y-up 坐标系反写（`TUTORIAL_SKIP_RECT` 落屏底 & 步 4 气泡翻至托盘下方）
  - **级别**：P0（功能与几何严重缺陷，违反 `ADR-0011` y-up 契约与 `spec.md §3.1 / §6`）
  - **目标文件**：`games/beads/src/systems/tutorial-director.ts`、`games/beads/src/view/tutorial-spotlight.ts`、`games/beads/tests/tutorial-director.test.ts`
  - **具体修改要求**：
    1. `tutorial-director.ts:36`：`TUTORIAL_SKIP_RECT` 当前 `y: 18` 在 y-up 坐标系位于屏幕右下底角（压 `SAFE_BOTTOM_H=68`）。改为右上角且避让微信胶囊 `CAPSULE_AVOID`（`yMin=1214`），例如 `y: HUD_BAND.yMin - 56`（约 `1158`）或按 `hudTimerCy` 派生，保持与视图绘制同源。
    2. `tutorial-spotlight.ts:134-144`：重写气泡上下翻转逻辑以符合 y-up（`aboveY = hy + hh + TUTORIAL_HOLE_PAD + TUTORIAL_BUBBLE_GAP` 在框上方，`belowY = hy - TUTORIAL_HOLE_PAD - TUTORIAL_BUBBLE_GAP - bh` 在框下方）；当挖洞中心位于底区（`hy + hh / 2 < DESIGN_H * 0.45`）或 Scene 1 步 4（`scene === 'scene1_opening' && step === 4`）时将气泡置于 `aboveY`（框上方），顶区（如步 1 闹钟）置于 `belowY`（框下方），并钳在 `[16, DESIGN_H - bh - 16]` 内。
    3. 在 `tutorial-director.test.ts` 补 y-up 几何断言：验证 `TUTORIAL_SKIP_RECT.y > DESIGN_H * 0.8` 且不与 `CAPSULE_AVOID` 重叠；验证 Scene 1 步 4 气泡底缘 `> 挖洞顶缘`、步 1 气泡顶缘 `< 挖洞底缘`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts`

- [ ] T-Fix-02 [P0]: 补齐 Scene 4「道具效果落地提交后再扣减次数」与可用道具校验 + Scene 4 宿主集成单测
  - **级别**：P0（`spec.md §3.1 / §6` 核心契约缺失 + 无免费/库存时弹窗被遮罩吞点击致永久死锁）
  - **目标文件**：`games/beads/src/game/beads-game/powerup-coordinator.ts`、`games/beads/src/systems/tutorial-director.ts`、`games/beads/src/game/beads-game/wiring/board-step-hosts.ts`、`games/beads/tests/tutorial-director.test.ts`
  - **具体修改要求**：
    1. `tutorial-director.ts::_pickCastablePowerup` 必须校验道具**真实可免费或有库存直接施放**（不得触发 `buyConfirmModal` 致暗区死锁），优先级：`trayRestore`（托盘有珠且盘面有同色空洞且可免费/有库存）→ `randomRestore`（可免费/有库存）→ `windowRestore`（可免费/有库存）；全部不可直施放则返回 `''` 不触发 Scene 4。
    2. `powerup-coordinator.ts::usePowerup` 接入 Scene 4 延迟扣次钩子：当 `tutorial.scene === 'scene4_stuck_powerup'` 时，点击后先执行归位效果并保持冻表，**挂起扣次提交**（暂不调用 `onConsumePowerupInventory` / `onPowerupFreeSpent` / 扣减免费额度），待 `tutorial-director` 在 `step === 2` 观测到 `powerupFxActive / hasActiveFlights / placeFxBusy` 全部结束后再一次性提交扣次（默认优先消耗账号首用免费 1 次或库存 1 次）+ 写入 `tutorialPowerupDone = true` + 恢复计时；若中途强退则零扣次零落档。
    3. 在 `tutorial-director.test.ts` 新增 Scene 4 真实宿主集成单测（覆盖 `trayRestore` 优先、不可用回退、动画进行中未扣次且冻表、落地后扣次并落档 `tutorialPowerupDone=true`、全无额度时不触发不死锁）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts tests/powerups.test.ts`

- [ ] T-Fix-03 [P0]: 修复 Scene 4B 沙漏引导未检查 `hourglassSlotEnabled` 导致的 3 槽死锁并补宿主单测
  - **级别**：P0（3 槽模式挖错洞到 `windowRestore` 导致永久死锁）
  - **目标文件**：`games/beads/src/systems/tutorial-director.ts`、`games/beads/tests/tutorial-director.test.ts`
  - **具体修改要求**：
    1. `tutorial-director.ts::stepRun` 仅当 `h.hourglassSlotEnabled === true` 且 `h.hourglassInventoryCount > 0` 时才允许触发 `scene4b_urgent_hourglass`（否则 `c.hourglassCount = 0`）。
    2. 在 `tutorial-director.test.ts` 补 Scene 4B 真实宿主集成单测：验证 3 槽模式（`hourglassSlotEnabled=false`）绝不触发；4 槽模式且 `remaining <= 15 && hourglassInventoryCount > 0` 触发冻表挖洞在沙漏卡上，点击开启冻结后落档 `tutorialHourglassDone=true` 并恢复操作。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts`

- [ ] T-Fix-04 [P0]: 修正 `drawFinaleFireworks` 双彩带炮左右发射角写反（54 枚彩纸条射向屏外）
  - **级别**：P0（视觉核心缺陷：左炮 `ox=24` 以 `0.68π` 射向 `x<0`，右炮 `ox=726` 以 `0.32π` 射向 `x>750`）
  - **目标文件**：`games/beads/src/view/scene-vfx/finale-and-confetti.ts`、`games/beads/tests/hint-v3-vfx.test.ts`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（若 `clear` 金样帧坐标变更须用官方脚本重抓并登记 `§12`）
  - **具体修改要求**：
    1. `finale-and-confetti.ts:353` 将 `const baseAng = side === 0 ? Math.PI * 0.68 : Math.PI * 0.32;` 修正为 `const baseAng = side === 0 ? Math.PI * 0.32 : Math.PI * 0.68;`（左炮向右上方、右炮向左上方朝画布内侧齐射）。
    2. 在 `hint-v3-vfx.test.ts` 补几何落屏断言：中段帧（`p = 0.5`）54 枚彩纸条中心 `x` 须有绝大部分（或全部主射角）落在 `(0, DESIGN_W)` 屏内，左炮质心 `x > 24`、右炮质心 `x < DESIGN_W - 24`。
    3. 跑官方 `tests/ui-golden-capture.ts` 检查 `clear` 态 sha 是否变化；若变化则同步更新金样与 `docs/architecture/ui-architecture-beads.md §12`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts tests/ui-golden.test.ts`

- [ ] T-Fix-05 [P1]: 闭合 5 枚 v3 新纹理 Cocos 投放链路（消解 `check:assets` / `check:texture-parity` / `check:cocos-mask` 5 项 FAIL）
  - **级别**：P1（全量门禁 `verify` 阻塞）
  - **目标文件**：`games/beads/cocos/assets/textures/`（5 枚量化投放件 + 编辑器签发 `.meta`）、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（如需对齐）
  - **具体修改要求**：
    1. 使用 `python3 games/beads/design/ai-workflows/quantize-cocos-textures.py` 将 `WXG-T-1427` 已落盘的 5 枚 `final/assets/` PNG 量化投放到 `games/beads/cocos/assets/textures/`（`ui_cat_paw_bubble_9s.png`、`ui_combo_plaque_lv1_wood_9s.png`..`ui_combo_plaque_lv4_molten_9s.png`）。
    2. 经 Cocos Creator 编辑器 reimport 签发 `.meta`（严禁手写 `.meta`，L1）并执行 `pnpm run build:cocos`（同步带入 Wave 2 4 枚 9-slice 与暂停 4 枚未进包图）。
    3. 验证 `check:assets`、`check:texture-parity`、`check:cocos-mask` 三门全绿。
  - **验证命令**：`pnpm run check:assets && pnpm run check:texture-parity && pnpm run check:cocos-mask`

- [ ] T-Fix-06 [P1]: 修复关卡详情 `detailHint` 对比度不足（<4.5:1）与 Lv4 皇冠牌面 9-slice 拉伸变形 + 收口记录核正
  - **级别**：P1（违背 `spec.md §3.3` 对比度 `≥4.5:1` 与 `hint-feedback-art-spec.md §7.1` Lv4 皇冠保形/文字安全框口径）
  - **目标文件**：`games/beads/src/view/meta-level-detail-page.ts`（及/或 `games/beads/src/config/tuning/level-detail.ts` 与 `tests/meta-level-detail.test.ts`）、`games/beads/src/view/play-page/draw-combo-vfx.ts`、`production/specs/beads-hint-v3-tutorial-and-vfx/checklist.md`、`docs/architecture/ui-architecture-beads.md`
  - **具体修改要求**：
    1. `detailHint` 渲染墨色提权至满足 `≥4.5:1`（当前 `#563113 @0.5` 实测仅 `2.55:1–2.77:1`，提高 alpha 至 `≥0.85` 或使用不透明深胡桃墨色，并补对比度验证）。
    2. `draw-combo-vfx.ts::drawComboPlaque` 对 Lv4 位图腿避免用标准 9-slice 横向拉扁中轴皇冠（改为按原比例 `248×84` 等比 `sc` 整张 blit，并按 `hint-feedback-art-spec.md §7.1` 下移文字基线约 `7dp` 避开顶缘皇冠）。
    3. 将 `games/beads/src/game/beads-game/feedback-fx/combo-impact-pool.ts` 补记入 `checklist.md §8` 白名单追认清单；更正 `checklist.md §3` 与 `ui-architecture-beads.md §12` 中 `tutorial-director.test.ts` 用例计数（实测 15 绿，非 43 绿）及 `checklist.md §1` 误注；收尾执行 `pnpm run framework:sync` 与全量门禁复跑。
  - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm --filter @wxgame/beads exec vitest run tests/meta-level-detail.test.ts tests/hint-v3-vfx.test.ts tests/tutorial-director.test.ts`

- [ ] T-Fix-07 [P1]: 修正 Lv4 皇冠主文字 y-up 偏移方向（`+lv4Drop` 改 `-lv4Drop`）+ 补交 `powerup/` 脚本 `.meta` 与热路径闭包清理
  - **级别**：P1（二次盲审检出 `T-Fix-06` 引入 y-up 符号反写：主文字上移 7dp 压进顶缘皇冠，违背 `ADR-0011` 与 `hint-feedback-art-spec.md §7.1`）
  - **目标文件**：`games/beads/src/view/play-page/draw-combo-vfx.ts`、`games/beads/src/systems/tutorial-director.ts`、`games/beads/tests/hint-v3-vfx.test.ts`、`games/beads/cocos/assets/scripts/game/game/beads-game/powerup.meta`、`games/beads/cocos/assets/scripts/game/game/beads-game/powerup/{hourglass-flow,scene4-consume}.ts.meta`、`production/specs/beads-hint-v3-tutorial-and-vfx/{tasks,checklist}.md`
  - **具体修改要求**：
    1. `draw-combo-vfx.ts:699-706`：将 Lv4 主文字阴影与主体坐标由 `ty - 1 + lv4Drop` / `ty + lv4Drop` 修正为 **`ty - 1 - lv4Drop` / `ty - lv4Drop`**（y-up 下减 y 才是下移避让顶缘皇冠）；在 `hint-v3-vfx.test.ts` 的 `[T-Fix-06]` 用例中新增断言验证 Lv4 主文字 `y` 严格小于同条件 Lv3 主文字 `y`（约差 `7 * sc`）。
    2. `tutorial-director.ts:322`：移除 `_pickCastablePowerup` 内每帧新建的箭头函数 `direct`，直接判断 `!h.powerupCastable || h.powerupCastable(...)`（消除热路径逐帧闭包分配）。
    3. 补交工作树中编辑器为 `247e32bc6` 签发的 3 枚脚本 `.meta`（`powerup.meta`、`powerup/hourglass-flow.ts.meta`、`powerup/scene4-consume.ts.meta`），并执行 `pnpm run framework:sync`。
    4. 同步勾选 `tasks.md` 中已完成验证的 `T-Fix-01..07`，并将 `checklist.md §3` 过时的「verify 24/29、4 项资产门红」刷新为实测「verify 28/29（仅存量债 `check:frozen-values`）」。
  - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts tests/tutorial-director.test.ts tests/ui-golden.test.ts && pnpm run verify`
