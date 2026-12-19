# 主菜单侧钮族厚木切图 + 关闭叉纹理 + 翻页钮按压收口 Spec

- **Feature**: `beads-menu-side-btn-wood`
- **Task ID**: `WXG-T-1337`
- **Target**: `beads`
- **Orchestration Mode**: 轻量单域（含 2026-12-19 用户追认三项扩单）
- **Base Commit**: `1d6a181117aeb6351f9d4b65c74ff9a5f6c08a20`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量；本单不改任何 §3 值）
  - `docs/architecture/ui-architecture-beads.md §8-⑧ / §12`（底钮档位守则 + 金样登记门）
  - `my-skills/wxgame-figma` / `wxgame-image-gen`（Figma MCP 生图 + 本地去背量化，WXG-T-1221 口径）
  - 判例：K-045（并发脏件隔离）、K-108（产物级取证）、K-120（镜像三处成对）、K-131（基准位图无损）、K-139（一律 PNG）、K-142（推送取证）
  - 先例单：WXG-T-938（设置钮无字厚木 9s）、WXG-T-1336（侧钮 wood 程序化档）

## 1. Why

主菜单 CTA 侧四枚侧钮（看演示/展厅/每日/公告）原为 wood 程序化档（WXG-T-1336）。
2026-12-19 用户拍板与追认（盲审 T-Fix-01/02/03 二选一全选追认）：
1. **主菜单侧钮族**：乙案 = 全新侧钮族厚木切图；**单张 `normal` 纹理 + 程序化按压叠层**（减少高亮纹理导入，全主菜单按钮口径统一；文字恒系统字叠加，粗体投影字）。
2. **通用对话框关闭叉（T-Fix-01 追认扩单）**：`dialog-shell.ts::drawDialogClose` 接入单张厚木叉钮纹理 + 程序化按压叠层，全对话框统一升级。
3. **橱窗翻页钮按压态与 harness 补齐（T-Fix-03 追认扩单）**：移除黄色外圈与 `alpha: 0.86` 透底，统一为不透明绘制 + `shadowInk` 0.16 按压叠层；harness 补齐 `arrowBg`/`arrowIconLeft`/`arrowIconRight` 三行直指 `/mask-assets/`（`cocos/assets/mainres/` 回退根）。
4. **孤儿母版清理（T-Fix-05 拍板删除）**：单张改档后已零引用的 `ui_btn_side_wood_pressed@2x.png` 删除。

## 2. What Changes

- **侧钮族母版与投放件**：
  - `games/beads/design/art/final/assets/menu/buttons/ui_btn_side_wood_normal@2x.png`（320×216 无损 RGBA）
  - `games/beads/cocos/assets/textures/ui_btn_side_wood_normal.png`（pal-256，8,339 B）+ 编辑器签发 `.meta`
- **对话框关闭叉母版与投放件（T-Fix-01 追认）**：
  - `games/beads/design/art/final/assets/menu/buttons/ui_btn_dialog_close@2x.png`（108×108 无损 RGBA）
  - `games/beads/cocos/assets/textures/ui_btn_dialog_close.png`（pal-256，3,393 B）+ 编辑器签发 `.meta`
- **`games/beads/src/config/tuning/menu.ts`**：`MENU_TEXTURES` 新增两键 `btnSideWood` / `btnDialogClose`（无 `btnSideWoodPressed`）
- **`games/beads/src/view/ui-widgets.ts`**：`drawButton` wood 分支头部加单张位图腿 + 程序化按压叠层 + 双层粗体投影字（见 §3）
- **`games/beads/src/view/dialog-shell.ts`（T-Fix-01 追认）**：`drawDialogClose` 加单张位图腿 + 程序化按压叠层（缺图回落 `drawCloseInset`）
- **`games/beads/src/view/meta-menu.ts`**：① 四侧钮直传 `MENU_TEXTURES.btnSideWood`；② `drawArrow` 去黄圈与 `alpha: 0.86` 透底，改深墨 0.16 按压叠层（T-Fix-03 追认）
- **`dev/harness/main.ts`**：`MENU_FILE` 登记 `btnSideWood`、`btnDialogClose` 及 `arrowBg` / `arrowIconLeft` / `arrowIconRight`（共 5 行）
- **Cocos 镜像与载体**：`games/beads/cocos/assets/scripts/**` 镜像经 `framework:sync`；`host/beads-blit-carrier.ts` 正式登记 `btnSideWood` / `btnDialogClose`
- **定向单测与交接包**：`games/beads/tests/menu-side-btn-bitmap.test.ts`、`production/specs/beads-menu-side-btn-wood/{tasks,checklist}.md`

## 3. 接口、数据与数值契约（以 HEAD 实测为准）

