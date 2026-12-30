# 《千面拼豆》台面垫 V2.1 主题重构、UI 染色统一与交互式微呼吸方案

- **版本**：V2.1（2026-12-29 评审修订定稿）
- **日期**：2026-12-29
- **关联前序**：`games/beads/design/proposals/2026-12-27-table-mat-upgrade-design.md`、`WXG-T-1453` / `WXG-T-1465`
- **状态**：方向与三项核心裁决已拍板，待贴图生产与落码

---

## 0. V2.1 评审修订与三项拍板裁决

针对 V2 初稿与现役代码（`layout.ts`、`beads-blit-carrier.ts`、`draw-tray.ts`、`hud/widgets.ts`、`poster-export.ts`、`packages/framework/src/contracts/render.ts`）对账后，本版锁定以下三项关键决策：

1. **贴图不走镜像翻转，每套出 4 张按真实可见区定制的小图**：零改动 `@frozen-contract ADR-0040`（`BlitCommand` / `RenderModelBuilder.signature()` / `Canvas2DRenderer`），规避精灵池负缩放污染，并保证 `worldview-bible §2.1` 统一午后左上受光方向与自然植物生长朝向。
2. **呼吸动效升级为「静息慢呼吸 + 归位/连击微脉冲」**：在 `BackAmbientController` 接入既有 `vfx:emit` 事件总线，归位一组豆或触发连击时给予轻量环境呼应，零新增贴图、零 GC，把“静态换皮”拉升为“活着的桌面空间”。
3. **局内 UI 染色所有权统一收口**：对局内**托盘、木框、道具卡、计时木牌、局内按钮、完成度进度条**统一跟随台面垫染色；`VfxTheme` 专注落豆/连击/飞豆/通关粒子光效，彻底消除台面垫与光效混搭时的撞色割裂。
4. **2026-12-30 评审追裁（A5 + 暂停钮 + 质感精修）**：
   - **盘框与局内按钮跟色**：棋盘外木框（`drawBoardOutline`）与局内操作钮统一跟随台面垫 `uiTint.woodFrameTint`（默认暖纸保持原木 `walnutInsetBorder`）；
   - **局内暂停钮重设计（方案 A）**：左上角按钮改语义为纯暂停，由 Ø80 厚棕木齿轮替换为 **Ø50 轻透明微圆钮**（`panel @0.74` + `1.5px` `woodFrameTint @0.45` 描边 + 双竖条 `⏸` `woodFrameTint @0.88`，同心保留 `88×88` 触控热区）；
   - **A1–A3 质感精修**：底纹去除 128px 低频暗斑并将对比度提升至 `[226,255]`（均值 `≥242`、std `≈5.0–5.5`）；12 张角景提升有效 alpha 并统一跨主题饱和度、`tl` 右移避让暂停钮；槽位放大至 `tl/tr 300–350`、`wl/wr 168–204` 且槽位 `alpha=1.0`，并在 `BackCorners` 之前恢复宽幅顶带柔光（止于 `y≈1054`，不侵入盘面中心）。

---

## 1. 复盘结论：为什么要重构一期主题？

从**舒服、耐看、吸引眼球、讨喜**与**真实对局遮挡**五个维度审视旧一期方案（`冷紫灰` / `浅樱亚麻` / `青瓷素布` + A/B/C 三档覆盖对照），核心结论如下：

