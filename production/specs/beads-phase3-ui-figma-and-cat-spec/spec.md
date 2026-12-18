# Beads Phase 3 UI Figma & Shop Cat Spec

- **Feature**: `beads-phase3-ui-figma-and-cat-spec`
- **Task ID**: `WXG-T-1329`（收编 `WXG-T-1224`；阶段 3 交接包 `P3-A1`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（轨 A · Antigravity 独占）
- **Base Commit**: `40816a601cc06bfa222007a97949b96d0cfb930b`
- **Authoritative Sources**:
  - `games/beads/design/worldview-bible.md` v1.0（§2.2 镇店三花猫出镜守则、§3 四层材质宪法、§4.2 台面垫、§8.2 五问护栏）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源）
  - `games/beads/design/proposals/star-economy-and-retention.md §17`（出口梯度与印章/备料单定位）
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`（Q1–Q4=甲拍板与三轨解耦口径）
  - `games/beads/src/view/dialog-template.ts` 与 `games/beads/src/view/meta-layout.ts`（`tall`/`medium` 模版与主界面 12 按钮热区）
  - `my-skills/wxgame-art-spec-programmatic/SKILL.md`
  - `knowledge/lessons/criteria-render.md` / `toolchain-image.md`（命中条目：`K-035`、`K-186`、`K-208`）

## 1. Why

阶段 3（台面垫页签、镇店三花猫「咪豆」、16 枚手艺印章册、每日备料单）与核心逻辑分轨并行，需要先在 Figma 锁定全部 UI 视觉版式与热区锚点，并落盘咪豆序列帧与分包预算规格正本，才能无返工地推进下游 AI 抽卡（`P3-A2`）与 UI 框架搭建（`P3-B1`/`P3-B2`）。

## 2. What Changes

- Figma 远端文件 `PBIK3RbfGlfzFsAnd97ZsP`：新增页面 `阶段3-留存与经济UI规范`，落盘 4 屏 750×1334 规范设计稿。
- `games/beads/design/art/specs/shop-cat-spec.md`（新增）：落盘镇店三花猫「咪豆」6 姿态序列帧规格、4 场景精确设计坐标锚点、配饰挂点、分包预算（≤ 300 KB）及 `gpt-image-2.5-flare` 抽卡提示词规范。

## 3. 接口、数据与数值契约

### 3.1 Figma 四屏 UI 设计规范（文件 `PBIK3RbfGlfzFsAnd97ZsP`）

全部 750×1334 设计坐标，严守焦糖胡桃木（L1）/ 低饱和台面（L2）/ 彩豆（L3）/ 生机点缀（L4）四层宪法与 `drawDialogTemplate`（`tall` / `medium`）公共规范：

1. **装扮馆双页签 + 分页升级稿**：
   - 复用 `tall` 模版（含右上 `✕` 刻槽 88×88 与 `clipContent`）。
   - 内容区顶部双页签：`珠面` | `台面垫`（激活态暖金高亮，未激活态奶油浅木）。
   - 中部维持 2×2 卡片网格（4 格/页）；珠面卡片保留「名称 + 4 颗放大预览珠 + 底部状态钮」，台面垫卡片为「名称 + 低饱和色卡/微纹预览 + 底部状态钮」。
   - 内容区底部新增居中分页器：`◀  1 / 2  ▶`（仅当总页数 `> 1` 时呈现，左右按钮热区 ≥ 88×88）。
2. **工坊日历 & 每日备料单双页签弹窗**：
   - 复用现有 `signin` 弹窗入口与 `tall` 模版（主界面零增钮，Q1=甲）。
   - 顶部双页签：`工坊日历`（原 7 日签到）| `每日备料单`（新页签，有可领奖励时页签角标克制红点）。
   - 每日备料单内容区：3 条横向任务卡（任务标题、进度条 `cur/target`、奖励 `+20 豆` 胶囊钮、左上/右侧换任务小钮位——须显式标注「无广告首发期隐藏」）；底部 7 格断签不清零周宝箱进度条。
3. **展厅 & 手艺印章册双页签弹窗**：
   - 复用现有 `gallery` 弹窗入口与 `tall` 模版（主界面零增钮，Q1=甲）。
   - 顶部双页签：`作品墙`（原展厅 3×3）| `手艺印章`（新页签，有未读新印章时页签角标克制红点）。
   - 手艺印章内容区：顶部分类胶囊/计数（`推图 4` / `收藏 4` / `手艺 5` / `陪伴 3`，共 16 枚）+ 印章格网（已解锁烫金木刻态 vs 未解锁浅木刻凹槽态 + 详情点击提示）。
4. **镇店三花猫「咪豆」四场景锚点图**：
   - 标注 4 个允许出镜场景的精确落位、缩放与可点击热区（≥ 88×88 dp）：
     1. 主界面橱窗边 / 工作台桌角（**硬约束**：与 `meta-layout.ts` 既有 12 个按钮热区 `open-levels`/`open-rank`/`start`/`bot-demo`/`open-gallery`/`open-daily`/`open-announcements`/`open-settings`/`open-skins`/`open-signin`/`carousel-prev`/`carousel-next` 零交集，与居中豆画橱窗不遮挡）；
     2. 工坊日历（签到弹窗）边角；
     3. 展厅空态插画旁；
     4. 结算明信片（Poster）角标。
   - 标注气泡规范：每会话最多 1 次气泡、文案 `≤ 12` 字；对局页（`PLAYING`/`PAUSED`）`0` 节点硬断。

### 3.2 `games/beads/design/art/specs/shop-cat-spec.md` 必含契约

- **正式定名与形象**：**「咪豆」**（D-1 拍板），三花配色锁（暖橙 + 奶白 + 炭黑斑纹 + 粉耳尖，暖木绘本风，禁用硬黑描边美漫）。
- **6 姿态序列帧规范**（对应 `ShopCatPose`）：
  1. `sunbathe`（晒太阳，默认待机）：2–3 帧呼吸循环
  2. `nap`（打盹，主界面 >20s）：2 帧微起伏循环
  3. `tilt_inspect`（歪头端详，新作品上墙 2.5s）：2–3 帧
  4. `pounce_bead`（扑豆，效用轮询闲置动作）：3–4 帧单次播完
  5. `celebrate`（举爪庆祝，满星/开新章/印章解锁）：3 帧单次播完
  6. `wait_door`（门口等你，距上次登录 >24h 冷启动）：2 帧
- **配饰挂点规范**：定义 `catAccessoryId` 数据驱动锚点相对偏移（如颈部 `neckOffset` 承接后续冬日格纹围巾/铃铛领结，头顶 `headOffset` 承接春季雏菊环），首期无配饰时不留空位。
- **分包与包体预算硬门**：
  - 落位：`games/beads/cocos/assets/textures/`（进微信分包 `subpackages/textures`，**严禁进主包 `mainres`**）。
  - 总预算：**≤ 300 KB**（全部 6 姿态 × 2–4 帧合计 ≤ 18 帧，经 `K-208` 去白边 + 8-bit 调色板量化 PNG，单帧目标 ≤ 15 KB，附逐姿态帧数×单帧大小预算表）。
  - 降级契约：分包未加载完成前不渲染咪豆、不留占位白框、主界面布局零漂移。
- **抽卡与量化规则**：指定 `P3-A2` 使用 Figma MCP `generate_image`（`model: gpt-image-2.5-flare`）三槽抽卡 A/B/C，同一画风锁、透明化去白边（`K-208`）。
- **数值与色板引用**：`palette.ts` 暖木/奶油主辅色、主界面设计尺寸 `750×1334`（来源 `config/tuning.ts`）、分包红线 `4096 KB` 主包 / `20480 KB` 总包（来源 `systems-index.md §3.9`）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/design/art/specs/shop-cat-spec.md`

