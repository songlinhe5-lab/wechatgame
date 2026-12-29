# Spec — 《千面拼豆》光效 v1.1 重做 Wave 3：烫豆/过关爽感仪式重做、Shader/合图/LUT/plist 美学升级与 VfxLab 3×3×3

- **Feature**: `beads-vfx-v11-wave3-finale-and-assets`
- **Task ID**: `WXG-T-1471`
- **Target**: `games/beads`（公共 Shader + 双主题 8 格合图/LUT/12 份 `.plist` + GPU 导演编排 + 2D 烫豆/跳分精修 + VfxLab 3×3×3）
- **Orchestration Mode**: 跨域编排子包（Wave 3 / 共 3 波，方案 B + 爽感仪式感，基于真机录屏 `SVID_20261229_134653_1.mp4` 全量实拍复盘定稿）
- **Base Commit**: `242732dce71a1fbd6a8361decc6948521d49639a`（承接工作树内已二次盲审 PASS 的 Wave 2 `WXG-T-1470`，待 Wave 3 联审实机通过后统一结单入库）
- **Authoritative Sources**:
  - `games/beads/design/art/specs/vfx-design-principles.md`（v1.1，§2 / §3.2 / §3.5 / §6 / §8 / §9 第 7 项）
  - `games/beads/src/config/vfx-theme-manifest.ts`（`VFX_THEME_BUNDLE_BUDGET_BYTES`：`classic ≤ 52KB` / `window-sakura ≤ 50KB` / `hardCap 60KB`）
  - 知识库必读：`K-045`（脏工作树隔离）、`K-243`（存量红只报不修）、`K-258`（池槽全字段复位）、`K-261`（软渐隐 RGBA 资产严禁无抖动粗糙量化引发同心色带）

## 上下文读取预算声明（`WXG-T-1400`）

执行端必读文件总估算约 **24k tokens**（远低于 60k 阈值）：
- `games/beads/cocos/assets/bundles/vfx-common/effects/{vfx-glaze-sheen,vfx-ring-dissolve}.effect`（244L，~4.2k tok）
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（314L，~6.5k tok）
- `games/beads/src/view/vfx-event-coords.ts`（L180–262，~1.2k tok）
- `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`（L1–160，~3.2k tok）
- `games/beads/src/view/play-page/draw-combo-vfx.ts`（L470–515，~0.8k tok）
- `tools/scripts/{gen-vfx-sakura-atlas8,patch-vfx-classic-ribbon,gen-vfx-lut-ramp}.py`（~4.5k tok）
- `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`（L1–220，~3.5k tok）

---

## §1 真机实拍缺陷基线与本单目标（方案 B · 爽感仪式感）

基于 3 分 35 秒真机录屏（`SVID_20261229_134653_1.mp4`）逐帧审计，本单一次根治全部 8 项实拍视觉痛点并完成 v1.1 Wave 3 资产与 `VfxLab` 收官：

1. **根治过关“巨型橙红煎蛋”与“白激光劈结算弹窗”（P0）**：
   - 删除 `victory-finale` 顶部 `637×460px` 巨型 `softGlow` 橙球（实拍 `213.63s`）；
   - 删除 `victory-finale` 在 `VfxLayer_Overlay` 压过结算木牌的 2 次全盘 `sheen` 与 `rim`（实拍 `213.96s–214.30s`）；
   - 重做为**弹窗外圈礼花绽放（避开中间木牌文字区）**：左右两侧+顶拱彩带礼花炮（16 枚高饱和折光彩带与星芒）+ 预乘礼花粒子 + 结算卡右上角轻灵三花猫爪微章。
