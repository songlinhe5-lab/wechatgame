# 《千面拼豆》默认基准光效升级方案：午后工坊（`vfx-classic` v2 · VfxLab 黄金样板）

- **文档定位**：《千面拼豆》GPU 光效系统品质跃升专项设计方案（承接 `2026-12-27-vfx-gpu-architecture-design.md` 底座，并在 `VfxLab.scene` 率先打造默认基准主题 **「午后工坊 · 暖光金屑与蒸汽手作」** 黄金样板，目视过审后再向旗舰主题 `window-sakura` 与 M3 玩法全量替换推广）。
- **日期**：2026-12-28 ｜ **状态**：✅ **已拍板定稿（v1.1，2026-12-28 用户确认全部 3 项细节，启动 VfxLab 黄金样板实施）**
- **基线核查**：
  - 世界观真源：`games/beads/design/worldview-bible.md`（v1.1）
  - 既有 GPU 架构与 M1/M2 基线：commit `1d4d3bc00`（`WXG-T-1452` / `WXG-T-1456` / `WXG-T-1457`）、在研 `WXG-T-1458`（`beads-powerup-gpu-vfx-polish-and-sync`）
  - 材质音振与弹性档案：`games/beads/src/config/bead-material-feedback.ts`（8 款珠面）
  - 暖木色源：`games/beads/src/config/wood-palette.ts`
  - 引擎先例与避坑：`games/beads/cocos/assets/effects/tint-mask.effect`、`bead-field.effect`、`knowledge/lessons/`（`K-045`、`K-230`、`K-255`）
- **数值纪律**：本方案只定光学混合、Shader 算法、贴图工艺、节奏编排与 `VfxLab` 验收方案，**不修改 `games/beads/design/gdd/systems-index.md §3` 任何冻结常量**。

---

## 1. 现状诊断与升级北极星

### 1.1 为什么现有特效整体显得“低级”？（实证复盘）

基于对现网 2D 矢量轨、`1d4d3bc00` 新落地 `vfx-classic/atlas_256.png`、4 个公共 `.effect` 以及 `vfx-pool-runner.ts` / `powerup-gpu-fx.ts` 的逐项核查，品质断层来自 **5 个叠加短板**：

| # | 现状实证（文件级） | 导致的视觉缺陷 |
|---|---|---|
| **1. 浅底 + 纯 Additive 光学惨白** | 现有 4 个 `.effect` 全部硬编码 `blendDst: one`（纯加法叠加）；默认对局台面为高亮暖米棉纸 `#F1E8D8`（亮度 ≈ 92%） | 在高亮浅底上做 `dst + src` 瞬间溢出截断成死白一片，琥珀金、樱花粉、青瓷色全部被洗白糊掉，既没饱和度也没轮廓 |
| **2. 纯代码几何图集质感简陋** | `tools/scripts/gen-vfx-theme-assets.mjs` 用数学公式硬画 `atlas_256.png`：Q0 极淡黄圆点、Q1 扁平六边形、Q2 淡肉色椭圆、Q3 极淡十字星 | 无手绘笔触、无明暗折面、无水彩肌理；`iron-steam` 拿淡肉色椭圆冒充蒸汽、`victory-finale` 拿平涂六边形冒充礼花 |
| **3. 暴力缩放与块状失真** | `QuadSlot` 基准 `64×64`，`powerup-gpu-fx.ts` 将 `scale` 拉至 `4.4×~9.6×`（600px+），且溶解环在 Shader 内扩半径的同时外部又同步放大节点 | 贴图与 128px 噪点被双重拉伸发虚，边缘出现低精度马赛克块感 |
| **4. 道具缺乏「器物手作叙事」** | 四道具退化为通用光球与细圆环；飞珠与扫豆刷仅靠 1~3 个离散圆点平移 | 看不出熨贴片的「热压—水彩蒸汽」、扫豆刷的「麦穗弧扫丝带」、定格沙漏的「青瓷冰裂霜结」 |
| **5. 单拍平推 + 脱离珠面材质** | 所有事件 `t=0` 同期扔出一坨粒子，无「蓄力 → 亮核冲击 → 余韵衰减」节奏；8 款珠面材质落子全出同一种光环 | 缺乏商业级触感张力，且浪费了《千面拼豆》最有差异化的“千面珠质”资产 |

### 1.2 升级北极星（基准风格锁定：方案 A · 午后工坊）

> **一句话视觉定位**：**在午后三点穿窗斜阳的暖木工坊里，每一次拈豆、落位、手作工具施展与满盘烫熨，都伴随清晰的暖琥珀微光、双面折光金箔、细木花、水彩柔雾蒸汽与温润陶瓷釉面反光——在暖米浅底上干净锐利、克制治愈、第一眼即商业精品。**