### 允许修改
- `production/specs/beads-phase3-ui-figma-and-cat-spec/tasks.md`
- `production/specs/beads-phase3-ui-figma-and-cat-spec/checklist.md`
- （远端画布）Figma 文件 `PBIK3RbfGlfzFsAnd97ZsP` 新增页 `阶段3-留存与经济UI规范`

### 明确禁止触碰
- ⛔ 任何 `games/beads/src/**`、`packages/framework/**`、`games/breakout/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/design/gdd/systems-index.md §3` 冻结常量

## 5. Out of Scope（明确不做）

- ❌ 执行正式 AI 抽卡导出 PNG 或写盘 `cocos/assets/textures/`（归 `P3-A2` / `P3-A3`）
- ❌ 编写 TypeScript 代码或单元测试（归 `P3-B1` / `P3-C1..C4`）
- ❌ 修改主界面既有 12 个按钮位置与尺寸

## 6. 验收场景（WHEN / THEN）

### Scenario: Figma 4 屏规范落盘且截图可读
- **WHEN** 在 Figma `PBIK3RbfGlfzFsAnd97ZsP` 完成 4 屏设计并调用 `get_screenshot` 导出检查
- **THEN** 4 屏均采用焦糖胡桃木/低饱和静底材质语言，装扮馆含双页签与翻页器、签到与展厅含双页签、主界面咪豆热区与既有 12 按钮零重叠

### Scenario: 分包预算与五问护栏校验
- **WHEN** 核对 `shop-cat-spec.md` 的帧数预算表与 `worldview-bible.md §8.2` 五问护栏
- **THEN** 6 姿态总帧数 ≤ 18 帧、总预算 ≤ 300 KB、明确归入 `subpackages/textures`、`PLAYING`/`PAUSED` 硬断 0 节点、五问护栏逐项通过

### Scenario: 异常 / 缺失分包降级规范
- **WHEN** 审查分包未加载或缺失贴图时的视图约定
- **THEN** 规格明确要求「分包未就绪时咪豆不出现、不留空框、主界面零漂移」，且主界面按钮几何不依赖咪豆贴图宽高