1. **情绪象限与受众错位**：四套旧底色挤在极低饱和的“清冷素雅文青”单一象限；微信拼豆核心受众偏爱治愈、手账、轻解压体验，「冷紫灰」偏办公切割垫、「青瓷素布」略显老成，转化钩子偏弱。
2. **旧四角构图严重浪费在被挡死的底部区域**：按 `layout.ts` 冻结布局带（`750×1334` y-up），`TRAY_BAND`（`y ∈ [216, 450]`）与 `POWERUP_BAND`（`y ∈ [48, 200]`）两块不透明木框横贯底部，把旧 `bl`/`br` 角贴遮掉 70%–85%；真正高频可见的黄金留白在**左上角、右上微信胶囊下方肩部（`y ∈ [1060, 1210]`）与盘托之间的腰带左右两翼（`y ∈ [450, 560]`）**。
3. **静态桌垫缺少“活着”的溢价与统一包装感**：付费桌垫如果只是换底色+静图，且托盘色还会被 `VfxTheme` 截胡撞色、进度条仍钉死暖木金，整体感就散了。将局内木框/托盘/进度条统一归口台面垫，并叠加外周安全区的交互式微呼吸，才能拉开与免费暖纸的质感代差。
4. **收口 A/B/C 变体与磁盘冗余旧图**：取消设置页 A/B/C 切换项，清理磁盘现存 109 张冗余 `table-mats/` PNG（含历史 `d/e/f` 残留），收敛为 **18 张精打磨通用/定制贴图**（净减 83%）。

---

## 2. 一期 1+3 主题定稿矩阵与精确色表

全部严格遵守 `worldview-bible §4.2` 静底护眼机械门禁（**9 枚静底键全满足 `S_hsv <= 0.12 && V >= 0.78`**）、无外框、`PUZZLE_BAND` 中心区域绝对静默。

> **色度纠偏**：V2 初稿中 `#F6EAEF`（`S=0.049`）与 `#E8F1E7`（`S=0.042`）过于偏白，手机高亮度下与白底区分度偏弱。V2.1 在合规上限 `0.12` 内提纯至 **`S ∈ [0.08, 0.11]` 黄金区间**（与免费暖纸 `S=0.104` 同级），同时保持高明度护眼。

| 皮肤位 | 主题名称（兼容旧 `skinId`） | 静底主色 & 木框气质 | 情绪象限与卖点 | 无缝底纹（Layer 1） | 真实可见区定制景（Layer 2，4 张/套） | 交互式微呼吸（Layer 3） | 概念参考 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 默认免费 | **暖纸拼豆台** (`warm-paper`) | `#F1E8D8` (`S=0.104`)<br>经典暖原木 | 国民手作基线，纯净零干扰 | 暖纸棉宣（已有） | 无 | 无（零图元、金样零漂移） | — |
| 付费 1 | **樱窗日光** (`sakura-linen`) | `#F7E3EA` (`S=0.081`)<br>暖玫瑰木 | **甜暖治愈 / 少女心**<br>第一眼转化主力 | 高白微暗亚麻平纹（乘染） | `tl`/`tr` 细描水彩樱花枝（`tr` 避让胶囊）+ `wl`/`wr` 腰翼散落花瓣枝梢 | 左上斜落暖窗光慢呼吸 + 3 枚外缘樱花瓣；归位/连击轻拂落瓣 + 窗光微亮 | [概念图](../art/proposals/table-mat-20261229/concept-sakura-sunlight.jpg) |
| 付费 2 | **晴空泡泡** (`cool-violet` 兼容映射) | `#DFEFFA` (`S=0.108`)<br>浅海盐蓝木 | **清爽解压 / 轻盈梦幻**<br>男女通吃，与暖纸强冷暖反差 | 高白微暗冷压水彩纸（乘染） | `tl`/`tr` 淡蓝云雾水彩晕染与星点 + `wl`/`wr` 腰翼柔云气泡（**去中区贯穿亮光束**） | 顶角柔光晕（至 `y≈1100` 归零）+ 4 颗外缘彩虹泡泡慢浮；归位/连击轻浮回弹 | [概念图](../art/proposals/table-mat-20261229/concept-sky-bubbles.jpg) |
| 付费 3 | **林间晴光** (`celadon-cloth`) | `#DCEFD9` (`S=0.092`)<br>暖苔绿木 | **护眼松弛 / 午后自然**<br>保留绿色耐看优势并彻底年轻化 | 高白微暗亚麻平纹（与樱窗共用） | `tl`/`tr` 水彩尤加利/蕨叶与柔焦叶影 + `wl`/`wr` 腰翼嫩叶影 | 外周 4 枚暖金碎光斑（komorebi）慢摇呼吸；归位/连击如微风拂叶轻晃 | [概念图](../art/proposals/table-mat-20261229/concept-forest-sunlight.jpg) |

