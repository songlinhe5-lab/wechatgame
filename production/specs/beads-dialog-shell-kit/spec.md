# 对话框外壳统一 · 包 A：DialogShell 契约与唯一入口 Spec

- **Feature**: `beads-dialog-shell-kit`
- **Task ID**: `WXG-T-1207`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 1/4：外壳五件套契约与唯一入口；包 2 = WXG-T-1208 菜单侧 11 弹窗迁移、包 3 = WXG-T-1209 对局侧 6 弹窗迁移、包 4 = WXG-T-1210 标题纹理字体资产与接线）`
- **Base Commit**: `8189d909`（`WXG-T-1206` 盲审 PASS 收口合入锚点；落盘时 `HEAD = origin/develop`）
- **Authoritative Sources**:
  - 用户 2026-12-08 拍板（Q1–Q4 全选推荐项）：① 尺寸保留长/中/短三档、只统一外壳语言，内容区各自编排；② 标题纹理字体先出资产、代码接入另批（归包 D）；③ 统一范围 = 全部 17 个弹窗；④ 关闭叉与确认/取消双钮「只统一已有的、不强加」
  - `docs/architecture/control-manifest.md §20`（UI 架构守则五条）+ `§8⑦`（内容随面板伸缩 ⇒ 一律过 `frameX/frameY/frameLen/frameFont`）
  - `docs/architecture/ui-architecture-beads.md §4/§7`（迁移期落点 = `src/view/`；⛔ 不提前建 `src/ui/kit/` 半迁移目录）、`§12`（视觉变更登记口径；金样本失败处置指引要求）
  - `games/beads/src/view/{modal-frame,ui-theme,ui-widgets,meta-widgets,wood-controls}.ts`、`view/meta-types.ts::Box`（既有外壳实现，本包**只加导出、不改行为**）
  - `games/beads/src/config/tuning/{menu,level-detail,timeout-panel}.ts`（纹理 id 表 / 标题投影 / 进出场 / 蒙版真源）
  - `games/beads/tests/{ui-golden,ui-golden-scenes,ui-golden-capture}.ts` + `tests/__fixtures__/wxg-t-298-ui-golden.json`（11 态金样本 = 10 个界面单元）
  - 命中教训：`K-046`（领号读工作树全局最大号）、`K-052`（表现层时长不进 `§3`）、`K-082`/`K-167`（金样本漂移归因与复评归因）、`K-110`（改渲染真源字段前先 grep 两侧消费方）、`K-144`（同一「零响应」结论由两条机制达成时须各写一例）、`K-186`（整体缩放必须连内容一起缩：统一换算器 + `scale === 1` 返原引用）、`K-243`（存量/环境红只报不修）

## 1. Why

17 个弹窗的外壳五件套（底板+阴影 / 关闭叉 / 确认取消按钮 / 标题 / 进出场）当前有 **5 套并存画法**：

| 画法 | 现役入口 | 覆盖弹窗 |
|---|---|---|
| `drawModalFrame` | `view/modal-frame.ts` | 购买确认（纸面板 560×300） |
| `drawModalPlate` + `drawCloseInset` | `view/meta-widgets.ts` | 详情 / 设置 / 展厅 / 纪念卡 / 每日 / 装扮馆 / 选关 / 好友榜（长板 581×1044 位图） |
| `TIMEOUT_TEXTURES.plaque` 九宫格 | `view/timeout-view.ts` | 签到 / 倒计时 / 装扮确认 / 体力不足（短板 549×586 位图） |
| `MENU_TEXTURES.pauseBoard` / `clearPanelBoard` 位图 | `view/view-model.ts` | 暂停（长板）/ 过关（中板 545×585） |
| 各页自绘（`drawPaperPanel` / 单层 rect） | 各视图 | 全通关 / 冲刺结算（**无投影无描边**） |

`control-manifest §20-1「弹窗必经 ModalFrame」`在菜单侧是**已知偏离**。标题侧同样分裂：字体 2 档（`detailTitle` 64px / `panelTitle` 40px，另有 `label` 28px 误当标题）、投影 3 形态（`LEVEL_DETAIL_TITLE_SHADOW` 几何 / 硬编码 `9,−7,blur3` α0.75 / **完全无投影**）、填充色 5 族（`plateSubInk` / `woodText` / `plateTitleInk` / `clearTitleInk` / `danger`）。

本包**只立契约与唯一入口，不改任何弹窗的绘制调用**，为包 B/C 的迁移提供单源落点；验收 = 金样本 11 态 sha **零漂移**。

## 2. What Changes

- `games/beads/src/config/tuning/dialog.ts`（**新增**）：关闭叉统一几何 `DIALOG_CLOSE`、标题纹理 id 表 `DIALOG_TITLE_TEXTURES`（**22 key**，本批**全表空串**）、纹理腿 blit 框 `DIALOG_TITLE_BOX`（**per-key**，`w = h = 0` ⇒ 纹理腿本批不可达）、标题 key 联合类型 `DialogTitleKey`（**22 键**）。
- `games/beads/src/view/dialog-shell.ts`（**新增**）：外壳五件套的唯一入口门面 —— `drawDialogPlate` / `drawDialogClose` / `drawDialogActionButton` / `drawDialogTitle`，并 re-export 进出场换算器 `modalFrameLayout` / `frameX` / `frameY` / `frameLen` / `frameFont` 与 `ModalFrameGeometry` / `ModalPanelBounds`。
- `games/beads/src/view/{modal-frame,ui-theme,ui-widgets,meta-widgets,wood-controls}.ts`：**只加导出、不改行为**（若 `dialog-shell.ts` 需要而某符号尚未导出，则补 `export`；⛔ 不改任何既有函数体）。
- `games/beads/tests/dialog-shell.test.ts`（**新增**）：五件各自的位图腿 / 缺图腿 / `scale === 1` 恒等 / 零分配 / 变异自证。
- `games/beads/cocos/assets/scripts/**`：**仅限** `pnpm run framework:sync` 自动镜像产物，⛔ 手改。

## 3. 接口、数据与数值契约

> 所有导出符号、签名、常量在此锁定。数值一律引用既有 tuning 真源，**⛔ 不引入未登记魔法数字、⛔ 不新增裸 hex**。

### 3.1 `games/beads/src/config/tuning/dialog.ts`（新增）

```ts
/** 关闭叉统一几何（判例 = 倒计时弹窗 WXG-T-1097：视觉 44² / 热区 ≥56² / 臂 11）。 */
export const DIALOG_CLOSE = {
  /** 视觉方框边长（`drawCloseInset` 的 w = h）。 */
  visual: 44,
  /** 合规热区最小边长（TOUCH_MIN 族；由调用方命中几何单源保证，本入口不发/不改热区）。 */
  hitMin: 56,
  /** ✕ 臂长。 */
  arm: 11,
} as const;