2. **重做烫豆（`iron-finale`）为「爽感仪式感」三拍（P0）**：
   - 修复 Wave 2 相机淡出在 `snapFinale` 回全景瞬间误杀 `iron-finale` Stage 1/2 的联动缺陷（`snap.waveProgress > 0` 期间豁免 `VFX_LC_CAMERA_FADE`）；
   - 2D 侧（`overlays-finale.ts`）在 `gpuVfxActive === true` 时收敛死白助烫纸透明度并**退让僵硬的 2D `ironBandQuad` 褐色斜棍**，把热浪推进与蒸汽全权交给 GPU；
   - Shader `vfx-glaze-sheen.effect` **彻底移除两条刺眼激光白刀（`razor`+`subRidge`）**，改写为**单道宽柔暖金丝绒热浪釉光**（含 fBM 热流微颤与圆角/椭圆柔边羽化，绝不切出方形硬框边界）；
   - GPU `iron-finale` 三拍升级为**爽感仪式感**：Stage 1 饱满暖金热浪推进 + 暖琥珀盘缘流光 + 首批热汽；Stage 2 丰盈蓬松向上翻涌的暖白云团蒸汽（Quad 10 朵体积感云团 + `iron-steam.plist` 升级为 `38→96px` 向上膨大预乘蒸汽）；Stage 3 柔和暖金收光 + 8 枚错峰脆亮四角星芒绕成品边缘闪耀。
3. **重制双主题 8 格合图（`512×256`）与 1D LUT（`64×4`）（P1）**：
   - 彻底消除 `atlas_classic_512x256.png` `softGlow` 的橙白同心煎蛋色带与 `steamPuff` 几乎隐形的淡边问题；
   - 彻底消除 `atlas_sakura_512x256.png` 8 格全量色带阶梯与 `ribbonBrush` 中轴青色断缝；
   - 全部 8 格严守 **≥ 4px 四周全透明安全边 + RGB 外溢 + 平滑无阶梯量化**，且 `vfx-classic ≤ 52 KB`、`vfx-sakura ≤ 50 KB`；
   - 升级 `gen-vfx-lut-ramp.py` 深化 Row 0 环外承色与 Row 3 终幕金/樱高光色带。
4. **全量 12 份 `.plist` 统一预乘混合（§6.1）与参数调优（P1）**：
   - 双主题共 12 份 `.plist` 全部将 `blendFuncSource` / `blendFuncDestination` 由旧 Additive `770 / 1` 统一改为预乘 **`1 / 771`**；
   - 重调 `iron-steam.plist`（`38→96px` 向上蓬松翻涌）、`victory-finale.plist`（外圈/顶拱礼花喷射）、`color-wave.plist`（鲜明单色齐备星芒爆发）。
5. **精修日常 4 项对局观感（P1）**：
   - **飞豆拖尾**：解除放大盘面下 `bw0` 被 `34px` 硬封顶导致的铅笔细线问题（改为 `Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul`），头光核 `softGlow` 降噪为 `peakAlpha = 0.62` 消除“白灯珠雾团”；
   - **落点与连击环**：软化 `vfx-ring-dissolve.effect`（加宽有机承色带、降低死白内锋占比、强化 fBM 边缘自然溶解），消除“CAD 细白圆圈”感；`combo` 环收敛至 `cell * 2.4` / `peakAlpha = 0.45` 防套住木牌文字；
   - **单色齐备（`color-wave`）**：增强为清晰可感的珠色丝绒扫光 + 珠色极坐标环 + 6 枚径向珠色星芒，让玩家一眼感知某色已齐；
   - **2D 连击跳分可读性**：`draw-combo-vfx.ts` 跳分 `+pts` 字号 `20 → 22` 并加 1px 深色投影，解决深绿/深棕豆面上 `+4250` 难辨问题。
6. **升级 `VfxLab` 满足 v1.1 §8 3×3×3 验收矩阵（P2）**：
   - 在 `vfx-lab-controller.ts` 补充**三极端豆色循环切换**（纯黑 `#1C1C22` / 纯白 `#FBFBF8` / 饱和红 `#D9483B`），并将剧本 A/B/C 升级对齐 v1.1 §8（A 高频连点、B 20 颗满批并发、C 连击+道具+单色+烫豆+过关终幕）。

