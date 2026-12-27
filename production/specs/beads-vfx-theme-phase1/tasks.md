# Tasks: 装扮馆光效主题（`VfxTheme`）一期可感升级

> 关联 Spec：`production/specs/beads-vfx-theme-phase1/spec.md` ｜ Task ID：`WXG-T-1447`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-vfx-theme-phase1/`：
1. 完整阅读 `production/specs/beads-vfx-theme-phase1/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源（`games/beads/design/proposals/2026-12-27-vfx-theme-system-design.md`）与 `K-045/K-046/K-243/K-258` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止裸 hex、禁止 Math.random()、禁止新增 PNG/音频）；不得触碰 `§5 Out of Scope` 与工作树既有并发脏件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `node tools/scripts/sync-framework-to-cocos.mjs`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`（既有存量红按 K-243 如实披露），更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 升级 `VfxTheme` 五通道契约与修正「暖木原韵」撞色
  - [x] SubTask 1.1: 扩展 `VfxTheme` 类型与 5 套主题元数据并修正 `warm-wood-origin` 色板
    - **目标文件**：`games/beads/src/config/vfx-themes.ts`
    - **具体改法**：新增导出 `VfxImpactStyle`、`VfxColorWaveBurstSpec`、`VfxTrayVisualSpec`、`VfxFlightTrailSpec`、`VfxAudioAccentSpec`；按 `spec.md §3.2` 为 5 套主题补齐 `tagline`、`impactStyle`、`colorWaveBurst`、`finaleTintRatio`；将 `WARM_WOOD_ORIGIN_VFX_THEME` 更新为校验通过的暖琥珀色板（`#A85A34`/`#6E341A`/`#D68E64`/`#F4EAE1`/`#522714`/`#E8A068`/`#F5C49B`/`#DB9560`/`#4E2312`）；保持注册序与原导出函数不变。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts`

- [x] Task 2: 落子冲击形态差异化与烫熨拍 4 / 齐备爆发接通
  - [x] SubTask 2.1: 按 `theme.impactStyle` 重写非经典落子冲击，接入 `colorWaveBurst` 与全主题烫熨拍 4
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/overlays-finale.ts`
    - **具体改法**：
      1. `classic` 100% 走原分支（S2 零漂移）。
      2. 在模块顶层预分配 `polygon` 顶点缓冲（零分配），按 `theme.impactStyle` 分别绘制：`amber-bloom`（双层暖金柔光环 + 4 粒微屑）、`sakura-petal`（柔粉细环 + 4 枚确定性黄金角外飞且带旋转倾角的椭圆花瓣多边形）、`water-ripple`（外细内柔错拍双圈扩散水波环 + 3 粒水光点）、`gold-glint`（流光环 + 旋转四角星芒多边形 + 恢复星屑，取消此前跳过星屑与 0.45 压暗）。
      3. `reduceMotion === true` 时非经典主题统一退化为单层轻柔和光环，不输出散射与旋转多边形。
      4. 单色齐备爆发改读 `theme.colorWaveBurst.maxMs` 与 `starCount`（`> 300ms` 立即 0 命令）。
      5. 烫熨拍 4 星屑由仅 `gold-stardust` 扩展为全部 `!theme.isClassic` 主题均按 `theme.vfxAccent` / `theme.vfxGlow` 着色。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts`

- [x] Task 3: 打通局内剩余 3 处高潮链路并补强非经典托盘立体感
  - [x] SubTask 3.1: 透传 `vfxTheme` 并接入道具扫光、加时飞钟与通关礼花彩带
    - **目标文件**：`games/beads/src/view/play-page.ts`、`games/beads/src/view/play-page/draw-powerup-band.ts`、`games/beads/src/view/play-page/draw-combo-vfx.ts`、`games/beads/src/view/scene-vfx/finale-and-confetti.ts`
    - **具体改法**：`play-page.ts` 将已解析的 `vfxTheme` 透传给 `drawSweep`、`drawTimeBonusFlies`、`drawFinaleFireworks`；`drawSweep` 与 `drawTimeBonusFlies` 在 `!theme.isClassic` 时消费 `theme.vfxAccent` / `theme.vfxGlow`；`drawFinaleFireworks` 使用模块级预分配颜色数组（零分配），按 `theme.finaleTintRatio` 将主题色混入礼花与彩带主色池（`classic` 直接走原常量数组）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/confetti.test.ts`
  - [x] SubTask 3.2: 补强非经典程序化托盘的层次立体感
    - **目标文件**：`games/beads/src/view/play-page/draw-tray.ts`
    - **具体改法**：在不触碰 `classic` 分支的前提下，为非经典程序化底槽补充内槽顶部微暗凹边与底部柔反光条，适度提升槽位环辨识度（仍保持哑光低饱和不抢豆面）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts`

