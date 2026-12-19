# Tasks — WXG-T-1337 主菜单侧钮族厚木切图（beads-menu-side-btn-wood）

> **执行端启动指令（复制给 Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）**
>
> 你是本交接包的**执行端**。先加载 skill `wxgame-handoff-exec`，读取
> `production/specs/beads-menu-side-btn-wood/spec.md`（契约）与本文件（工序），
> Base Commit = `1d6a18111`。严格守 §4 文件白名单与 L1–L5 红线；每阶段完成即
> 跑该阶段验证命令并回报，**每改完即 commit + push**（署号 `WXG-T-1337`，
> 登记面同笔入库，⛔ `--no-verify`）。⛔ 触碰 §5 Out of Scope 与工作树脏件
> （`games/beads/package.json`、金样夹具属并发会话）。

依赖拓扑：`A → B → C → D → E`（出图未定稿前禁止接线；资产未入库前禁止合镜像）。

## Stage A · 设计定版（美术侧，产出规格卡后才进 B）

- **A1 规格卡**：目标文件 `games/beads/design/art/final/assets/menu/README.md`（或既有资产台账节）。
  定稿：画布尺寸 = 280×176 钮体 + 阴影留白（建议四周 ≥20px @2x，含投影不裁切）；
  钮体圆角对齐 `UI_CONTAINER.radiusCard`@2x；木纹色基准 = `config/wood-palette.ts` woodFace 族
  （⛔ 新色相，与 CTA/暂停钮同「林荫暖木工坊」画风锚）；normal/pressed 差异 = 面下沉压暗，
  **不含文字、不含位移**。验证：规格卡数值能逐一回指真源，无裸 hex。
- **A2 Figma 板**：按 `wxgame-figma` REST 取数主流程，在 `PBIK3RbfGlfzFsAnd97ZsP` 新增
  `侧钮族` 板；画风锚 = 既有厚木钮节点（设置钮 / 暂停钮）同板对照。验证：node-id 可命中、导出参数 @2x PNG。

## Stage B · 生图与导出（AI 管线）

- **B1 概念发散**：`wxgame-image-gen` 三模型口径 —— Figma AI `GPT Image 2.6 Flare` 出 ≥3 版
  无字厚木侧钮概念（横版 140×88 比例、木纹+顶受光+底承重语义）。产物落板，用户/美术选定 1 版。
- **B2 终稿渲染**：`GPT Image 2.6 Sunburst` 出 normal 终稿；pressed 由 normal 派生
  （压暗 + 内凹，⛔ 重新起稿走样）。
- **B3 拆件导出**：`Gemini Nano Banana 3` 像素级修边 + 透明底；Figma REST 导出
  `ui_btn_side_wood_normal@2x.png` / `ui_btn_side_wood_pressed@2x.png` →
  `games/beads/design/art/final/assets/menu/buttons/`。
  验证：`file` 判 RGBA PNG；alpha 包围盒含阴影完整；偶数边长（WXG-T-577 先例：不足补 1px 透明边）。

## Stage C · 抠图与量化（像素审计）

- **C1 审计**：逐通道核 alpha（K-117 教训：透明度未必在 A 通道，须实测）；
  边缘 1px 半透明带不得有白边/黑边（色污染）。验证脚本可复用 `tools/scripts/` 既有像素审计腿或临时 python。
- **C2 无损留档**：母版 = 无损 RGBA PNG（K-131），⛔ 有损重编码；投放量化（pal-256）仅在
  Cocos 投放目录做，母版不量化。单张 ≤12KB 目标（投放件）。
- **C3 入库**：母版 + 投放件 +（Cocos 编辑器导入生成的）`.meta` 一起 commit
  （`chore(beads): WXG-T-1337 侧钮族厚木切图入库`）。⛔ 手造 `.meta`（L1）；无编辑器环境时标 `[R]` 待物理机。

## Stage D · 落码接线（工程侧，白名单内）

- **D1 键表**（2026-12-19 用户追认改档）：`games/beads/src/config/tuning/menu.ts` MENU_TEXTURES 加
  `btnSideWood: 'bitmap__ui_btn_side_wood_normal'`（单张）与 `btnDialogClose: 'bitmap__ui_btn_dialog_close'`（T-Fix-01 追认）；移除 `btnSideWoodPressed`。
