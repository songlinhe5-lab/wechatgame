# Execution Tasks: beads-table-mat-phase1-closeout (`WXG-T-1463`)

## 可直接复制给执行端（`wxgame-handoff-exec`）的启动指令

```text
请加载 wxgame-handoff-exec 技能，按 `production/specs/beads-table-mat-phase1-closeout/spec.md`、`tasks.md`、`checklist.md` 执行任务 WXG-T-1463（Base Commit: b0d16d983，轻量单域，target: beads）。

特别注意工作树隔离（K-045 / K-243）：
1. 本地工作树中 `games/beads/src/view/skins-content/theme-cards.ts` 与 `games/beads/tests/table-mat-phase1-upgrade.test.ts` 已有 S6 零 clip/unclip/blit 改造 WIP，请在其基础上增量完成，严禁回退 S6 守卫。
2. 本地工作树中以下 5 份文件为无关脏文件，严禁修改、严禁 git add、严禁 git checkout/restore：
   - games/beads/src/view/play-page/draw-powerup-band.ts（及 Cocos 镜像）
   - games/beads/src/view/play-page/shared.ts（及 Cocos 镜像）
   - games/beads/package.json
3. 完成后仅暂存白名单文件，回填 `tasks.md` 与 `checklist.md` 并输出验收证据。
```

---

## 原子任务拆解

### Task 1 · 修复 P0：清除 `wood-controls.ts` 旧实现并直连 `play-page.ts`
- **状态**: `[x]`
- **目标文件**:
  - `games/beads/src/view/wood-controls.ts`
  - `games/beads/src/view/play-page.ts`
- **具体操作**:
  1. 在 `games/beads/src/view/wood-controls.ts` 中删除 L753–934 的旧版 `drawTableMatSurface` 函数体及关联旧注释。
  2. 在 `games/beads/src/view/wood-controls.ts` 中新增单行重导出：`export { drawTableMatSurface } from './table-mat-surface.js';`，保持既有外部引用完全兼容。
  3. 检查并清理 `wood-controls.ts` 中因删除旧函数而变为未使用的 import（如 `BeadsSkin` 若无其他引用则移除，避免 `TS6133`）。
  4. 将 `games/beads/src/view/play-page.ts:28` 的 `drawTableMatSurface` 导入改为 `import { drawTableMatSurface } from './table-mat-surface.js';`。
- **验证命令**:
  - `pnpm run typecheck`

### Task 2 · 修复 P1：在 `table-mat-surface.ts` 抽取零 `clip` 同源预览原语并接入 `theme-cards.ts`
- **状态**: `[x]`
- **目标文件**:
  - `games/beads/src/view/table-mat-surface.ts`
  - `games/beads/src/view/skins-content/theme-cards.ts`
- **具体操作**:
  1. 在 `games/beads/src/view/table-mat-surface.ts` 中新增导出 `drawTableMatPreviewSwatch(builder, skin, x, y, w, h, cardRadius, borderW, thinLw, medLw, shadowOff, innerRadius)`（扁平数值参数，零临时对象分配，若 `w <= 0 || h <= 0` 直接 `return`）：
     - 统一绘制柔和底影、桌垫基底、顶缘微光边、内缩安全区（`padX = w * 0.075`、`padY = h * 0.105`）与收边外框；
     - 严禁调用 `builder.clip` / `builder.unclip` / `builder.blit`（保 S6）；
     - 严禁裸 hex 与 `Math.random()`；
     - `warm-paper` (`pattern === 'none'`)：极简双细内框（确保与局内纯净素雅一致，且总图元数 ≥ 8 满足 S6 断言，不含书角折线与纸纤维）；
     - `cool-violet` (`pattern === 'studio-grid'`)：6×4 网格 + 实线内框 + 直接复用 `drawStudioGridEdgeMarks`（传入安全区矩形与 `back = false`），无中心圆环与底边刻度；
     - `sakura-linen` (`pattern === 'sakura-linen'`)：经纬亚麻织纹 + 双层实线内框 + 直接复用 `drawMiniSakura` 绘制左上/右下 2 朵 4 瓣小樱花（共 10 个圆盘 `rect`），无虚线车缝与散落花瓣；
     - `celadon-cloth` (`pattern === 'celadon-weave'`)：5 道交替素色横带与细横线 + 实线内框 + 直接复用 `drawCeladonCornerHuiwen` 绘制四角回纹（16 条正交线段），无中央菱形 `polygon`；
     - 保留二期预留 3 款（`walnut-plank` / `winter-fleece` / `gingham`）纯矢量无 `clip` 分支（固定循环次数满足 K-186）。
  2. 在 `games/beads/src/view/skins-content/theme-cards.ts` 中：
     - 引入 `drawTableMatPreviewSwatch`（来自 `../table-mat-surface.js`，严守切片红线零同级互引、零反引宿主）；
     - 将 `drawTableMatTrayRaw` 瘦身为按 `geo` 计算 `frameLen` 尺寸后直接委托 `drawTableMatPreviewSwatch(...)`；
     - 删除 `theme-cards.ts` 中不再使用的 `drawStitchedRect`、`drawSwatchSakura`、`MAT_DIAMOND_POINTS` 死代码。
