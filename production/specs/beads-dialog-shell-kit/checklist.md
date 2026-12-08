# Checklist: 对话框外壳统一 · 包 A（DialogShell 契约与唯一入口）

> 关联：`production/specs/beads-dialog-shell-kit/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1207`

## 1. 契约与白名单

- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（新增 3 + 镜像 2 + tasks/checklist；⚠ 工作树另有**并发会话脏文件** `ux-spec.md` / `CHANGELOG-ux-spec.md` / `memory/INDEX.md` / `ctx/*` 与存量 dirty `package.json` —— 均非本包改动，提交时按隔离法不裹挟，K-243）
- [x] 导出符号、签名、常量与 `spec.md §3` 完全一致（`DIALOG_CLOSE` / `DialogTitleKey` **22 键**（菜单侧 12 + 对局侧 10，spec §3.1/§3.3 同口径）/ `DIALOG_TITLE_TEXTURES` 全表空串 / `DIALOG_TITLE_BOX = {0,0}` / 四个 `drawDialog*` 入口 / 五个换算器 re-export）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（17 弹窗绘制调用点零改动；`git diff` 无 view 层既有文件）
- [x] `modal-frame.ts` / `ui-theme.ts` / `ui-widgets.ts` / `meta-widgets.ts` / `wood-controls.ts` **零改动**（Task 3 不适用：编译无「未导出」报错，连 `export` 都无需补，`git diff` 为空可证）
- [x] `DIALOG_TITLE_BOX` 仍为 `{ w: 0, h: 0 }`（非零值仅测试内运行时注入 + afterEach 还原，⛔ 未改 tuning 文件）
- [x] 未新增按钮族常量表（`drawWoodActionButton` 的 `variant` 保持单源）

## 2. 工程红线（L1–L5 与微信小游戏性能）

- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（cocos 镜像新增 2 个 `.ts`，`.meta` 由编辑器生成，sync 脚本永不触碰）
- [x] L2/L3：未触碰 `packages/framework/src/core/**`；`dialog-shell.ts` 无 `import 'cc'`（`check:arch` OK）
- [x] L4/L5：未使用 `Math.random()`；入口纯绘制转发，不持有游戏状态
- [x] 性能与数据驱动：`dialog-shell.ts` 内无 `new` / `.map(` / `.filter(`（静态门用例守，去注释扫描）；零 `console.log`；色值全走 `palette.ts` 既有键（`withAlpha(palette.plateTitleInk, …)`，零新增裸 hex）；数值全走 `tuning`（`DIALOG_CLOSE` / `UI_CONTAINER` / `LEVEL_DETAIL_TITLE_SHADOW` / `UI_FONT`）
- [x] 底板位图腿 blit 后立即 return、未叠第二层投影（变异 M1 已证该早退有咬合力）；缺图腿统一 `drawPaperPanel(builder, x, y, w, h, palette, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel)`
- [x] 关闭叉入口不发/不改热区（仅转发 `drawCloseInset` 视觉几何；`hitMin` 只登记，Scenario 2 断言流全等）
- [x] 本包未新增容器、未发蒙版、未改通道序

## 3. 测试覆盖与自动化门禁

