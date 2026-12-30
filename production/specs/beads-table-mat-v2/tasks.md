# Tasks: 《千面拼豆》台面垫 V2.1 主题重构、UI 染色统一与交互式微呼吸

> 关联 Spec：`production/specs/beads-table-mat-v2/spec.md` ｜ Task ID：`WXG-T-1472`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-table-mat-v2/`（WXG-T-1472）：
1. 完整阅读 `production/specs/beads-table-mat-v2/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源（`2026-12-29-table-mat-v2-breathing-themes.md` V2.1、控制清单与 `K-045/K-108/K-110/K-120/K-186/K-243/K-258`）。大文件（`beads-blit-carrier.ts` / `BeadsBootstrap.ts`）按预算声明分段局部读。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、零裸 hex、禁止 `Math.random()`、禁止改 `packages/framework/src/**` 与 `.meta`）；工作树含其他会话并发未提交改动（K-045），严禁触碰或暂存白名单外文件。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 色表升级、8 键 `uiTint` 扩展与 V2.1 配置收口
  - [x] SubTask 1.1: 升级 3 套付费静底 9 键色表、全量 7 款皮肤补齐 `progressFillTint` 并更新新版名称/文案
    - **目标文件**：`games/beads/src/config/skins/registry.ts`、`games/beads/src/config/skins/cool-violet.ts`、`games/beads/src/config/skins/warm-paper.ts`
    - **具体改法**：按 `spec.md §3.1` 更新 `sakura-linen` / `cool-violet`（label 改「晴空泡泡」，`id` 保持 `'cool-violet'` 兼容存档）/ `celadon-cloth`（label 改「林间晴光」）的 9 静底色、8 键 `SkinUiTintTokens`（新增 `progressFillTint`）与 `tagline`/`posterStamp`；`warm-paper` 与二期预留 3 款仅补 `progressFillTint`、原键零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/table-mats.test.ts tests/ui-theme-tint.test.ts`
  - [x] SubTask 1.2: 收口 `mat-variants.ts` 为 V2.1 18 枚纹理清单、4 槽可见区规格与交互呼吸纯数据表
    - **目标文件**：`games/beads/src/config/skins/mat-variants.ts`
    - **具体改法**：按 `spec.md §3.2` 重写 `TABLE_MAT_TEXTURES`（3 底纹 + 12 定制贴片 `tl/tr/wl/wr` + 3 呼吸精灵）、`TABLE_MAT_CORNER_TEXTURE_IDS`、`TABLE_MAT_ASSET_ENTRIES`、`MatDecorAnchor`、`matVariantSpec`（收敛为唯一 V2.1 黄金构图，忽略旧 `a/b/c` 差异但保留 `TableMatVariant`/`DEFAULT_MAT_VARIANT`/`isTableMatVariant` 兼容旧存档解析）；新增导出 `AmbientPulseKind`、`ambientPulseDelta`、`stepAmbientPulseEnergy`、`TableMatAmbientSlotSpec`、`tableMatAmbientPreset`（全冻结常量、零 `Math.random()`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/table-mat-abc-variants.test.ts`