/**
 * 弹窗标题 key。
 *
 * **粒度 = 「一 key 一张静态图」**（纹理字体是静态位图，⛔ 不能表达多档/动态文案）：
 * 凡同一弹窗存在多档文案或渲染期动态文案者，**按档拆键**（如 `clear` 三档 / `finish` 两档 /
 * `skinConfirm` 两档）。扩键须回报，⛔ 不得自行扩联合类型。
 *
 * 菜单侧 11 弹窗（体力不足弹窗**有**标题 `'体力不足'`，由 `skins-content.ts::drawWoodConfirmShell` 与装扮确认**共用**绘制 ⇒ 有 key）：
 * `levelDetail` 关卡详情 ｜ `levelSelect` 选关 ｜ `settings` 设置 ｜ `skins` 装扮馆 ｜
 * `skinConfirmBuy` 确认解锁 ｜ `skinConfirmEquip` 确认穿戴 ｜ `staminaEmpty` 体力不足 ｜
 * `signin` 七日签到 ｜ `gallery` 拼豆展厅 ｜ `memorialCard` 完成纪念卡 ｜ `dailyChallenge` 每日挑战 ｜ `rank` 好友榜
 *
 * 对局侧 6 弹窗 + 放弃确认子框：
 * `pause` 暂停 ｜ `failTimeout` 时间到 ｜ `giveUpConfirm` 确定放弃本关？ ｜
 * `clear` 过关 ｜ `clearZen` 禅意完工 ｜ `clearDaily` 每日通关 ｜
 * `finishAll` 🎊 全部通关 ｜ `finishChapter` 🎊 本章通关 ｜ `sprintSettle` 冲刺结束 ｜ `buyConfirm` 购买确认
 */
