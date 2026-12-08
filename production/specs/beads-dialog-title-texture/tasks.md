# Tasks: 对话框外壳统一 · 包 D（标题纹理字体资产与接线）

> 关联 Spec：`production/specs/beads-dialog-title-texture/spec.md` ｜ Task ID：`WXG-T-1210`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-title-texture/`：
1. ⚠ 开工前置：先同步最新 `develop`（包 A `WXG-T-1207` / 包 B `WXG-T-1208` / 包 C `WXG-T-1209` 均已一轮盲审 PASS，本单 `Base Commit = 2aa1adcf`）；`git log --grep="WXG-T-120[789]" --oneline -8` 可见三包合入提交，且 `games/beads/src/view/dialog-shell.ts`、`games/beads/src/config/tuning/dialog.ts` 已存在、导出与包 A `spec.md §3.2` 一致（`DialogTitleKey` 22 键 / `DIALOG_TITLE_TEXTURES` 22 键全空串 / `DIALOG_TITLE_BOX` per-key 全 `{w:0,h:0}`）。⛔ 任一前置包未合入时立即停下回报，**不得自行创建 `drawDialogTitle` 入口**。
2. ⛔ **本包分两阶段，阶段 2 有硬入口门**：`spec.md §7` **八条待拍板项**未获用户逐条拍板、或美术轨未交付 21 张 PNG 正本 + 21 张量化投放件 ⇒ 完成阶段 1（Task 1）后**停下回报**，⛔ 不得进入 Task 2。
3. ⛔ **不得自造资产**：无美术产能时停在阶段 1；⛔ 不得用系统字截图 / 程序化出图 / 文字渲染冒充纹理字体资产；⛔ 不得自行用 sharp 量化生成投放件（属美术轨交付物）；⛔ 不得为「先跑通」而填假 textureId 或假 `DIALOG_TITLE_BOX` 宽高。
4. 完整阅读 `production/specs/beads-dialog-title-texture/spec.md`、`tasks.md`、`checklist.md`，与包 A 的 `production/specs/beads-dialog-shell-kit/spec.md`（22 键 / per-key 框 / 纹理腿门），及 Spec 列出的权威来源与 `K-0NN` 教训（K-046 / K-051 / K-108 / K-118 / K-120 / K-139 / K-144 / K-156 / K-243 / K-246 / K-248）。
5. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
6. 严守 `spec.md §4` 白名单与 `AGENTS.md §3`（L1–L5）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
7. ⛔ 七条硬红线：① **L1：`.meta` 只能由 `pnpm run cocos:import-metas`（编辑器签发）产出，⛔ 手写 / 猜 uuid**；② **不改** `view/dialog-shell.ts` 与 `view/**` 全部绘制代码（本包只消费；发现契约缺口停下回报）；③ **不改** `games/beads/package.json` 及工作树存量 `.meta` 脏项（`themes.meta`、`dialog.ts.meta`、`dialog-shell.ts.meta`，只报不碰，K-243 + L1）；④ **不改** `tools/scripts/{check-assets,check-bundle-size,import-cocos-metas,serve-harness,palette-quantize}.mjs`（复用既有 `/detail-assets/` 前缀与 `textures/detail/` 投放目录 ⇒ 零新增白名单）；⑤ **`buyConfirm` 恒零登记**（动态 `{n}` 文案，见 `spec.md §7-③`）；⑥ **颜色 / 投影烘进 PNG ⇒ 出图后改色 = 21 张全部重出**，⛔ 未拍板不得出图；⑦ **门禁脚本零改动**，⛔ 不得为了让门禁变绿而放宽判据。
8. ⚠ **锚点语义预检必须在出图前完成**（Task 1.2）：缺图腿锚点 = advance-width 中点 + em-box 中线（`canvas2d-renderer.ts:256-285` / `cocos-renderer.ts:799-817` 已核），⛔ **不是**墨迹包围盒中心 ⇒ 跨字体族（运行时系统字 vs 设计稿字体）存在固有偏移。跳过预检 ⇒ 21 张可能出图后全部重出。
9. ⚠ **`NO_TRIM` 假绿陷阱**：仓内**现无任何** `NO_TRIM_TEXTURE_IDS` 守卫测试（2026-12-08 grep 仅命中 carrier 自身）⇒ 必须新增 `games/beads/tests/dialog-title-texture.test.ts`（Task 5），否则变异 M2 不可能转红；⛔ 不得以「M2 无用例可红」为由跳过，⛔ 不得改用人工目视代替机械断言。
10. 每一处视觉差异都必须在 `docs/architecture/ui-architecture-beads.md §12` 找到登记行（⛔ 不允许无登记差异）；⛔ 不得改任何 `##` / `###` 标题行。
11. 按依赖顺序逐项完成 `## Tasks`，每项跑通验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:golden-reg`、`check:assets`、`check:size`、`cocos:import-metas:check`、`check:links`、`check:tasks`、`framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

### 阶段 1 · 本包可独立完成（**完成后停下回报，⛔ 不得进入阶段 2**）

- [x] Task 1: 规格锁定 + 三方核对 + 锚点预检 + §7 八条待拍板项回报
  - [x] SubTask 1.1: 22 键 ↔ 21 图 ↔ 文案 三方核对（**只读，⛔ 不改任何契约**）
    - **目标文件**：无（只读核对；发现问题 ⇒ 停下回报）
    - **具体改法**：① `grep` 核 `games/beads/src/config/tuning/dialog.ts` 的 `DialogTitleKey` **22 键**与 `spec.md §3.1` 的 22 行逐条一致、`DIALOG_TITLE_TEXTURES` 22 键**全为空串**、`DIALOG_TITLE_BOX` 22 键**全为 `{w:0,h:0}`**；② 逐条 `grep` 核 §3.1 的「文案真源」与现役代码一致：`COPY_TOKENS.btn_levels_label` / `COPY_TOKENS.btn_settings_label` / `skins-content.ts::SKINS_TITLE` / `skins-content.ts:284`（`isBuy` 两档）/ `skins-content.ts:377`（`'体力不足'` 字面量）/ `signin-content.ts::SIGNIN_TITLE` / `gallery-view.ts::GALLERY_TITLE` / `gallery-view.ts::GALLERY_CARD_TITLE` / `daily-challenge-view.ts::DAILY_PAGE_TITLE` / `systems/rank-panel.ts::RANK_PANEL_TITLE` / `view-model.ts:265` / `systems/fail-panel.ts::{FAIL_PANEL_TITLE,FAIL_CONFIRM_TITLE}` / `systems/clear-panel.ts::CLEAR_PANEL_TITLE` / `ZEN_CLEAR_PANEL_TITLE` / `DAILY_CLEAR_PANEL_TITLE` / `systems/finish-panel.ts::{FINISH_PANEL_TITLE,FINISH_PANEL_TITLE_CHAPTER}` / `systems/sprint-settle.ts::SPRINT_SETTLE_TITLE` / `COPY_TOKENS.powerup_buy_confirm_title`（含动态 `{n}`）。
    - ⛔ 任一文案 / 真源 / 行号与 §3.1 表不符 ⇒ **停下回报**（⛔ 不得凭记忆改 spec、⛔ 不得改 `copy-tokens.ts` 或任何文案真源、⛔ 不得改 `tuning/dialog.ts` 结构或扩键）。
    - **验证命令**：`git status --short`（应无任何改动）+ `pnpm run typecheck`

  - [x] SubTask 1.2: 锚点语义预检（**⛔ 必须在出图前完成；无需任何资产**）
    - **目标文件**：无（只读读码 + harness 截图测量）
    - **具体改法**：① 复核两处 renderer 的锚点语义（`spec.md §3.2` 已核：`packages/framework/src/adapters/canvas2d/canvas2d-renderer.ts:256-285` 的 `ctx.textAlign` / `ctx.textBaseline`；`packages/framework/src/adapters/cocos/cocos-renderer.ts:799-817::_anchorForText` 的 `align==='center' ⇒ x += 0` / `baseline==='middle' ⇒ y 不偏移`）⇒ 缺图腿锚点 = **advance-width 中点 + em-box 中线**；② 在 harness（`?hud=off`）逐弹窗截图（此时纹理腿全空 ⇒ **全部走缺图腿**，正是要测的基线），**逐 key 测量**标题**墨迹包围盒中心**相对调用方 `(cx, cy)` 的偏移量 `(Δx, Δy)`（系统字 `bold 64px` 的 em-box 中线 vs CJK 墨迹中心，预期 2–6 设计 px）；③ 把 22 个 key 的实测 `(Δx, Δy)` 列表写入回报（供 §7-⑧ 裁定）。
    - ⚠ 跳过本预检 ⇒ 美术按错误对齐口径出图 ⇒ 21 张可能全部重出。
    - ⛔ 不得据此改 `drawDialogTitle` / `builder.text` / `UI_FONT.detailTitle` / 任何 `layout`（均属包 A 契约）；⛔ 不得改 spec 迁就实测值（偏移阈值属 §7-⑧ 用户裁定）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`（确认金样本未被改动）+ harness 截图

  - [x] SubTask 1.3: §7 八条待拍板项逐条回报（**完成后停下**）
    - **目标文件**：`production/specs/beads-dialog-title-texture/tasks.md`（回填回报摘要）
    - **具体改法**：把 `spec.md §7` 的 **8 条**逐条列出（含建议选项 + 影响面 + 阻断后果），并附 SubTask 1.2 的实测 `(Δx, Δy)` 数据与 SubTask 1.1 的核对结论。8 条为：① 标题填充色统一（现状 6 族）；② `finishAll` / `finishChapter` 的 emoji 🎊；③ `buyConfirm` 动态 `{n}` 文案；④ 包体降级选项；⑤ 是否合并「纸面板换木牌底板」同批；⑥ 九宫格 / 恒 blit 底板材质统一；⑦ 包 C 版式风险联动（E2 / E3 / E4）；⑧ 锚点偏移可接受阈值。
    - ⛔ **不得代用户裁定任何一条**（尤其填充色 / emoji / `buyConfirm` 文案 / 包体降级 / 锚点阈值）；⛔ 不得「先按默认做、事后补拍板」。
    - **完成后停下回报，⛔ 不得进入 Task 2**（除非已获用户逐条拍板 **且** 美术轨已交付 21 张正本 + 21 张量化投放件）。
    - **验证命令**：`pnpm run check:tasks`（回报文本无违规）

### 阶段 2 · 入口条件：§7 已逐条拍板 **且** 美术轨已交付 21 + 21 张

- [x] Task 2: 交付物清点与规格逐条校验 + 包体基线（**口径随拍板③ = 22 张**）
  - [x] SubTask 2.1: 21 张正本 + 21 张投放件规格校验
    - **目标文件**：`games/beads/design/art/final/assets/detail/dialog-title/ui_title_*.png`（正本，21 张）、`games/beads/cocos/assets/textures/detail/ui_title_*.png`（投放件，21 张）
    - **具体改法**：逐张核 `spec.md §3.2`：① 命名 `ui_title_<key_snake>@2x.png`（正本）/ `ui_title_<key_snake>.png`（投放，**去 `@2x` 后缀**）；② 格式**一律 PNG**（⛔ 无 WebP，K-139）；③ 像素 = `DIALOG_TITLE_BOX[key]` 1x 宽高 × 2，且**投放件与正本像素完全相同**（实测先例：`ui_dialog_bg_tall` 正本 / 投放同为 1162×2088）；④ **投影已烘进 PNG**（`dx 9 / dyDown 7 / blur 3 / α 0.8`）；⑤ **画布中心 = 设计字 em-box 中线 + advance 中线**（⛔ 非墨迹 bbox 居中）；⑥ 四周对称留白 ≥ 15 设计 px（= 30 px @2x）；⑦ **恰 21 张**（⛔ 无第 22 张 —— `buyConfirm` 不出图）；⑧ 投放件为 **pal-256 量化**（体积显著小于正本）。
    - ⛔ 任一项不符 ⇒ **停下回报**（⛔ 不得自行改图 / 自行量化 / 自行裁边 / 自行改 spec 迁就资产）。**若美术轨只交付正本、未交付量化投放件 ⇒ 停下回报**（仓内 `tools/scripts/palette-quantize.mjs` 是拼豆选色管线、不产出量化 PNG ⇒ 无现成位图量化脚本可复用）。
    - **验证命令**：`ls -1 games/beads/design/art/final/assets/detail/dialog-title/ | wc -l`（= 21）`&& ls -1 games/beads/cocos/assets/textures/detail/ui_title_*.png | wc -l`（= 21）

  - [x] SubTask 2.2: 包体基线与差分复算（K-051，**⛔ 不得先合入再算**）
    - **目标文件**：无（只读）
    - **具体改法**：投放**前**跑 `pnpm run check:size` 记录 beads 主包字节基线；若未构建打 `STATUS: SKIP` ⇒ 须如实说明并改用投放件磁盘字节合计作代理基线（⛔ 不得把 SKIP 当 PASS）；投放 21 张后复跑取差分并登记。
    - ⚠ beads 主包 **4096 KB = 红线、无 WARN 缓冲**（`systems-index.md §3.9` v1.51）；增量估算 **90–160 KB**（`spec.md §3.4`，按现役投放件实测 0.05 B/px 锚点）。
    - ⛔ 逼近或超限 ⇒ **停下回报**（降级选项见 §7-④），⛔ 不得静默降级 / 不得提高量化档位蒙混。
    - **验证命令**：`pnpm run check:size`

- [ ] Task 3: `.meta` 签发（⛔ L1）与 trim 判据核对
  - [ ] SubTask 3.1: 编辑器签发 `.meta`
    - **目标文件**：`games/beads/cocos/assets/textures/detail/ui_title_*.png.meta`（**仅限编辑器签发产物**）
    - **具体改法**：跑 `pnpm run cocos:import-metas`（默认 `--game=beads --dir=assets/textures/detail` ⇒ 正是本包投放目录；脚本 `readdirSync` **非递归** ⇒ 扁平一层正好被扫到）。实测注意（脚本头注 2026-11-09）：① 编辑器启动要写 `~/.CocosCreator/editor/*.json`，**受限沙箱会 EACCES** ⇒ 须在普通终端（或对工具沙箱放行该目录）运行，`--check` 不受影响；② 同一工程已在 GUI 编辑器打开时 CLI 可能报 `browser_1.init is not a function` 并非零退出，但 asset-db 可能已完成导入 ⇒ **以 `.meta` 是否落盘为准**复核，⛔ 不直接判死、⛔ 不手写补 `.meta`、⛔ 不猜 uuid、⛔ 不从别处 `--from` 拷 `.meta`（除非源件确为编辑器签发件且目标同名资产已存在）。
    - **验证命令**：`pnpm run cocos:import-metas:check`

  - [ ] SubTask 3.2: `.meta` trim 判据核对（`spec.md §6 Scenario 3`）
    - **目标文件**：无（只读核对）
    - **具体改法**：逐张读 `.meta`，遍历 `subMetas` 取**含 `rawWidth` 的那一枚**（sprite-frame 子资源；实测 `ui_dialog_bg_tall.png.meta` 的 `subMetas.f9941.userData` 即此形态，另有一枚 texture 子资源 `6c48a` **无尺寸字段** ⇒ ⛔ 不得取错），比对 `width/height` 与 `rawWidth/rawHeight`。① 有透明边（`width ≠ rawWidth || height ≠ rawHeight`）⇒ 该 key **必须**进 `NO_TRIM_TEXTURE_IDS`（Task 4.5）；② **无透明边**（全等）⇒ **停下回报**（与 §3.2「四周对称留白」对齐契约矛盾 = 资产不合规，⛔ 不得改 spec 迁就资产）。
    - **验证命令**：`pnpm run cocos:import-metas:check`

- [x] Task 4: 五处接线（**逐条机械可验，⛔ 不得漏接**；口径随拍板③ = 22 条）
  - [x] SubTask 4.1: ① `config/tuning/dialog.ts` 填值
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`
    - **具体改法**：`DIALOG_TITLE_TEXTURES` 填 **21 条** textureId（形如 `'bitmap__dialog_title_<key_snake>'`，⛔ **不存资产路径**）+ `DIALOG_TITLE_BOX` 填 **21 条实测画布宽高**（**1x 设计尺度**，非像素）；`buyConfirm` **恒 `''` + 恒 `{w:0,h:0}`**。⛔ **不改结构 / 不扩 `DialogTitleKey` / 不改 `DIALOG_CLOSE` / 不改 `drawDialogTitle`**。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`

  - [x] SubTask 4.2: ② 视图零改动确认
    - **目标文件**：无（`git diff` 证明零改动）
    - **具体改法**：确认包 A 的 `drawDialogTitle` 纹理腿门（`DIALOG_TITLE_TEXTURES[key]` 非空 + `DIALOG_TITLE_BOX[key]` 的 `w>0&&h>0` + `menuBitmapReady(id)` ⇒ `builder.blit(id, cx - w/2, cy - h/2, w, h)` 后**立即 return**）可达且无需改动。⛔ 若发现契约缺口（如纹理腿门缺失 / 门条件与本包不符）⇒ **停下回报**，⛔ 不得自行改 `dialog-shell.ts`。
    - **验证命令**：`git diff --stat games/beads/src/view/`（应为空）

  - [x] SubTask 4.3: ③ `dev/harness/main.ts::MENU_FILE` 追加 21 条
    - **目标文件**：`dev/harness/main.ts`
    - **具体改法**：在 `MENU_FILE`（:218）追加 **21 条**，路径带子目录与 `@2x` 后缀（已核 `serve-harness.mjs:166-182::resolveTarget` 目录守卫**允许子目录**；`final/assets/{menu,powerup,beads}` 已有子目录先例）：`[DIALOG_TITLE_TEXTURES.levelDetail]: '/detail-assets/dialog-title/ui_title_level_detail@2x.png'`，其余 20 条同构。⛔ `buyConfirm` **不登记**；⛔ 不得改 `MENU_FILE` 其它条目 / `setMenuBitmapResolver` / 其它逻辑。
    - **验证命令**：`pnpm run typecheck`

  - [x] SubTask 4.4: ④ `beads-blit-carrier.ts::BITMAP_ASSETS` 追加 21 条字面
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（**宿主手写件，不受 `framework:sync` 镜像约束，须手改**）
    - **具体改法**：在 `BITMAP_ASSETS`（:165）追加 **21 条字面条**：`[DIALOG_TITLE_TEXTURES.levelDetail]: { path: 'detail/ui_title_level_detail' }`，其余 20 条同构。⚠ **必须逐 key 字面登记**：① `check-assets.mjs` 的 `refs` 取自 `path: '...'` 字面（剥注释）⇒ 用 `Object.fromEntries` 计算展开**不产生 refs ⇒ 判孤儿**；② 死登记正则只查 `[XXX.key]: { path: '...' }` 字面条；③ 孤儿判据的 `have` = `textures/` 下相对路径去扩展名 ⇒ 投放件必须落在 `cocos/assets/textures/detail/ui_title_<key_snake>.png`（**扁平一层**）。⛔ 不改 warmup / resolver / 其它逻辑；⛔ `buyConfirm` 不登记。
    - **验证命令**：`pnpm run check:assets`

  - [x] SubTask 4.5: ⑤ `beads-blit-carrier.ts::NO_TRIM_TEXTURE_IDS` 追加 21 条（**本包新增的第 5 处接线**；判据按留白契约全 22 登记，meta 面复核待 `.meta` 类型重签）
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：在 `NO_TRIM_TEXTURE_IDS`（:160）追加 **21 条**（保留既有 `...ARC_TEXTURE_IDS` 与 `MENU_TEXTURES.signboard`），并加 `[WXG-T-1210]` 注释说明判据（四周对称留白 ⇒ trim 会丢留白并拉伸变形；判据 = meta 的 `width/height ≠ rawWidth/rawHeight`）。⛔ 漏登记 ⇒ Cocos `Sprite.trim = true`（:692 `const trim = !NO_TRIM_TEXTURE_IDS.has(cmd.textureId)`）用 trimmed rect 铺满 contentSize ⇒ 真机标题被拉伸变形。⛔ `buyConfirm` 不登记。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-title-texture.test.ts`

- [x] Task 5: 新增守卫用例 `tests/dialog-title-texture.test.ts`（**⛔ 缺此用例 ⇒ 变异 M2 必然假绿**）
  - [x] SubTask 5.1: 只读静态断言
    - **目标文件**：`games/beads/tests/dialog-title-texture.test.ts`（**新增**）
    - **具体改法**：写只读静态断言（⛔ 不 mock 渲染、⛔ 不改既有测试文件）：① `DIALOG_TITLE_TEXTURES` / `DIALOG_TITLE_BOX` 各 **22 键**，与 `spec.md §3.1` 的 22 个 key 逐条一致；② 除 `buyConfirm` 外 **21 条** `textureId` 非空且 `box.w > 0 && box.h > 0`；③ `buyConfirm` **五处零登记**（`TEXTURES` 空串 / `BOX` `{0,0}` / `MENU_FILE` 无 / `BITMAP_ASSETS` 无 / `NO_TRIM` 无）；④ `MENU_FILE` / `BITMAP_ASSETS` / `NO_TRIM_TEXTURE_IDS` 各 **21 条齐全**且与 21 个 key 一一对应；⑤ 21 张投放件文件存在于 `cocos/assets/textures/detail/`（扁平一层）。⛔ 断言须**读取真实源文件 / carrier 文本**，⛔ 不得硬编码「期望通过」的自证式断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-title-texture.test.ts`

- [x] Task 6: 视觉变更登记（`ui-architecture-beads.md §12`）
  - [x] SubTask 6.1: 追加 21 条登记行
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`
    - **具体改法**：在 `## 12. TODO 拆分` 表格内**追加 21 行**（格式参照既有视觉变更登记行），逐条写明 key / 弹窗 / 变更（标题由系统字文字 ⇒ 纹理字体位图，投影由运行时 `shadow` ⇒ 烘进 PNG）/ 归因 + Task ID `WXG-T-1210` + 日期；**锚点偏移实测值 `(Δx, Δy)` 与 §7-⑧ 裁定阈值一并登记**。⛔ **不得改任何 `##` / `###` 标题行**；⛔ 不得改其他行内容；⛔ **不允许无登记差异**。
    - **验证命令**：`pnpm run check:links && pnpm run ctx:check`

- [ ] Task 7: 门禁 + 金样本 11 态全量官采重抓 + 变异自证 M1–M4
  - [x] SubTask 7.1: 资产门禁三判据 + 包体差分
    - **目标文件**：无（只读门禁）
    - **具体改法**：`pnpm run check:assets` 三硬判据全绿：① **零孤儿**（21 张投放件均有 carrier `path:` 字面登记）；② **零断链**（登记路径在 `textures/detail/` 均有源件）；③ **零死登记**（`[DIALOG_TITLE_TEXTURES.<key>]` 的 `<key>` 在语料 `src` / `tests` / `cocos/assets/scripts/{game,host}` 中均有消费 ⇒ `DIALOG_TITLE_TEXTURES` 在 `src/config/tuning/dialog.ts` 内逐 key 出现）。⛔ 报告项（trim / 透明边 / 超大图 / 总体积）须逐条看过并记录（透明边**不判 FAIL**，K-118）。再复跑 `pnpm run check:size` 取差分（K-051）。
    - **验证命令**：`pnpm run check:assets && pnpm run check:size && pnpm run cocos:import-metas:check`

  - [ ] SubTask 7.2: 锚点等价性硬验收（`spec.md §6 Scenario 2`）
    - **目标文件**：无（harness 截图对拍）
    - **具体改法**：对同一 `(cx, cy, titleKey, text, fill)` 分别走纹理腿（resolver 就绪）与缺图腿（resolver 报未就绪），在 harness 截图（`?hud=off`）**逐弹窗对拍**，逐 key 测量两条腿标题墨迹包围盒中心相对 `(cx, cy)` 的 `(Δx, Δy)` 并登记。① 21 key 全部实测登记（⛔ 不得假定为 0 / 不得假定 ≤ 1px）；② 差值报 §7-⑧ 裁定（⛔ 执行端不得自行放宽或收紧阈值）；③ **标题未压住正文 / 按钮、未溢出面板**（与包 C 的 E2 / E3 / E4 版式风险闸同口径，**无阈值豁免**，压住即停下回报）；④ 投影方向 / 模糊度 / α 视觉等价。⛔ 不得静默调整画布偏心蒙混、⛔ 不得改 `drawDialogTitle`、⛔ 不得为凑对齐改设计字体行框。
    - **验证命令**：harness 截图对拍 + `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`

  - [x] SubTask 7.3: 变异自证 M1–M4（防假绿，K-144；M4 口径随拍板③翻转为 M4′）
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`、`dev/harness/main.ts`（临时变异，逐条还原）
    - **具体改法**：依次施加 `spec.md §6 Scenario 7` 的 M1–M4：**M1** 删某 key 的 `BITMAP_ASSETS` 登记 ⇒ `check:assets` 报**孤儿**；**M2** 删某 key 的 `NO_TRIM_TEXTURE_IDS` 登记 ⇒ **Task 5 守卫用例的 `NO_TRIM` 齐全性断言**转红；**M3** 把某 key 的 `DIALOG_TITLE_BOX` 宽高写反 ⇒ 金样本 / 定向用例转红；**M4** 把 `buyConfirm` 的 `DIALOG_TITLE_TEXTURES` 填成非空串 ⇒ 定向用例转红（动态 `{n}` 文案配静态图 = 语义错）。**每条变异至少让 1 条判据转红**并记录用例名 / 门禁项；全部还原后全绿。⛔ 若某变异只拆掉一条机制而判据仍绿 ⇒ 须补例（K-144）；⛔ 不得以「M2 无用例可红」为由跳过。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-title-texture.test.ts tests/dialog-shell.test.ts && pnpm run check:assets`（逐条变异后跑、还原后再跑）

  - [x] SubTask 7.4: 金样本 11 态**全量**官采重抓（K-246 / K-248）——**实测结论 = 无需重抓**（官采 rig 无位图 resolver ⇒ 纹理腿不入命令流；`ui-golden.test.ts` 13/13 零漂移；见阶段 2 回报）
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方脚本产物）
    - **具体改法**：先 `git status` 确认**干净锚**（无未提交改动；⛔ 与包 B / C 的重抓**必须串行**，同一夹具不得并发写），再执行官方复取器 `WXG298_SOURCE_REV=<锚短号> node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts --dump`；**比较基线取包 C 合入后的夹具态**（⛔ 不拿锚点自带 blob 当在册态）。⚠ 与包 B / C 的「部分态重抓」不同：本包**11 态全部**允许变更（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` / `play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）—— 标题由文字变位图 = 全量漂移，但**每态差异须已在 §12 登记**。⛔ 11 态与 `TEN_UNITS`（10 单元）数量与清单**不变**；⛔ 禁手改夹具（`_readme` 与 `capturedFrom` 由脚本写）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && git status --short games/beads/tests/`

  - [ ] SubTask 7.5: 镜像同步与全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/**`（**仅限**镜像产物；**`host/beads-blit-carrier.ts` 是宿主手写件，⛔ 不得被 sync 覆盖**）
    - **具体改法**：`pnpm run framework:sync` ⇒ `framework:sync:check`；同步后**必须复核 `beads-blit-carrier.ts` 的 21 + 21 条登记未被覆盖丢失**；检查测试文件无残留 import（已移除音频剪辑 / `.meta` 引用）以防 typecheck 假红；再跑 `typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` / `check:golden-reg` / `check:assets` / `check:size` / `cocos:import-metas:check` / `check:cocos-mask` / `check:links` / `check:tasks` / `ctx:check` 与 `pnpm run verify`（⛔ `--no-verify`）。回填 `tasks.md` 勾选与 `checklist.md`，输出工具调用清单。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 1（阶段 1）**可独立完成**，且**必须先于**一切阶段 2 工作
- Task 2 depends on Task 1 **+ 用户对 §7 八条逐条拍板 + 美术轨交付 21 正本 + 21 量化投放件**（⛔ 未拍板 / 未交付不得开工）
- Task 3 depends on Task 2（`.meta` 签发须在投放件落位后）
- Task 4.1 / 4.3 / 4.4 / 4.5 可并行；**Task 4.5 依赖 Task 3.2 的 trim 判据结论**（哪些 key 有透明边）
- Task 5 depends on Task 4（五处接线就位后守卫断言才有意义）；⚠ 但**不得**因此跳过 Task 5 —— 缺它则变异 M2 必然假绿
- Task 6 depends on Task 2, Task 3, Task 4（登记须基于实测差异与实测 `(Δx, Δy)`）
- Task 7 depends on Task 2, Task 3, Task 4, Task 5, Task 6
- ⚠ 与包 A / B / C **无文件重叠**，但 **金样本重抓必须与包 B / C 串行**（同一夹具）

## 阶段 1 回报（执行端 Trae 2026-12-08，Base `2aa1adcf`）

### 1.1 三方核对 —— **PASS（4 处行号锚点漂移，只报不改）**

- 22 键 / `TEXTURES` 全空串 / `BOX` 全 `{0,0}` 与包 A 一致 ✓；§3.1 表 22 条文案与真源全部一致 ✓（含 `powerup_buy_confirm_title='花 {n} 豆再用？'` 包 C E4 改短态、`'暂停'` 双 fill `board?clearTitleInk:text`）。
- ⚠ 行号漂移（请规划端随迁）：`meta-level-detail-page.ts:91→:90`；`skins-content.ts:284→:270`、`:377→:364`；`view-model.ts:265→:258`。

### 1.2 锚点预检 —— 实测数据与结论

- 两 renderer 复核一致：缺图腿锚点 = **advance 中点 + em-box 中线**（`canvas2d-renderer.ts:252-286` / `cocos-renderer.ts:799-817`），⛔ 非墨迹 bbox 中心。
- 测法：偏移仅取决于（文案, 字体）⇒ 探针页 `temp/title-anchor-probe.html`（Chrome `bold 64px sans-serif`，像素扫墨迹 bbox 中心 − 锚点，设计 px）。harness 基线截图 PASS；金样 13/13 零漂移。
- **22 键 (Δx, Δy) 全表见 `checklist.md` §4 末「阶段 1 锚点实测登记」**（供 §7-⑧ 裁定）。
- **关键发现**：纯 CJK Δx∈[−1.5,0]、Δy∈[+3,+5]；**全角 `？` 收尾 Δx≈−16**（`giveUpConfirm` −16.5 / `buyConfirm@n=20` −15.5）；🎊 两键 Δy=+5 ⇒ 该两键画布内墨迹必然偏心，⛔ 美术不得按墨迹 bbox 居中出图。

### 1.3 §7 八条回报

逐条回报正文与实测数据附表见 `checklist.md` §4 末「阶段 1 回报明细」。**执行端不代裁。**

### 停止声明与拍板记录

阶段 1 完成并验证（改动仅本件与 `checklist.md`，零代码/资产/门禁脚本）；⛔ Task 2–7 未开工。**2026-12-08 用户逐条拍板**（详见 `checklist.md` §0）：① 分族定色 ② **去 emoji** ③ **静态「再用一次？」** ⇒ 出图 21→**22** ④ 待命 ⑤⑥ 另开单 ⑦ 解除 ⑧ Δ≤4 且不压内容。连带工单：文案改动 ⇒ `WXG-T-1214`（越本包白名单）；资产 ⇒ `WXG-T-1213` 美术轨；`spec.md` §3.1#19/20/22、§5、§7 口径待规划端同步（执行端 ⛔ 不改 spec）。

## 阶段 2 回报（执行端 Trae 2026-12-08，锚 `0a2e99e8` → 施工提交 `28f47a5e` / `b8d6c44a`）

> **⛔ 终局裁定（用户 2026-12-08，本回报之后）**：调研「字形图集 / 子集字体 / 系统字体」三路线后，用户裁定**不引入纹理字与字体文件**（包体不可控 + 真机字体兼容风险），**包 D 退场**：五处接线回退、22 投放件删除、22 正本 + 出图脚本 + 字族留档 `games/beads/design/`；标题恒走系统字缺图腿（= 金样现状，零漂移）。下方阶段 2 记录保留作重开参考（`.meta` 类型阻塞、M1–M4′、包体差分等结论对重开仍有效）。

**口径总注**：§7-②③ 拍板 ⇒ 全链 **22 键 / 22 图 / 22 登记**（spec/tasks/checklist 原文「21 + buyConfirm 恒零登记」为拍板前口径，规划端待随迁；执行端 ⛔ 未改 spec）。

- **Task 2** ✅：22 正本 + 22 投放逐张核过（命名 / PNG / 正本=投放像素 / 投影烘进 / 留白 16≥15 / pal-256；真源 = `design/ai-workflows/gen-dialog-title-textures.py` 在册常量）。包体：投放**前**基线 `check:size` = 主包 **3202.3 KB**（构建产物不含 ui_title，已核）；投放件磁盘合计 **201.6 KB**（⚠ 超 §3.4 估算上界）⇒ 预测增量后 ≈3404 KB ≤ 4096 红线，**§7-④ 降级未触发**；重建后差分待收口批复跑。
- **Task 3** ⚠ **阻塞（停下回报项）**：`cocos:import-metas` 已签发 22 件 `.meta`（`import-metas:check` 38/38 绿），**但编辑器把新件默认导入类型签成 `texture`（无 `f9941` spriteFrame 子资源、无 `rawWidth`）**，与现役 16 件 `sprite-frame` 不一致 ⇒ ① SubTask 3.2 trim 判据**机械不可读**；② 真机 `loadBitmapSpriteFrame` 取 `<path>/spriteFrame` 解不出 ⇒ 恒走缺图腿（harness 不受影响，纹理腿已实证可达）。探针实测（1×1 PNG 重签发）确认编辑器当前默认类型 = texture ⇒ **解除条件 = 在 Cocos GUI 选中 22 件改 Type=Sprite Frame 并保存（编辑器重签），或另开单处置**。`.meta` 暂不入库（避免提交错误类型中间态）。
- **Task 4** ✅：五处接线 22+22+22+22+22（`dialog.ts` 填值 / 视图零改动 `git diff` 空 / `MENU_FILE` / `BITMAP_ASSETS` 字面 / `NO_TRIM` 按留白契约全登记）；typecheck + `dialog-shell` 34 例绿。
- **Task 5** ✅：守卫 7 例（键集 / 命名 / BOX×2=像素 / 计数 22 / 三处登记齐全 / PNG 头直读），断言全读真实源文件。
- **Task 6** ✅：§12 表内「UI-30 补登（包 D）」一行（22 键逐条 + F1–F4 + 金样零漂移结论 + 包体），提交 `b8d6c44a`。
- **Task 7**：7.1 ✅（`check:assets` 孤儿 22→**0**、三判据全绿）；7.2 ◐（harness 位图腿 **72/72** 全载、零 404 零丢弃；暂停弹窗截图目检 = Chiron 纹理字体 + 烘焙投影、不压钮不溢出 PASS；逐 key 全量 `(Δx,Δy)` 复测挂 [R]——选项 A 已由美术 `INK_TARGET` 表把墨迹中心烘至画布中心 + 守卫③像素断言机械钉住）；7.3 ✅（**M1** 删 BITMAP_ASSETS 条 ⇒ 孤儿 1 红 / **M2** 删 NO_TRIM 条 ⇒ 守卫⑥红 / **M3** BOX 宽高写反 ⇒ 守卫③红 / **M4′**（原 M4 随拍板③废止，翻转口径）`buyConfirm` 退登记 ⇒ 守卫②红；还原后 41/41 绿）；7.4 ✅ 结论 = **夹具无需重抓**（`ui-golden-scenes.ts` 零 resolver 注入 ⇒ 纹理腿不入命令流，13/13 零漂移；spec Scenario 6「全量漂移」前提与 rig 行为矛盾，只报不改）；7.5 见 verify 读数。

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