- **侧钮几何与位图腿（`ui-widgets.ts:59-97`）**：
  - 四钮统一设计尺度 **140×88**；母版 `320×216 @2x` = `280×176` 钮体 + 四边 `20px @2x` 阴影留白 ⇒ `SIDE_WOOD_SHADOW_PAD = 10` 设计 px（blit 框 `x-10, y-10, w+20, h+20`）。
  - 导出类型：`export type ButtonTexRef = string;`
  - 签名：`drawButton(builder, palette, x, y, w, h, tone, radius, label?, font?, pressed?, disabled?, sheen?, tex?: ButtonTexRef)` —— 缺省 `undefined` 时既有调用逐字节不变。
  - wood 分支行为：`tex !== undefined && safeBitmapReady(tex)` ⇒
    1. `builder.blit(tex, x - 10, y - 10, w + 20, h + 20)`（跳过 rect/受光线/承重线，防双阴影）；
    2. `pressed` ⇒ 叠程序化暗影圆角层 `builder.rect(x + 2, y + 2, w - 4, h - 4, { fill: palette.shadowInk, alpha: 0.16, radius })`；
    3. 有 `label` ⇒ 双层系统字（`bitmapFont = font === undefined || font === UI_FONT.label ? UI_FONT.panelButton : font`）：
       - 阴影层：`(x + w/2, y + h/2 - 2)`，`fill: WOOD_CONTROL_INK.confirmTextShadow`
       - 主字层：`(x + w/2, y + h/2)`，`fill: WOOD_CONTROL_INK.confirmText`
    4. 直接 `return`。
  - 缺图 / `menuBitmapReady` 抛错 ⇒ `safeBitmapReady` 返回 `false`，原样回落程序化腿。
  - 按下位移沿用调用方 `pressDy`。
- **对话框关闭叉位图腿（`dialog-shell.ts:60-96`，T-Fix-01 追认）**：
  - 母版 `108×108 @2x` = `88×88` 钮体（`DIALOG_CLOSE.visual = 44 @1x`）+ 四边 `10px @2x` 阴影留白 ⇒ `DIALOG_CLOSE_SHADOW_PAD = 5` 设计 px（`geo` 缩放时经 `frameLen` 同比）。
  - 位图就绪 ⇒ `size = visual + pad * 2`，`dy = pressed ? -(geo ? frameLen(geo, UI_PRESS_SINK) : UI_PRESS_SINK) : 0`，`builder.blit(MENU_TEXTURES.btnDialogClose, cx - size/2, cy + dy - size/2, size, size)`；
  - `pressed` ⇒ `builder.rect(cx - visual/2 + 1, cy + dy - visual/2 + 1, visual - 2, visual - 2, { fill: palette.shadowInk, alpha: 0.16, radius: Math.round(visual * 0.24) })`；
  - 缺图 / 抛错 ⇒ 回落 `drawCloseInset(...)`（零行为差）。
- **翻页钮按压态（`meta-menu.ts:215-241`，T-Fix-03 追认）**：
  - 移除 `BTN_YELLOW_HIGHLIGHT_STROKE` 外黄圈与 `arrowBg` 的 `alpha: 0.86` 透底；
  - `pressed` ⇒ 在箭头图标绘制之后叠 `builder.circle(cx, cy, r * 0.96, { fill: palette.shadowInk, alpha: 0.16 })`，与顶栏圆钮（0.14）/ CTA（0.12）/ 侧钮（0.16）/ 关闭叉（0.16）统一口径。
- **包体与色板真源**：
  - 两张投放件合计 `8,339 + 3,393 = 11,732 B`（**11.5 KB ≤ 25 KB 预算**），均落 `subpackages/textures`，主包增量 = 0。
  - ⛔ 新增裸 hex；字色/阴影墨均取 `config/wood-palette.ts`（`WOOD_CONTROL_INK`）与 `palette.ts`。

## 4. 文件变更白名单（Hard Whitelist · 含 2026-12-19 追认扩单）

### 允许新增
- `games/beads/design/art/final/assets/menu/buttons/ui_btn_side_wood_normal@2x.png`
- `games/beads/design/art/final/assets/menu/buttons/ui_btn_dialog_close@2x.png`（T-Fix-01 追认）
- `games/beads/cocos/assets/textures/ui_btn_side_wood_normal.png` + 编辑器生成 `.meta`
- `games/beads/cocos/assets/textures/ui_btn_dialog_close.png` + 编辑器生成 `.meta`（T-Fix-01 追认）
- `games/beads/tests/menu-side-btn-bitmap.test.ts`
- `production/specs/beads-menu-side-btn-wood/tasks.md`、`checklist.md`