export type DialogTitleKey =
  // 菜单侧 11 弹窗 → 12 key（装扮确认按档拆两键）
  | 'levelDetail' | 'levelSelect' | 'settings' | 'skins'
  | 'skinConfirmBuy' | 'skinConfirmEquip' | 'staminaEmpty'
  | 'signin' | 'gallery' | 'memorialCard' | 'dailyChallenge' | 'rank'
  // 对局侧 6 弹窗 + 放弃确认子框 → 10 key（过关 / 全通关按档拆键）
  | 'pause' | 'failTimeout' | 'giveUpConfirm'
  | 'clear' | 'clearZen' | 'clearDaily'
  | 'finishAll' | 'finishChapter'
  | 'sprintSettle' | 'buyConfirm';

/**
 * 弹窗标题纹理字体 id 表（宿主注册表键；⛔ 不存资产路径）。
 * 本批**零新增资产** ⇒ 全表空串 ⇒ `drawDialogTitle` 全部走缺图腿；包 D（`WXG-T-1210`）按 key 逐条填 id。
 *
 * ⚠ `buyConfirm` 的文案 `COPY_TOKENS.powerup_buy_confirm_title = '用 {n} 豆子再用一次？'` 含渲染期
 * 动态占位 `{n}`（单价）⇒ **一 key 一张静态图不成立** ⇒ 纹理腿对该 key 恒不可达（值恒空串），
 * 除非 UX 另拍板改文案为静态（属包 D 待裁定项，⛔ 本包/包 C 不得自行改文案）。
 */
export const DIALOG_TITLE_TEXTURES: Readonly<Record<DialogTitleKey, string>> = {
  levelDetail: '', levelSelect: '', settings: '', skins: '',
  skinConfirmBuy: '', skinConfirmEquip: '', staminaEmpty: '',
  signin: '', gallery: '', memorialCard: '', dailyChallenge: '', rank: '',
  pause: '', failTimeout: '', giveUpConfirm: '',
  clear: '', clearZen: '', clearDaily: '',
  finishAll: '', finishChapter: '',
  sprintSettle: '', buyConfirm: '',
};

/**
 * 标题纹理 blit 框（宽高），**per-key**：各标题字数不同（3 字「时间到」～ 6 字「确定放弃本关？」+
 * emoji），⛔ 不得共用单一框（共用会让短标题被拉伸 / 留大片透明边）。
 * `w = h = 0` ⇒ 该 key 的纹理腿不可达（缺图腿兜底）。包 D 资产定版后由该包按 key 逐条填**实测**
 * 宽高；⛔ 本包不得填非零值（否则会凭空发出 blit）。
 */
export const DIALOG_TITLE_BOX: Readonly<Record<DialogTitleKey, { readonly w: number; readonly h: number }>> = {
  levelDetail: { w: 0, h: 0 }, levelSelect: { w: 0, h: 0 }, settings: { w: 0, h: 0 }, skins: { w: 0, h: 0 },
  skinConfirmBuy: { w: 0, h: 0 }, skinConfirmEquip: { w: 0, h: 0 }, staminaEmpty: { w: 0, h: 0 },
  signin: { w: 0, h: 0 }, gallery: { w: 0, h: 0 }, memorialCard: { w: 0, h: 0 },
  dailyChallenge: { w: 0, h: 0 }, rank: { w: 0, h: 0 },
  pause: { w: 0, h: 0 }, failTimeout: { w: 0, h: 0 }, giveUpConfirm: { w: 0, h: 0 },
  clear: { w: 0, h: 0 }, clearZen: { w: 0, h: 0 }, clearDaily: { w: 0, h: 0 },
  finishAll: { w: 0, h: 0 }, finishChapter: { w: 0, h: 0 },
  sprintSettle: { w: 0, h: 0 }, buyConfirm: { w: 0, h: 0 },
};
```

- **按钮族常量 = 不新增**：`drawWoodActionButton` 的 `variant: 'confirm' | 'cancel'` 联合类型已是单源，⛔ 不为它再包一层常量表（防双源）。
- `DIALOG_CLOSE.visual` / `arm` 与 `drawCloseInset` 的 `(w, h, arm)` 一一对应；`hitMin` **仅作契约登记**，不在绘制入口使用。
- `DIALOG_TITLE_TEXTURES` 与 `DIALOG_TITLE_BOX` **必须同 key 覆盖**（`Record<DialogTitleKey, …>` 由类型系统机械保证 ⛔ 不漏键）。

### 3.2 `games/beads/src/view/dialog-shell.ts`（新增）

```ts
import type { RenderModelBuilder } from '@wxgame/framework'; // 既有导入路径，以现役同族文件为准
import type { BeadsPalette } from './palette';
import type { ModalFrameGeometry, ModalPanelBounds } from './modal-frame';
import type { DialogTitleKey } from '../config/tuning/dialog';