- **验证命令**:
  - `pnpm run typecheck`
  - `pnpm --filter @wxgame/beads test -- tests/table-mat-phase1-upgrade.test.ts`

### Task 3 · Cocos 镜像同步与新增端到端闭环单测
- **状态**: `[x]`
- **目标文件**:
  - `games/beads/cocos/assets/scripts/game/view/{table-mat-surface,wood-controls,play-page}.ts`
  - `games/beads/cocos/assets/scripts/game/view/skins-content/theme-cards.ts`
  - `games/beads/tests/table-mat-phase1-closeout.test.ts`（新增，≤ 400L）
- **具体操作**:
  1. 运行 `pnpm run framework:sync` 自动同步 4 份目标视图镜像（⛔ 不手改 Cocos 镜像；确认未改动任何无关脏文件）。
  2. 新增 `games/beads/tests/table-mat-phase1-closeout.test.ts`（≤ 400L），逐条覆盖 `spec.md §6` 的 S1–S5：
     - S1：调用真实 `drawPlayPage` 分别验证 `cool-violet` / `sakura-linen` / `celadon-cloth` 在对局命令流中确实产出带 `back: true` 的边缘装饰图元（16 条准星刻度 / 10 个小樱花圆盘 + 双细框 / 16 条四角回纹）；
     - S2：验证 `drawTableMatTrayRaw` 在 `geo.scale = 1` 与 `0.5` 下的一期 4 款同源特征（无多余 `circle` / `polygon` / 虚线车缝，且命令数随 `scale` 不变满足 K-186）；
     - S3：验证一期 4 款双端海报（5:4 分享卡 + 竖版预览）与 `warm-paper` 零漂移；
     - S4：验证未知 `skinId` 在 `drawPlayPage` 中安全回落 `warm-paper`，以及 `w <= 0 || h <= 0` 在 `drawTableMatSurface` / `drawTableMatPreviewSwatch` 安全早退零图元零异常；
     - S5：验证 `allKnownSkins()` 7 款均零 `clip`/`unclip`/`blit`，且 `wood-controls.ts` 导出的 `drawTableMatSurface` 与 `table-mat-surface.ts` 为同一引用（`===`）。
- **验证命令**:
  - `pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads test -- tests/table-mat-phase1-upgrade.test.ts tests/table-mat-phase1-closeout.test.ts`

### Task 4 · 全套门禁校验与收口回填
- **状态**: `[x]`
- **目标文件**:
  - `production/specs/beads-table-mat-phase1-closeout/tasks.md`
  - `production/specs/beads-table-mat-phase1-closeout/checklist.md`
- **具体操作**:
  1. 运行全套验证门禁并记录精确数值结果：
     - `pnpm run typecheck`
     - `pnpm run check:es5spread`
     - `pnpm run framework:sync:check`
     - `pnpm run check:tasks`
     - `pnpm --filter @wxgame/beads test -- tests/table-mat-phase1-upgrade.test.ts tests/table-mat-phase1-closeout.test.ts tests/ui-golden.test.ts`
     - `pnpm run check:architecture`（确认本单白名单零新增违例）
  2. 检查 `git status` 与 `git diff --stat`，确认仅白名单文件有改动，5 份无关脏文件完好未触碰未暂存。
  3. 回填 `tasks.md` 任务状态与 `checklist.md` 逐项证据，停在验收门等待盲审或用户确认。

---

## Review Fix Queue

> 初始为空；若盲审（`wxgame-handoff-review`）发现 P0/P1 缺陷，按 `T-Fix-01` 顺序追加。