> **历史存档与埋点兼容**：代码保留原 `skinId`（`sakura-linen` / `cool-violet` / `celadon-cloth`）不升 `SAVE_VERSION`，已购玩家无感升级；`label` / `tagline` / `posterStamp` 同步更新为新版文案，埋点报表侧将 `cool-violet` 映射展示为「晴空泡泡」。

### 2.1 9 枚静底 Token 冻结色表（全过 `S_hsv <= 0.12 && V >= 0.78` 门禁）

| Token (`SKIN_SURFACE_TOKEN_KEYS`) | 樱窗日光 (`sakura-linen`) | 晴空泡泡 (`cool-violet`) | 林间晴光 (`celadon-cloth`) |
| :--- | :--- | :--- | :--- |
| `background` | `#F7E3EA` (`S=0.081, V=0.969`) | `#DFEFFA` (`S=0.108, V=0.980`) | `#DCEFD9` (`S=0.092, V=0.937`) |
| `panel` | `#FDF5F7` (`S=0.032, V=0.992`) | `#F4FAFE` (`S=0.039, V=0.996`) | `#F3FAF2` (`S=0.032, V=0.980`) |
| `panelBorder` | `#EAD5DC` (`S=0.090, V=0.918`) | `#D2E2ED` (`S=0.114, V=0.929`) | `#CAE0C7` (`S=0.112, V=0.878`) |
| `slot` | `#FAF0F3` (`S=0.040, V=0.980`) | `#ECF6FC` (`S=0.064, V=0.988`) | `#EAF5E8` (`S=0.053, V=0.961`) |
| `slotBorder` | `#E3CCD4` (`S=0.101, V=0.890`) | `#CCDCE6` (`S=0.113, V=0.902`) | `#C3D9C0` (`S=0.115, V=0.851`) |
| `slotDashed` | `#D6BFC7` (`S=0.108, V=0.839`) | `#C0CFD9` (`S=0.115, V=0.851`) | `#B7CCB4` (`S=0.118, V=0.800`) |
| `cardPressed` | `#FAF0F3` | `#ECF6FC` | `#EAF5E8` |
| `cardDisabled` | `#FAF0F3` | `#ECF6FC` | `#EAF5E8` |
| `cardDisabledBorder` | `#EAD5DC` | `#D2E2ED` | `#CAE0C7` |

### 2.2 局内 UI 染色色表（全过 WCAG 2.1 AA `≥ 4.5:1` 机械门禁）

在现有 7 枚 `SkinUiTintTokens` 基础上新增 1 枚 **`progressFillTint`**（完成度进度条亮色填充与末端小珠），用于取代 `drawHudProgressBar` 硬编码的 `WOOD_CONTROL_INK.goldAccent`：

| Token (`SkinUiTintTokens`) | 暖纸 (`warm-paper`) | 樱窗日光 (`sakura-linen`) | 晴空泡泡 (`cool-violet`) | 林间晴光 (`celadon-cloth`) | 门禁校验 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `woodFrameTint` | `#9A6232` | `#9B606B` | `#487696` | `#4D7B59` | `@L=240` vs 浅字 `≥ 5.15:1` |
| `woodWellTint` | `#6B3D1B` | `#6E3F49` | `#2E526B` | `#32573C` | `@L=240` vs 浅字 `≥ 8.56:1` |
| `btnConfirmTint` | `#9C612B` | `#A35666` | `#3D7299` | `#41764F` | `@L=240` vs 浅字 `≥ 5.42:1` |
| `btnCancelTint` | `#F7F3ED` | `#FCF3F5` | `#F2F9FD` | `#F2FAF3` | `@L=185` vs 深字 `≥ 5.92:1` |
| `woodLinenTint` | `#EFE2C9` | `#F6E6EB` | `#E3F2FA` | `#E2F1E3` | `@L=185` vs 深字 `≥ 5.43:1` |
| `tintLightText` | `#FFFAED` | `#FFF8F9` | `#F5FBFF` | `#F5FFF6` | 浅字基准 |
| `tintDarkText` | `#452408` | `#4A232C` | `#1A364A` | `#1D3B24` | 深字基准 |
| `progressFillTint` *(新增)* | `#FFD65A` | `#F7B0C0` | `#8DD0F8` | `#9ED48A` | vs `woodWellTint` `≥ 4.77:1` |