- **对标标杆**：《Royal Match》的触感三拍与预乘显色技术 × 《集合啦！动物森友会》的暖木手作器物温度。
- **验证纪律**：**先在 `VfxLab.scene` 做成可 A/B 对比的黄金样板**（覆盖暖米纸/冷紫灰/深木三底色、真实珠面联动、全 8 事件 + 4 道具 + 剧本连播、T3~T0 四档），由你目视确认达标后，再固化模板并推进 `window-sakura` 与 M3 玩法接线。

---

## 2. 光学与 Shader 架构升级（破解浅底发白的核心工程）

### 2.1 核心光学公式：预乘混合 Uber Blending（1 Pass / 1 DrawCall 兼得实色与发光）

所有新旧公共光效 Shader 统一废弃纯 Additive（`src_alpha + one`），切换为**仓内已在 `tint-mask.effect` / `bead-field.effect` 真机验证稳定的预乘透明管线**：

```yaml
blendState:
  targets:
  - blend: true
    blendSrc: one
    blendDst: one_minus_src_alpha
    blendSrcAlpha: one
    blendDstAlpha: one_minus_src_alpha
```

在片段着色器中引入**自发光占比 `emissive ∈ [0.0, 1.0]`**，用一条公式同时表达 AlphaBlend 实色与 Additive 发光：

```glsl
// GPU 混合结果：Result = out.rgb + Dst * (1.0 - out.a)
// 当 emissive = 0.0 -> 纯 AlphaBlend（实色金箔、水彩蒸汽、深焦糖晕边、青瓷霜纹，浅底 100% 清晰不发白）
// 当 emissive = 1.0 -> 纯 Additive（中心 15% 针尖亮核、星芒高光，璀璨通透）
// 当 emissive = 0.25..0.45 -> 商业休闲黄金区：既保色彩轮廓又带阳光通透微光
vec3 premulRgb = albedoRgb * coverage * (1.0 - emissive) + glowRgb * coverage * emissive;
float outAlpha = coverage * (1.0 - emissive);
return vec4(premulRgb, outAlpha);
```

> **Cocos 3.8.8 Shader 硬规范检查（避免编译/合批翻车）**：
> 1. 严禁引用 `cc_spriteTexture`，全部显式声明 `uniform sampler2D mainTexture` / `noiseTexture`；
> 2. `CCEffect` YAML 块内注释只用 `#`（禁 `//`，防 EFX1001）；
> 3. `uniform Constant` 严守 **std140 对齐**（`vec4` 全排前、标量聚后，防 EFX2205）；
> 4. 所有材质默认 `tintColor = [1, 1, 1, 1]`，逐槽主色统一由 `sprite.color` 传入，彻底杜绝二次乘算导致定格沙漏青瓷 `#6CC6B5` 偏色（对齐 `WXG-T-1458`）；
> 5. 保留 `ringParams.x < 0` 时从 `v_color.a` 解码单实例进度（`progress = 1.0 - v_color.a`），保多环同材质 **1 DrawCall 零 uniform 覆写**。

### 2.2 公共噪声图升级：`noise_workshop_128.png`（128×128 RGB，≤ 16 KB）

将现行单通道粗块 `noise_perlin_128.png` 升级为 **RGB 三通道无缝物理肌理噪声包**（仍为 128×128 PNG，≤ 16 KB，零额外纹理槽位）：

| 通道 | 算法类型 | 视觉纹理用途 |
|---|---|---|
| **R 通道** | 3 倍频无缝 fBM Perlin（`freq = 4, 8, 16`） | 扩散环水彩柔边溶解、热蒸汽缓慢翻涌、盘缘暖光流动 |
| **G 通道** | 无缝 Worley / Voronoi 细胞裂纹（锐利边缘反相） | **定格沙漏青瓷冰裂霜纹**、冰裂青瓷珠面微光折光 |
| **B 通道** | 高频细密棉纸纤维颗粒（`freq = 24~32`） | 暖米棉纸边缘微渗色质感，消除纯数学 `smoothstep` 的塑料光滑感 |

### 2.3 五个公共 Shader 矩阵（覆盖全部工坊表现与 T0~T3 降级）

