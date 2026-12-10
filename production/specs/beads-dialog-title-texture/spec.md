# 对话框外壳统一 · 包 D：标题纹理字体资产与接线 Spec

> **⛔ 状态（2026-12-10）：路线退役。** 用户实测投放件 201.6 KB ⇒「代价太大，用系统字体」；留档 48 件已出库，代码恒空表与位图分支保留（详见 `production/TASKS.md` WXG-T-1210）。

- **Feature**: `beads-dialog-title-texture`
- **Task ID**: `WXG-T-1210`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（包 4/4：标题纹理字体；**强前置依赖包 1 `WXG-T-1207` + 包 2 `WXG-T-1208` + 包 3 `WXG-T-1209` 全部合入**；资产本身依赖美术轨）`
- **Base Commit**: `2aa1adcf`（包 C `WXG-T-1209` 收尾提交；包 A `WXG-T-1207` / 包 B `WXG-T-1208` / 包 C `WXG-T-1209` 均已一轮盲审 PASS 合入 `develop`，执行端拉取本收口提交后的最新 `develop` 即可开启阶段 1）
- **Authoritative Sources**:
  - 用户 2026-12-08 拍板（Q1–Q4 全选推荐项）：① 尺寸保留长/中/短三档；② **标题纹理字体先出资产、代码接入另批**；③ 统一范围 = 全部 17 弹窗；④ 叉与双钮「只统一已有的、不强加」
  - 前置依赖包：`production/specs/beads-dialog-shell-kit/spec.md`（`WXG-T-1207`：`DialogTitleKey` **22 键** / `DIALOG_TITLE_TEXTURES` / `DIALOG_TITLE_BOX` per-key / `drawDialogTitle` 纹理腿门）
  - `games/beads/src/config/tuning/dialog.ts`（包 A 产物，本包**填值**，⛔ 不改结构 / 不扩键）
  - `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（**宿主手写件，不受 `framework:sync` 镜像约束** ⇒ 本包须手改；`BITMAP_ASSETS` :165 / `NO_TRIM_TEXTURE_IDS` :160 / warmup :484 / resolver :504）
  - `dev/harness/main.ts::MENU_FILE`（:218，textureId → 相对路径；**格式一律 PNG**，K-139）+ `setMenuBitmapResolver`（:418，全部 settle 后注入）
  - `tools/scripts/serve-harness.mjs::ASSET_MAPS`（:75，**白名单**；`/detail-assets/` ⇒ `design/art/final/assets/detail/`，`rel` 可带子目录）
  - `tools/scripts/{check-assets,import-cocos-metas,check-bundle-size}.mjs`（三硬判据：孤儿 / 断链 / 死登记；`.meta` 由**编辑器签发** ⛔ L1 不手写，默认目录**非递归**；beads 主包 ≤ 4096 KB 红线，**无 WARN 缓冲**）
  - 命中教训：`K-046`、`K-051`（包体增量须**差分复算**）、`K-108`、`K-118`（透明边不判 FAIL）、`K-139`（小程序不支持 WebP）、`K-156`、`K-243`（存量/环境红只报不修）

## 1. Why

包 A/B/C 已把 17 个弹窗的标题统一到 `drawDialogTitle` 单一入口，但**全部走缺图腿**（`UI_FONT.detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW` 文字投影）。用户拍板「先出资产、代码接入另批」——本包即该「另批」：出资产 + 接进已就绪的纹理腿。

现状（包 A/B/C 合入后）：

- `DIALOG_TITLE_TEXTURES` **22 键全为空串**、`DIALOG_TITLE_BOX` **22 键全为 `{w:0,h:0}`** ⇒ 纹理腿恒不可达。
- 标题走系统字 `bold 64px` ⇒ 真机字族不可控（`meta-level-detail-page.ts:85` 注「canvas 无 Chiron 字族」），与设计稿 Chiron ExtraBold 存在字形差。

## 2. What Changes（**两阶段，阶段 2 依赖美术轨**）

> ⚠ **本包不得自造资产**（详见 §5）：无美术产能时完成**阶段 1** 即停下回报。

### 阶段 1 · 规格锁定与接线骨架（本包可独立完成）

- 本 `spec.md` 的 §3 资产规格（画布 / 对齐 / 投影 / 尺寸 / 格式）定版，§7 待拍板项**逐条回报用户**。
- 复核包 A 的 `DIALOG_TITLE_TEXTURES` / `DIALOG_TITLE_BOX` 键集与 §3.1 的 22 键表**逐条一致**（`grep` 可证）；⛔ 不改结构、不扩键。

