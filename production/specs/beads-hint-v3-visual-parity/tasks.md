# Tasks: 《拼豆》提示动效 v3 视觉与引导细节对齐

> 关联 Spec：`production/specs/beads-hint-v3-visual-parity/spec.md` ｜ Task ID：`WXG-T-1434`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-hint-v3-visual-parity/`：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette/wood-palette、禁止 Math.random()）；新增切片直连 `config/tuning/<subfile>.js`（禁 barrel），严守 `arch-baseline.json` 全部 R-7 棘轮（不放宽基线），不得触碰 `§5 Out of Scope` 或回退 `WXG-T-1433`/`d5744f3dc`/`1ab884bee`/`34ebf93b0` 演进；若必须改动白名单外文件，立即停下回报。
4. 按依赖逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾执行 `pnpm run framework:sync`、如有金样帧变动按官方 `tests/ui-golden-capture.ts` 重抓并登记 `docs/architecture/ui-architecture-beads.md §12`，跑通 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 连击 4 档有图动效补齐 + 结算烟花升空/星屑/翻滚升级
  - [x] SubTask 1.1: 抽出 `combo/plaque-vfx.ts` 并修复有图腿扫光/冲击波、弹出过冲与 4 角星/火星拖尾
    - **目标文件**：`games/beads/src/view/play-page/combo/plaque-vfx.ts`（新建）、`games/beads/src/view/play-page/draw-combo-vfx.ts`
    - **具体改法**：迁出 `drawComboPlaque`/`drawComboSparks` 至子切片（直连 `config/tuning/<subfile>.js`，`draw-combo-vfx.ts` 腾出 ~165L 棘轮余量）；有图态（`menuBitmapReady`）同样叠加 Lv3 斜扫光（`p∈(0.10,0.65)`）与 Lv4 扩散冲击波环（`p<0.55`）；放开 `sc` 上限至 `1.22` 恢复弹出过冲；`drawComboSparks` 补阻尼重力、每第 3 枚旋转 4 角星芒（16-float scratch）与 Lv4 火星发光尾迹短线
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-vfx.test.ts tests/flow-combo-score-and-tray-fix.test.ts`
  - [x] SubTask 1.2: 升级 `drawFinaleFireworks`（3 枚拖尾升空火箭 + 重力弧线 + 14 枚 4 角星屑 + 彩带 3D 翻滚）并将 `CONFETTI_MS` 调至 `1600ms`
    - **目标文件**：`games/beads/src/config/tuning/motion-hint.ts`、`games/beads/src/view/scene-vfx/finale-and-confetti.ts`、`games/beads/tests/confetti.test.ts`
    - **具体改法**：`CONFETTI_MS = 1600`（纯表现层，不动 `§3`）；礼花弹拆升空段（`u < 0.28`，底端金尾白头升空）+ 炸裂段（闪光球 + 扩散环 + 24 重力拖尾菊花星芒 + 14 旋转 4 角星屑）；54 枚彩带纵轴乘 `max(0.22, |cos(flip)|)`；预分配 ≤180 槽零分配零 RNG；同步 `tests/confetti.test.ts` 时长断言
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/confetti.test.ts tests/hint-v3-vfx.test.ts`

- [x] Task 2: 告急闹钟同频锁相修复 + 顶栏下方防叠压
  - [x] SubTask 2.1: 修正 `urgentClockEnvelope` 多频铃响与 `drawHud` 告急视觉（零平移/左右金声波弧/双层红晕/本体不闪暗）
    - **目标文件**：`games/beads/src/view/scene-vfx/ui-motion-and-hints.ts`、`games/beads/src/view/play-page/draw-hud.ts`
    - **具体改法**：预警 `1000ms/340ms/0.20rad`、冲刺 `600ms/320ms/0.34rad`，活跃窗内 `beatEnv = sin(bt·π)` 同步驱动 `pulse` 与 `angleRad = sin(bt·5π)·maxAng·beatEnv`；移除 `icx` 误平移；图标与倒计时文字恒 `alpha = 1`；双层同频红边描边光晕（`back: true`）；闹钟左右两侧对称绘制暖金声波弧（`uPulse > 0.15 && !reduceMotion`）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/scene-vfx.test.ts tests/hint-v3-vfx.test.ts`
  - [x] SubTask 2.2: 核正心流胶囊 / 进度条 / Scene 5 加时轻标纵坐标避免重叠
    - **目标文件**：`games/beads/src/view/play-page/shared.ts`
    - **具体改法**：将 `drawFlowComboCapsule` 锚于新进度条（`barY = infoY - 28`）下方留 `10px` 净空；`drawTimerBonusLabel` 在心流胶囊活跃时自动避让至其下方，保证关名/进度条/心流胶囊/加时轻标四层零重叠
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/hint-v3-vfx.test.ts`

- [x] Task 3: 全圆形提示环统一 + 托盘挡路圆虚线框 + 错填/抠窗精修
  - [x] SubTask 3.1: 将 `ringFitRadius` / `drawDashedRing` / 圆形 `drawIdleHintRing` 收口至 `locate-vfx.ts` 并补 1.30× 抠窗暖金细框
    - **目标文件**：`games/beads/src/view/locate-vfx.ts`、`games/beads/src/view/play-page/shared.ts`、`games/beads/src/view/play-page/draw-grid/overlays-locate.ts`
    - **具体改法**：`locate-vfx.ts` 导出 `ringFitRadius`、`drawDashedRing` 与全圆形 `drawIdleHintRing`（外缘钳 `ringFitRadius`，含外扩脉冲圆）；`shared.ts` 改为一行 re-export（显著远离 500L 上限）；`overlays-locate.ts` 改引 `drawDashedRing` 去重；`drawLocateCutoutOverlay` 洞口叠 `2px` 暖金细框
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/flow-hint-ui.test.ts tests/e4-e6-locate-and-guide-ui.test.ts`
  - [x] SubTask 3.2: 聚焦可落空格环 / 托盘挡路态 / 错填反馈全改圆形并修正错填 `×` 奶油白
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`
    - **具体改法**：`drawFocusTargetRing` 改三层圆形（内衬圆 + 白衬圆环 + 主圆环）；`blockCueOn` 从四角方折角改为调用 `drawDashedRing`（单色圆虚线框，半径按 `gridPitch/2 - 4` 钳位）；`deniedP` 外环改圆形 `builder.circle` + 奶油白 `palette.panel` 交叉 `×`（`reduceMotion` 静态红圆环）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/denied-press.test.ts tests/flow-hint-ui.test.ts tests/v4-urgent-hint-vfx-ui.test.ts`

