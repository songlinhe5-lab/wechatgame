# Tasks — `beads-replay-page-reuse`（`WXG-T-1342`）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请读取并严格按 `wxgame-handoff-exec` 技能执行交接包 `production/specs/beads-replay-page-reuse/`（WXG-T-1342，Base Commit `b05df872ab4d05a1177050c5f3d021db86adc7a9`）。
先读 `spec.md`、`tasks.md`、`checklist.md`；严格遵守 `spec.md §4` 硬白名单与 L1–L5 铁律，不得新增图片资产，不得改动 `wxg-t-298-ui-golden.json`。
按 Task 1 → Task 5 顺序施工，跑完定向单测与仓内门禁后回传工具调用报告表，并提交 push 到 `develop`。
```

## Task List

- [x] **Task 1 — 抽出单源动态布局 `replayChromeLayout`**
  - 目标文件：`games/beads/src/config/tuning/replay-ui.ts`、`games/beads/src/systems/replay-transport.ts`
  - 改法：
    - 在 `replay-ui.ts` 定义 `ReplaySafeMetrics`、`ReplayChromeLayout`、`replayChromeLayout(m?)`，顶部对齐 `drawHud` 的 `gearCx/gearCy` 与 `hudTimerCy` 规则（消费 `hudDy/safeTop/capsuleBottom`），底部锚 `POWERUP_BAND` 且底缘避开 `safeBottom`（时间文字绝不落入安全区，传输带顶缘不压 `TRAY_BAND.yMin=216`）。
    - 在 `replay-transport.ts` 给 `hitReplayPage` 增加可选末参 `layout?: ReplayChromeLayout`，缺省回落 `replayChromeLayout()`。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/replay-page.test.ts`

- [x] **Task 2 — `play-page` / `view-model` 增加零副作用 `replayMode` 开关**
  - 目标文件：`games/beads/src/view/play-page.ts`、`games/beads/src/view/view-model.ts`
  - 改法：
    - 在 `play-page.ts` 新增并导出 `PlayPageRenderOptions { readonly replayMode?: boolean }`，给 `drawPlayPage` 加可选末参 `options?`；`export` 现有 `hudTimerCy` 与 `drawHollowOutlinedText`（不改函数体）。
    - `options?.replayMode === true` 时：跳过 `shakeS` 全局 `setTransform`（消除转场露缝）、跳过 `drawExpandButton`、`drawPowerupBand`、`drawHud`、`drawCameraNavigation`、`drawLevelEnterCurtain`。其余（背景/棋盘/飞豆/托盘/扫光/连击 VFX）原样复用。
    - `view-model.ts` 给 `buildBeadsView` 加可选末参 `options?: PlayPageRenderOptions` 透传给 `drawPlayPage`，`replayMode === true` 时跳过 `drawConfetti`、`drawBanners`、买确认。
    - **硬约束**：`options` 未传或 `replayMode` 非 `true` 时，命令流必须与改前逐字节一致。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`

- [x] **Task 3 — 重构 `replay-page.ts` 为全量暖木资源复用**
  - 目标文件：`games/beads/src/view/replay-page.ts`
  - 改法：
    - 删除 `REPLAY_COVER_TOP` / `REPLAY_COVER_BOTTOM` 硬遮罩绘制，改为 `buildBeadsView(builder, src.snapshot, palette, beadInksFor(src.currentLevel), { replayMode: true })`。
    - 使用 `replayChromeLayout(src.snapshot)` 统一排版：
      - 顶栏左退出钮：复用 `MENU_TEXTURES.btnCircle`（`menuBitmapReady` 判断，缺图回退暖木圆底），叠返回箭头矢量；
      - 顶栏中状态牌：复用 `MENU_TEXTURES.hudTimerWood`（缺图回退暖木胶囊），居中显示来源与状态（如 `机器人演示 · 回放中` / `我的上一局 · 已暂停` / `已结束`）；
      - 顶栏下关标：复用 `drawHollowOutlinedText`，有 `snap.arcSeq > 0` 时展示 `回放 · 第X-X关 大关名 小关名`，否则回退 `回放 · 第 N 关`；
      - 底部传输带：左播放/暂停圆木钮（`btnCircle` 或暖木圆底 + ▶/⏸ 矢量）、中暖木轨道 + 填充 + 圆形滑块（`progress` 钳位 `[0,1]`）+ 居中 `已播 / 总长`（或 `src.hint` 静态 `定位中…`）、右倍速暖木钮（`1x/2x/4x`）；
      - 播完 `drawReplayEndBar` 原样保留。
    - 转场 `dy` 仅作用于回放控件层，且因 `replayMode` 跳过 `shakeS`，不再产生缩放偏移/遮罩露缝。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/replay-page.test.ts`

- [x] **Task 4 — 壳层 `beads-shell.ts` 支持拖动 seek 与同源热区**
  - 目标文件：`games/beads/src/game/beads-shell.ts`
  - 改法：
    - 维护 `_replaySeeking: boolean`（进/退回放时清零）。
    - `_readReplayInput()`：`justDown` 调 `tapReplay`，若命中 `'seek'` 且未结束/未淡出则置 `_replaySeeking = true`；当 `_replaySeeking && snap.isDown` 时按 `replayChromeLayout(player.snapshot).progressHit` 将 `this._pointer.x` 映射到 `[0,1]` 调 `player.seek(...)` 并刷新 `定位中…` 提示（仅在目标步与当前步不同时调用，避免无意义重演）；`!snap.isDown || snap.justUp` 置 `_replaySeeking = false`。
    - `tapReplay` 调 `hitReplayPage(x, y, player.ended, layout)`，保证与绘制同源。
  - 验证：`pnpm --filter @wxgame/beads exec vitest run tests/replay-page.test.ts`

- [x] **Task 5 — 补充单测与全门禁自验**
  - 目标文件：`games/beads/tests/replay-page.test.ts`
  - 改法：
    - 断言回放页不再输出 `REPLAY_COVER_TOP/BOTTOM` 整幅遮罩矩形、不输出对局页齿轮/道具带命令；
    - 断言 `replayChromeLayout` 在非零 `hudDy/safeTop/capsuleBottom/safeBottom` 下动态偏移且 `hitReplayPage` 同步命中；
    - 断言进度条滑块随 `progress` 渲染且边界值 `[0, 1]` 钳位、空快照不抛错；
    - 断言拖动 seek（`justDown` → `isDown` 移动 → `justUp`）与淡出吞输入行为。
  - 验证：
    - `pnpm --filter @wxgame/beads exec vitest run tests/replay-page.test.ts tests/ui-golden.test.ts`
    - `pnpm run typecheck`
    - `pnpm run verify`

## Review Fix Queue

> 预留给盲审端（`wxgame-handoff-review`）追加 `T-Fix-01..N`。施工期保持为空。
