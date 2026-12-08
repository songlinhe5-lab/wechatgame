# Tasks: 对话框外壳统一 · 包 A（DialogShell 契约与唯一入口）

> 关联 Spec：`production/specs/beads-dialog-shell-kit/spec.md` ｜ Task ID：`WXG-T-1207`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-shell-kit/`：
1. 完整阅读 `production/specs/beads-dialog-shell-kit/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（K-046 / K-052 / K-082 / K-110 / K-144 / K-167 / K-186 / K-243）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. ⚠ 本包**不改任何弹窗的绘制调用点**（`drawCloseInset` 9 处 / 标题 21 处 / 按钮族 4 处全部不动）；**⛔ 不得重抓或手改** `tests/__fixtures__/wxg-t-298-ui-golden.json`；**⛔ 不得改** `games/beads/package.json`（工作树存量 dirty，只报不碰，K-243）。
5. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、`pnpm run check:golden-reg`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 落 `config/tuning/dialog.ts`（关闭叉几何 / 标题 key / 标题纹理 id 表 / 纹理 blit 框占位）
  - [x] SubTask 1.1: 新建常量与类型文件
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`（新增）
    - **具体改法**：按 `spec.md §3.1` 逐字落 `DIALOG_CLOSE`（`visual: 44 / hitMin: 56 / arm: 11`，`as const`）、`DialogTitleKey` 联合类型（**22 键**：菜单侧 12 + 对局侧 10；多档文案按档拆键 —— `skinConfirmBuy`/`skinConfirmEquip`、`clear`/`clearZen`/`clearDaily`、`finishAll`/`finishChapter`；体力不足**有**标题 ⇒ 保留 `staminaEmpty`）、`DIALOG_TITLE_TEXTURES: Readonly<Record<DialogTitleKey, string>>`（**全表空串**）、`DIALOG_TITLE_BOX: Readonly<Record<DialogTitleKey, { readonly w: number; readonly h: number }>>`（**per-key**，全表 `{ w: 0, h: 0 }`）。每个导出上方写中文 JSDoc，注明判例来源（WXG-T-1097 / 包 D `WXG-T-1210`）与「⛔ 不存资产路径」口径；`buyConfirm` 须注明文案含动态 `{n}` ⇒ 纹理腿恒不可达。⛔ 不得用单一框服务所有 key；⛔ 不新增按钮族常量（`drawWoodActionButton` 的 `variant` 已是单源）。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 落 `view/dialog-shell.ts` 五件入口 + 进出场换算器 re-export
  - [x] SubTask 2.1: 底板入口 `drawDialogPlate`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`（新增）
    - **具体改法**：签名 = `spec.md §3.2`（**数参几何** `(builder, palette, x, y, w, h, textureId?)` ⇒ 零分配、免 `Box` / `PanelRect` 形态歧义）。位图腿：`textureId !== undefined && menuBitmapReady(textureId)` ⇒ `builder.blit(textureId, x, y, w, h)` 后**立即 return**（⛔ 不得再发任何投影图元 —— 位图阴影已烘在图里）。缺图腿：`drawPaperPanel(builder, x, y, w, h, palette, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel)`。入口内部**不做** `frame*` 换算（调用方传最终绘制框）。`menuBitmapReady` 从 `./meta-widgets` 或 `./bitmap-ready` 按现役导出面导入（⛔ 不改既有导出）。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`
  - [x] SubTask 2.2: 关闭叉入口 `drawDialogClose`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：转发 `drawCloseInset(builder, palette, cx, cy, DIALOG_CLOSE.visual, DIALOG_CLOSE.visual, DIALOG_CLOSE.arm, pressed)`，**零行为差**。⛔ 本入口不发/不改热区（`DIALOG_CLOSE.hitMin` 仅作契约登记，热区由调用方命中几何单源保证，`§20-4`）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.3: 确认 / 取消按钮入口 `drawDialogActionButton`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：同参同序转发 `wood-controls.ts::drawWoodActionButton`（`variant: 'confirm' | 'cancel'`）。**零行为差**。⛔ 不删不改 `ui-widgets.ts::drawButton`（四 tone 留给内容区自定义钮）。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/ui-widgets.test.ts`
  - [x] SubTask 2.4: 标题入口 `drawDialogTitle`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：签名 = `spec.md §3.2`。纹理腿门（**per-key 查表**）：`const id = DIALOG_TITLE_TEXTURES[titleKey]; const box = DIALOG_TITLE_BOX[titleKey]; if (id !== undefined && id !== '' && box !== undefined && box.w > 0 && box.h > 0 && menuBitmapReady(id)) { const w = geo ? frameLen(geo, box.w) : box.w; const h = geo ? frameLen(geo, box.h) : box.h; builder.blit(id, cx - w / 2, cy - h / 2, w, h); return; }`。缺图腿：`builder.text(cx, cy, text, { fill, font: geo ? frameFont(geo, UI_FONT.detailTitle) : UI_FONT.detailTitle, align: 'center', baseline: 'middle', shadow: { color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha), offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx, offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown, blur: LEVEL_DETAIL_TITLE_SHADOW.blur } })`。`offsetY` 取负与 `meta-level-detail-page.ts::TITLE_SHADOW_DY` 同源（稿面 y 向下 / 视图 y 向上）。`fill` 由调用方传，⛔ 不新造 palette 键。`titleKey` 越界（两表均得 `undefined`）⇒ 落缺图腿，⛔ 不抛错。⛔ 热路径内不得 `new` / `map` / `filter`（`box` 只是模块级常量表的引用，零分配）。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread`
  - [x] SubTask 2.5: 进出场换算器 re-export
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：`export { modalFrameLayout, frameX, frameY, frameLen, frameFont } from './modal-frame';` + `export type { ModalFrameGeometry, ModalPanelBounds } from './modal-frame';`。⛔ **不新增**进出场函数（框架 `modalFrameLayout` + `ModalLifecycle` 已是单源；`scale === 1` 返原引用，K-186）。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: 既有外壳文件「只加导出、不改行为」（**不适用**：Task 2 编译零「未导出」报错，五个外壳文件 `git diff` 为空，未加任何 `export`）
  - [x] SubTask 3.1: 按需补 `export`（仅当 Task 2 编译报「未导出」时）
    - **目标文件**：`games/beads/src/view/{modal-frame,ui-theme,ui-widgets,meta-widgets,wood-controls}.ts`
    - **具体改法**：**只允许**在既有符号上补 `export` 关键字或追加 `export { … } from` 行；⛔ 不得改动任何既有函数体、常量值、参数顺序或注释语义。若发现必须改行为才能满足契约 ⇒ **立即停下回报**（属契约设计问题，不属本包）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/modal-frame.test.ts tests/ui-theme.test.ts tests/ui-widgets.test.ts tests/dialog-center.test.ts tests/modal-scrim-layer.test.ts tests/ui-warm-paper-tokens.test.ts`