/**
 * ① 底板 + 阴影：位图腿保留烘焙阴影（⛔ 不叠第二层投影）；缺图腿统一纸面板。
 * 几何取**数参**（与 `drawPaperPanel` / `drawDialogActionButton` 同族）⇒ 既可直传 `Box`
 * 的 `plate.x/y/w/h`，也可直传 `PanelRect` 的 `xMin/yMin/宽/高`；⛔ 调用方不得为凑 `Box`
 * 而在热路径构造临时对象（零分配红线）。
 */
export function drawDialogPlate(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  x: number,
  y: number,
  w: number,
  h: number,
  textureId?: string,
): void;

/** ② 关闭叉：单一入口（视觉 44² / 臂 11；热区由调用方命中几何单源保证，⛔ 本入口不改热区）。 */
export function drawDialogClose(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  cx: number,
  cy: number,
  pressed: boolean,
): void;

/** ③ 确认 / 取消按钮：木面族单源转发（零行为差）。 */
export function drawDialogActionButton(
  builder: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  font: string,
  variant: 'confirm' | 'cancel',
  highlighted: boolean,
  pressed: boolean,
  reduceMotion: boolean,
): void;

/** ④ 标题：纹理字体腿（本批不可达）/ 缺图腿统一 `UI_FONT.detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW`。 */
export function drawDialogTitle(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  cx: number,
  cy: number,
  titleKey: DialogTitleKey,
  text: string,
  fill: string,
  geo?: ModalFrameGeometry,
): void;