| Shader 文件（`bundles/vfx-common/effects/`） | 混合模式 | 核心职责与视觉亮点 | 档位策略 |
|---|---|---|---|
| **`vfx-particle-uber.effect`**<br/>（升级取代 `vfx-particle-add`） | 预乘混合<br/>(`one / one_minus_src_alpha`) | `glowParams = (brightness, coreEmissive, edgeEmissive, contrast)`：自动识别贴图高光区给微量 `coreEmissive`，暗面与边缘走 `edgeEmissive ≈ 0` 实色 AlphaBlend；金箔/木花/蒸汽/星芒共用 1 个 Shader 完美合批 | 全档 T3~T0 共用（单纹理采样，极省） |
| **`vfx-ring-polar.effect`**<br/>（升级 `vfx-ring-dissolve`） | 预乘混合 | **极坐标 UV** `vec2(atan(c.y,c.x)/6.28318+0.5, radius)` 采样 `noiseTexture`；**固定 Quad 尺寸覆盖目标区（禁止外部 `setScale(9.6)`）**；支持双色带（外圈深焦糖/青瓷承色 + 内锋极细奶油高光）；`ringStyle` 可选 `R` 暖雾溶解或 `G` 冰裂霜波 | T3 / T2 使用 |
| **`vfx-ring-lite.effect`**<br/>（升级预乘版） | 预乘混合 | **零纹理采样**（片段着色器严格无 `texture(`）；用纯数学生成「外暗暖影 + 中主色 + 内亮细丝」三阶环形，低端机浅底上依旧清晰高级 | T1 / T0 极速降级 |
| **`vfx-rim-flow.effect`**<br/>（升级预乘版） | 预乘混合 | 盘缘与 6×6 熨贴框专属流光：外缘柔和焦糖/青瓷承色带 + 流动暖金高光细丝；支持 `mode` 切换为「四角青瓷冰裂霜缘」（采 `G` 通道） | T3 / T2 / T1（T0 关闭） |
| **`vfx-glaze-sheen.effect`**<br/>（**新增** · 1 DrawCall 釉面扫光） | 预乘混合 | **成品画与道具的“高级感放大器”**：45° 双峰斜扫光带（宽柔暖琥珀底晕 + 极窄锐利奶油镜面高光）叠加 `B` 通道微纹理扰动；用 `v_color.a` 编码扫过进度 `0→1`，1 个 Quad 让整幅拼豆画泛起真实的“陶瓷/烤釉高光” | T3 / T2 / T1（T0 简化单峰） |

---

## 3. 美术资产管线升级：`512×256` 精绘 8 格合图 + 浅底可读性门禁

### 3.1 为什么从 `256×256`（4 格）升至 `512×256`（8 格）且放弃纯数学硬画？

- **4 格不够用**：工坊主题同时需要 **暖光核、双面金箔、木花碎屑、锐利星闪、水彩蒸汽、麦穗刷痕丝带、青瓷冰晶、双面宽纸带** 8 种截然不同的物理材质；强行共用 4 格必然导致“蒸汽长成椭圆、礼花长成六边形”。
- **包体完全可控**：`512×256` 经 8-bit 调色板量化 PNG（同本仓 UI 资产规范）体积仅 **22~34 KB**，加上 `theme-manifest.json`（~2.5 KB）与 8 个 `.plist`（~7 KB），整包 **`vfx-classic` 仅 32~44 KB**，远低于 `60 KB` 分包硬上限（建议将 `VFX_THEME_BUNDLE_BUDGET_BYTES.classic` 从 `35 KB` 调优至 `48 KB`，保住质的飞跃）。
- **向后兼容**：左上前 4 格命名与语义完全沿用 `softGlow / primarySprite / secondarySprite / sparkle`，扩展 4 格作为可选增强槽（缺省时安全回落，不破坏现有单测与 M2-0 接口）。

### 3.2 `atlas_classic_512x256.png` 8 格美术规格（每格 `128×128`，4px 透明内边距防串色）

> **铁律（浅底高对比原则）**：除高光星核外，所有实体粒型**必须自带「暖白受光面 + 深焦糖/古铜暗面或柔影」的双明度立体结构**，严禁画成高亮度淡黄平板！

| 坐标 (`x, y`) | 槽位键名 | 物理器物意象 | 配色与光影规范（锚定 `wood-palette.ts`） | 预乘 `emissive` 建议 | 主要消费场景 |
|---|---|---|---|---:|---|
| `(0, 0)` | `softGlow` | **午后阳光光斑** | 外圈低饱和焦糖暖晕 `#C88A4B`（柔渐隐）→ 中圈琥珀金 `#F5C759` → 极小中心奶油白核 `#FFF7E6` | `0.35`（核 `0.75`） | 落豆瞬闪核、飞珠底光、射灯微晕 |
| `(128, 0)` | `primarySprite` | **立面切角金箔片** | 不规则手撕金箔轮廓：左上受光面 `#FFF2C2`，主体亮金 `#F0B642`，右下折边深古铜 `#9C5E1A`（旋转时呈现真实金属闪耀感） | `0.15` | 落豆主溅射、连击爆发、道具星屑 |
| `(256, 0)` | `secondarySprite` | **卷曲细木花 / 琥珀微粒** | 略带弯弧的薄木刨花形态：暖焦糖 `#BD7D40` 配深胡桃暗纹 `#6B3D1B` 边线与柔亮顶缘 | `0.05` | 落豆次级碎粒、抖豆筛微屑、飞珠浮尘 |
| `(384, 0)` | `sparkle` | **针尖锐利四芒釉闪** | 极细收腰十字芒（长短芒交错 + 45° 微副芒），核心纯白 `#FFFCF6`，芒边暖金 `#E5A62E`（绝不做成肥胖钝角菱形） | `0.65` | 釉面高光点缀、Lv2~4 连击、满盘星点 |
| `(0, 128)` | `steamPuff` | **手绘水彩柔雾热汽团** | 多叶不规则松软云雾团，主体暖奶白 `#FFF9F0`，底缘带极淡暖灰棕 `#D6C3A8` 体积阴影，边缘呈水彩棉纸羽化 | `0.05` | 熨贴片蒸汽、终章满盘烫熨热汽 |
| `(128, 128)` | `ribbonBrush` | **麦穗毛刷 / 阳光流光丝带** | 横向拉丝带状贴图（左虚尾 → 中实笔触纤维 → 右圆润亮头），内部带 3~4 条细腻丝缕高光 | `0.28` | 飞珠平滑拖尾、扫豆刷弧扫丝带、彗星尾 |
| `(256, 128)` | `frostCrystal` | **青瓷冰晶六棱碎晶** | 剔透六边形/菱形霜晶：外圈深青瓷描边 `#4D8E82`（确保浅底清晰），内填冰清青 `#9FD8CE` 与纯白折光线 | `0.20` | 定格沙漏跨屏碎晶与顶栏冻霜（语义锁色） |
| `(384, 128)` | `foilRibbon` | **3D 折光烫金宽礼带** | 略微 S 形扭转的烫金礼花带：正面明金 `#FAD161` + 背面暗焦糖金 `#A6681E` 折痕，配合纵向翻滚缩放具极强 3D 质感 | `0.10` | 通关装裱礼花（彻底替代纯色小矩形） |