- [x] Task 4: 新增 `tests/dialog-shell.test.ts`（覆盖 `spec.md §6` 七场景 + 变异自证）
  - [x] SubTask 4.1: 正常路径与两腿覆盖
    - **目标文件**：`games/beads/tests/dialog-shell.test.ts`（新增）
    - **具体改法**：用现役测试同族的 `RenderModelBuilder` 装配方式（参照 `tests/modal-frame.test.ts` / `tests/ui-widgets.test.ts` 的建 builder 与取命令流写法），逐条落 Scenario 1–4：① 底板位图腿 / 缺图腿 / 省略 `textureId`（几何传数参；位图就绪用 `setMenuBitmapResolver` 注入桩，⛔ 不改生产 resolver）；② 关闭叉与 `drawCloseInset` 命令流**逐字节相同**（`pressed` 两态各一例）；③ 按钮与 `drawWoodActionButton` 命令流逐字节相同（`confirm`/`cancel` × `highlighted` × `pressed` × `reduceMotion`）；④ 标题缺图腿（`font` 引用相同、`shadow` 几何 ≡ `LEVEL_DETAIL_TITLE_SHADOW`、`shadow.color` ≡ `withAlpha(palette.plateTitleInk, 0.8)`、`fill` 透传）、纹理腿（测试内构造非零 blit 框 + 就绪 resolver ⇒ 只 1 条 `blit` 且零 `text`；⛔ 不改 tuning 文件）、**两个不同 key（如 `failTimeout` 3 字 / `giveUpConfirm` 6 字）各自取 `DIALOG_TITLE_BOX[key]`**（⛔ 不共用同一框）+ **`Object.keys(DIALOG_TITLE_BOX).length === 22` 且与 `DIALOG_TITLE_TEXTURES` 同键集**、`geo` 省略 vs `scale === 1` 逐字节相同、`scale = 0.9` 时 `font` 与 blit 框按 `frameFont`/`frameLen` 换算。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`
  - [x] SubTask 4.2: 边界 / 空状态 / 异常 + 零分配守卫
    - **目标文件**：`games/beads/tests/dialog-shell.test.ts`
    - **具体改法**：落 Scenario 6 四条：`titleKey` 越界（`as any`）⇒ 落缺图腿不抛错；`text = ''`；`drawDialogPlate` 传 `w = 0` / `h = 0` ⇒ 零尺寸图元不抛错；resolver 抛错 ⇒ 捕获后落缺图腿（⛔ 不得让宿主异常冒泡进 `buildRenderModel`）。另加 1 条静态门：源码内 `dialog-shell.ts` 不得出现 `new ` / `.map(` / `.filter(`（热路径零分配机械守，与既有守卫测试同族写法）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`
  - [x] SubTask 4.3: 变异自证（防假绿，K-144）—— M1 红 2 例（Scenario 1 位图腿 / Scenario 6 零尺寸）；M2 红 2 例（Scenario 2 pressed 两态）；M3 红 1 例（Scenario 4 缺图腿 shadow）；M4 红 1 例（Scenario 4 纹理腿零 text）；全部还原后 34/34 全绿
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`（临时变异，逐条还原）
    - **具体改法**：依次施加 `spec.md §6 Scenario 7` 的 M1–M4：M1 删 `drawDialogPlate` 位图腿早退；M2 `drawDialogClose` 的 `arm` 改 `DIALOG_CLOSE.arm + 1`；M3 删 `drawDialogTitle` 缺图腿 `shadow`；M4 删 `drawDialogTitle` 纹理腿 `return`。**每条变异必须至少让 1 条定向用例转红**并记录用例名；全部还原后全绿。⛔ 若某变异只拆掉一条腿而用例仍绿 ⇒ 该结论由两条机制达成却只写一例，须补例（K-144）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`（逐条变异后跑、还原后再跑）

- [x] Task 5: 镜像同步、金样本零漂移取证与全量门禁
  - [x] SubTask 5.1: Cocos 镜像同步
    - **目标文件**：`games/beads/cocos/assets/scripts/**`（**仅限** `framework:sync` 产物）
    - **具体改法**：`pnpm run framework:sync` 产出镜像；⛔ 手改。同步后立即跑 `framework:sync:check`，并检查测试文件无残留 import（尤其已移除的音频剪辑 / `.meta` 引用）以防 typecheck 假红。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck`
  - [x] SubTask 5.2: 金样本 11 态零漂移取证（本包核心验收）
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**只读验证，⛔ 不得改动**）
    - **具体改法**：跑 `ui-golden.test.ts` 全绿；`git diff --stat` 确认夹具与 `ui-golden*.ts` **零改动**（本包不重抓）。若出现任何漂移 ⇒ 说明误改了绘制调用点，**立即停下回报**。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && git status --short games/beads/tests/`
  - [x] SubTask 5.3: 全量门禁与收尾
    - **目标文件**：`production/specs/beads-dialog-shell-kit/{tasks,checklist}.md`
    - **具体改法**：逐项跑 `pnpm run typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `check:golden-reg` / `check:links` / `check:tasks` / `ctx:check` 与 `pnpm run verify`（⛔ `--no-verify`）；回填 `tasks.md` 勾选与 `checklist.md`，输出工具调用清单。⛔ 本包**无** `ui-architecture-beads.md §12` 视觉变更登记义务（零视觉变更）。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2（仅在编译报「未导出」时触发；无改动则记「不适用」）
- Task 4 depends on Task 1, Task 2, Task 3
- Task 5 depends on Task 1, Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