- [x] Task 2: 局内 UI 染色统一收口与移除设置页 A/B/C 开关
  - [x] SubTask 2.1: `ui-tint-fx.ts` 预建底纹 `matTile` 乘法槽；`draw-tray.ts` 解除 `VfxTheme` 托盘覆写；`hud/widgets.ts` 进度条接入 `uiTint`
    - **目标文件**：`games/beads/src/view/ui-tint-fx.ts`、`games/beads/src/view/play-page/draw-tray.ts`、`games/beads/src/view/play-page/hud/widgets.ts`
    - **具体改法**：`SkinUiTintFxSet` 新增预建冻结 `matTile: mulTintFx(skin.tokens.background)`；`draw-tray.ts` 移除 `!theme.isClassic` 覆写托盘外框/内槽的分支，统一消费 `uiTintFxForSkin(snap.skinId)`（含缺图程序化回退读 `uiFx.tokens`，确保文件 `≤ 702L`）；`drawHudProgressBar` 在 `snap.skinId !== DEFAULT_SKIN_ID` 时消费 `uiFx.tokens.woodWellTint / woodFrameTint / progressFillTint / tintDarkText`，`warm-paper` 保持逐像素等价。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-theme-tint.test.ts tests/vfx-theme-and-tray-skins.test.ts`
  - [x] SubTask 2.2: 从设置页与动作联合类型彻底移除 `cycle-mat-variant` 切换行与残留分支（已按扩单白名单清理 `settings-content` / `settings-content-text` / `pause-panel` / `game-settings` / `beads-game` / `meta-types` / `meta-widgets` / `pause-settings.test.ts`，保留 `save-schema.ts` 读档兼容）
    - **目标文件**：`games/beads/src/view/settings-content.ts`、`games/beads/src/view/settings-content-text.ts`、`games/beads/src/systems/pause-panel.ts`、`games/beads/src/game/beads-game/game-settings.ts`
    - **具体改法**：从 `MENU_ORDER`、动作联合类型、文案表与 `_cycleMatVariant` 分支移除 A/B/C 设置入口；严守 `settings-content.ts ≤ 566L`，不动 `save-schema.ts` 的 `normalizeSettings` 旧档容错。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/pause-settings.test.ts`

- [x] Task 3: 4 槽真实可见区渲染与装扮馆缩微实景预览
  - [x] SubTask 3.1: 改造 `table-mat-surface.ts`（Layer 1 高白底纹乘染 + Layer 2 `tl/tr/wl/wr` 避让 + 零 `clip` 缩微预览卡）
    - **目标文件**：`games/beads/src/view/table-mat-surface.ts`
    - **具体改法**：按 `spec.md §3.2` 重构 `writeCornerBox` 为 4 槽可见区锚定（`tr` 避让 `CAPSULE_AVOID.yMin = 1214`、`wl/wr` 落 `y ∈ [450, 560]` 腰带两翼、`tl` 避让盘面上缘）；Layer 1 底纹改走 `uiTintFxForSkin(skin.id).matTile`（`alpha = 1.0`）；升级 `drawTableMatPreviewSwatch` 为零 `clip` 缩微桌面实景（染色底纹 + 内缩安全区主题微标 + 底部迷你木框/进度条色影 + 付费款右上微动角标）；保持全路径零分配、零裸 hex、`≤ 500L`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/table-mat-phase1-upgrade.test.ts tests/table-mat-phase1-closeout.test.ts`

- [x] Task 4: Cocos 宿主交互式微呼吸控制器与海报离屏导出修复
  - [x] SubTask 4.1: 修复 `poster-export.ts` 离屏导出纹理与 `createTintBlitResolver` 接线
    - **目标文件**：`games/beads/src/ui/poster-export.ts`
    - **具体改法**：按 `spec.md §3.3` 新增 `PosterExportRenderOptions` 与 `setPosterTextureRegistry`，在 `exportPosterImage` 内接入 `createTintBlitResolver` 注入 `Canvas2DRenderer`，无注册表时保持旧路径零抛错。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/poster-view.test.ts`
  - [x] SubTask 4.2: 新增 `BackAmbientController` 并接入 `beads-blit-carrier.ts` 与 `BeadsBootstrap.ts`
    - **目标文件**：`games/beads/cocos/assets/scripts/host/back-ambient-controller.ts`（新增，`≤ 350L`）、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
    - **具体改法**：① `beads-blit-carrier.ts` 将 `BITMAP_ASSETS` 中旧 46 条 `TABLE_MAT_TEXTURES` 替换为 V2.1 18 条，更新 `NO_TRIM_TEXTURE_IDS`，在 `BackBlitLayer` 下提供 `BackAmbient` 节点容器与 `getSpriteFrame(textureId)` / 离屏海报源导出（按需同步 `setPosterTextureRegistry`）；② 实现 `BackAmbientController`（6 槽预建 `Sprite` 池、普通 Alpha 混合禁 Additive、30 FPS 降频、复用 `mat-variants.ts` 的 `tableMatAmbientPreset`/`ambientPulseDelta`/`stepAmbientPulseEnergy`、`reduceMotion`/`tier === 0`/内存告警停更定格、离局立即 `active = false`）；③ `BeadsBootstrap.ts` 在 `beads-powerup-gpu-vfx` 插件的 `onInit`（`vfx:emit` 事件）与 `onAfterRender` 中接线 `BackAmbientController.onVfxEvent` 与 `syncState`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread`

- [x] Task 5: 同步镜像、测试补齐与全量门禁自验
  - [x] SubTask 5.1: 更新既有断言并新增聚焦单测 `table-mat-v2-breathing.test.ts`（`≤ 400L`）
    - **目标文件**：`games/beads/tests/table-mat-v2-breathing.test.ts`（新增）、`games/beads/tests/table-mats.test.ts`、`games/beads/tests/ui-theme-tint.test.ts`、`games/beads/tests/vfx-theme-and-tray-skins.test.ts`、`games/beads/tests/table-mat-abc-variants.test.ts`、`games/beads/tests/pause-settings.test.ts`
    - **具体改法**：同步新版 9+8 色表与 `VfxTheme` 不再覆写托盘（S3）的断言；新聚焦单测覆盖 `spec.md §6` 全部 S1–S6（16:9/19.5:9/4:3 避让、胶囊与腰带锚点、零 `clip` 预览、脉冲衰减、泡泡禁旋转、海报离屏 `blitResolver`、缺图降级与旧档兼容）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/table-mat-v2-breathing.test.ts tests/table-mats.test.ts tests/ui-theme-tint.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/table-mat-abc-variants.test.ts tests/pause-settings.test.ts`
  - [x] SubTask 5.2: 执行 Cocos 镜像同步与全量工程门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：执行 `pnpm run framework:sync` 并核验仅白名单内对应镜像更新；依次跑 `framework:sync:check`、`typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks` 与 `pnpm run verify`，记录完整工具调用清单并更新 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 3