| 主题文案 | `label` | `tagline`（确认页副标） | `posterStamp`（4 字方印） |
| :--- | :--- | :--- | :--- |
| `warm-paper` | `暖纸拼豆台` | `午后暖纸素面，回归手作本味` | `""`（无印章） |
| `sakura-linen` | `樱窗日光` | `午后窗光落樱，甜暖治愈手作台` | `樱窗日光` |
| `cool-violet` | `晴空泡泡` | `海盐晴空微云，轻盈泡泡慢浮桌` | `晴空泡泡` |
| `celadon-cloth` | `林间晴光` | `树影斑驳细麻，清新护眼午后桌` | `林间晴光` |

---

## 3. 贴图预算与真实可见区构图规格（共 18 张，零改动冻结契约）

### 3.1 总贴图清单（共 18 张，相比磁盘现存 109 张净减 83%）

| 层级 | 资源文件（`textures/table-mats/`） | 尺寸 & 规格 | 预估体积 | 设计与工程红线 |
| :--- | :--- | :--- | :--- | :--- |
| **Layer 1 底纹**（3 张：1 已有 + 2 新增） | `tiles/tile-warm-paper.png`（已有）<br>`tiles/tile-linen-neutral.png`（高白亚麻）<br>`tiles/tile-paper-neutral.png`（高白水彩纸） | `128×128`<br>严格四边无缝 | ~8–10 KB / 张<br>合计 ~28 KB | **防乘法发灰硬标准**：灰阶底纹必须是**纯白基底（RGB 255）+ 极轻暗纹（亮度区间 `[232, 255]`，全图均值 `≥ 246`）**。运行时配 `mulTintFx(skin.tokens.background)`，`alpha = 1.0` 覆盖，保证成色亮度与 `tokens.background` 一致、绝不发灰。 |
| **Layer 2 真实可见区定制景**（12 张 = 3 套 × 4 张） | 每套独立 4 张透明 RGBA（pal-256）：<br>• `<theme>-tl.png`（左上顶角）<br>• `<theme>-tr.png`（右上胶囊下方肩部）<br>• `<theme>-wl.png`（盘托腰带左翼）<br>• `<theme>-wr.png`（盘托腰带右翼） | `tl`/`tr`：`256×192`<br>`wl`/`wr`：`160×160` | ~11–16 KB / 张<br>合计 ~165 KB | **零翻转、零改 `BlitCommand`**：全部按 `worldview-bible §2.1` **统一午后左上受光**绘制，枝叶顺自然重力生长；全量登记 `NO_TRIM_TEXTURE_IDS`（防 Cocos `Sprite.trim` 拉伸透明边）。 |
| **Layer 3 通用微动效精灵**（3 张） | • `ambient/ambient-light-soft.png`（带暖调柔边窗光/光斑）<br>• `ambient/ambient-bubble.png`（半透彩虹泡泡）<br>• `ambient/ambient-petal.png`（单枚半透樱花瓣） | `128×128` / `64×64` / `48×48` | 合计 < 14 KB | **严禁 Additive 混合**（`V > 0.93` 浅底会直接过曝成纯白且打断合批），统一走普通 Alpha 混合；`ambient-light-soft` 依靠柔和暖色相+极淡边缘反衬出光感；`ambient-bubble` 仅平移+缩放、**不旋转**以保持彩虹高光方向一致。 |