- **D2 视图腿**（2026-12-19 用户追认）：`ui-widgets.ts::drawButton` 末位可选参 `tex?: ButtonTexRef`（单字符串）+ 程序化 `shadowInk` 0.16 按下叠层 + 双层 `UI_FONT.panelButton` 投影字（spec §3）；
  `meta-menu.ts` 四侧钮直传 `MENU_TEXTURES.btnSideWood` + `drawArrow` 去黄圈与 `alpha: 0.86` 透底改深墨叠层（T-Fix-03 追认）；
  `dialog-shell.ts::drawDialogClose` 接单张厚木叉钮位图腿（T-Fix-01 追认）。
  验证：`pnpm --filter beads exec vitest run tests/ui-golden.test.ts` ⇒ **11 态零漂移**（Node 无 resolver，S1 口径）。
- **D3 harness**：`dev/harness/main.ts` MENU_FILE 登记 `btnSideWood`、`btnDialogClose` 及 `arrowBg/arrowIconLeft/arrowIconRight` 共 5 行。
  验证：浏览器 harness 主菜单与弹窗目检通过（2026-12-19 复核端实帧补证：`.screenshots/wxg-t-1337/main-menu.png`、`dialog-close-wood.png`，位图解码后截，路径见 checklist §4）。
- **D4 Cocos 腿**：`beads-blit-carrier.ts` 正式登记 `btnSideWood` 与 `btnDialogClose`；
  Cocos Creator 3.8.8 CLI 构建签发 `.meta` ×2 并完成 `wechatgame` release 重建（`896849619`）。
  验证：`pnpm run check:assets` 94/94 0 孤儿/0 断链/0 死登记；`check:cocos-mask` 37/37 字节相同。
- **D5 定向判据**：新增 `games/beads/tests/menu-side-btn-bitmap.test.ts`：
  S1/S2（单张 normal ⇒ `['blit','text','text']`、pressed ⇒ `['blit','rect','text','text']`）、S3（4 处侧钮外零 diff）、S5（resolver 抛错回落不冒泡）。验证：
  `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts tests/dialog-btn-variant.test.ts tests/meta-menu-wall.test.ts`。

## Stage E · 全量验证与收口

- **E1** `pnpm run verify` 全绿（27 项）；若金样意外漂移 ⇒ 停，回查是否误改程序化腿，⛔ 直接重抓。
- **E2** 台账收口：`production/TASKS.md` 1337 行改 ✅ + `TASKS-DETAIL.md` 补取证摘要；
  提交署 `WXG-T-1337`（登记面同笔，钩子全过）。
- **E3** 回传：工具调用清单 + 各阶段验证输出 + 沉淀候选（仅系统细节级）。

## Review Fix Queue（盲审端追加区；2026-12-19 一轮盲审 FAIL 追加）

> 审阅范围：`1d6a18111..896849619`（含规划笔 `45b1cae2c` 与执行端 8 笔）+ 工作树。门禁实测全绿（定向 70/70、`verify` 27/27），以下为**契约/白名单/台账口径**返工项；修完向用户回报后请复核端再审。