---

## §2 架构红线与既有约束

1. **零新增 `src/` 与 `scripts/` `.ts` 文件**（防 L1 `.meta` 债）；Python 生成脚本放 `tools/scripts/`。
2. **严守三模块行数红线**：
   - `vfx-pool-runner.ts` **≤ 320 行**（当前 314L）
   - `vfx-director.ts` **≤ 260 行**（当前 254L，本单无需改动）
   - `vfx-theme-loader.ts` **≤ 280 行**（当前 269L，本单无需改动）
3. **包体硬预算**：`vfx-classic ≤ 52 KB`（`53248 B`）、`vfx-sakura ≤ 50 KB`（`51200 B`），单主题均严守 `≤ 60 KB` `hardCap`；不新增 `.meta`，仅原地覆写已有 PNG 与 `.plist`。
4. **Cocos Shader & 壳层硬规**：所有 `.effect` 保持 `blendSrc: one` / `blendDst: one_minus_src_alpha`、零 `cc_spriteTexture`、`vfx-ring-lite` 零 `texture()`；所有 Python/TS 脚本零 `Math.random()` / 零伪随机、零 `.js` 后缀（Cocos 脚本）、零裸 `wx.`/`tt.`、零硬编码主题 ID（`themeId === 'classic'` 等）。
5. **K-045 / K-243 工作树隔离**：严禁触碰/还原/暂存仓内既有无关脏文件，并保留工作树内已盲审 PASS 的 `WXG-T-1470` 改动。

---

## §3 接口、资产与数值契约

### 3.1 两个公共 Shader 升级（`games/beads/cocos/assets/bundles/vfx-common/effects/`）

1. **`vfx-glaze-sheen.effect`**（彻底去双白激光刀 → 宽柔暖金丝绒热浪）：
   - 保持现有 uniform 与 `properties` 签名（`tintColor` / `sheenParams` / `styleParams` / `noiseTexture`）与预乘 `one / one_minus_src_alpha` 混合不变；
   - 默认参数更新：`sheenParams: [-1.0, 0.36, 0.62, 0.0]`、`styleParams: [0.30, 0.28, 0.14, 0.78]`；
   - 片元逻辑：
     - 移除刺眼双刀 `razor`（`bandW * 0.24`）与 `subRidge`（`bandW * 0.14`），改用**单道宽柔钟形热浪** `wave = exp(-pow(d / (bandW * 0.58), 2.0))` + 柔光中心带 `core = exp(-pow(d / (bandW * 0.28), 2.0))` + `noiseRgb.r` 有机热浪扰动；
     - 边界羽化由直框升级为**圆角柔边 + 椭圆衰减** `edgeFade = boxFade * (1.0 - smoothstep(0.72, 1.06, length((v_uv - vec2(0.5)) * 2.0)))`，彻底消除超出异形拼豆轮廓的方形裁切硬边；
     - 降低 `em` 自发光（`mix(0.06, clamp(styleParams.x, 0.0, 0.55), core)`），保持温暖奶油金而非刺眼白光。
2. **`vfx-ring-dissolve.effect`**（消除 CAD 细白圆圈 → 温润有机工坊波纹）：
   - 保持现有 uniform/properties（含 `lutTexture`/`lutParams`）与预乘混合不变；
   - 默认参数更新：`ringParams: [-1.0, 0.20, 0.085, 0.62]`、`styleParams: [0.0, 0.28, 0.22, 0.0]`、`lutParams: [0.0, 0.125, 0.375, 0.90]`；
   - 片元逻辑：加大极坐标 fBM 边缘自然起伏（`radialJitter = (noiseRgb.r - 0.5) * 0.11 * dissolveStrength`），降低内锋纯白混合比例（`mix(baseTint, vec3(1.0, 0.96, 0.86), 0.48)` 而非旧 `0.75`），`innerFilament` 混合权重由 `0.85` 降至 `0.55`，让环体呈现温暖饱满的材质承色。