### 阶段 2 · 资产投放与接线（**入口条件：美术轨交付 21 张 PNG 正本**）

- 正本入 `games/beads/design/art/final/assets/detail/dialog-title/`（**复用既有 `/detail-assets/` 前缀与 `textures/detail/` 投放目录** ⇒ ⛔ 不新增 `ASSET_MAPS` 条目 / 新目录；已核 `serve-harness.mjs:166-182::resolveTarget` 目录守卫**允许子目录**，`final/assets/{menu,powerup,beads}` 有先例）。
- 投放 `games/beads/cocos/assets/textures/detail/`（**扁平一层**：`import-cocos-metas.mjs` 默认目录**非递归** `readdirSync`）；投放件由美术轨与正本一并交付（口径见 §3.2 量化行）。
- `.meta` 由 `pnpm run cocos:import-metas`（编辑器签发）产出，⛔ L1 不手写；CI 跑 `pnpm run cocos:import-metas:check`。
- **五处接线**（详见 §3.3）：`config/tuning/dialog.ts` / 视图（包 A 已就绪，**只确认不改**）/ `dev/harness/main.ts::MENU_FILE` / `beads-blit-carrier.ts::BITMAP_ASSETS` / **`beads-blit-carrier.ts::NO_TRIM_TEXTURE_IDS`**（本包新增）。
- `docs/architecture/ui-architecture-beads.md §12`：追加 **21 条**视觉变更登记（标题由文字变位图 = 全量漂移）。
- 金样本：11 态**全部**由官方 `tests/ui-golden-capture.ts` 在干净锚重抓（与包 B/C 的「部分态重抓」不同）。

## 3. 接口、数据与数值契约

### 3.1 22 个 `titleKey` 逐条文案表（**已核代码；⛔ 不得凭记忆改文案**）

| # | `titleKey` | 文案（渲染期真值） | 文案真源 | 底板材质 | 现状 `fill` | 出图 |
|---|---|---|---|---|---|---|
| 1 | `levelDetail` | 关卡详情 | `meta-level-detail-page.ts:91` 字面量 | 长板木牌 | `plateSubInk` | ✅ |
| 2 | `levelSelect` | 选关 | `COPY_TOKENS.btn_levels_label`（经 `vm.title`） | 长板木牌（`dialogBg`） | `plateSubInk` | ✅ |
| 3 | `settings` | 设置 | `COPY_TOKENS.btn_settings_label` | 长板木牌 | `plateSubInk` | ✅ |
| 4 | `skins` | 装扮馆 | `skins-content.ts::SKINS_TITLE` | 长板木牌 | `plateSubInk` | ✅ |
| 5 | `skinConfirmBuy` | 确认解锁 | `skins-content.ts:284`（`isBuy`） | 短板木牌（九宫格） | `plateSubInk` | ✅ |
| 6 | `skinConfirmEquip` | 确认穿戴 | `skins-content.ts:284`（`!isBuy`） | 短板木牌（九宫格） | `plateSubInk` | ✅ |
| 7 | `staminaEmpty` | 体力不足 | `skins-content.ts:377` 字面量 | 短板木牌（九宫格） | `plateSubInk` | ✅ |
| 8 | `signin` | 七日签到 | `signin-content.ts::SIGNIN_TITLE` | 短板木牌（九宫格） | `woodText` | ✅ |
| 9 | `gallery` | 拼豆展厅 | `gallery-view.ts::GALLERY_TITLE` | 长板木牌 | `plateSubInk` | ✅ |
| 10 | `memorialCard` | 完成纪念卡 | `gallery-view.ts::GALLERY_CARD_TITLE` | 长板木牌 | `plateSubInk` | ✅ |
| 11 | `dailyChallenge` | 每日挑战 | `daily-challenge-view.ts::DAILY_PAGE_TITLE` | 长板木牌 | `plateSubInk` | ✅ |
| 12 | `rank` | 好友榜 | `systems/rank-panel.ts::RANK_PANEL_TITLE` | 长板木牌 | `woodText` | ✅ |
| 13 | `pause` | 暂停 | `view-model.ts:265` 字面量 | 长板木牌（`pauseBoard`） | `clearTitleInk`（位图就绪）/ `text`（缺图） | ✅ |
| 14 | `failTimeout` | 时间到 | `systems/fail-panel.ts::FAIL_PANEL_TITLE`（经 `vm.title`） | 短板木牌（九宫格） | `woodText` | ✅ |
| 15 | `giveUpConfirm` | 确定放弃本关？ | `systems/fail-panel.ts::FAIL_CONFIRM_TITLE`（经 `vm.confirmTitle`） | 纸面板 | `plateTitleInk` | ✅ |
| 16 | `clear` | 过关 | `systems/clear-panel.ts::CLEAR_PANEL_TITLE` | 中板木牌（`clearPanelBoard`） | `clearTitleInk` | ✅ |
| 17 | `clearZen` | 禅意完工 | `ZEN_CLEAR_PANEL_TITLE` | 中板木牌 | `clearTitleInk` | ✅ |
| 18 | `clearDaily` | 每日通关 | `DAILY_CLEAR_PANEL_TITLE` | 中板木牌 | `clearTitleInk` | ✅ |
| 19 | `finishAll` | 🎊 全部通关 | `systems/finish-panel.ts::FINISH_PANEL_TITLE` | **无面板底板**（遮罩 + 色带） | `text` | ⚠ 见 §7-② |
| 20 | `finishChapter` | 🎊 本章通关 | `FINISH_PANEL_TITLE_CHAPTER` | **无面板底板** | `text` | ⚠ 见 §7-② |
| 21 | `sprintSettle` | 冲刺结束 | `systems/sprint-settle.ts::SPRINT_SETTLE_TITLE` | 纸面板（包 C 迁移后） | `text` | ✅ |
| 22 | `buyConfirm` | 花 {n} 豆再用？ | `COPY_TOKENS.powerup_buy_confirm_title`（**渲染期动态 `{n}`**；包 C `WXG-T-1209` E4 闸用户 2026-12-08 拍板自原「用 {n} 豆子再用一次？」改短） | 纸面板 | `text` | ⛔ **不出图** |