> **已拍板彩蛋（Decision #3 · 2026-12-28 用户确认需要）**：三花店猫暖橘小爪印微章落盘为独立轻量 POT 贴图 `games/beads/cocos/assets/bundles/vfx-classic/cat_paw_64.png`（`64×64` RGBA 8-bit 量化 PNG，≤ 2 KB，16 KB VRAM），通过 `theme-manifest.json` 的 `catPawPath` 与开关控制；仅在 **Lv4 Fever 爆发瞬间（280ms）** 与 **通关装裱高潮（360ms）** 轻闪，零遮挡对局、不影响常态 DrawCall。

### 3.3 精绘资产制作与离线烘焙工艺（替代纯数学脚本）

严格沿用 `games/beads/design/ai-workflows/model-matrix.md` 已验证通道，分三步产出：

1. **Step 1 · AI 单件精绘出图（高分辨率 1:1 单元素）**：
   - 使用仓内 Token Plan `qwen-image-3.0-pro` 或 Figma `gpt-image-2.5-flare`（单件 1:1 纯暗灰或纯黑/纯白单色底，prompt 锁定：**Pixar cozy hand-painted 2D game VFX sprite, warm wooden craft workshop aesthetic, crisp silhouette, subtle hand-painted brush texture, centered single element, no text, no frame**）。
   - 每格抽 2~3 张候选用目视挑出笔触最自然的一张，存原件于 `games/beads/design/art/vfx-src/classic/`（不入包）。
2. **Step 2 · 离线烘焙管线 `tools/scripts/bake-vfx-atlas.py`（确定性、可复现）**：
   - **去背与真透明提取**：实体件（金箔/木花/冰晶/礼带）走背景色距 + 柔边 Alpha Matting；发光/蒸汽件（光斑/星闪/水彩蒸汽/丝带）走亮度-色度分离键（Luminance-Chroma Alpha Extraction）防黑边灰边；
   - **边缘色彩延展（Alpha Bleed / Dilate）**：对透明像素填邻近有效 RGB，彻底杜绝 WebGL 双线性过滤产生黑圈或白边；
   - **居中归一化 + 4px 边距打包**：缩放到 `120×120` 装入对应 `128×128` 槽位，拼合输出 `atlas_classic_512x256.png`；
   - **8-bit 调色板量化**：压至 `≤ 34 KB` 保持肉眼无损平滑渐变。
3. **Step 3 · 浅底可读性自动预检（脚本门禁）**：
   - 烘焙脚本自动把 8 个槽位按 `premultiplied` 方式合成到 `#F1E8D8`（暖米纸）样本底上，输出一张 **`vfx-classic-sheet-preview.png` 对比检验图**，并校验每格主体区域与 `#F1E8D8` 的有效视觉色差 `ΔE ≥ 14`（防止淡色隐身）。

---

## 4. 动效导演升级：三拍编排、丝带拖尾与全事件逐拍设计

### 4.1 导演框架 3 项最小增量增强（兼容现有 `VfxPoolRunner` + `WXG-T-1458`）

1. **时间轴三拍编排（Cue Sequence）**：
   - 复用 `WXG-T-1458` 引入的 `delayMs` 机制，为每个高光事件按 `0ms / +60ms / +180ms` 错峰排布 **起手（Anticipation）→ 主冲击（Impact）→ 余韵（Follow-through）**，杜绝“一帧全炸完”。