### 允许修改
- `games/beads/src/config/tuning/menu.ts`（`MENU_TEXTURES` 新增 `btnSideWood` / `btnDialogClose`）
- `games/beads/src/view/ui-widgets.ts`（`drawButton` wood 分支单张位图腿 + 程序化按压 + 双层粗体投影字）
- `games/beads/src/view/dialog-shell.ts`（`drawDialogClose` 位图腿，T-Fix-01 追认）
- `games/beads/src/view/meta-menu.ts`（四侧钮直传 `btnSideWood` + `drawArrow` 去黄圈透底改深墨叠层，T-Fix-03 追认）
- `dev/harness/main.ts`（`MENU_FILE`：`btnSideWood`、`btnDialogClose`、`arrowBg`/`arrowIconLeft`/`arrowIconRight` 共 5 行）
- `games/beads/cocos/assets/scripts/game/config/tuning/menu.ts`、`game/view/ui-widgets.ts`、`game/view/dialog-shell.ts`、`game/view/meta-menu.ts`、`host/beads-blit-carrier.ts`（镜像经 `framework:sync`；carrier 登记 `btnSideWood` / `btnDialogClose`）
- `production/TASKS.md` / `production/TASKS-DETAIL.md`（台账收口行）
- 钩子自动生成件（K-045 声明）：`memory/INDEX.md`、`ctx/{BUDGET.md,hot-files.md,index.json}`（pre-commit `build-context-index.mjs --staged-blobs` 自动重建，非手改）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 手工编辑（L1；`.meta` 仅限 Cocos 编辑器签发）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 手改 sha（金样 11 态零漂移）
- ⛔ `games/beads/package.json` 与并发工作树脏件（非本单）
- ⛔ `systems-index.md §3` 冻结常量、`packages/framework/src/core/**` 公共契约
- ⛔ CTA（accent 档）、顶栏圆钮、弹窗底钮 `btnConfirm9s/btnCancel9s` 族、`wood-controls.ts`

## 5. Out of Scope（明确不做）

- ❌ 顶栏四枚圆钮（settings/rank/signin/skins）切图重出
- ❌ CTA「开始游戏」改档或换图
- ❌ 文字烘焙 / 多语言出图（文字策略 = 系统字叠加）
- ❌ §8-⑧ 弹窗底钮档位守则改动；侧钮语义分档
- ❌ 物理真机扫码/上传验收（另单）

## 6. 验收场景（WHEN / THEN）

### S1 缺图回落
- WHEN Node/harness 未注册纹理（resolver 缺省 `false`），四侧钮调用 `drawButton(…, 'wood', …, MENU_TEXTURES.btnSideWood)`
- THEN 命令流与 WXG-T-1336 程序化腿**逐字节全等**（`['rect','line','line','text']`）；`ui-golden` 对拍 11 态**零漂移**。

### S2 有图位图腿（单张 + 程序化按下 + 粗体投影字）
- WHEN 测试注入 fake resolver 使 `menuBitmapReady` 对 `MENU_TEXTURES.btnSideWood` 返回 `true`
- THEN 常态命令流 = `['blit','text','text']`（blit 外扩 10 设计 px，无 rect/受光线/承重线；双层 `UI_FONT.panelButton` 投影字 `confirmTextShadow` y-2 + `confirmText`）；
- WHEN `pressed = true`
- THEN 命令流 = `['blit','rect','text','text']`（复用 `btnSideWood` 单张纹理，叠 `shadowInk alpha: 0.16` 圆角 rect，保留调用方 `pressDy` 位移）。

### S3 边界 / 越界
- WHEN 核查 `meta-menu.ts` 中 `MENU_TEXTURES.btnSideWood` 调用
- THEN 仅四枚侧钮传参（共 4 处）；CTA `start` 保持无 `tex` 参数。

### S4 资产与包体
- WHEN `pnpm run check:assets` / `check:cocos-mask` / `check:size`
- THEN 94 件 / 2046.0 KB，0 孤儿 / 0 断链 / 0 死登记；37/37 菜单纹理产物字节相同；`beads` 主包 `3165.4 KB ≤ 4096 KB`，新件全落 `subpackages/textures`。

### S5 异常 / 不兼容
- WHEN resolver 抛错
- THEN `safeBitmapReady` 捕获并返回 `false`，回落程序化腿不冒泡（侧钮与关闭叉同口径）。

### 验证命令
- `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts tests/ui-golden.test.ts tests/dialog-btn-variant.test.ts tests/meta-menu-wall.test.ts`
- `pnpm run check:assets && pnpm run check:cocos-mask && pnpm run check:size && pnpm run check:tasks && pnpm run verify`
