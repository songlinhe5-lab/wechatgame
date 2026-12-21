# Checklist: 独立美化轨 · v4.6 过关烫豆四拍仪式与视图防线

> 关联：`production/specs/beads-v4-iron-ritual-and-view-lod/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1353`

## 1. 白名单与工程铁律
- [x] 全部改动严格落在 `spec.md §4` 白名单内（含用户授权扩白名单的 `wxg-t-211-s3-seal.json` 与 `audio-dispatch.test.ts` 时序同步 1 行；零触碰 `systems-index.md`、`tuning/gameplay.ts`、`tuning/menu.ts`、`src/systems/**`、`beads-game.ts`、`board-tap-router.ts`、`meta-*.ts`、`beads-shell.ts`）
- [x] 未暂存或修改 4 项并发脏文件（`games/beads/package.json`、`my-skills/wxgame-image-gen/SKILL.md`、`detail-tips.ts.meta`、`flow-modifiers.ts.meta`）
- [x] L1–L5 合规：零 `.scene/.prefab/.meta`、零新增 PNG/音效、零裸 hex 颜色、零 `Math.random()`、格循环内零堆分配

## 2. 表现与时序核对
- [x] M4 四拍总长 `1650ms`、`280ms` 起可快进、`ironFused@1020ms`、`onIronDing@1280ms`、D1 `400ms` 静态定型
- [x] 助烫纸 `paperAlpha` 在拍 1 终 / 拍 2 稳态 / 拍 3 起连续 `0.32` 无跳闪；拍 3 揭纸卷角位移 `76px`
- [x] 保留 `holeless` 珠面材质（无纯色死方块），鼓胀等比 `gridCell*0.10`，`resolveBeadIronGlazeAlpha` 分流 `0.22 / 0.10`
- [x] 9 朵双圆柔雾热汽严格落在盘面内容包围盒内；拍 4 `drawBoardOutline(..., boardScale)` 同缩放零脱节
- [x] E3 `<14px` 密盘跳过格内上折符与格内 `ghostSymbol`，`>=14px` 恢复全量细节
- [x] M5 `3px` 完成度进度条已脱离闹钟胶囊、独立锚关标下方（`y=infoY-22`，基准 `1202..1205`，距关标描边底缘 `1210` 留 `5px` 净空）且 U1 告急态零摇晃

## 3. 金样、门禁与收尾
- [x] `docs/architecture/ui-architecture-beads.md §12` 先登后采完成，`wxg-t-298-ui-golden.json` 经官方脚本重抓（菜单 5 态与珠体 96/96 零漂移）；`wxg-t-211-s3-seal.json` 经官方 `bead-style-seal-recapture.ts` 重抓（`recheck-31-t1353-m5-relocate` 0/0）
- [x] 定向测试（`iron-finale` 33/33 / `v4-urgent-hint-vfx-ui` 30/30 / `bead-material-feedback` 14/14 / `confetti` 14/14 / `audio-dispatch` 47/47 / `ui-golden` 15/15 / `bead-style-seal` 12/12，合计 7 套件 **165/165**）全绿
- [x] `framework:sync` + `framework:sync:check` + `pnpm run verify` **26/27 PASS**（`test` 等 26 项全绿；唯一 FAIL 项 `check:cocos-mask` 为既有陈旧构建产物 `games/beads/cocos/build/wechatgame` 缺 `ui_btn_side_wood_normal` / `ui_btn_dialog_close` 两张菜单纹理，与本单 0 PNG 无关，按 K-243 透明披露）
- [x] `production/TASKS.md` 与 `TASKS-DETAIL.md` 已回填 `WXG-T-1353` 完成状态
- [x] `pnpm run kb:sync -- --task=WXG-T-1353` 已执行并摘录统计（活跃 `265` / 归档 `0` / 新补号 `0` / `nextId` `269`，`knowledge/CHANGELOG.md` 因 0 新增误截断已还原）
- [x] 已 `commit` + `push` 并完成 `git ls-remote origin develop` + `git reflog show origin/develop` 取证

## 4. 独立盲审结案记录（2026-12-21 · Neon）
- **审阅演进**：一轮 `311ee94dd` 盲审 FAIL 追加 `T-Fix-01..04`（`7154800b9`）→ 返工提交 `47924aa37` 全部清零 → 二次盲审 **`PASS`（0 P0 / 0 P1 / 0 P2）**。
- **门禁实证**：定向 7 套件 **165/165**，`tsc`（framework / beads / beads-opendata / breakout）与 7 项静态门全绿，`pnpm run verify` **26/27 PASS**（唯一红 `check:cocos-mask` 实证为既有陈旧构建产物缺 2 张菜单纹理，与本单 0 PNG 无关，按 K-243 披露）。
- **并发工作树隔离（K-045）**：未暂存脏文件 `games/beads/package.json` 已严格隔离未混入各轮提交。
