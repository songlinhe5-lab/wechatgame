# 主菜单侧钮族厚木切图（Figma 生图 → 抠图 → 位图腿）Spec

- **Feature**: `beads-menu-side-btn-wood`
- **Task ID**: `WXG-T-1337`
- **Target**: `beads`
- **Orchestration Mode**: 轻量单域
- **Base Commit**: `1d6a181117aeb6351f9d4b65c74ff9a5f6c08a20`
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量；本单不改任何 §3 值）
  - `docs/architecture/ui-architecture-beads.md §8-⑧ / §12`（底钮档位守则 + 金样登记门）
  - `my-skills/wxgame-figma` / `wxgame-image-gen`（Figma 取数导出 + AI 三模型管线，WXG-T-1221 口径）
  - 判例：K-108（产物级取证）、K-120（镜像三处成对）、K-131（基准位图无损）、K-139（一律 PNG）、K-167（可复现锚）
  - 先例单：WXG-T-938（设置钮无字厚木 9s）、WXG-T-949/934（暂停钮双态图）、WXG-T-1336（侧钮 wood 程序化档）

## 1. Why

主菜单 CTA 侧四枚侧钮（看演示/展厅/每日/公告）当前是 wood 程序化档（rect+受光/承重线+系统字，WXG-T-1336 刚升）。
用户拍板（2026-12-19）：**乙 = 全新侧钮族一套厚木切图**，走 Figma 生图 → 抠图 → 位图腿落码；
**文字恒系统字叠加**（⛔ 烘焙进图——弹窗标题纹理字路线已于 2026-12-10 退役，判例在册）；**双态图**（normal + pressed）。

## 2. What Changes

- `games/beads/design/art/final/assets/menu/buttons/`: 新增 2 张母版 `ui_btn_side_wood_normal@2x.png` / `ui_btn_side_wood_pressed@2x.png`（无字厚木、含阴影留白、透明底 RGBA）
- `games/beads/src/config/tuning/menu.ts`: `MENU_TEXTURES` 新增两键 `btnSideWood` / `btnSideWoodPressed`（值 = `bitmap__ui_btn_side_wood_normal` / `bitmap__ui_btn_side_wood_pressed`）
- `games/beads/src/view/ui-widgets.ts`: `drawButton` wood 分支头部加位图腿（见 §3 签名）
- `games/beads/src/view/meta-menu.ts`: 四侧钮调用点补传 textureId 实参
- `dev/harness/main.ts`: `MENU_FILE` 表登记两键 → `/menu-assets/buttons/…@2x.png`
- `games/beads/cocos/assets/scripts/**` 镜像 + `host/beads-blit-carrier.ts` Cocos 登记（同 `btnSettings` 先例）
- `games/beads/tests/`: 新增侧钮位图腿定向判据（见 §6）
- `production/specs/beads-menu-side-btn-wood/tasks.md` / `checklist.md`

## 3. 接口、数据与数值契约

- **几何（真源 = tuning，⛔ 视图写字面量）**：
  - 四钮统一设计尺度 **140×88**：`demoBox = box(24, ctaBox.y, 140, 88)`（`meta-layout.ts:864`）；
    `GALLERY_MENU_BTN = { x: 586, w: 140, h: 88 }`（`tuning/gallery.ts:16`）；
    `DAILY_MENU_BTN = { x: 586, gapY: 8, w: 140, h: 88 }`（`tuning/daily-challenge.ts:32`）；公告钮同构镜像。
  - 切图画布 = 钮体 @2x（280×176）+ 四边阴影留白；留白像素数由 Stage A 规格卡定版，
    导出后以「钮体在画布内的偏移」写进规格卡，视图 blit 外扩量与该偏移**同源**。
- **导出符号与签名**：
  - `ui-widgets.ts::drawButton(builder, palette, x, y, w, h, tone, radius, label?, font?, pressed?, disabled?, sheen?, tex?: { normal: string; pressed: string })`
    —— 末位新增可选参 `tex`；**缺省 `undefined` ⇒ 既有调用逐字节不变**（K-053 精神）。
  - wood 分支行为：`tex !== undefined && menuBitmapReady(tex.normal)` ⇒
    ① blit（pressed ? `tex.pressed` : `tex.normal`，含留白外扩）② 跳过 rect/受光线/承重线（阴影已烘进图，
    ⛔ 双阴影，判例见 dialog-shell 注释）③ **仍发 text**（系统字 `woodText`，`UI_FONT.label`，居中逻辑不动）④ 直接 return。
    缺图 ⇒ 现程序化腿原样回落（harness Node 环境 / 资产未到位时零回归）。
  - 按下位移：沿用调用方 `pressDy` 现腿，⛔ 图内再烘位移。