- **包体总计**：18 张 PNG 合计约 **210–240 KB**（全部放 `textures` 微信分包，主包 **0 KB 增量**；清理磁盘现存 109 张旧 `table-mats/` PNG 后净省 **> 1.5 MB**）。
- **合批建议**：`table-mats/` 下 18 张图尽量归入同一 AutoAtlas / 合批目录，减少 `BackBlitLayer` 的 DrawCall 切换。
- **旧资产清理红线（L1 / K-120）**：必须在 Cocos 编辑器资源管理器内删除旧 PNG（连同 `.meta` 成对清理），禁止手工删文件留孤儿 `.meta`。

### 3.2 真实可见区锚点坐标（`750×1334` y-up，多屏自适应）

彻底放弃会被托盘和道具带遮死的底部 `bl`/`br` 主景，4 枚贴片锚定在**对局中 100% 持续可见的安全留白带**：

| 槽位 | 锚定区域（`750×1334` 设计系） | 尺寸范围（自适应夹逼） | 避让规则与视觉目标 |
| :--- | :--- | :--- | :--- |
| **`tl`** | 左上顶角，贴 `x = visXMin`、`yTop = designH` | 宽 `240–290`，高 `180–218` | 枝叶主体偏左上外缘，避让左上返回/设置圆钮与盘面上缘（底缘不低于 `PUZZLE_BAND.yMax - 20`，边缘羽化）。 |
| **`tr`** | 右上肩部，贴 `xRight = visXMax`、重心压低至 **`y ∈ [1060, 1214]`** | 宽 `240–290`，高 `180–218` | **主动避开微信胶囊区**（`x: 560..750, y: 1214..1334`），顶部只留极淡雾晕，枝叶/云雾从胶囊底缘下方自然探出，玩家抬眼必见。 |
| **`wl`** | 盘托腰带左翼，贴 `x = visXMin`、居中于 **`y ∈ [450, 560]`**（宽屏贴外扩翼） | `140–176` 方盒 | 位于 `TRAY_BAND.yMax (450)` 与 `PUZZLE_BAND.yMin (560)` 之间，避让居中缩放控件条；玩家视线往返盘面与托盘时高频扫过。 |
| **`wr`** | 盘托腰带右翼，贴 `xRight = visXMax`、居中于 **`y ∈ [450, 560]`** | `140–176` 方盒 | 与 `wl` 形成非对称呼应（如 `wl` 偏轻花瓣/嫩芽、`wr` 偏轻枝梢/小泡泡），绝不压住托盘或盘面豆子。 |

> **晴空泡泡特别修正**：重绘切图时**彻底删除**概念图中横穿屏幕中央 `PUZZLE_BAND` 的粗白斜光束；顶角斜光晕仅限 `y ≥ 1080` 并在进入盘面前完全羽化归零，保证 16 色拼豆（尤其是奶白/浅黄/浅蓝豆）明度对比度零退化。

---

## 4. 零性能压力的「交互式微呼吸」架构（不破 `dirtyGate`）

### 4.1 层级与节点树（Cocos 端）

维持不进入 `RenderModelBuilder` 的核心原则（保住 `dirtyGate` 静帧跳绘，不触发 ~900 条 blit 重放）。在既有 `BackBlitLayer` 下与 `BackTiles` / `BackCorners` 并列增加 `BackAmbient`：

```text
BackBlitLayer (Background 之上、BoardOutline / BlitLayer 之下)
 ├── BackTiles   (index 0: 静态高白无缝底纹通铺，mulTintFx 染色，换肤时才变)
 ├── BackCorners (index 1: 4 枚真实可见区定制水彩贴片，换肤/改视口时才变)
 └── BackAmbient (index 2: 固定 6 槽 Sprite 池，由 BackAmbientController 独立驱动)
```

### 4.2 双态驱动：静息慢呼吸 + 归位/连击微脉冲

`BackAmbientController` 仅维护 **6 个预建常驻 `Sprite` 节点**（缓存 `UITransform`、`UIOpacity`、`Color` 引用，零对象分配）与一个衰减标量 `pulseEnergy ∈ [0, 1]`：