2. **固定尺寸 Quad + 缓动曲线分型**：
   - `QuadSlot` 增加 `easing: 'outQuad' | 'outCubic' | 'outBack' | 'inOutSine'` 与 `rotStartDeg` / `rotSpeedDeg` / `flipFreq`（支持金箔与纸带 3D 纵轴翻滚 `scaleY = max(0.2, |cos(t)|)`）；
   - 极坐标扩散环（`matKind === 'ring'`）固定 `ui.setContentSize(diameter, diameter)`，`scale` 保持 `1.0`（或极微 `0.95→1.02`），完全靠 Shader 内部 `progress` 驱动环半径与溶解，**彻底消除放大发糊**。
3. **轻量连续丝带拖尾（Ribbon Trail Pool · 1 DrawCall）**：
   - 为 `flight-start`、`trayRestore`（扫豆刷）、`hourglass`（彗星）新增定长 **丝带段池（24 枚共享 `ribbonBrush` 槽，合批在同 1 个 DrawCall 内）**：沿二次贝塞尔曲线在 `6~8` 个尾迹采样点自动按切线角 `atan2(dy, dx)` 旋转并逐段收窄宽与透明，视觉连续如真实刷痕与光带，零新增引擎网格依赖、零热路径 GC。

### 4.2 全 8 类事件 + 4 件手作道具「午后工坊」逐拍演出详表

> 所有粒子数均为 **T3 满档上限**，T2/T1/T0 由现有 `VfxQualityGovernor` 按比例自动缩减；全流程严格遵循 **单色/功能语义优先、不遮挡珠子颜色**。

#### A. 核心高频手感（F1 · 落豆与飞珠）

| 事件 | 拍次与时间窗 | 视觉构成（贴图 / Shader / 运动特征） | 材质微联动（读 `beadStyle`） |
|---|---|---|---|
| **`flight-start`**<br/>（飞珠轨迹） | `0–240ms` | 1 条 6 段 `ribbonBrush` 暖阳细丝带（宽 `10→2px`，沿飞行弧切线平滑贴合）+ `flight-trail` 粒子每隔 45ms 落下 1 颗极细 `secondarySprite` 浮尘（慢飘、低重力） | `jelly` 丝带偏清透亮白；`pearl` 夹 1 枚极小 `sparkle` |
| **`impact`**<br/>（落豆冲击）<br/>*分小/中/大 3 档* | **Beat 1** `0–65ms`<br/>**Beat 2** `15–260ms`<br/>**Beat 3** `30–360ms` | • **Beat 1**：格心 1 枚 `softGlow` 暖白釉闪（`0.6×→1.1× cell`，快闪快收，`emissive=0.7`）配合珠体挤压；<br/>• **Beat 2**：1 枚极坐标 `vfx-ring-polar` 暖琥珀柔波（半径 `0.45→1.35× cell`，外圈焦糖承色 + 内锋细金光，零放大发糊）；<br/>• **Beat 3**：`impact` 粒子溅出 **4 / 7 / 12 片** `primarySprite` 立面金箔与 `secondarySprite` 细木花（高初速 + 强阻尼 `drag` 急停悬停 80ms 后轻落淡出） | • `facet-4`/`wood-lacquer`：标准琥珀金箔 + 细木花<br/>• `matte`/`ceramic-glaze`：柔和低发光、偏温润哑光木屑<br/>• `jelly`：加 1 圈极清透高光闪 + 更高弹跳初速<br/>• `pearl`/`amber-beeswax`：额外加 2 枚 `sparkle` 锐利星闪<br/>• `celadon-crackle`：冲击环带 30% 淡天青内锋 |

#### B. 节奏升级通道（F2 · 连击与单色齐备）

| 事件 | 拍次与时间窗 | 视觉构成（贴图 / Shader / 运动特征） |
|---|---|---|
| **`combo` Lv1–2** | `0–420ms` | 落格处 1 枚极坐标双环柔波 + `combo-burst` 绽出 **8~14 枚** `primarySprite` 金箔 + **3~5 枚** 错峰缩放的 `sparkle` 锐利四芒星（先 `0→1.25×` 弹大再旋收） |
| **`combo` Lv3–4 (Fever)** | `0–650ms` + 盘缘呼吸 | • 爆发瞬间：盘面闪过 1 道轻量 `vfx-glaze-sheen` 暖金微扫（α=0.22，不抢视线）+ 18 枚带阻尼金箔星闪；<br/>• 持续态：盘缘点亮 `vfx-rim-flow`（**焦糖琥珀底边 + 暖金流动丝带**，浅底如木框嵌金边般温润高级），角落偶有 2~3 粒慢速上升的丁达尔微尘；<br/>• *（可选彩蛋）* Lv4 瞬间牌面旁轻闪 1 枚三花店猫暖橘小爪印（280ms） |
| **`color-wave`**<br/>（单色齐备） | **Beat 1** `0–380ms`<br/>**Beat 2** `80–520ms` | • **Beat 1**：整盘掠过 1 道 45° `vfx-glaze-sheen` 陶瓷釉面双峰扫光（带 `B` 通道柔肌理，让该色拼豆集体“烤亮”）；<br/>• **Beat 2**：中心荡开 1 圈极坐标暖金柔波（低阻尼柔和扩散）+ 16 枚 `sparkle` 在盘面黄金角错峰闪烁 |