- **出图 21 张**（22 键 − `buyConfirm`）。`buyConfirm` 的 textureId **恒空串**、box **恒 `{w:0,h:0}`** ⇒ 恒走缺图腿（静态图无法表达动态单价；改文案属 §7-③ UX 裁定）。
- **底板材质三分**（供 §7-① 填充色裁定）：木牌族 16（#1–#14、#16–#18）／纸面板族 3（#15、#21、#22）／无底板 2（#19、#20）。

### 3.2 资产规格（**出图前必须定版；⛔ 不得先出图后补规格**）

| 项 | 口径 | 依据 |
|---|---|---|
| 设计字号 | **64px**（= `UI_FONT.detailTitle` `bold 64px`） | 与包 A 缺图腿逐字一致 ⇒ 换图后版式零变化 |
| 像素倍率 | **@2x**（PNG 像素 = 设计尺度 × 2） | 与 `detail/ui_dialog_bg_tall@2x.png`（581×1044 ⇒ 1162×2088）同口径 |
| 格式 | **一律 PNG**（⛔ 不出 WebP） | K-139：小程序包内白名单不含 WebP |
| 量化 | 投放件须为 **pal-256 调色板量化 PNG**（与现役投放件同族；实测比值见 §3.4） | `beads-blit-carrier.ts:173/:244`「全部入库为调色板量化 PNG / sharp 量化」。⚠ 仓内 `tools/scripts/palette-quantize.mjs` 是**拼豆选色**管线，**不产出量化 PNG**（2026-12-08 核实）⇒ **仓内无现成位图量化脚本**，投放件**由美术轨与正本一并交付**；⛔ 执行端不得自行量化；美术轨只交正本 ⇒ **停下回报** |
| **投影** | **必须烘进 PNG**：`dx 9 / dyDown 7 / blur 3 / alpha 0.8`，色 = 定版后的投影色（当前 `palette.plateTitleInk`） | 纹理腿发 `blit` 后**立即 return**（包 A 契约）⇒ 运行时不再发 text，投影无处可加 |
| **对齐（硬契约）** | **画布中心 = 文字 advance-width 中点 + em-box 中线**（= `align:'center'` + `baseline:'middle'` 的锚点语义，⛔ **不是**墨迹包围盒中心）；画布 = 文字行框（em-box，含 advance 宽）+ **四周对称留白**（每边 ≥ `dx + 2×blur = 15` 设计 px，保证投影不出画布） | `drawDialogTitle` 发 `builder.blit(id, cx - w/2, cy - h/2, w, h)` ⇒ 画布中心对齐 `(cx, cy)`，须与缺图腿 `builder.text(…, { align:'center', baseline:'middle' })` 锚点等价 |
| `DIALOG_TITLE_BOX[key]` | `{ w, h }` = **画布宽高（1x 设计尺度，非像素）** | `builder.blit` 的 w/h 是设计坐标；`frameLen(geo, box.w)` 随面板伸缩 |
| 透明边 | **必然存在**（四周留白）⇒ 见 §3.3⑤ `NO_TRIM_TEXTURE_IDS` | Cocos `Sprite.trim = true` 会用 trimmed rect 铺满 contentSize ⇒ 拉伸变形 |
| 命名 | 正本 `ui_title_<key_snake>@2x.png`（如 `ui_title_skin_confirm_buy@2x.png`）；投放**去 `@2x` 后缀** `detail/ui_title_<key_snake>` | 投放件去倍率后缀是现役惯例（`ui_dialog_bg_tall`） |