- [x] `tests/dialog-shell.test.ts` 真实断言了正常路径、两腿（位图/缺图）、边界/空状态/越界与异常态（34 例；未削弱既有断言，全部新文件）
- [x] 关闭叉 / 按钮入口与 `drawCloseInset` / `drawWoodActionButton` 的**命令流逐字节相同**（pressed 两态 × variant × highlighted × reduceMotion 共 18 例序列化全等）
- [x] 标题缺图腿 `shadow` 几何 ≡ `LEVEL_DETAIL_TITLE_SHADOW`（`offsetX dx / offsetY −dyDown / blur`，断言走常量引用）且 `color` ≡ `withAlpha(palette.plateTitleInk, alpha)`；`fill` 原样透传；`font` `toBe` 引用恒等
- [x] `geo` 省略 vs `scale === 1` 命令流逐字节相同；`scale = 0.9` 时 `font` = `bold 57.6px sans-serif`、blit 框 = `box × scale`（与 `frameLen` 同式位级相等，K-186）
- [x] 变异自证 M1–M4 **各自**至少让 1 条定向用例转红（M1→2 例 / M2→2 例 / M3→1 例 / M4→1 例），还原后 34/34 全绿（K-144）
- [x] `pnpm run typecheck` 通过（framework / beads / breakout 全 Done）
- [x] `pnpm run check:arch` OK（1 warning = 存量编辑器产物计数，非违规）与 `pnpm run check:es5spread` OK（313 文件无非数组 spread）
- [x] `pnpm run check:frozen-values` OK（§3/落码/下游三方零不一致）；`check:links` OK；`check:tasks` OK（note 为存量观察哨，非红）；`check:golden-reg` 不适用（本次暂存未含金样夹具）
- [x] 定向 `vitest` 用例全绿：`dialog-shell` 34/34；`modal-frame`+`ui-theme`+`ui-widgets`+`dialog-center`+`modal-scrim-layer`+`ui-warm-paper-tokens` 43/43；`ui-golden` 13/13（无跳过/假绿）
- [x] `pnpm run verify` 全量门禁通过：**26 项 PASS / 0 WARN / 0 SKIP / 0 FAIL**（逐项未短路）。⚠ 仓内另有 `ctx:check`（不在 verify 清单）当前 FAIL：C 项 `memory/INDEX.md` 与索引不同源 —— 系**并发会话**在工作树改 `memory/INDEX.md` / `ux-spec.md` / `ctx/*` 所致，属环境红只报不修（K-243），与本包零关联（本包未改任何 .md 索引源）

## 4. 视觉 / 金样本 / 框架镜像

- [x] **金样本 11 态 sha 零漂移**（`ui-golden.test.ts` 13 例全绿，sha/total/kinds/background/transform/proof 全等）
- [x] `git status --short games/beads/tests/` 仅 `?? dialog-shell.test.ts`（新增）；`git diff --stat` 证明 `__fixtures__/wxg-t-298-ui-golden.json` 与 `ui-golden*.ts` **零改动**（本包未重抓、未手改夹具）
- [x] 已执行 `pnpm run framework:sync`（写入 2 = `dialog.ts` / `dialog-shell.ts` 镜像）且 `framework:sync:check` 通过；`games/beads/cocos/assets/scripts/**` 仅为镜像产物（⛔ 无手改）
- [x] 同步后 `pnpm run typecheck` 全 Done，无残留 import 假红
- [x] ⛔ 本包**无** `docs/architecture/ui-architecture-beads.md §12` 视觉变更登记义务（零视觉变更；未预登记）
- [x] 真机项：位图未注册宿主下缺图腿由「纯色圆角 rect」变为「纸面板（柔投影 + 描边）」—— 已记 `[R]`（`TASKS-DETAIL.md §WXG-T-1207` 施工记录第 4 条「已知差异①」；本机无真机不阻塞，且本包入口尚无调用点接入，真机零影响）

## 5. 收尾闭环（盲审 PASS 后执行）

> 2026-12-08 `wxgame-handoff-review`（Neon）已对 `ee3a9107`（+ 勘正 `3cfd9d6b`）完成一轮独立零信任盲审，结论 **PASS（零 P0/P1，2 条非阻断 P2 记注）**，正式转正并解锁包 B/C。

- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1207` 完成状态与实测摘要（✅ 完成：盲审复测定向 8 文件 90/90、金样本 13/13 零漂移、L1–L5/白名单全绿）
- [x] `pnpm run kb:sync -- --task=WXG-T-1207` 已执行：**新增 0 / 修改 0 / 激活 0 / 归档 0**（活跃 249，nextId = K-253，工作树与产物一致未改写）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推）：施工 `ee3a9107`、勘正 `3cfd9d6b`、执行收尾 `a25df9c6`、盲审转正随本笔；取证 `git ls-remote` + `git reflog show origin/develop`
- [x] 已向包 B（`WXG-T-1208`）/ 包 C（`WXG-T-1209`）交付入口清单（两包 `spec.md` Base Commit 已锁定 `ee3a9107`）与「已知差异」两条（落点 = `TASKS-DETAIL.md §WXG-T-1207` 施工记录第 4 条：① 底板缺图腿差异；② 标题投影色/α 统一后 clear 态预期漂移须串行重抓；另附 `buyConfirm` 纹理腿恒不可达提醒）