#### C. 四件手作道具专属演出（F3 · 器物化三拍）

| 道具 | 语义色策略 | 三拍时间轴与视觉构成（全部锚定真实棋盘/托盘像素坐标） |
|---|---|---|
| **熨贴片**<br/>(`windowRestore`) | 暖铜金 `#D98E34` + 奶油汽 `#FFF9F0` | • **Beat 1 压合 (`0–150ms`)**：按真实 `rectW×rectH` 贴合的 `vfx-rim-flow` 暖铜压框自 `1.08×→1.00×` 沉实压下 + 框心 `softGlow` 极短白热闪核；<br/>• **Beat 2 热压 (`90–440ms`)**：框内精确裁切的 `vfx-glaze-sheen` 暖琥珀斜向热浪扫过（像铜熨片平滑推过豆面）；<br/>• **Beat 3 散汽 (`160–680ms`)**：`iron-steam` 沿压框四周迸出 **8~12 朵** 手绘水彩 `steamPuff` 云团（慢速上飘、旋扩、由奶白淡入淡出，在暖米底上层次极其柔美）+ 四角 4 枚 `sparkle` 封边亮起 |
| **抖豆筛**<br/>(`randomRestore`) | 暖竹金 `#E0B866` + 焦糖影 `#9C612B` | • **Beat 1 轻颤 (`0–120ms`)**：以目标圆心 `radiusPx` 精准建槽，微弱暖金内圈 2 次极轻缩放蓄力；<br/>• **Beat 2 筛波 (`100–480ms`)**：1 圈固定尺寸极坐标 `vfx-ring-polar` 竹金双层扩散波（外圈暖焦糖承色 + 内圈细亮丝，零拉伸失真）；<br/>• **Beat 3 落豆 (`160–620ms`)**：`combo-burst` 弹出 **10~14 枚** `secondarySprite` 细木花与 `primarySprite` 金箔（抛物线高拱跃起回落，呼应“竹筛轻抖彩豆归位”）+ 6 枚靶点 `sparkle` |
| **扫豆刷**<br/>(`trayRestore`) | 麦穗暖金 `#E59B5E` + 奶油高光 `#FFF7E6` | • **Beat 1 起刷 (`0–90ms`)**：托盘起槽点闪起 1 枚 `softGlow` + 4 枚起手微屑；<br/>• **Beat 2 弧扫 (`50–420ms`)**：**3 束错峰 40ms 的连续 `ribbonBrush` 麦穗流光丝带**沿二次贝塞尔弯弧从底槽优雅扫至盘面目标簇，沿弧线洒出 12 枚细金箔微尘；<br/>• **Beat 3 扫定 (`300–560ms`)**：目标落点绽开 1 圈柔暖收束波 + 6 枚 `sparkle` 瞬间点亮 |
| **定格沙漏**<br/>(`hourglass`) | **语义硬锁**：青瓷 `#6CC6B5` + 冰白 `#EFFAF7` + 细金砂 `#E8C27A` | • **Beat 1 彗星奔钟 (`0–260ms`)**：自沙漏槽飞出 1 条青瓷+暖金双色 `ribbonBrush` 弯弧彗星直抵顶部时钟，沿途飘落 10 枚 `frostCrystal` 六棱碎晶；<br/>• **Beat 2 冰裂凝时 (`delayMs: 240`, `240–680ms`)**：抵顶瞬间爆开青瓷 `sparkle` 星核 + 全屏固定尺寸极坐标 **`vfx-ring-polar`（启用 `G` 通道冰裂模式）**——一道清透如青瓷开片的霜纹波从顶栏优雅荡过全屏（预乘混合，浅底绝不惨白！）；<br/>• **Beat 3 霜韵驻留 (`340ms+`)**：屏幕四边柔和浮现 `vfx-rim-flow` 青瓷冰裂细边框 + 顶栏极缓飘落 6 粒暖金细沙 |

#### D. 高潮收尾通道（F4 · 烫熨终章与通关装裱）