### 3.2 双主题 8 格合图、1D LUT 与 12 份 `.plist` 资产重制

1. **双主题 8 格合图（`512×256`，每格 `128×128`，四周 `≥ 4px` 绝对透明 + RGB 外溢）**：
   - 更新 `tools/scripts/gen-vfx-sakura-atlas8.py`（重绘 `atlas_sakura_512x256.png`）与新增确定性脚本 `tools/scripts/patch-vfx-classic-atlas8.py`（仅重绘 `atlas_classic_512x256.png` 中有缺陷的 4 格：`softGlow`、`steamPuff`、`ribbonBrush`、`foilRibbon`，**逐像素保留**已有精美手绘的 `primarySprite` 金箔、`secondarySprite` 木刨花、`sparkle` 四角星、`frostCrystal` 青瓷冰晶！）；
   - **`softGlow`（格 0）**：纯白至柔和暖奶白/樱奶白的平滑高斯径向衰减（`exp(-r^2 * 3.8) * (1 - smoothstep(0.70, 0.95, r))`），**零同心橙色煎蛋环**；
   - **`steamPuff`（格 4）**：6 瓣蓬松体积云团（底部带柔和暖灰/樱灰体积阴影 + 顶部亮暖白高光），在浅纸/冷紫/深木底上均呈现清晰立体的蓬松蒸汽质感；
   - **`ribbonBrush`（格 5）**：水平柔和渐隐（`|u| ∈ [0.74, 0.94]`）、垂直饱满覆盖 `52%–62%`（守 `vfx-v11-visual-polish.test.ts` `[48%, 68%]` 断言），**彻底消除樱花中轴青色断缝与色带阶梯**；
   - **`foilRibbon`（格 7）**：高饱和立体折光缎带/花笺彩带（Classic 暖金箔亮色、Sakura 樱红+香槟金双色），无竖向量化条纹；
   - **量化纪律（守 K-261）**：使用平滑抖动量化（`Dither.FLOYDSTEINBERG` 或按需 `MEDIANCUT`/`MAXCOVERAGE` + 4px 透明边强制归零校验），确保零明显同心色带且整包严守 **`vfx-classic ≤ 52 KB`、`vfx-sakura ≤ 50 KB`**。
2. **1D LUT 色带（`tools/scripts/gen-vfx-lut-ramp.py`）**：
   - 保持 `64×4` 8-bit RGBA ≤ 1536B；加深双主题 Row 0（环外承色更饱和，防浅底泛白）与 Row 3（终幕高光更温暖通透）。
3. **全量 12 份 `.plist`（`vfx-classic/particles/*.plist` & `vfx-sakura/particles/*.plist`）**：
   - **全部 12 份** `blendFuncSource = 1`、`blendFuncDestination = 771`（对齐预乘管线，守 §6.1）；
   - **`iron-steam.plist`（双主题）**：`duration = 0.65`、`maxParticles = 32`、`emissionRate = 55`、`particleLifespan = 0.72`、`startParticleSize = 38`、`finishParticleSize = 96`（由小蓬松膨大！）、`gravityy = 85`、`speed = 72`、`sourcePositionVariancex = 180`、`sourcePositionVariancey = 45`；
   - **`victory-finale.plist`（双主题）**：`duration = 0.90`、`maxParticles = 64`、`emissionRate = 75`、`particleLifespan = 1.15`、`startParticleSize = 28`、`finishParticleSize = 16`、`gravityy = -210`、`speed = 260`、`sourcePositionVariancex = 260`（向两侧与顶拱散开，避开中央弹窗！）；
   - **`color-wave.plist`（双主题）**：`duration = 0.36`、`maxParticles = 24`、`emissionRate = 80`、`startParticleSize = 24`、`finishParticleSize = 10`、`speed = 155`、`sourcePositionVariancex = 150`、`sourcePositionVariancey = 110`。
   - 保留 `flight-trail.plist` 的 `WXG-T-1466` 尺寸与寿命调优，仅同步其 `blendFuncSource/Destination` 为 `1 / 771`。