⚠ **锚点语义已核（2026-12-08 读码，两 renderer 一致）**：`canvas2d-renderer.ts:256-285`（`textAlign:'center'` ⇒ **advance-width 中点**、`textBaseline:'middle'` ⇒ **em-box 中线**）、`cocos-renderer.ts:799-817::_anchorForText`（`center` ⇒ `x += 0`、`middle` ⇒ `y` 不偏移，同为行框中线）。⇒ 缺图腿锚点 = **advance 中点 + em-box 中线**，⛔ **不是**墨迹包围盒中心（CJK 字形二者常差 2–6 设计 px）⇒ 美术出图须按**设计字体行框（em-box）**定位，⛔ 不得「墨迹 bbox 居中」。

⚠ **残余风险（跨字体族）**：缺图腿 = 运行时系统字（harness `bold 64px sans-serif` / 真机微信系统字），纹理图 = 设计稿字体（Chiron ExtraBold），两族 em-box 比例不同 ⇒ **跨字体族不可能逐像素等价**。实测偏移量须登记并报 **§7-⑧** 裁定阈值（见 §6 Scenario 2）。

### 3.3 五处接线（**逐条机械可验；⛔ 不得漏接**）

① **`games/beads/src/config/tuning/dialog.ts`**（包 A 产物，本包**只填值、⛔ 不改结构 / 不扩键 / 不改 `DialogTitleKey`**）

```ts
// 21 条填 textureId（⛔ 不存资产路径）；buyConfirm 恒 ''
export const DIALOG_TITLE_TEXTURES: Readonly<Record<DialogTitleKey, string>> = {
  levelDetail: 'bitmap__dialog_title_level_detail',
  skinConfirmBuy: 'bitmap__dialog_title_skin_confirm_buy',
  clear: 'bitmap__dialog_title_clear',
  // … 其余 18 条同构：bitmap__dialog_title_<key_snake>，与 §3.1 的 22 键一一对应
  buyConfirm: '',   // ⛔ 动态 {n} ⇒ 纹理腿恒不可达（§7-③）
};

// 21 条填实测画布宽高（1x 设计尺度）；buyConfirm 恒 {0,0}
export const DIALOG_TITLE_BOX: Readonly<Record<DialogTitleKey, { readonly w: number; readonly h: number }>> = { /* 逐 key 实测值 */ };
```

② **视图**：`drawDialogTitle` 的纹理腿已由包 A 就绪 ⇒ 本包**零改动**（仅确认 `menuBitmapReady` 注入链可达）。

③ **`dev/harness/main.ts::MENU_FILE`**（:218，**格式一律 PNG**）—— 追加 21 条，路径带 `/` 前缀走绝对前缀：

```ts
[DIALOG_TITLE_TEXTURES.levelDetail]: '/detail-assets/dialog-title/ui_title_level_detail@2x.png',
// … 其余 20 条同构；⛔ buyConfirm 不登记
```

④ **`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts::BITMAP_ASSETS`**（:165，**宿主手写件，不受 `framework:sync` 约束，须手改**）—— 追加 21 条**字面条**：

```ts
[DIALOG_TITLE_TEXTURES.levelDetail]: { path: 'detail/ui_title_level_detail' },
// … 其余 20 条同构
```