- **数值与色板真源**：
  - 字色 `palette.woodText`、圆角 `UI_CONTAINER.radiusCard`、字号 `UI_FONT.label` —— 全部不动。
  - 包体口径：投放件走 `textures` bundle（微信侧分包，判例在册）；单张 @2x pal-256 目标 ≤12KB，两张合计 ≤25KB；主包增量必须 = 0。
  - ⛔ 新增裸 hex；色基准取 `config/wood-palette.ts` 现役 woodFace 族（Figma 板引用画风锚）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/design/art/final/assets/menu/buttons/ui_btn_side_wood_normal@2x.png`
- `games/beads/design/art/final/assets/menu/buttons/ui_btn_side_wood_pressed@2x.png`
- Cocos 投放目录对应 png + **编辑器导入生成的 `.meta`**（⛔ 手造，见禁止项）
- `games/beads/tests/menu-side-btn-bitmap.test.ts`
- `production/specs/beads-menu-side-btn-wood/tasks.md`、`checklist.md`

### 允许修改
- `games/beads/src/config/tuning/menu.ts`（仅 MENU_TEXTURES 两键）
- `games/beads/src/view/ui-widgets.ts`（仅 drawButton wood 分支 + 签名）
- `games/beads/src/view/meta-menu.ts`（仅四侧钮调用点补 `tex` 实参）
- `dev/harness/main.ts`（仅 MENU_FILE 两行）
- `games/beads/cocos/assets/scripts/game/config/tuning/menu.ts`、`game/view/ui-widgets.ts`、`game/view/meta-menu.ts`、`host/beads-blit-carrier.ts`（镜像经 `pnpm run framework:sync`；carrier 手工登记同 `btnSettings` 先例）
- `docs/architecture/ui-architecture-beads.md`（§12 登记仅当金样出现漂移时）
- `production/TASKS.md` / `production/TASKS-DETAIL.md`（台账收口行）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 手工编辑（L1；`.meta` 只允许 Cocos 编辑器导入生成后入库）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 手改 sha（金样只能官采；且本单预期**零漂移**，见 §5）
- ⛔ `games/beads/package.json` 与当前工作树脏件（属并发会话，非本单）
- ⛔ `systems-index.md §3` 冻结常量、`packages/framework/src/core/**` 公共契约
- ⛔ CTA（accent 档）、顶栏圆钮、弹窗底钮 `btnConfirm9s/btnCancel9s` 族、`wood-controls.ts`

## 5. Out of Scope（明确不做）

- ❌ 顶栏四枚圆钮（settings/rank/signin/skins）切图重出（用户已否「丁」案）
- ❌ CTA「开始游戏」改档或换图
- ❌ 文字烘焙 / 多语言出图（文字策略 = 系统字叠加，已拍板）
- ❌ §8-⑧ 弹窗底钮档位守则改动；侧钮语义分档（已选「同构一枚共用」）
- ❌ 真机上传 / 扫码验收（物理机另单）；Cocos 编辑器操作若无 MCP 则标 `[R]` 留待物理机

## 6. 验收场景（WHEN / THEN）

### S1 缺图回落（正常主路径之基线）
- WHEN Node/harness 未注册纹理（resolver 缺省 false），四侧钮调用 `drawButton(…, 'wood', …, tex)`
- THEN 命令流与 WXG-T-1336 程序化腿**逐字节全等**（rect+line×2+text）；`ui-golden` 对拍 11 态**零漂移**。

### S2 有图位图腿
- WHEN 测试注入 fake resolver 使 `menuBitmapReady` 对两键返回 true
- THEN 每钮命令流 = 1 条 blit（normal；pressed 态取 pressed 键）+ 1 条 text（fill=`woodText`）；
  **无** rect / 受光线 / 承重线（双阴影防线）；pressed 时 blit 键切换且 `pressDy` 位移仍在。

### S3 边界 / 越界
- WHEN `tex` 只给 normal 无 pressed，或 radius/字号实参变化
- THEN 类型层拒绝（`tex` 为成对结构体）；四钮之外任何 `drawButton` 调用点 diff = 0（grep 断言）。

### S4 资产与包体
- WHEN `pnpm run check:assets`
- THEN 新件 0 孤儿 / 0 断链 / 0 死登记；两张母版为无损 RGBA PNG（K-131/K-139），偶数边长，含 alpha 阴影。
- WHEN 构建后 `pnpm run check:size`（若产物可达）
- THEN 新件落 `textures` 分包，主包增量 = 0。

### S5 异常 / 不兼容
- WHEN resolver 抛错
- THEN 走缺图腿不冒泡进 `buildRenderModel`（`safeBitmapReady` 先例口径）。

### 验证命令
- `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts tests/ui-golden.test.ts tests/dialog-btn-variant.test.ts tests/meta-menu-wall.test.ts`
- `pnpm run framework:sync && pnpm run check:assets && pnpm run verify`