| 事件 | 拍次与时间窗 | 视觉构成（彻底取代廉价火柴棒烟花与白圆云朵） |
|---|---|---|
| **`iron-finale`**<br/>（四拍手作烫熨） | 严格对齐现役 4 拍<br/>(`1650ms` 总窗) | • 拍 1 铺助烫纸：微淡棉纸质感落幕（`B` 通道微纹）；<br/>• 拍 2 热压熔融：全盘慢速斜向 `vfx-glaze-sheen` 暖琥珀热锋 + **14~18 朵**水彩 `steamPuff` 柔雾热汽沿热锋后方缓缓升腾；<br/>• 拍 3 揭纸亮釉：二次清透镜面 `vfx-glaze-sheen` 快速掠过已闭缝的成品画；<br/>• 拍 4 成品微抬：成品画四周 10 枚 `sparkle` 按黄金角错峰呼吸闪耀 |
| **`victory-finale`**<br/>（通关装裱高潮） | **Beat 1** `0–220ms`<br/>**Beat 2** `120–620ms`<br/>**Beat 3** `220–1350ms` | • **Beat 1 橱窗亮灯**：顶部垂落一道极柔和的暖黄射灯光晕（呼应主界面玻璃橱窗顶灯）；<br/>• **Beat 2 装裱釉闪 + 双侧金箔礼带**：整幅成品画再掠一道标志性璀璨釉面扫光；屏幕左下/右下双侧以优雅抛物弧抛射 **36~48 片** `foilRibbon` 3D 双面折光烫金礼带与 `primarySprite` 切角金箔（高初速 → 强空气阻力悬停 → 带 3D 纵轴翻滚与微风摇曳缓缓飘落）；<br/>• **Beat 3 午后余韵**：12 粒柔和丁达尔暖光尘在画框四周缓慢上浮消散（零刺眼爆闪、零火柴棒烟花） |

---

## 5. `VfxLab.scene` 黄金样板调试工坊升级方案（第一步执行落点）