⚠ **必须逐 key 字面登记**：`check-assets.mjs` 的 `refs` 取自 `path: '...'` 字面（剥注释），死登记正则只认 `[XXX.key]: { path: '...' }` 形态 ⇒ 用 `Object.fromEntries` 计算展开会**不产生 refs ⇒ 判孤儿**；孤儿判据的 `have` = `textures/` 下相对路径去扩展名。

⑤ **`beads-blit-carrier.ts::NO_TRIM_TEXTURE_IDS`**（:160，**本包新增的第 5 处接线**）—— 21 条全部登记：

```ts
const NO_TRIM_TEXTURE_IDS: ReadonlySet<string> = new Set<string>([
    // … 现役条目
    // `[WXG-T-1210]` 标题纹理 21 件：四周对称留白（§3.2）⇒ trim 会丢留白并拉伸；判据 = `width ≠ rawWidth`。
    DIALOG_TITLE_TEXTURES.levelDetail,
    // … 其余 20 条同构
]);
```

### 3.4 数值真源与门禁阈值

| 项 | 真源 | 值 |
|---|---|---|
| 设计字号 | `view/ui-theme.ts::UI_FONT.detailTitle` | `bold 64px` |
| 投影几何 / α | `config/tuning/level-detail.ts::LEVEL_DETAIL_TITLE_SHADOW` | `dx 9 / dyDown 7 / blur 3 / alpha 0.8` |
| 投影色 | `view/palette.ts::plateTitleInk`（**待 §7-① 裁定后可能变**） | 既有键，⛔ 不新增裸 hex |
| 主包红线（beads） | `games/beads/design/gdd/systems-index.md §3.9` + `check-bundle-size.mjs` | **4096 KB（= 红线，无 WARN 缓冲）** |

**包体增量 `[估算·须实测]`**（K-051 要求**差分复算**，⛔ 不得先投放再算）：

- **口径**：入包体积**只算投放件**（`cocos/assets/{textures,themes}/**` 是整目录 Bundle，`check-assets.mjs` 亦只扫这两个根）；**正本**（`design/art/final/assets/**`）不进微信包，**不计入**增量。
- **实测锚点**（现役 detail 投放件，2026-12-08 测）：`ui_dialog_bg_tall` 正本 1162×2088 / 825.0 KB ⇒ 投放件 **122.6 KB**（**0.050 B/px**）；`ui_dialog_bg_short` 正本 1098×1172 / 883.3 KB ⇒ 投放件 **74.7 KB**（**0.058 B/px**）。
- **标题件估算**：@2x 画布 ≈ `(字数×64 + 30)×2 × 188` ⇒ 3 字 ≈ 83k px ≈ 4 KB、6 字 ≈ 156k px ≈ 8 KB（按实测 0.05 B/px；标题为纯色 + 投影渐变，透明占比高 ⇒ 实际应更低）；**21 张合计 ≈ 90–160 KB**（量化降档 / 字数偏多时上探 200 KB）。
- ⇒ 投放前**必须**先跑 `pnpm run check:size` 取基线、投放后复算差分；beads 主包 **4096 KB 无 WARN 缓冲**，逼近或超限 ⇒ 停下回报（降级选项见 §7-④），⛔ 不得先合入再算。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- `games/beads/design/art/final/assets/detail/dialog-title/*.png`（**正本**，21 张；阶段 2）
- `games/beads/design/art/final/assets/detail/dialog-title/asset-map.json`（可选；原名 → 现路径映射，与 `final/assets/menu/asset-map.json` 同族）
- `games/beads/cocos/assets/textures/detail/ui_title_*.png`（**投放件**，21 张，扁平一层）
- `games/beads/cocos/assets/textures/detail/ui_title_*.png.meta`（**仅限** `pnpm run cocos:import-metas` 编辑器签发产物，⛔ 手写）
- `games/beads/tests/dialog-title-texture.test.ts`（**本包新增守卫用例**：断言项见 §6 Scenario 1 与 Scenario 7-M2；⛔ 只读静态断言，不 mock 渲染，不改既有测试文件）

### 允许修改

