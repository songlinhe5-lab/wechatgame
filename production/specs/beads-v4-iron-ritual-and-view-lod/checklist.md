# Checklist: 独立美化轨 · v4.6 过关烫豆四拍仪式与视图防线

> 关联：`production/specs/beads-v4-iron-ritual-and-view-lod/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1353`

## 1. 白名单与工程铁律
- [ ] 全部改动严格落在 `spec.md §4` 白名单内（零触碰 `systems-index.md`、`tuning/gameplay.ts`、`tuning/menu.ts`、`src/systems/**`、`beads-game.ts`、`board-tap-router.ts`、`meta-*.ts`、`beads-shell.ts`）
- [ ] 未暂存或修改 4 项并发脏文件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`）
- [ ] L1–L5 合规：零 `.scene/.prefab/.meta`、零新增 PNG/音效、零裸 hex 颜色、零 `Math.random()`、格循环内零堆分配

## 2. 表现与时序核对
- [ ] M4 四拍总长 `1650ms`、`280ms` 起可快进、`ironFused@1020ms`、`onIronDing@1280ms`、D1 `400ms` 静态定型
- [ ] 助烫纸 `paperAlpha` 在拍 1 终 / 拍 2 稳态 / 拍 3 起连续 `0.32` 无跳闪；拍 3 揭纸卷角位移 `76px`
- [ ] 保留 `holeless` 珠面材质（无纯色死方块），鼓胀等比 `gridCell*0.10`，`resolveBeadIronGlazeAlpha` 分流 `0.22 / 0.10`
- [ ] 9 朵双圆柔雾热汽严格落在盘面内容包围盒内；拍 4 `drawBoardOutline(..., boardScale)` 同缩放零脱节
- [ ] E3 `<14px` 密盘跳过格内上折符与格内 `ghostSymbol`，`>=14px` 恢复全量细节
- [ ] M5 `3px` 完成度进度条已脱离闹钟胶囊、独立锚顶栏底缘且 U1 告急态零摇晃

## 3. 金样、门禁与收尾
- [ ] `docs/architecture/ui-architecture-beads.md §12` 先登后采完成，`wxg-t-298-ui-golden.json` 经官方脚本重抓（菜单 5 态与珠体 96/96 零漂移）
- [ ] 定向测试（`iron-finale` / `v4-urgent-hint-vfx-ui` / `bead-material-feedback` / `confetti` / `ui-golden` 15/15 / `bead-style-seal` 12/12）全绿
- [ ] `framework:sync` + `framework:sync:check` + `pnpm run verify` **27/27 PASS**
- [ ] `production/TASKS.md` 与 `TASKS-DETAIL.md` 已回填 `WXG-T-1353`
- [ ] `pnpm run kb:sync -- --task=WXG-T-1353` 已执行并摘录统计（无新增时还原 `knowledge/CHANGELOG.md`）
- [ ] 已 `commit` + `push` 并完成 `git ls-remote origin develop` + `git reflog show origin/develop` 取证