1. **静息态（`pulseEnergy === 0`）**：
   - 所有轨道相位、速度、锚点全部来自模块级常量表（**严守 L4 铁律，零 `Math.random()`**）；
   - 按 **30 FPS（每 2 帧步进一次）** 更新 `position / scale / opacity`，周期 6–11 秒，极柔慢呼吸；
   - 透明度硬红线：光晕/光斑 `alpha ∈ [0.10, 0.22]`，花瓣/泡泡 `alpha ∈ [0.20, 0.36]`；所有活动包络严格锚定在 `tl` / `tr` / `wl` / `wr` 安全区，绝不漂入 `PUZZLE_BAND` 中心。
2. **交互微脉冲（订阅既有 `vfx:emit` 事件总线）**：
   - 复用 `games/beads/src/config/vfx-events.ts` 现有事件（**零新增玩法事件**）：
     - `impact`（成组归位末珠）⇒ `pulseEnergy = Math.min(1, pulseEnergy + 0.35)`；
     - `combo`（连击达成）⇒ `pulseEnergy = Math.min(1, pulseEnergy + 0.55)`；
     - `color-wave`（单色齐备） / `victory-finale`（通关烫熨）⇒ `pulseEnergy = 1.0`；
   - `pulseEnergy` 按指数衰减（半衰期 ~0.9s，约 2 秒回归静息），驱动各主题差异化微响应：
     - **樱窗日光**：外周花瓣飘移速度温和提速 `1 + 0.8 * pulseEnergy`，窗光 alpha 柔和增亮 `+0.07 * pulseEnergy`，并在连击/单色齐备时激活第 4–5 枚备用花瓣从 `tl`/`tr` 轻拂飘落；
     - **晴空泡泡**：外周泡泡触发轻盈上浮加速与 `+9% * pulseEnergy` 弹性微膨回弹（不旋转），单色齐备/通关时顺势从 `wl`/`wr` 冒起 1–2 颗备用小泡泡；
     - **林间晴光**：暖金碎光斑摇曳幅度与呼吸亮度随 `pulseEnergy` 微扩（模拟微风吹过树冠的斑驳律动）。

### 4.3 生命周期、降级与双端一致性护栏

1. **显式页面态显隐（防主菜单/展厅泄漏）**：
   - `BackBlitLayer` 位于全局 `root` 下，主菜单与对局共用。由 `PlayBinding` / `BeadsBootstrap` 监听当前页面相位：**仅在 `phase === 'play' || phase === 'replay'` 且 `skinId !== 'warm-paper'` 时设置 `BackAmbient.active = true`**；切回主菜单、展厅、选关页或换回暖纸时立即 `active = false` 停更。
2. **接入 `VfxQualityGovernor` 与 `reduceMotion`**：
   - 同步读取 `BeadsVfxDirector` 的设备画质档位与 `wx.onMemoryWarning` 信号：**当 `tier === 0`（低端机）、内存告警熔断或玩家开启 `reduceMotion` 时**，`BackAmbientController` 自动停更，仅保留 2 枚极淡静态光斑/微景定格（0 CPU 开销）。
3. **Harness / Canvas2D 降级一致**：
   - `table-mat-surface.ts`（引擎无关纯 TS 层）负责 Layer 1 底纹（`mulTintFx`）与 Layer 2 的 4 枚安全区贴片；Canvas2D harness 与单元测试中静态定格呈现，无需额外动画时钟。

---

## 5. 局内 UI 染色所有权统一收口（托盘 / 木框 / 进度条 vs `VfxTheme`）

彻底厘清「台面垫」与「光效主题」的职责边界，杜绝混搭撞色：