- `games/beads/src/config/tuning/dialog.ts`（**仅**填 `DIALOG_TITLE_TEXTURES` 21 条 id 与 `DIALOG_TITLE_BOX` 21 条实测宽高；⛔ 不改结构 / 不扩 `DialogTitleKey` / 不改 `DIALOG_CLOSE`）
- `dev/harness/main.ts`（**仅** `MENU_FILE` 追加 21 条）
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（**仅** `BITMAP_ASSETS` 追加 21 条 + `NO_TRIM_TEXTURE_IDS` 追加 21 条；⛔ 不改 warmup / resolver / 其它逻辑）
- `docs/architecture/ui-architecture-beads.md`（**仅** `§12` 追加 21 条视觉变更登记；⛔ 不得改任何 `##` / `###` 标题行）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（**仅限**官方 `tests/ui-golden-capture.ts` 在干净锚重抓的产物，⛔ 禁手改）
- `production/specs/beads-dialog-title-texture/tasks.md`
- `production/specs/beads-dialog-title-texture/checklist.md`

### 明确禁止触碰

- ⛔ 任何 `.scene` / `.prefab` 文件（L1）；`.meta` **只允许**编辑器签发（`cocos:import-metas`）
- ⛔ `games/beads/package.json`（**工作树存量 dirty 改动只报不碰**，K-243）
- ⛔ `games/beads/src/view/dialog-shell.ts` 与 `view/**` 全部绘制代码（包 A/B/C 产物；本包**只消费**，发现契约缺口 ⇒ 停下回报）
- ⛔ `games/beads/src/view/palette.ts`（⛔ 零新增裸 hex；填充色裁定属 §7-①，未拍板不得改）
- ⛔ `games/beads/src/config/copy-tokens.ts` 与任何文案真源（`buyConfirm` 动态文案改动属 §7-③，需 UX 拍板）
- ⛔ `tools/scripts/serve-harness.mjs::ASSET_MAPS`（**复用既有 `/detail-assets/` 前缀** ⇒ 本包无需新增条目；认为必须新增 ⇒ 停下回报）
- ⛔ `tools/scripts/{check-assets,check-bundle-size,import-cocos-metas,sync-framework-to-cocos}.mjs`（门禁脚本零改动）
- ⛔ `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`
- ⛔ `packages/framework/**`、`games/breakout/**`
- ⛔ 任何弹窗的底板 / 关闭叉 / 按钮 / 进出场（本包**只管标题**）

## 5. Out of Scope（明确不做）

- ❌ **改任何弹窗的绘制调用点**（底板 / 叉 / 按钮 / 进出场）—— 包 B/C 已收口
- ❌ **自造纹理字体资产**（无美术产能时停在阶段 1 回报，⛔ 不得用系统字截图 / 程序化出图冒充）
- ❌ **统一底板材质**（纸面板 vs 木牌；倒计时 / 签到九宫格短板、过关恒 blit 中板）—— 需新尺寸木牌资产，**另开单**
- ❌ **统一标题填充色**（现状 6 族）—— 属 §7-①；⛔ 未拍板不得出图（色烘进 PNG，改色 = 21 张全部重出）
- ❌ **`buyConfirm` 出图** —— 文案含渲染期动态 `{n}`，静态图无法表达（§7-③）
- ❌ **给 `finishAll` / `finishChapter` 的 emoji 🎊 单独做彩色 emoji 资产** —— 属 §7-② 裁定
- ❌ 修改 `control-manifest §20` 条文、`ui-architecture-beads.md` 目标目录、任何 `§3` 冻结常量
- ❌ 新增金样本态（11 态与 `TEN_UNITS` 保持不变）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 22 键 ↔ 21 图 ↔ 21 登记 三方一致
- **WHEN** 逐一核对 `DIALOG_TITLE_TEXTURES`（22 键）/ `DIALOG_TITLE_BOX`（22 键）/ `MENU_FILE`（21 条）/ `BITMAP_ASSETS`（21 条）/ `NO_TRIM_TEXTURE_IDS`（21 条）/ 正本 PNG（21 张）/ 投放 PNG（21 张）
- **THEN** 除 `buyConfirm`（恒空串 / `{0,0}` / 五处零登记 / 零图）外，**21 个 key 的 textureId 命名、投放路径、正本文件名两两对应**；`DIALOG_TITLE_BOX` 21 条全部 `w > 0 && h > 0`；⛔ 无漏接、无多余登记。