- Task 5 depends on Task 1, Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P0]** 修复 `BeadsBootstrap.ts` `cocos:check` 类型报错（`TS2367`：`BeadsPhase` 不含 `'replay'`）
  - **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
  - **具体要求**：移除对非法枚举值 `'replay'` 的比较（`BeadsPhase` 真源为 `'boot' | 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish'`）；仅在 `inPlay && !metaOpen && (phase === 'playing' || phase === 'level-clear')`（或含 `'paused'` 按设计需要定格，离局与弹窗覆盖均不泄漏）时激活 `BackAmbient`，确保 `pnpm run cocos:check` 0 错通过。
  - **验证命令**：`pnpm run cocos:check`

- [x] **T-Fix-02 [P0]** 修复 `BackAmbientController` 坐标系未转居中本地系导致精灵全飞出屏外
  - **目标文件**：`games/beads/cocos/assets/scripts/host/back-ambient-controller.ts`、`games/beads/tests/table-mat-v2-breathing.test.ts`
  - **具体要求**：`BackBlitLayer` 位于 Cocos Canvas 中心 `(0, 0)`（设计系左下原点转本地系需减 `DESIGN_W * 0.5` 与 `this._designH * 0.5`，见 `bindings.ts:231`）。在 `BackAmbientController._applyFrame()` 中将 `(px, py)` 转换为 `(px - DESIGN_W * 0.5, py - this._designH * 0.5)` 后再写入 `slot.node.setPosition(...)`；在 `table-mat-v2-breathing.test.ts` 中补断言覆盖居中本地系换算与四槽落点均在可视范围内。
  - **验证命令**：`pnpm run cocos:check && pnpm --filter @wxgame/beads exec vitest run tests/table-mat-v2-breathing.test.ts`