- [x] Task 4: Scene 1 强引导细节收尾（步 1 进度条 + 整片簇挖洞 + 步 2→3 飞萤 + 暖金脉冲）
  - [x] SubTask 4.1: 扩展连通簇包围盒与步 1 进度 / 步 2→3 飞萤状态投影
    - **目标文件**：`games/beads/src/config/tuning/motion-hint.ts`、`games/beads/src/systems/onboarding.ts`、`games/beads/src/systems/tutorial-director.ts`、`games/beads/src/game/state/play.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **具体改法**：`motion-hint.ts` 增 `TUTORIAL_FIREFLY_MS = 380`；`onboarding.ts::Scene1TargetResult` 增 `minRow/maxRow/minCol/maxCol` 并在 BFS 中同步写入；`tutorial-director.ts` 改 `_clusterHole` 圈住整片连片簇，增 `stepAutoProgress` 与 `fireflyElapsedMs`；快照与 `snapshot-projection.ts`（限增 2 行守 754L 棘轮）投影两标量
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts`
  - [x] SubTask 4.2: `tutorial-spotlight.ts` 绘步 1 暖金进度条、遮罩上飞萤与暗区暖金脉冲
    - **目标文件**：`games/beads/src/view/tutorial-spotlight.ts`
    - **具体改法**：步 1 气泡底部内沿绘 4px 暖金自动推进进度条；`tutorialHud` 容器内 `snap.tutorialFireflyElapsedMs > 0` 时调用 `drawLocateFirefly`（自 `LOCATE_HINT_RECT` 中心飞向挖洞框中心）；暗区连点脉冲 `snap.tutorialPulse > 0` 切暖金描边 `WOOD_CONTROL_INK.goldAccent`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tutorial-director.test.ts`

- [ ] Task 5: 聚焦测试、镜像同步、金样重抓与全量门禁
  - [x] SubTask 5.1: 新增 `hint-v3-visual-parity.test.ts`（≤400L）覆盖 `spec.md §6` 全部场景并随迁受影响旧单测
    - **目标文件**：`games/beads/tests/hint-v3-visual-parity.test.ts`（新建）及白名单内受影响测试
    - **具体改法**：覆盖有图态 Lv3 扫光/Lv4 冲击波/弹出过冲/4 角星与拖尾、烟花升空段与 4 角星屑、告急同频对称金声波弧与零平移零闪暗、顶栏四层零重叠、闲置/聚焦/挡路/错填全圆形与奶油白 `×`、Scene 1 步 1 进度条/整片簇挖洞/飞萤/暖金脉冲、以及 `reduceMotion` 与缺图降级腿
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-visual-parity.test.ts tests/hint-v3-vfx.test.ts tests/tutorial-director.test.ts tests/confetti.test.ts`
  - [ ] SubTask 5.2: 同步框架镜像、官方脚本重抓金样（如有帧变更并登记 `§12`）与全量门禁
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：执行 `pnpm run framework:sync`；若 `ui-golden.test.ts` 报帧变动则用官方 `tests/ui-golden-capture.ts` 重抓并登记 `§12`（严禁手改夹具 JSON）；跑通全量门禁
    - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 3 depends on Task 2（共用 `shared.ts` 避免冲突）
