# Checklist: 对话框外壳统一 · 包 A（DialogShell 契约与唯一入口）

> 关联：`production/specs/beads-dialog-shell-kit/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1207`

## 1. 契约与白名单

- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] 导出符号、签名、常量与 `spec.md §3` 完全一致（`DIALOG_CLOSE` / `DialogTitleKey` 18 键 / `DIALOG_TITLE_TEXTURES` 全表空串 / `DIALOG_TITLE_BOX = {0,0}` / 四个 `drawDialog*` 入口 / 五个换算器 re-export）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（尤其：**未切换任何弹窗绘制调用点**）
- [ ] `modal-frame.ts` / `ui-theme.ts` / `ui-widgets.ts` / `meta-widgets.ts` / `wood-controls.ts` **只加了 `export`**，函数体 / 常量值 / 参数顺序 / 注释语义零改动（`git diff` 逐 hunk 可证）
- [ ] `DIALOG_TITLE_BOX` 仍为 `{ w: 0, h: 0 }`（⛔ 不得填非零值，否则会凭空发 blit）
- [ ] 未新增按钮族常量表（`drawWoodActionButton` 的 `variant` 保持单源）

## 2. 工程红线（L1–L5 与微信小游戏性能）

- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与数据驱动：`dialog-shell.ts` 内无 `new` / `.map(` / `.filter(`（有静态门用例守）；无遗留无闸门 `console.log`；色值全走 `palette.ts` 既有键（⛔ 零新增裸 hex）；数值全走 `tuning`（⛔ 零未登记魔法数字）
- [ ] 底板位图腿**未叠第二层投影**（位图阴影已烘在图里）；缺图腿统一 `drawPaperPanel` 参数（`UI_CONTAINER.radiusPanel` / `shadowAlphaPanel`）
- [ ] 关闭叉入口**不发/不改热区**（`DIALOG_CLOSE.hitMin` 仅作契约登记；热区由调用方命中几何单源保证，`§20-4`）
- [ ] 容器内通道序恒为 `blit < graphics < labels`（`UI_SCOPE_CHANNEL_ORDER`）；本包未新增容器、未发蒙版

## 3. 测试覆盖与自动化门禁

- [ ] `tests/dialog-shell.test.ts` 真实断言了正常路径、两腿（位图/缺图）、边界/空状态/越界与异常态（未削弱既有断言）
- [ ] 关闭叉 / 按钮入口与 `drawCloseInset` / `drawWoodActionButton` 的**命令流逐字节相同**（零行为差可证）
- [ ] 标题缺图腿 `shadow` 几何 ≡ `LEVEL_DETAIL_TITLE_SHADOW`（`offsetX 9 / offsetY -7 / blur 3`）且 `color` ≡ `withAlpha(palette.plateTitleInk, 0.8)`；`fill` 原样透传
- [ ] `geo` 省略 vs `scale === 1` 命令流逐字节相同；`scale = 0.9` 时 `font` 与 blit 框按 `frameFont` / `frameLen` 换算（K-186）
- [ ] 变异自证 M1–M4 **各自**至少让 1 条定向用例转红，还原后全绿（K-144；⛔ 若某变异不红须补例）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run check:golden-reg` 通过
- [ ] 定向 `vitest` 用例全绿（`dialog-shell` / `modal-frame` / `ui-theme` / `ui-widgets` / `dialog-center` / `modal-scrim-layer` / `ui-warm-paper-tokens` / `ui-golden`；无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像

- [ ] **金样本 11 态 sha 零漂移**（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` / `play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）
- [ ] `git status --short games/beads/tests/` 证明 `__fixtures__/wxg-t-298-ui-golden.json` 与 `ui-golden*.ts` **零改动**（本包**未重抓**、未手改夹具）
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过；`games/beads/cocos/assets/scripts/**` 仅为镜像产物（⛔ 无手改）
- [ ] 同步后已检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红
- [ ] ⛔ 本包**无** `docs/architecture/ui-architecture-beads.md §12` 视觉变更登记义务（零视觉变更；⛔ 不得预登记）
- [ ] 真机项：位图未注册宿主下缺图腿由「纯色圆角 rect」变为「纸面板（柔投影 + 描边）」—— 记 `[R]`（本机无真机，不阻塞本包）

## 5. 收尾闭环（盲审 PASS 后执行）

- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1207` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1207` 已执行并记录沉淀统计（新增 / 修改 / 激活 / 归档）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
- [ ] 已向包 B（`WXG-T-1208`）/ 包 C（`WXG-T-1209`）交付入口清单与「已知差异」两条：① 底板缺图腿差异；② 标题投影色/α 统一后 clear 态预期漂移