- [x] **T-Fix-03 [P1]** 将 `BackAmbientController.tick(dt)` 从 `onAfterRender` 迁至 `BeadsBootstrap.update(dt)` 避免被 `dirtyGate` 冻结，并前移 `onVfxEvent` 摆脱 `vfxDirector.isReady` 阻塞
  - **目标文件**：`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`、`games/beads/tests/table-mat-v2-breathing.test.ts`
  - **具体要求**：① 在 `BeadsBootstrap` 上实现 `update(dt: number): void`，独立推进 `this._ambientCtrl?.tick(dt)`（不再依赖被 `App.dirtyGate` 跳过的 `onAfterRender` 驱动静息呼吸），并在 `onAfterRender` 与 `update` 同步最新状态（含 `metaOpen` 隔离）；② 在 `vfx:emit` 回调中，将 `self._ambientCtrl?.onVfxEvent(ev.kind)` 移至 `if (!d || !d.isReady) return;` 与 `clipGameplayVfxToViewport` 之前（仅保留 `if (vfxLifecycle.modalOpen && ev.kind !== 'victory-finale')` 守卫），保证 GPU 光效未就绪或视口外归位也能触发环境微脉冲。
  - **验证命令**：`pnpm run cocos:check && pnpm --filter @wxgame/beads exec vitest run tests/table-mat-v2-breathing.test.ts`

- [x] **T-Fix-04 [P1]** 锁定 `BackBlitLayer` 子节点层序恒为 `BackTiles(0) < BackCorners(1) < BackAmbient(2)`
  - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`games/beads/cocos/assets/scripts/host/back-ambient-controller.ts`
  - **具体要求**：在 `beads-blit-carrier.ts` 的 `_backCornerNode()` 内显式调用 `node.setSiblingIndex(1)`，且在 `getBackLayerNode()` 返回前先确保 `this._backTileNode()` 与 `this._backCornerNode()` 已按序就位；避免 `BackAmbient` 先于 `BackCorners` 创建时被后追加的 `BackCorners` 遮挡。
  - **验证命令**：`pnpm run cocos:check`

- [x] **T-Fix-05 [P1]** 修复 `poster-export.ts` 传给 `createTintBlitResolver` 的离屏画布工厂在微信侧未显式设置宽高的问题
  - **目标文件**：`games/beads/src/ui/poster-export.ts`、`games/beads/tests/table-mat-v2-breathing.test.ts`
  - **具体要求**：包装传给 `createTintBlitResolver` 的 `createCanvas` 回调，在拿到 `factory(w, h)` 后显式写死 `c.width = w; c.height = h;`（对齐微信 `wx.createCanvas()` 忽略宽高参数补丁），防 `bakeMulTint` 烘出 300×150 变形底纹；在 `table-mat-v2-breathing.test.ts` 中补单测验证 `createCanvas(128, 128)` 确实写入了 `width = 128, height = 128`。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/table-mat-v2-breathing.test.ts tests/poster-view.test.ts`

- [x] **T-Fix-06 [P1]** 消除白名单内 `draw-tray.ts` 的 `R-7-size-ratchet` token 超标（13,256 > 13,043）
  - **目标文件**：`games/beads/src/view/play-page/draw-tray.ts`
  - **具体要求**：精简 `draw-tray.ts` 中陈旧的冗余历史沿革长注释（不改动任何逻辑与行为），将双维体量压回 `≤ 702L` 且 `≤ 13,043 tok`，确保 `pnpm run check:arch` 中不再出现 `draw-tray.ts` 违规项，并执行 `pnpm run framework:sync`。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run check:arch 2>&1 | grep "draw-tray.ts" || echo "draw-tray.ts CLEAN"`