- [x] Task 4: 装扮馆卡片微标、确认页生效说明、文案统一与买卖反馈
  - [x] SubTask 4.1: 卡片右上叠加 `impactStyle` 专属微标，确认页展示 `tagline` 并统一文案
    - **目标文件**：`games/beads/src/view/skins-content/theme-cards.ts`、`games/beads/src/view/skins-content/confirm-page.ts`、`games/beads/src/view/skins-content.ts`
    - **具体改法**：`drawVfxThemeTrayRaw` 按 `theme.impactStyle` 在迷你托盘右上绘制对应主题微标（双暖晕 / 樱花瓣 / 双水波 / 四角星芒）；确认页在光效预览下方显示 `theme.tagline` 一行生效说明；统一页签与确认弹窗内的「光效」称呼。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-dual-tab.test.ts tests/vfx-theme-and-tray-skins.test.ts`
  - [x] SubTask 4.2: 补齐 `vfx-tray` 购买/穿戴音效与成功 Toast 反馈
    - **目标文件**：`games/beads/src/game/beads-shell/meta-action-coordinator.ts`
    - **具体改法**：在 `vfx-tray` 购买成功分支补播放解锁音效与 `showShellToast('已解锁并穿戴：' + vfxThemeLabel(id), 2000, 'success')`；在切换穿戴分支补播放切换音效与 `showShellToast('已切换：' + vfxThemeLabel(id), 1600, 'info')`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts`