/** ⑤ 进出场：不新增函数，仅 re-export 框架既有单源换算器（K-186：`scale === 1` 返原引用）。 */
export { modalFrameLayout, frameX, frameY, frameLen, frameFont } from './modal-frame';
export type { ModalFrameGeometry, ModalPanelBounds } from './modal-frame';
```

**实现约束（逐条机械可验）**：

1. `drawDialogPlate`（数参几何 ⇒ 零分配、免 `Box` / `PanelRect` 形态歧义）：
   - 位图腿：`textureId !== undefined && menuBitmapReady(textureId)` ⇒ `builder.blit(textureId, x, y, w, h)`；**⛔ 不得再发任何投影图元**（木牌/中板/短板位图阴影已烘在图里，叠第二层 = 双投影缺陷）。
   - 缺图腿：`drawPaperPanel(builder, x, y, w, h, palette, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel)`。
   - 传入的 `(x, y, w, h)` 必须是**最终绘制框**：已有 `geo` 的弹窗传 `geo.x / geo.y / geo.w / geo.h`（`ModalFrameGeometry` 本身满足 `Box` 形态）；`PanelRect` 传 `r.xMin / r.yMin / r.xMax - r.xMin / r.yMax - r.yMin`。入口内部**不再**做 `frame*` 换算（⛔ 不得重复换算）。
   - ⚠ 与既有 `drawModalPlate` 的**已知差异**（登记，非本包漂移）：`drawModalPlate` 缺图腿是「纯色圆角 rect、无投影无描边」，本入口缺图腿是「纸面板：柔投影 + 1px 描边」。差异**仅在位图未注册的宿主/环境**出现；harness 与真机位图已注册 ⇒ 金样本不受影响。真机位图缺失场景记 `[R]`。
2. `drawDialogClose`：转发 `drawCloseInset(builder, palette, cx, cy, DIALOG_CLOSE.visual, DIALOG_CLOSE.visual, DIALOG_CLOSE.arm, pressed)`，**零行为差**（命令流逐字节相同）。
3. `drawDialogActionButton`：转发 `drawWoodActionButton`（同参同序），**零行为差**。`drawButton`（`ui-widgets.ts` 四 tone）**保留给内容区自定义钮**，⛔ 不删不改。
4. `drawDialogTitle`：
   - 纹理腿门（包 D 资产到位后才可达，**per-key 查表**）：`const id = DIALOG_TITLE_TEXTURES[titleKey]; const box = DIALOG_TITLE_BOX[titleKey];` ⇒ `id !== undefined && id !== '' && box !== undefined && box.w > 0 && box.h > 0 && menuBitmapReady(id)` 时 `builder.blit(id, cx - w / 2, cy - h / 2, w, h)`，其中 `w/h = geo ? frameLen(geo, box.w / box.h) : box.w / box.h`；发 blit 后**立即 return**（不再发 text）。
   - ⛔ **不得**用单一框服务所有 key（`DIALOG_TITLE_BOX` 是 per-key 表）；⛔ **不得**为 `box.w/h` 在热路径构造临时对象（表本身是模块级常量，`box` 只是引用，零分配）。
   - 缺图腿：`builder.text(cx, cy, text, { fill, font: geo ? frameFont(geo, UI_FONT.detailTitle) : UI_FONT.detailTitle, align: 'center', baseline: 'middle', shadow: { color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha), offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx, offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown, blur: LEVEL_DETAIL_TITLE_SHADOW.blur } })`。
   - `offsetY` 取负 = 稿面 y 向下、视图 y 向上（与 `meta-level-detail-page.ts::TITLE_SHADOW_DY = -LEVEL_DETAIL_TITLE_SHADOW.dyDown` 同源，⛔ 不另立常量）。
   - **投影色与 α 由外壳统一**（`palette.plateTitleInk` + `LEVEL_DETAIL_TITLE_SHADOW.alpha`）；**字色 `fill` 由调用方传**（保留各弹窗既有 palette 键，⛔ 不新造键、不改色）。
   - `geo` 省略 = 静止态（`scale === 1` 恒等，`frameFont` 返原引用，零分配）。
5. **热路径零分配**：热路径（`update` / `step` / `buildRenderModel`）内 ⛔ `new` / `map` / `filter` / 数组字面量累积；`builder.text/rect/blit` 的字面量传参与既有同族写法同口径。
6. **⛔ 容器内通道序**恒为 `blit < graphics < labels`（`UI_SCOPE_CHANNEL_ORDER`）⇒ 纸面板腿盖不住下层文字；本包不新增容器、不发蒙版。

### 3.3 数值与色板真源

| 契约项 | 真源 | 值 |
|---|---|---|
| 关闭叉视觉 / 臂 | 本包 `DIALOG_CLOSE`（判例 WXG-T-1097） | `44` / `11` |
| 关闭叉热区下限 | 本包 `DIALOG_CLOSE.hitMin`（契约登记） | `56` |
| 标题 key 总数 | 本包 `DialogTitleKey` / `DIALOG_TITLE_TEXTURES` / `DIALOG_TITLE_BOX` | `22`（菜单侧 12 + 对局侧 10） |
| 标题字体 | `view/ui-theme.ts::UI_FONT.detailTitle` | `bold 64px` |
| 标题投影几何 / α | `config/tuning/level-detail.ts::LEVEL_DETAIL_TITLE_SHADOW` | `dx 9 / dyDown 7 / blur 3 / alpha 0.8` |
| 标题投影色 | `view/palette.ts::plateTitleInk` | 既有键，⛔ 不新增裸 hex |
| 纸面板圆角 / 投影 α | `config/tuning/menu.ts::UI_CONTAINER` | `radiusPanel 24` / `shadowAlphaPanel 0.1` |
| 进出场时长 / 起始缩放 | `config/tuning/menu.ts` | `PANEL_IN_MS 200` / `PANEL_OUT_MS 150` / `PANEL_SCALE_FROM 0.9` |
| 蒙版（**本包不发**） | `config/tuning/menu.ts` | `PANEL_SCRIM_RGB {42,46,67}` / `PANEL_SCRIM_ALPHA 0.5` / `SETTINGS_SCRIM_ALPHA 0.3` |

⛔ **不进 `systems-index.md §3`**：`DIALOG_CLOSE` / `DIALOG_TITLE_BOX` / `DialogTitleKey` 属表现层几何（K-052）；⛔ 本包不修改任何 `§3` 冻结常量。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界，须立即停下回报。

### 允许新增

- `games/beads/src/config/tuning/dialog.ts`
- `games/beads/src/view/dialog-shell.ts`
- `games/beads/tests/dialog-shell.test.ts`

### 允许修改

- `games/beads/src/view/modal-frame.ts`（**仅**补 `export`，⛔ 不改函数体）
- `games/beads/src/view/ui-theme.ts`（同上）
- `games/beads/src/view/ui-widgets.ts`（同上）
- `games/beads/src/view/meta-widgets.ts`（同上）
- `games/beads/src/view/wood-controls.ts`（同上）
- `games/beads/tests/modal-frame.test.ts`（仅当需扩展导出面断言；⛔ 不削弱既有断言）
- `games/beads/tests/ui-theme.test.ts`（同上）
- `games/beads/tests/ui-widgets.test.ts`（同上）
- `games/beads/tests/dialog-center.test.ts`（同上；`§8⑦` 机械门）
- `games/beads/tests/modal-scrim-layer.test.ts`（同上；T-1029 / T-1097 判例门）
- `games/beads/tests/ui-warm-paper-tokens.test.ts`（同上；色板 token 门）
- `games/beads/cocos/assets/scripts/**`（**仅限** `pnpm run framework:sync` 自动镜像产物，⛔ 手改）
- `production/specs/beads-dialog-shell-kit/tasks.md`
- `production/specs/beads-dialog-shell-kit/checklist.md`

### 明确禁止触碰

- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/package.json`（**工作树存量 dirty 改动只报不碰**，K-243）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 与 `tests/ui-golden*.ts`（本包**零视觉漂移** ⇒ ⛔ 不得重抓、不得手改、不得改场景定义）
- ⛔ `docs/architecture/ui-architecture-beads.md §12`（本包无视觉变更 ⇒ 无登记义务；⛔ 不得预登记）
- ⛔ `games/beads/src/view/palette.ts`（零新增裸 hex，复用既有 token）
- ⛔ 17 个弹窗的绘制调用点（`meta-level-detail-page.ts` / `meta-settings-page.ts` / `level-select-view.ts` / `skins-content.ts` / `signin-content.ts` / `gallery-view.ts` / `daily-challenge-view.ts` / `rank-view.ts` / `timeout-view.ts` / `view-model.ts`）—— **调用点切换归包 B / 包 C**
- ⛔ `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`
- ⛔ `games/beads/src/game/save-schema.ts`、`packages/framework/**`、`games/breakout/**`

## 5. Out of Scope（明确不做）

- ❌ **切换任何弹窗的绘制调用点**（含 `drawCloseInset` 的 9 个调用点、标题 21 处调用点、按钮族 4 处）—— 归包 B / 包 C；本包只提供入口
- ❌ 新增或修改任何图片 / 音频资产（标题纹理字体归包 D `WXG-T-1210`）
- ❌ 统一底板材质（纸面板 vs 木牌）—— 需新尺寸木牌资产，归包 D
- ❌ 统一标题**填充色**（现状 5 族）—— 属美术裁定，归包 D；本包只统一字体档 + 投影几何/α/色
- ❌ 给无叉弹窗加叉、给无双钮弹窗加双钮（用户口径「只统一已有的、不强加」）
- ❌ 给静态卡（过关 / 购买确认）加进出场动效 —— 保留并在包 C spec 显式登记
- ❌ 修改 `control-manifest §20` 条文或 `ui-architecture-beads.md` 目标目录（本包不改架构文档）
- ❌ 修改任何 `§3` 冻结常量

## 6. 验收场景（WHEN / THEN）

> 必须同时覆盖正常路径、边界/空状态与异常场景；⛔ 不得削弱既有断言。

### Scenario 1: 底板两腿（位图就绪 / 位图缺失 / 未传 textureId）
- **WHEN** 分别以 ① `textureId = LEVEL_DETAIL_TEXTURES.plaque` 且 resolver 报就绪；② 同一 id 但 resolver 报未就绪；③ `textureId` 省略 调用 `drawDialogPlate`（几何传数参）
- **THEN** ① 只产出 1 条 `blit`、**零**投影图元；② 产出 `drawPaperPanel` 等价命令流（含柔投影 + 1px 描边，圆角 = `UI_CONTAINER.radiusPanel`）；③ 同 ②；三种情形均无抛错、无越界写入。

### Scenario 2: 关闭叉零行为差
- **WHEN** 对同一 `(cx, cy, pressed)` 分别调用 `drawDialogClose` 与 `drawCloseInset(builder, palette, cx, cy, 44, 44, 11, pressed)`
- **THEN** 两条命令流**逐字节相同**；`pressed = true` 与 `false` 各一条对照；`DIALOG_CLOSE.hitMin` 不产出任何图元。

### Scenario 3: 确认 / 取消按钮零行为差 + 四 tone 保留
- **WHEN** 对同一参数分别调用 `drawDialogActionButton` 与 `drawWoodActionButton`（`confirm` / `cancel` × `highlighted` × `pressed` × `reduceMotion`）
- **THEN** 命令流逐字节相同；且 `ui-widgets.ts::drawButton` 四 tone 导出与行为不变（既有 `ui-widgets.test.ts` 全绿）。

### Scenario 4: 标题两腿 + `scale === 1` 恒等
- **WHEN** ① `DIALOG_TITLE_TEXTURES[key] = ''`（本批全表）；② 测试桩注入 resolver 报就绪且**保持** `DIALOG_TITLE_BOX[key] = {w:0,h:0}`；③ 测试桩临时把 `DIALOG_TITLE_BOX[key]` 视作非零（仅测试内构造，不改 tuning 文件）并注入就绪 resolver；④ 传 `geo`（`scale === 1`）与不传 `geo`；⑤ 传 `geo`（`scale = 0.9`）
- **THEN** ①② 走缺图腿：`font === UI_FONT.detailTitle`（引用相同，非新串）、`shadow` 几何 ≡ `LEVEL_DETAIL_TITLE_SHADOW`（`offsetX 9 / offsetY -7 / blur 3`）、`shadow.color` ≡ `withAlpha(palette.plateTitleInk, 0.8)`、`fill` 原样透传；③ 走纹理腿：只产出 1 条 `blit` 且**零** `text`；④ 两者命令流逐字节相同；⑤ `font` 像素值按 `frameFont` 换算（64 → 57.6）且 `blit` 框按 `frameLen` 换算。
- **WHEN** ⑥ 对**两个不同 key**（`failTimeout` 3 字 / `giveUpConfirm` 6 字）分别走纹理腿
- **THEN** ⑥ 两者 `blit` 框宽高**各自**取自 `DIALOG_TITLE_BOX[key]`（不共用同一框）；且 `DIALOG_TITLE_BOX` 覆盖全部 22 个 key（`Object.keys(...).length === 22`，与 `DIALOG_TITLE_TEXTURES` 同键集）。

### Scenario 5: 金样本 11 态零漂移（本包核心验收）
- **WHEN** 不改任何弹窗绘制调用，执行 `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts`
- **THEN** 11 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` / `play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）`sha` / `total` / `kinds` / `background` / `transform` / `proof` 全部与夹具一致；夹具文件 `git diff` 为空（**未重抓**）。

### Scenario 6: 边界 / 空状态 / 异常
- **WHEN** ① `titleKey` 传入联合类型外的值（`as any` 绕过）；② `text = ''`；③ `drawDialogPlate` 传 `w = 0` 或 `h = 0`；④ `DIALOG_TITLE_BOX[key]` 为 `{0,0}` 且 resolver 抛错
- **THEN** ① `DIALOG_TITLE_TEXTURES[key]` / `DIALOG_TITLE_BOX[key]` 查表得 `undefined` ⇒ 落缺图腿（不抛错、不发 blit）；② 缺图腿照发空文本命令（与既有 `builder.text` 口径一致，无越界）；③ 产出零尺寸图元且不抛错；④ 捕获后落缺图腿（⛔ 不得让宿主异常冒泡进 `buildRenderModel`）。

### Scenario 7: 变异自证（防假绿，K-144）
- **WHEN** 依次施加 4 条变异：M1 删 `drawDialogPlate` 的位图腿早退（位图腿后继续发纸面板）；M2 把 `drawDialogClose` 的 `arm` 改成 `DIALOG_CLOSE.arm + 1`；M3 把 `drawDialogTitle` 缺图腿 `shadow` 删掉；M4 把 `drawDialogTitle` 的纹理腿 `return` 删掉
- **THEN** M1/M2/M3/M4 **各自**至少让 `dialog-shell.test.ts` 中 1 条定向用例转红；还原后全绿。（⛔ 若某变异只拆掉一条腿而用例仍绿 ⇒ 说明该结论由两条机制达成却只写一例，须补例。）
