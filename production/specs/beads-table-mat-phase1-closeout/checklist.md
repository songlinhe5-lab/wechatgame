# Acceptance Checklist: beads-table-mat-phase1-closeout (`WXG-T-1463`)

## 1. 功能与验收场景（对应 `spec.md §6`）
- [x] **S1 局内真路径闭合**：`drawPlayPage` 渲染 `cool-violet` / `sakura-linen` / `celadon-cloth` 时，命令流均包含对应 `back: true` 外缘轻装饰图元（`wood-controls.ts` 导出与 `table-mat-surface.ts` 为同一函数引用）。
- [x] **S2 装扮馆预览卡三面同源**：`drawTableMatTrayRaw` 委托 `drawTableMatPreviewSwatch`，4 款一期垫纹样与局内同源（去除了多余书角折线/纸纤维/中心圆环/虚线车缝/散落花瓣/中央菱形），且 `geo.scale = 0.5` 与 `1` 命令数一致（K-186）。
- [x] **S3 双端海报与默认暖纸零漂移**：`warm-paper` 在对局与双端海报零新增图元；三款付费垫 5:4 分享卡与竖版预览弹窗画芯及 4 字印章位置/尺寸正常。
- [x] **S4 边界与回落安全**：未知 `skinId` 安全回落 `warm-paper`；`w <= 0 || h <= 0` 安全早退不抛异常。
- [x] **S5 S6 零嵌套裁切不变量**：`allKnownSkins()` 全部 7 款在 `drawTableMatTrayRaw` 中满足 `clip === 0`、`unclip === 0`、`blit === 0` 且图元数 ≥ 8。

## 2. 红线与架构门禁
- [x] **零业务玩法/数值变动**：未触碰 `gameplay-scoring.ts`、`state-machine-builder.ts`、`systems-index.md §3`、`packages/framework/src/core/**`。
- [x] **一期池纯净**：`registeredSkins()` 保持 4 款不扩池。
- [x] **静态与热路径红线**：零裸 hex、零 `Math.random()`、零 `import 'cc'`、零新增 `config/tuning.js` barrel 引入、零 `.meta`/`.scene`/`.prefab` 手改（L1）。
- [x] **体量棘轮护栏**：`table-mat-surface.ts` 475L ≤ 480L（`drawTableMatPreviewSwatch` 拆出预备池分支后 112L ≤ 120L），`wood-controls.ts` 934L→748L（净减 186L ≥ 150L），`theme-cards.ts` 389L（只减不增），`table-mat-phase1-closeout.test.ts` 247L ≤ 400L。
- [x] **脏文件隔离（K-045 / K-243）**：5 份无关工作树脏文件（`draw-powerup-band.ts` + 镜像、`shared.ts` + 镜像、`games/beads/package.json`）及仓内其余无关脏文件全程未修改、未暂存、未还原。

## 3. 自动化命令门禁（执行端实跑并贴结果）
- [x] `pnpm run typecheck` — PASS（3/3 workspace projects）
- [x] `pnpm run check:es5spread` — PASS（452 shipped files）
- [x] `pnpm run framework:sync:check` — PASS（beads 129+308 / breakout 129+16）
- [x] `pnpm run check:tasks` — PASS（主表 682 行 / 详情 708 节配对完整）
- [x] `pnpm run check:arch` — 白名单文件 0 新增违例（`table-mat-surface.ts` / `play-page.ts` / `theme-cards.ts` 均 0 违例；`wood-controls.ts` 934L→749L 净减 186L，仍高于既有基线 644L 属存量债；其余 23 条均为非白名单存量债，按 K-243 披露）
- [x] `pnpm --filter @wxgame/beads test -- tests/table-mat-phase1-upgrade.test.ts tests/table-mat-phase1-closeout.test.ts` — **18/18 全绿**（`upgrade` 11/11 + `closeout` 7/7）；注：`tests/ui-golden.test.ts` 存在 13 态既有工作树存量红灯（`MainMenuPage` / `LevelSelectPage` / `SettingsModal` / `SigninModal` / `PlayPage` 等，含无关脏文件 `draw-powerup-band.ts` / `shared.ts` 改动；本单暖纸零新增图元已由 S2/S3/S4 实证，按 K-243 披露不重抓金样）

## 4. 人工验收 `[R]`（仅需在实机/微信开发者工具快速目检）
- [ ] `[R]` 装扮馆「台面垫」页签中，4 款一期垫预览样本无裁切异常、无位图底板错位，且视觉语言与进入对局后的桌面质感一致。
- [ ] `[R]` 穿戴 `cool-violet` / `sakura-linen` / `celadon-cloth` 进入任意关卡，桌面外缘装饰清晰压在珠面之下（不干扰棋盘读色），过关分享海报画芯与左下角 4 字印章显示正常。

## 5. 交接回填
- [x] `tasks.md` 任务项全部勾选 `[x]`。
- [x] 仅暂存白名单内改动并输出验收证据供盲审（`wxgame-handoff-review`）。