### Scenario 2: 锚点等价性（**硬验收**）
- **WHEN** 同一 `(cx, cy, titleKey, text, fill)` 分别走纹理腿（id 非空 + resolver 就绪）与缺图腿（resolver 报未就绪），harness 截图（`?hud=off`）逐弹窗对拍，**逐 key 测**两条腿标题墨迹中心相对 `(cx, cy)` 的偏移 `(Δx, Δy)`
- **THEN** ① 21 个 key 的 `(Δx, Δy)` **全部实测并登记**（跨字体族固有差，⛔ 不得假定为 0 或 ≤ 1px）；② 差值报 **§7-⑧** 由用户裁定可接受阈值（⛔ 执行端不得自行放宽或收紧）；③ **标题未压住正文 / 按钮、未溢出面板**（与包 C 的 E2 / E3 / E4 版式风险闸同口径）—— 此条**无阈值豁免**，压住即停下回报；④ 投影方向 / 模糊度 / α 视觉等价。⛔ 不得静默调整画布偏心蒙混、不得改 `drawDialogTitle`、不得为凑对齐改设计字体行框。

### Scenario 3: `NO_TRIM_TEXTURE_IDS` 生效（真机项 `[R]`）
- **WHEN** 逐张读 21 件投放件的 `.meta`，遍历 `subMetas` 取**含 `rawWidth` 的那一枚**（sprite-frame 子资源；texture 子资源 `6c48a` **无尺寸字段**，⛔ 取错即假绿），比对 `width/height` 与 `rawWidth/rawHeight`
- **THEN** ① `width ≠ rawWidth || height ≠ rawHeight`（确有透明边被 trim）⇒ 该 key **必须**已在 `NO_TRIM_TEXTURE_IDS`；② 若 `width === rawWidth && height === rawHeight`（无透明边）⇒ **停下回报**（与 §3.2 留白契约矛盾 = 资产不合规，⛔ 不得改 spec 迁就资产）；③ 21 件**无一件漏登记**（漏登记 ⇒ `Sprite.trim = true` 用 trimmed rect 铺满 contentSize ⇒ 真机标题拉伸）。真机项记 `[R]`（本机无真机）。

### Scenario 4: 资产门禁三判据
- **WHEN** 执行 `pnpm run check:assets`
- **THEN** ① **零孤儿**（21 张投放件均有 carrier `path:` 字面登记）；② **零断链**（登记路径在 `textures/detail/` 均有源件）；③ **零死登记**（`<key>` 在语料 `src` / `tests` / `cocos/assets/scripts/{game,host}` 均有消费）；报告项（trim / 透明边 / 超大图 / 总体积）逐条看过并记录（透明边**不判 FAIL**，K-118）。

### Scenario 5: 包体差分复算（K-051）
- **WHEN** 记录投放前 `pnpm run check:size` 基线 → 投放 21 张 → 复跑
- **THEN** 差分增量已登记并与 §3.4 估算对齐（`[估算 90–160 KB @2x，量化降档 / 字数偏多时上探 200 KB]`）；主包仍 ≤ **4096 KB**（beads 无 WARN 缓冲）；逼近或超限 ⇒ 停下回报（降级选项见 §7-④），⛔ 不得先合入再算。

### Scenario 6: 金样本 11 态全量官采重抓 + 逐条登记
- **WHEN** 在**干净锚**执行官方 `tests/ui-golden-capture.ts` 重抓（比较基线 = 包 C 合入后的夹具态），再跑 `ui-golden.test.ts`
- **THEN** 11 态（`main-menu` / `level-select` / `level-select-mid` / `settings` / `signin` / `play` / `pause` / `clear` / `fail` / `sprint-settle` / `finish`）**全部**允许变更且每态差异已登记 `ui-architecture-beads.md §12`（标题文字变位图 = 全量漂移）；态数与 `TEN_UNITS`（10 单元）清单**未变**；⛔ 夹具非手改（`_readme` / `capturedFrom` 由脚本写）。