### 3.3 GPU 导演编排与相机淡出豁免（`vfx-pool-runner.ts` ≤ 320L & `vfx-event-coords.ts`）

1. **`vfx-event-coords.ts`**：
   - `evaluateVfxLifecycle` 的相机淡出守卫补齐 `&& !(snap.waveProgress > 0)`，确保过关 `snapFinale` 自动回全景缩放期间**绝不误杀** `iron-finale` Stage 1/2/3！
2. **`vfx-pool-runner.ts`（严守 `≤ 320L`）**：
   - **`flight-start`**：`bw0 = Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul`（解除放大态 34px 细线封顶）；头光核 `softGlow` 传 `peakAlpha = 0.62`（尺寸 `cell * 1.05 * mp.flashScale`，消除“白灯珠”）；
   - **`combo`**：`cDiam = Math.round(cell * 2.4)`、`peakAlpha = 0.45`（220ms），避免圆环套住连击木牌文字；
   - **`color-wave`**：在既有珠色 `sheen` + `ring`（`peakAlpha = 0.85`）基础上，补充 6 枚径向扩散珠色 `sparkle`（340ms，复用 `_impactPool`），显著提升单色齐备可感知度；
   - **`iron-finale`（爽感仪式感 3 拍）**：
     - `emitSteam` 增至 `Math.max(6, Math.min(11, Math.round(10 * emitScale)))` 朵，`0.62 → 1.72` 向上蓬松膨大（`780ms`、`132×132`、`peakAlpha = 0.78`）；
     - Stage 1：暖金丝绒 `sheen`（`680ms`、`peakAlpha = 0.85`）+ 暖琥珀 `rim`（`640ms`）+ 4 朵前沿起汽 `steamPuff`；
     - Stage 2：`emitSteam(0, 40)` 丰盈热汽 + 柔和暖光底晕（`peakAlpha = 0.34`，告别过曝）；
     - Stage 3：柔和暖金收光 `sheen`（`420ms`、`peakAlpha = 0.72`）+ **8 枚**绕成品边缘错峰闪烁的暖金 `sparkle`（`46×46`，`420ms`）；
   - **`victory-finale`（零煎蛋、零劈弹窗激光、外圈礼花绽放）**：
     - **彻底删除**顶部 `637×460` 巨型 `softGlow` 煎蛋；
     - **彻底删除**压在结算弹窗上的 `rim` 与 2 次全盘 `sheen`；
     - 保留左右双侧外圈礼花炮（`Math.max(8, Math.min(16, Math.round(16 * emitScale)))` 枚，自 `±designW * 0.44` 向斜上外弧喷射，交替 `foilRibbon`/`primarySprite`/`sparkle`，尺寸 `46–64px`、`peakAlpha = 0.95`）+ 顶拱 6 枚错峰星芒（`y = designH * 0.32..0.42`，位于结算木牌**上方**留白区，绝不压字）+ 三花猫爪微章锚定在结算卡右上外缘（`x = Math.round(designW * 0.34), y = Math.round(designH * 0.16)`）。

### 3.4 2D 烫豆退让与连击跳分精修（`overlays-finale.ts` & `draw-combo-vfx.ts`）

1. **`games/beads/src/view/play-page/draw-grid/overlays-finale.ts`**：
   - 当 `gpuVfxActive === true` 时：
     - Stage 1/2/3 助烫纸透明度降至 `ironState.paperAlpha * 0.42`（轻薄暖纸半透罩，保留“盖纸→揭纸”物理叙事但不糊成死白块）并省去硬黑矩形外描边；
     - Stage 2 的 2D `ironBandQuad` 三层褐色斜条与 Stage 3 的 2D `woodSheen` 斜条改为 `if (!gpuVfxActive)` 退让给 GPU 丝绒热浪 `sheen`，彻底消灭“褐色僵硬斜棍 + GPU 双轨重叠”；
     - `gpuVfxActive === false`（Canvas2D / T0）保持原有 2D 行为 100% 不变。