| 模块 / 组件 | 染色归属 | 落码改动要点 |
| :--- | :--- | :--- |
| **托盘外框与内槽**（`draw-tray.ts`） | **统一归台面垫 `uiTint`** | 移除 `draw-tray.ts` 中 `!theme.isClassic` 切去读 `VfxTheme.trayOuterFrame / trayInnerWell` 的分支；无论穿何种 `VfxTheme`，托盘恒走 `uiTintFxForSkin(snap.skinId)`（含缺图程序化回退同读 `uiFx.tokens`）。 |
| **完成度进度条**（`hud/widgets.ts::drawHudProgressBar`） | **统一归台面垫 `uiTint`** | 凹槽底 `withAlpha(uiFx.tokens.woodWellTint, 0.85)`、描边 `uiFx.tokens.woodFrameTint`、填充条与末端小珠改读新增 **`uiFx.tokens.progressFillTint`**、右侧百分比字读 `uiFx.tokens.tintDarkText`（暖纸下逐像素等价旧暖木金）。 |
| **顶栏计时木牌（常态）、道具卡框、全景/展开钮、开局标/托管标/引导泡** | **保持归台面垫 `uiTint`** | 沿用既有 `uiTintFxForSkin(snap.skinId)` 零分配查表，全套色系天然统一。 |
| **L1 语义固定色 & 局外/弹窗 UI** | **严守固定色（不随台面垫）** | 告急红计时牌 `hudTimerUrgent`、四角黄铜铆钉、全部弹窗与局外主菜单仍严守原版烘焙暖木，零 `mulTint`。 |
| **落豆冲击、飞豆拖尾、连击光效、单色波纹、通关烫熨** | **专注归 `VfxTheme`** | `VfxTheme` 成为纯粹的“光效包”，与任意台面垫自由混搭零撞色。装扮馆光效页签预览卡保留光效符号与配色展示，不再与台面垫抢托盘色权。 |

---

## 6. 装扮馆展示升级、试用转化与海报导出闭环

### 6.1 装扮馆 2×2 预览卡（零 `clip` 安全方案）
因 `drawTableMatPreviewSwatch` 严禁调用 `clip/unclip`（防打断外层 `drawDialogTemplate` 裁切栈），且预览区为 ~2:1 扁矩形（`216×128` / `230×116`），**不直接塞 256² 大角贴**，改为绘制**「缩微桌面实景」**：
- **底层**：铺满该主题高白底纹 + `mulTintFx(skin.tokens.background)`；
- **主题微景（安全区内缩）**：在右上/左上内缩安全区贴 1–2 枚轻量微缩意象（直接复用 `ambient-petal` / `ambient-bubble` 或 `wl`/`wr` 缩略，完全落于内框不碰圆角边框、不断枝）；
- **配套木框预览条**：在预览卡底部内缩处绘制一条极精致的**迷你托盘/进度条缩影**（用 `uiTint.woodFrameTint` + `woodWellTint` + `progressFillTint` 3 条零分配圆角 rect），让玩家一眼看出「买了之后整张桌子和木框都会变色」；
- **动态角标**：付费款预览卡右上挂一枚小巧「微动」/ 闪星徽记，传递动态呼吸溢价。

### 6.2 确认弹窗补充「试用 1 局」转化钩子
- 在 `skins-content/confirm-page.ts` 中，为未拥有的台面垫确认弹窗开放**「看视频免费试用 1 局」**（复用珠面材质已验证的 3 钮模式与 `trial` 机制，与珠面共用或独立每日额度由配置项控制），让玩家在真实对局里亲眼体验 10 秒呼吸动效与连击微脉冲后再决定买单。

### 6.3 修复 5:4 微信分享海报导出断链（`poster-export.ts`）
- **现状缺陷**：`games/beads/cocos/assets/scripts/game/ui/poster-export.ts` 创建离屏 `Canvas2DRenderer` 时未注入 `textureRegistry` 与 `blitResolver`，导致所有 `blit` 命令在导出微信分享卡时被静默跳过。
- **V2.1 必补项**：在 `exportPosterImage` 中接入已加载的 `table-mats` 纹理源与框架 `createTintBlitResolver`，确保 **5:4 微信分享卡**与 **竖版预览弹窗（`drawPosterPreviewPage`）** 100% 呈现同源染色底纹、微缩角饰与左下角 4 字主题方印（注：海报画芯不绘漂浮光斑，避免缩略图下显脏）。