- Task 4 depends on Task 3（`tutorial-spotlight.ts` 复用 `locate-vfx.ts::drawLocateFirefly`）
- Task 5 depends on Task 1, Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P1]** 随迁一审追认扩入白名单的 5 份既有单测（收清本单引入的 7 处红断言）
  - **级别**：P1（本单契约变更导致 `pnpm run verify` 的 `test` 步骤多出 5 文件 / 7 处失败，规划端已追认扩入 `spec.md §4` 白名单）
  - **目标文件**：
    - `games/beads/tests/feedback-vfx.test.ts`
    - `games/beads/tests/flow-audit-regressions.test.ts`
    - `games/beads/tests/selection-anchor.test.ts`
    - `games/beads/tests/combo-audio-sync.test.ts`
    - `games/beads/tests/bead-style-settings.test.ts`
  - **具体修改要求**（⛔ 不得削弱核心不变量断言，仅将旧形状/旧载体断言对齐 `spec.md §3` 新契约）：
    1. `feedback-vfx.test.ts`（L346 / L391 / L855）：告急计时读数按 `spec §3.3` 恒 `alpha = 1`，将 L346/L391 与 L855 BD-10 周期采样载体改对**告急红边外描边 `stroke` 的 alpha**（`PLAN_D_URGENT_GLOW`），验证脉冲在活跃峰/休止谷变化、`reduceMotion` 下静态恒定、且周期符合 `DANGER_PULSE_MS = 1000ms`（≤3Hz）。
    2. `flow-audit-regressions.test.ts`（L266）：托盘挡路轻环已由 4 角方折角（8 线）改为 `drawDashedRing` 16 段圆虚线，更新断言期望为 `16` 并同步注释说明。
    3. `selection-anchor.test.ts`（L838）：`ringCount` 改按 `cmd.kind === 'circle'` 且 `stroke` 匹配 `focusInk` 统计聚焦环（`drawFocusTargetRing` 已统一为全圆形）。
    4. `combo-audio-sync.test.ts`（L674–675）：Lv3 飘字火星池每第 3 枚为 4 角星 `polygon`（6 枚，偶数位含中心高光圆），若 `lv3Toast` 处于 `p∈(0.10,0.65)` 则另含 1 枚斜扫光 `polygon`；按实际 `spec §3.1` 命令数精确断言 `polygon`（扫光 + 4 角星）与 `circle`（余下火星 + 星心高光）。
    5. `bead-style-settings.test.ts`（L1017）：`radii()` 在统计盘面珠体半径时排除 `drawFocusTargetRing` 提示环圆（仅统计珠体圆/孔圆，或先清除选色锚/按珠体样式过滤），保持 `maxSmall < maxFull` 且 `2 * max < pitch` 严格断言不变。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/feedback-vfx.test.ts tests/flow-audit-regressions.test.ts tests/selection-anchor.test.ts tests/combo-audio-sync.test.ts tests/bead-style-settings.test.ts`

- [ ] `T-Fix-02` **[P2]** 消除 `plaque-vfx.ts:152` 热路径逐帧闭包分配 + 刷新交接台账状态
  - **级别**：P2（与 `WXG-T-1428 T-Fix-07` 同类热路径零分配洁净项，顺带完成 `tasks.md` SubTask 5.2 与 `checklist.md` 核正）
  - **目标文件**：
    - `games/beads/src/view/play-page/combo/plaque-vfx.ts`
    - `production/specs/beads-hint-v3-visual-parity/tasks.md`
    - `production/specs/beads-hint-v3-visual-parity/checklist.md`
  - **具体修改要求**：
    1. `plaque-vfx.ts:152` 移除 `drawComboPlaque` 内的逐帧局部闭包 `const clampX = (x: number): number => ...`，提取为模块级纯函数 `function clampRange(x: number, lo: number, hi: number): number`；执行 `pnpm run framework:sync` 同步镜像。
    2. 复跑全部 18 个关联测试套件与 `pnpm run verify`，确认本单引入失败清零（仅余 base 存量 4 测试文件与 `check:cocos-mask` 旧构建产物，按 K-243 如实记录），勾选 `SubTask 5.2` 与 `T-Fix-01/02`，并在 `checklist.md §1` 注明 `bf48ff3a4` 为编辑器签发 `.meta`（含 `combo`/`hud` 4 枚新脚本 meta 与 4 枚 Wave 2 纹理 meta 键重排，非手写）。
  - **验证命令**：`pnpm run framework:sync && pnpm run typecheck && pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/hint-v3-visual-parity.test.ts tests/feedback-vfx.test.ts tests/flow-audit-regressions.test.ts tests/selection-anchor.test.ts tests/combo-audio-sync.test.ts tests/bead-style-settings.test.ts && pnpm run verify`