为了让你在投入全量主题和 M3 接线前，**在 Cocos 预览里 100% 直观判断品质是否达标**，先把 `VfxLabController`（[vfx-lab-controller.ts](file:///Users/stephenhe/Development/workspace/wechatgame/games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts)）升级为 **VfxLab v2 黄金样板验收台**：

| 模块 | 现役 `VfxLab` 局限 | VfxLab v2 升级改造 |
|---|---|---|
| **舞台背景底色** | 写死深棕底 `(54,38,28)`，看不出浅底发白问题 | **一键三底色切换**：`暖米棉纸 #F1E8D8`（**默认启动底**，模拟真实对局） / `冷紫灰 #ECEAF3` / `深胡桃 #36261C` |
| **模拟拼豆盘面** | 纯 `Graphics.circle` 单色圆，与真实珠面差距大 | 复用真实 128×128 珠面 tint 贴图（支持钮切 `四棱 / 果冻 / 贝母 / 青瓷`），点击任意豆格时**同步播珠体挤压 + 对应材质落豆 VFX**，真实检视合体手感 |
| **A/B 对照开关** | 无对照，只能凭感觉评估 | 新增 **`对比: 旧版(Additive) ⇄ 新版(午后工坊)`** 瞬切按钮，同一位置点按或播道具，肉眼立判差距 |
| **一键连播剧本** | 只能单点单个事件，看不出连续节奏 | 新增 3 个沉浸剧本钮：① **「5 连击→Fever 连播」** ② **「四道具依次演示」** ③ **「满盘烫熨→通关装裱」** |
| **精细观测与压测** | 已有 0.1x–1.0x、单步、T3–T0、12次/s 压测 | 全部保留；HUD 增加显示当前 **底色 / 珠面 / A-B 模式 / 预乘 DC 分项**，便于录屏存档做视觉基线 |

---

## 6. 性能、包体、四档降级与架构衔接

### 6.1 性能与包体硬指标（严守微信小游戏红线）

| 指标项 | 硬红线 | 本方案实测/估算设计值 |
|---|---|---|
| **特效层 DrawCall** | ≤ 4（理想 1~3） | **2~3 DC**（1 预乘粒子合图池 + 1 预乘极坐标/流光/釉光 Quad + 1 丝带池；均共享 `atlas_classic_512x256`） |
| **主包增量** | 0（不新增引擎模块） | **0 KB**（复用已开启的 `particle-2d`，仍不引入 Spine/WASM） |
| **`vfx-classic` 分包体积** | ≤ 60 KB 硬顶（目标 ≤ 48 KB） | **~32~44 KB**（512×256 8-bit PNG ~28 KB + manifest 2.5 KB + 8 plist ~7 KB） |
| **`vfx-common` 底座体积** | ≤ 30 KB | **~24 KB**（5 个 `.effect` ~9 KB + 128×128 RGB 噪声图 ~14 KB） |
| **热路径分配 & 随机** | 0 `new` / 0 `Math.random()` / 0 `setSiblingIndex` | 全定长对象池 + 复用 `Vec4`/`Color` 槽 + 确定性 LCG（对齐 L4 & `K-230`） |
| **中低端机帧率** | 12 次/s 雪崩压测 P90 ≤ 22ms | 复用既有双环 `VfxQualityGovernor`（80ms 狂点折半、400ms Overdraw 互斥、30 帧 P90 迟滞降档） |

### 6.2 四档（T3~T0）优雅降级对照（确保低端机“精简但不丑”）

| 档位 | 粒子上限 / 倍率 | Shader 切换 | 视觉保留策略 |
|---|---|---|---|
| **T3 极致** | 160 / 100% | 全开：`particle-uber` + `ring-polar` + `rim-flow` + `glaze-sheen` + 丝带 8 段 | 全三拍完整演出 + 丁达尔浮尘 + 双侧 48 片 3D 金箔礼带 |
| **T2 高质** | 100 / 75% | 全开（裁掉常驻装饰浮尘） | 完整三拍、水彩蒸汽、冰裂波、釉面扫光、丝带 6 段全部保留 |
| **T1 标准** | 55 / 45% | 扩散环切**预乘版零采样 `vfx-ring-lite`**；保留 `glaze-sheen` 单峰与短丝带 4 段 | 浅底依然清晰有金箔/蒸汽/青瓷霜色，GPU 带宽减半 |
| **T0 极速** | 24 / 20% | 关闭 `rim-flow` 与全屏叠层；仅保留预乘 `vfx-ring-lite` + 3~4 片精绘金箔/蒸汽 + 通关短爆发 | 耗时 < 0.8ms，彻底杜绝老旧机卡顿，且不会退回惨白丑圆点 |

### 6.3 与既有任务链的衔接与分阶段落地顺序

1. **阶段 1 · VfxLab 黄金样板立项与验收（当前唯一重心，零侵入现网玩法）**：
   - **Step 1A（美术母图与烘焙）**：AI 单件精绘 8 个工坊核心粒子素材 → `bake-vfx-atlas.py` 烘焙 `atlas_classic_512x256.png` + 生成 `noise_workshop_128.png`（RGB 三通道）→ 在 `#F1E8D8` 浅底检验图过审。
   - **Step 1B（Shader + 导演升级）**：将公共 Shader 切预乘混合 + 新增 `vfx-glaze-sheen.effect` + 极坐标 `vfx-ring-polar.effect`；扩展 `vfx-pool-runner`（固定尺寸环、丝带池、3D 翻滚）与 `powerup-gpu-fx`（器物化三拍）+ 8 份 `.plist` 调参。
   - **Step 1C（VfxLab v2 实机评审）**：升级 `VfxLabController`（三底色 + 真实珠面联动 + A/B 对照 + 3 套连播剧本），在 Cocos 预览中逐项慢放验收。
2. **阶段 2 · 样板锁版后复用到 `window-sakura`（晴窗樱落）**：
   - 沿用同一套预乘 Shader 与 8 格精绘烘焙管线重做 `vfx-sakura`（手绘水彩樱瓣 + 绯粉水彩晕染 + 晴窗樱雨），彻底拉开与默认工坊的差异化。
3. **阶段 3 · M3 全量接线与旧 2D 矢量轨退场**：
   - 与 `WXG-T-1458` 坐标锚定收口汇合，将玩法层 8 类事件全切 GPU 导演，下线旧 2D 矢量圆环/火柴棒烟花代码路径。

### 6.4 VfxLab 黄金样板验收清单（Gate）

- [ ] **浅底显色门**：在 `#F1E8D8` 暖米棉纸底色下，落豆、4 道具、单色齐备、烫熨、通关全流程**无一处发白糊团**，色彩层次清晰通透。
- [ ] **0.25x 慢放质感门**：慢放观察落豆金箔、熨贴片水彩蒸汽、扫豆刷丝带、定格沙漏青瓷冰裂波、通关双面金箔翻滚，均无硬锯齿、无暴力拉伸马赛克、无黑边。
- [ ] **A/B 压倒性优势门**：开启 VfxLab 的 A/B 切换对比旧版 Additive 占位，肉眼观感跨代提升。
- [ ] **性能稳帧门**：`12 次/s` 雪崩压测下 `DC ≤ 3`、活跃粒子不越界、T3→T0 四档切换无报错且 T0 依然耐看。

---

## 7. 已拍板决策记录（2026-12-28 用户确认）

| # | 决策项 | 拍板结果 | 落盘口径 |
|---|---|---|---|
| **D1** | 合图规格与预算 | ✅ **同意升级 `512×256`（8 格）** | `atlas_classic_512x256.png`（4×2 × `128×128`，8-bit 量化 PNG），`vfx-classic` 总包预算调优为 `≤ 48 KB`（硬上限 `60 KB` 不变）；保留原 4 象限键向后兼容 |
| **D2** | 通关高潮基调（`victory-finale`） | ✅ **选项 1 · 纯粹「工坊装裱仪式」** | 顶部暖黄射灯光锥 + 成品画 `vfx-glaze-sheen` 璀璨釉面扫光 + 双侧 3D 双面折光金箔礼带优雅飘落 + 丁达尔浮尘（彻底告别传统烟花） |
| **D3** | 三花店猫微彩蛋 | ✅ **需要** | 独立轻量 `cat_paw_64.png`（≤ 2 KB），在 Lv4 Fever 爆发与通关装裱瞬间极克制轻闪，支持 `VfxLab` 开关验证与无障碍自动静退 |