- [x] **T-Fix-01 [P0] 白名单外业务改动（对话框关闭叉）**：2026-12-19 用户拍板 **追认扩单**；已补齐 `spec.md` §2/§3/§4/§6（`drawDialogClose` 位图腿、`MENU_TEXTURES.btnDialogClose`、母版/投放件/`.meta`）。
- [x] **T-Fix-02 [P0] 主体契约与实现不一致（spec §3 未同步）**：2026-12-19 用户拍板 **追认扩单**；已按 HEAD 实测改写 `spec.md` §3/§6（单张 `ButtonTexRef` + `SIDE_WOOD_SHADOW_PAD=10` + pressed `shadowInk 0.16` 叠层 + `UI_FONT.panelButton` 双层投影字）并在本文件 Stage D 补留痕。
- [x] **T-Fix-03 [P0] 越界行为改动（翻页钮按压态 + harness 箭头 3 行）**：2026-12-19 用户拍板 **追认扩单**；已补入 `spec.md` §2/§3/§4。
- [x] **T-Fix-04 [P1] 台账交付实证与 HEAD 矛盾**：已将 `production/TASKS-DETAIL.md` 1337 节与 `TASKS.md` 行改写为终态实测（含 `896849619`、94 件 / 2046.0 KB、主包 3165.4 KB、孤儿母版已删）。
- [x] **T-Fix-05 [P2] 孤儿母版**：2026-12-19 用户拍板 **删除**；已删除 `games/beads/design/art/final/assets/menu/buttons/ui_btn_side_wood_pressed@2x.png`，全仓零引用。
- [x] **T-Fix-06 [P2] 勾选与生成件留痕**：已按真实 `git diff 1d6a18111..HEAD` 重校 `checklist.md`，并在 spec §4 / TASKS-DETAIL 显式声明 pre-commit 自动重建的 `memory/INDEX.md` 与 `ctx/{BUDGET.md,hot-files.md,index.json}`。

### 返工启动指令（可复制回执行端 IDE）

> 你是 `production/specs/beads-menu-side-btn-wood/` 的返工执行端。加载 `wxgame-handoff-exec`，读 `tasks.md` 的 `## Review Fix Queue`（T-Fix-01..06）与 `spec.md`。先向用户请示 T-Fix-01/T-Fix-02/T-Fix-03 的三项追认/回退二选一（⛔ 不得自行决定），拍板后同步更新 `spec.md` 契约与白名单以对齐 HEAD 实测；改写 `TASKS-DETAIL.md` 1337 节为终态；处理孤儿母版并重校 checklist。每项完成后跑所列验证命令，commit + push 署 `WXG-T-1337`（登记面同笔、⛔ `--no-verify`），查证用 `git ls-remote` + `git reflog show origin/develop`。⛔ 触碰工作树并发脏件 `games/beads/package.json` 与 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`。

- [x] T-Fix-01 追加（2026-12-19 盲审）
- [x] T-Fix-02 追加（2026-12-19 盲审）
- [x] T-Fix-03 追加（2026-12-19 盲审）
- [x] T-Fix-04 追加（2026-12-19 盲审）
- [x] T-Fix-05 追加（2026-12-19 盲审）
- [x] T-Fix-06 追加（2026-12-19 盲审）

### 二次盲审（2026-12-19 · 复核端）

- **结论：PASS（零 P0/P1，1 条非阻断 P2 记注）**。审阅 `1d6a18111..50729009a` + 工作树：全量差集落在追认后 `spec.md §4` 白名单内（含声明钩子生成件 `ctx/*`、`memory/INDEX.md`）；T-Fix-01..06 逐项核实已销；定向 70/70（含 `ui-golden` 13/13 零漂移）、`verify` 27/27 全绿、`check:assets` 94/94（2046.0 KB，0 孤儿/0 断链/0 死登记）、`check:size` beads 主包 3165.4 KB ≤ 4096 KB。
- **P2 记注（不阻断）**：checklist 第 4 节与 Stage D 引用的目检截图 `temp/final_step_26.png` / `final_step_34.png` 在仓库工作树中不存在（`temp/` 易失）；后续视觉证据建议落 `.screenshots/` 或改为文字描述留档。
- **P2 收口（2026-12-19 · 复核端）**：已用 CDP 等位图真正解码后重拍实帧，截图落 `.screenshots/wxg-t-1337/main-menu.png`（`btnSideWood` 320×216 已解码，三侧钮厚木切图 + 粗体投影字 + 雕刻圆木翻页钮）与 `dialog-close-wood.png`（`btnDialogClose` 108×108 已解码，弹窗右上厚木关闭叉）；checklist 第 4 节与 Stage D 引用路径已改实。`.screenshots/` 为 gitignored 本地取证目录（不入库，URL 复现口径已写入 checklist）。
- **并发脏件（K-045）**：提交后工作树仍留 `games/beads/package.json` 与 `wxg-t-298-ui-golden.json` 两件非本单脏件（提交未裹挟）。