### Scenario 7: 边界 / 空状态 / 异常 + 变异自证（K-144）
- **WHEN** ① 位图 resolver 全部报未就绪；② 单张图 404（`MENU_FILE` 漏登记 / 投放件缺失）；③ `DIALOG_TITLE_BOX[key]` 为 `{0,0}` 但 `DIALOG_TITLE_TEXTURES[key]` 非空；④ 依次施加变异 M1（删某 key 的 `BITMAP_ASSETS` 登记）、M2（删某 key 的 `NO_TRIM_TEXTURE_IDS` 登记）、M3（把某 key 的 `DIALOG_TITLE_BOX` 宽高写反）、M4（把 `buyConfirm` 的 `DIALOG_TITLE_TEXTURES` 填成非空串）
- **THEN** ① 全部走缺图腿且不抛错（视觉回到包 C 态）；② 该 key 走缺图腿、其余正常，harness 不抛错；③ 落缺图腿（`box.w/h ≤ 0` 门拦下，⛔ 不发零尺寸 blit）；④ M1 ⇒ `check:assets` 报**孤儿**；M2 ⇒ **新增守卫用例 `tests/dialog-title-texture.test.ts` 的 `NO_TRIM` 齐全性断言**转红；M3 ⇒ 金样本 / 定向用例转红；M4 ⇒ 定向用例转红（动态 `{n}` 文案配静态图 = 语义错）。**每条变异至少让 1 条判据转红**，还原后全绿。

> ⚠ **M2 的假绿陷阱**（2026-12-08 grep 实证）：仓内**现无任何** `NO_TRIM_TEXTURE_IDS` 守卫测试（该标识符仅出现在 `beads-blit-carrier.ts` 自身与本 spec）⇒ **未新增 `tests/dialog-title-texture.test.ts` 之前，M2 不可能让任何判据转红**。⛔ 不得以「M2 无用例可红」为由跳过，⛔ 不得用人工目视代替机械断言。

## 7. 待拍板项（**阻断项：未拍板不得出图 / 不得投放**）

> 颜色与投影均烘进 PNG ⇒ **出图后改色 = 21 张全部重出**；以下 8 项须在阶段 1 结束时逐条回报用户。

1. **标题填充色统一**（现状 6 族：`plateSubInk` / `woodText` / `plateTitleInk` / `clearTitleInk` / `text` / `danger`）：建议按底板材质分族 —— 木牌族 16 件暖奶油 / 纸面板族 3 件深墨 / 无底板 2 件（叠深色遮罩）奶油白，投影色随之定版。⛔ 本包不自行定色。
2. **`finishAll` / `finishChapter` 的 emoji 🎊**：① 资产含彩色 emoji；② 建议去 emoji 改纯文字（「全部通关」/「本章通关」，需 UX 拍板，改文案须同批改 `systems/finish-panel.ts`）；③ 保留 emoji 但只烘单色。
3. **`buyConfirm` 动态文案** `'花 {n} 豆再用？'`（包 C E4 闸已拍板改短，仍含动态 `{n}`）：是否改为静态标题（如「再用一次？」+ 单独一行价格读数）？改则可出图（+1 张），不改则纹理腿恒不可达。属 UX 裁定，⛔ 本包不自行改文案。
4. **包体降级选项**（若 §6 Scenario 5 逼近 4096 KB）：① 降 @2x ⇒ @1x（省 ≈75%）；② 只给高频弹窗出图、低频弹窗保留缺图腿；③ 提高量化档位。⛔ 不得静默降级。
5. **是否合并「纸面板弹窗换木牌底板」同批**：若要底板材质也统一，需新增小号木牌件 ⇒ 另开单。
6. **倒计时 / 签到九宫格短板、过关恒 blit 中板的材质统一**：与 ① 联动（底板换材质 ⇒ 标题色族可能变）。
7. **版式风险联动（已解除）**：包 C `WXG-T-1209` 的 E2 / E3 / E4 版式风险闸已全部通过（E4 改短「花 {n} 豆再用？」复拍不压钮不溢出），可安心按 64px 规格出图。
8. **锚点偏移可接受阈值**（`§3.2` / `§6 Scenario 2`）：跨字体族固有偏移（预估 2–6 设计 px，⛔ 不得假定为 0）。须裁定：① 可接受阈值（建议「≤ 4 设计 px 且不压内容」）；② 超阈值处置路径 —— 改设计字体行框 / 接受 / 改 `drawDialogTitle` 补偿（后者属包 A 契约改动，⛔ 本包不得自行做）。

## 8. 依赖与顺序

- **强前置**：包 A（`WXG-T-1207`）→ 包 B（`WXG-T-1208`）→ 包 C（`WXG-T-1209`）全部合入。
- **本包内顺序**：阶段 1（规格锁定 + §7 回报）→ **等用户拍板** → 美术轨出图 → 阶段 2（正本 → 投放 → `.meta` → 五处接线 → 门禁 → 金样本重抓 → §12 登记）。
- ⛔ §7 未拍板 / 美术轨未交付时，**不得进入阶段 2**。