2. **`games/beads/src/view/play-page/draw-combo-vfx.ts`**：
   - `FLOW_TOAST_POINTS_FONT_SIZE` 由 `20` 调至 `22`，并在 `+${points}` 绘制前补一条 `y - 1` 的 1px 深色投影（复用 `WOOD_CONTROL_INK.confirmTop`），提升深色豆面下 `+4250` 清晰度。

### 3.5 `VfxLab` 3×3×3 验收矩阵升级（`vfx-lab-controller.ts`）

- 在 `vfx-lab-controller.ts` 新增三极端测试豆色循环表 `EXTREME_BEAD_COLORS`（`纯黑 #1C1C22` / `纯白 #FBFBF8` / `饱和红 #D9483B`）与切换按钮，发射 `flight-start`/`impact`/`color-wave` 时注入所选极端豆色；
- 升级 3 套剧本对齐 v1.1 §8：剧本 A（高频单点连放）、剧本 B（20 颗满批并发含 `TRAY_TO_BOARD` + `BOARD_TO_BOARD`）、剧本 C（Lv3–4 连击 + 道具 + 单色齐备 + 满盘烫熨 3 拍 + 过关外圈礼花）。

---

## §4 文件变更白名单（Hard Whitelist）

### 允许修改（资产、Shader、脚本、源码、测试）
1. `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-glaze-sheen.effect`
2. `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
3. `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
4. `games/beads/cocos/assets/bundles/vfx-classic/lut_ramp_64x4.png`
5. `games/beads/cocos/assets/bundles/vfx-classic/particles/{color-wave,combo-burst,flight-trail,impact,iron-steam,victory-finale}.plist`（6 档）
6. `games/beads/cocos/assets/bundles/vfx-sakura/atlas_sakura_512x256.png`
7. `games/beads/cocos/assets/bundles/vfx-sakura/lut_ramp_64x4.png`
8. `games/beads/cocos/assets/bundles/vfx-sakura/particles/{color-wave,combo-burst,flight-trail,impact,iron-steam,victory-finale}.plist`（6 档）
9. `tools/scripts/gen-vfx-sakura-atlas8.py`、`tools/scripts/gen-vfx-lut-ramp.py`
10. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严守 `≤ 320L`）
11. `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`
12. `games/beads/src/view/vfx-event-coords.ts`（+ Cocos 镜像）
13. `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`（+ Cocos 镜像）
14. `games/beads/src/view/play-page/draw-combo-vfx.ts`（+ Cocos 镜像）
15. `games/beads/tests/vfx-v11-visual-polish.test.ts`（仅同步已追认演进的 `bw0`/`combo`/`impact` 3 条字面量断言）
16. `games/beads/tests/vfx-flight-start-polish.test.ts`（如断言 `blendFuncSource`/`blendFuncDestination` 或保留其余不变）
17. `games/beads/tests/flow-combo-score-and-tray-fix.test.ts`（盲审扩单追认：仅同步 L802 & L808 因 §3.4 `+{points}` 1px 深色投影新增 1 条 `text` 命令导致的计数 `3 → 4`，其余断言不动）

### 允许新增
18. `tools/scripts/patch-vfx-classic-atlas8.py`（确定性无随机重绘 Classic 4 格，保留其余 4 格手绘像素）
19. `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`（≤ 400L 聚焦测试）

### 允许更新（自检与台账）
20. `production/specs/beads-vfx-v11-wave3-finale-and-assets/{checklist,tasks}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`