- [x] Task 5: 排查并修复「豆子不够时点击确认购买无提示」的 Toast 显示缺陷
  - [x] SubTask 5.1: 定位确认弹窗打开状态下 warning Toast 未可见的根因并做最小修复
    - **目标文件**：`games/beads/src/game/beads-shell/meta-action-coordinator.ts`、`games/beads/src/ui/ui-root.ts`、`games/beads/src/view/toast-view.ts`（仅修改实际根因所在文件）
    - **具体改法**：排查 `showShellToast` → `UiRoot` `toast` 容器绘制顺序/显隐条件/脏帧刷新或被确认页遮罩吞没的原因并修复，确保在装扮馆确认弹窗打开时点击余额不足的购买按钮能立即在弹窗上方看到「豆子不足，还差 X 豆」。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/toast-view.test.ts`

- [x] Task 6: 新增聚焦测试、Cocos 镜像同步与全量自验
  - [x] SubTask 6.1: 新建聚焦单测文件覆盖 `spec.md §6` 全部场景
    - **目标文件**：`games/beads/tests/vfx-theme-phase1-effects.test.ts`（≤ 400L）；必要时最小适配 `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
    - **具体改法**：覆盖 5 套主题色板两两不重复、4 种 `impactStyle` 落子指令形态差异、`classic` 零漂移、`reduceMotion` 降级、`drawSweep`/`drawTimeBonusFlies`/`drawFinaleFireworks`/烫熨拍 4 接通、装扮馆购买/穿戴 Toast 与音效、余额不足点击确认购买弹窗上方输出 Toast 命令。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-phase1-effects.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts tests/toast-view.test.ts`
  - [x] SubTask 6.2: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（对应白名单镜像）
    - **具体改法**：执行 `node tools/scripts/sync-framework-to-cocos.mjs`，运行 `--check`、`typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:tasks` 与 `pnpm run verify`（既有存量红按 K-243 如实披露）。
    - **验证命令**：`node tools/scripts/sync-framework-to-cocos.mjs --check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread`

## Task Dependencies

- Task 2, Task 3, Task 4 depend on Task 1
- Task 5 is independent of Task 1–4（可与 Task 4 合并验证）
- Task 6 depends on Task 1, Task 2, Task 3, Task 4, Task 5

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] T-Fix-01 (P0 · 架构门禁 `R-7-size-ratchet` 回归清零): 收敛本任务触碰的 4 个源码文件体量，消除新增 `R-7-size-ratchet` 违例
  - **受影响文件与实测数据**：
    1. `games/beads/src/view/play-page/draw-powerup-band.ts`：基线 499L → 现状 509L / 6767 tok（硬上限 `500L / 7500 tok`，超 +9L）。
    2. `games/beads/src/view/scene-vfx/finale-and-confetti.ts`：基线 471L → 现状 518L / 6101 tok（硬上限 `500L / 7500 tok`，超 +18L）。
    3. `games/beads/src/view/play-page/draw-tray.ts`：基线 681L → 现状 693L / 13063 tok（棘轮上限 `702L / 13043 tok`，token 超 +20 tok）。
    4. `games/beads/src/game/beads-shell/meta-action-coordinator.ts`：基线 676L → 现状 687L / 10597 tok（既有超棘轮上限 `624L / 9539 tok`，本任务净增 +10L 违背「只减不增」原则）。
  - **修复要求**：在不改变语义、不引入热路径分配、不新增白名单外文件的前提下：
    - 将 `draw-powerup-band.ts` 收敛至 `≤ 500L`（`≤ 7500 tok`）；
    - 将 `finale-and-confetti.ts` 收敛至 `≤ 500L`（`≤ 7500 tok`），同步可将 `ensureFinaleColors` 内两次临时数组字面量改为静态复用或直接按索引取色；
    - 将 `draw-tray.ts` 收敛至 `≤ 13043 tok`（且 `≤ 702L`）；
    - 将 `meta-action-coordinator.ts` 收敛至不高于基线 `676L`（可将 `vfx-tray` 购买/切换 Toast 收拢为短行表达）。
  - **验收标准**：`pnpm run check:arch` 中上述 3 个新增违例文件（`draw-powerup-band.ts`、`finale-and-confetti.ts`、`draw-tray.ts`）彻底清零，`meta-action-coordinator.ts` 行数/token 不高于基线 `d5026b573`；并重跑 `node tools/scripts/sync-framework-to-cocos.mjs --check` 与 `pnpm run typecheck`。

- [x] T-Fix-02 (P1 · 补强 `vfx-theme-phase1-effects.test.ts` 三处弱断言/伪阴性断言): 消除测试盲区，确保光效接通与降级真实受检
  - **受影响文件与行号**：`games/beads/tests/vfx-theme-phase1-effects.test.ts`（L238、L261–265、L281–286）
  - **根因**：
    1. L238 `reduceMotion=true` 断言检查的是 `sakura.vfxSecondary` 填充 polygon 为 0，但 `sakura-petal` 实际使用 `vfxAccent` / `vfxGlow`（从不使用 `vfxSecondary`），属于恒真伪阴性断言；
    2. L261–265 `drawSweep` 仅断言 `sweepCmds.length > 0`，未验证 `celadon.vfxAccent` / `celadon.vfxGlow` 是否真实写入扫光图元；
    3. L281–286 `drawFinaleFireworks` 仅断言 `fwCmds.length > 0`，未与 `classic` 态同帧对比颜色池差异。
  - **修复要求**：
    1. `reduceMotion=true` 改为断言 `sakura.vfxAccent` 与 `sakura.vfxGlow` 的 polygon 数为 0，并补充校验 `gold-glint` 在 `reduceMotion=true` 下无旋转四角星芒 polygon；
    2. `drawSweep` 断言非经典输出包含 `celadon.vfxAccent` 或 `celadon.vfxGlow`（且 `classic` 态不含）；
    3. `drawFinaleFireworks` 对比 `classic` 与 `celadon` 同帧输出的礼花/彩带 fill 色集合，断言两者存在确定性差异（非经典出现混色结果，经典仅用原常量池）；
    4. （顺带优化 P2）将 `vfx-theme-phase1-effects.test.ts:39` 的 `../src/config/tuning.js` barrel 导入改为直连子文件，并保持总行数 `≤ 400L`。
  - **验收标准**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-phase1-effects.test.ts` 全绿，且上述 3 条断言具备阴性判别力（若忽略 `theme` 参数或关闭 `reduceMotion` 守卫必定失败）。

