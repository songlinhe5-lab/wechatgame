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

- **D1 键表**：`games/beads/src/config/tuning/menu.ts` MENU_TEXTURES 加
  `btnSideWood: 'bitmap__ui_btn_side_wood_normal'` / `btnSideWoodPressed: 'bitmap__ui_btn_side_wood_pressed'`。
- **D2 视图腿**：`ui-widgets.ts::drawButton` 末位可选参 `tex`（spec §3 签名）；
  wood 分支位图腿 + 缺图回落；`meta-menu.ts` 四侧钮调用点补传
  `{ normal: MENU_TEXTURES.btnSideWood, pressed: MENU_TEXTURES.btnSideWoodPressed }`。
  验证：`pnpm --filter beads exec vitest run tests/ui-golden.test.ts` ⇒ **11 态零漂移**（Node 无 resolver，S1 口径）。
- **D3 harness**：`dev/harness/main.ts` MENU_FILE 登记两键 → `/menu-assets/buttons/…@2x.png`
  （serve-harness 白名单已含 menu-assets 子目录则零改；否则按先例补映射）。
  验证：浏览器 harness 主菜单目检侧钮为厚木切图 + 系统字；截图存 `temp/`。
- **D4 Cocos 腿**：`beads-blit-carrier.ts` 登记两件（同 `btnSettings` 先例）；
  `pnpm run framework:sync` 同步镜像。验证：`pnpm run check:assets` 0 孤儿/0 断链/0 死登记；
  真机腿标 `[R]`（无物理机时写明阻塞与解除条件）。
- **D5 定向判据**：新增 `games/beads/tests/menu-side-btn-bitmap.test.ts`：
  S2（fake resolver ⇒ blit+text、无 rect/line、pressed 换键）、S3（四钮外调用点零 diff）、
  S5（resolver 抛错回落不冒泡）。验证：
  `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts tests/dialog-btn-variant.test.ts tests/meta-menu-wall.test.ts`。

## Stage E · 全量验证与收口

- **E1** `pnpm run verify` 全绿（27 项）；若金样意外漂移 ⇒ 停，回查是否误改程序化腿，⛔ 直接重抓。
- **E2** 台账收口：`production/TASKS.md` 1337 行改 ✅ + `TASKS-DETAIL.md` 补取证摘要；
  提交署 `WXG-T-1337`（登记面同笔，钩子全过）。
- **E3** 回传：工具调用清单 + 各阶段验证输出 + 沉淀候选（仅系统细节级）。

## Review Fix Queue（盲审端追加区，占位）

- [ ] T-Fix-01 …（由 `wxgame-handoff-review` 盲审后填写）