---

## 7. 分阶段实施与验收标准

### 7.1 实施顺序
1. **阶段 A · 贴图生产与旧图清理**：
   - 生成 2 张高白微暗无缝底纹（`128×128`，验证全图均值 `≥ 246`）、12 张真实可见区定制水彩贴片（`256×192` / `160×160`，pal-256，统一左上光、晴空去中区光束）、3 张通用微动效 PNG；
   - 在 Cocos 编辑器中导入签发 `.meta`，并一次性删除 `table-mats/` 下不再引用的旧 PNG 与 `.meta`。
2. **阶段 B · 色表、配置与 UI 染色统一**：
   - 更新 `registry.ts` / `cool-violet.ts` 9 枚静底色表 + 8 枚 `SkinUiTintTokens`（含 `progressFillTint`）及文案；
   - 收口 `mat-variants.ts`（去 A/B/C 分支与设置页切换项）；
   - 修改 `draw-tray.ts`（解除 `VfxTheme` 托盘色覆盖）与 `hud/widgets.ts`（进度条接入 `uiTint`）。
3. **阶段 C · 交互式微呼吸、装扮馆预览与海报导出修复**：
   - 实现 `BackAmbientController`（6 槽池 + 30 FPS + `vfx:emit` 脉冲 + `VfxQualityGovernor` 降级 + 页面态显隐）；
   - 升级 `drawTableMatPreviewSwatch`（缩微桌面实景）与 `confirm-page.ts`（台面垫试用 1 局）；
   - 修复 `poster-export.ts` 离屏导出纹理与 `createTintBlitResolver` 接线。
4. **阶段 D · 自动化门禁与真机验收**：
   - 更新并跑通 `table-mats.test.ts`、`ui-theme-tint.test.ts`、`vfx-theme-and-tray-skins.test.ts`、`poster-view` 与全量 `pnpm run verify`。

### 7.2 核心验收判据（WHEN / THEN）
1. **色表与对比度门禁**：`WHEN` 运行 `table-mats.test.ts` 与 `ui-theme-tint.test.ts`，`THEN` 三套新版付费主题共 27 枚静底键全过 `S_hsv ≤ 0.12 && V ≥ 0.78`，8 枚 `uiTint`（含 `progressFillTint` vs `woodWellTint`）全过 WCAG 2.1 AA `≥ 4.5:1`。
2. **零冻结契约改动**：`WHEN` 检查 `packages/framework/src/contracts/render.ts` 与 `render-model.ts`，`THEN` `BlitCommand` / `BlitOptions` 零新增字段，既有金样与暖纸默认肤逐字节零漂移。
3. **真实可见区与无遮挡**：`WHEN` 在 16:9 / 19.5:9 / 4:3（iPad）下进入 12×16 满盘对局，`THEN` `tl`/`tr`/`wl`/`wr` 均清晰可见、不被微信胶囊与托盘/道具带吞没，且 `PUZZLE_BAND` 中心区域零花纹与强光侵入。
4. **UI 统一零撞色**：`WHEN` 同时穿戴「晴空泡泡」台面垫与「晴窗樱落」`VfxTheme`，`THEN` 顶栏计时牌、进度条、托盘外框/内槽、道具卡框全部统一呈现浅海盐蓝木色系，落豆与连击粒子呈现樱花光效。
5. **交互呼吸与降级**：`WHEN` 归位一组豆或触发连击，`THEN` 外周环境微动效在 2 秒内呈现柔和加速/亮起并平滑回落；切回主菜单/开启 `reduceMotion`/触发低端机降档时，`BackAmbient` 立即停更零 `update` 开销。
6. **海报所见即所得**：`WHEN` 触发通关海报预览与 5:4 微信分享导出，`THEN` 导出 PNG 完整包含当前台面垫染色底纹、定制微缩角饰与 4 字主题方印。