### 严格禁止触碰
- ⛔ 禁止新增任何 `src/`/`scripts/` `.ts` 文件，禁止手改任何 `.scene`/`.prefab`/`.meta`；
- ⛔ 禁止修改 `vfx-events.ts`、`vfx-theme-manifest.ts`、`vfx-director.ts`、`vfx-theme-loader.ts`、`systems-index.md §3`；
- ⛔ 禁止触碰、暂存或还原仓内既有无关脏文件，并保留工作树中已盲审 PASS 的 `WXG-T-1470` 改动。

---

## §5 Out of Scope

1. 重绘 2D 连击木牌 PNG 位图（`ui_combo_plaque_lv2_bronze_9s.png` 等属独立 UI 美术资产单）。
2. 新增第 3 套光效主题（本单聚焦一期双主题 `classic` + `window-sakura`）。
3. 自动签发 Cocos `.meta`（PNG 尺寸维持 `512×256` 与 `64×4` 不变、`.plist` 路径不变，Cocos 编辑器打开后自动刷新缓存即可）。

---

## §6 验收场景（WHEN / THEN）

- **S1（Shader 质感改造）**：`vfx-glaze-sheen.effect` 无 `razor`/`subRidge` 双白激光项、具备圆角/椭圆柔边羽化与单道宽柔热浪，保持预乘混合且零 `cc_spriteTexture`；`vfx-ring-dissolve.effect` 加宽 `ringWidth >= 0.18`、保留 `lutTexture`/`lutParams` 与预乘混合。
- **S2（双主题合图/LUT/12 份 `.plist` 质量与预算）**：
  - 双主题 `512×256` 8 格合图全部 8 格四周 4px 全透明、`ribbonBrush` 覆盖 `[48%, 68%]`、`softGlow` 径向单调平滑（无橙色同心环）、`steamPuff` 有效像素对比度显著提升；
  - 双主题 12 份 `.plist` 全部满足 `blendFuncSource = 1`、`blendFuncDestination = 771`（0 处遗留 `770/1`），`iron-steam.plist` 满足 `finishParticleSize > startParticleSize`（膨大蒸汽）；
  - 双主题 LUT 为 64×4 8-bit RGBA `≤ 1536B`；整包 `vfx-classic ≤ 52 KB`、`vfx-sakura ≤ 50 KB`。
- **S3（烫豆爽感 3 拍 + 过关零煎蛋零劈弹窗）**：
  - `vfx-pool-runner.ts ≤ 320L`：`victory-finale` 零 `designW * 0.85` 巨型 `softGlow`、零全盘 `sheen`/`rim`、保留双侧礼花+顶拱星芒+右上猫爪；`iron-finale` Stage 1/2/3 含起汽/丰盈蒸汽/8 星芒；`flight-start` `bw0` 上限升至 `52`、`combo` 环收敛至 `cell * 2.4` / `0.45α`、`color-wave` 补 6 枚径向星芒；
  - `evaluateVfxLifecycle` 在 `snap.waveProgress > 0` 期间即使 `camZoom`/`gridLeft`/`gridTop` 变化亦不返回 `VFX_LC_CAMERA_FADE`。
- **S4（2D 烫豆退让与跳分投影）**：
  - `drawPlayPage(..., { gpuPowerupVfxActive: true })` 在烫豆 Stage 2/3 时严格跳过 2D `ironBandQuad` 褐色斜条与 `woodSheen` 斜条，且 `gpuPowerupVfxActive: false` 保持原样；
  - `drawComboVfx` 对 `points > 0` 发射 2 条 `+{points}` 命令（1px 深影 + 主体，字号基数 22）。
- **S5（VfxLab 3×3×3 与全量静态门禁）**：
  - `vfx-lab-controller.ts` 包含 3 极端豆色循环与 20 颗满批/烫豆过关剧本，零 `Math.random`/零 `.js` 后缀；
  - `framework:sync:check`、`check:es5spread`、`check:tasks`、`check:arch`（本单 0 新增违例）及全部 15 套 VFX/连击单测全绿。
