# Spec: 《千面拼豆》午后工坊 VfxLab 黄金样板升级 (`beads-vfx-workshop-classic-lab`)

- **Feature**: `beads-vfx-workshop-classic-lab`
- **Task ID**: `WXG-T-1460`（注：遵循 K-045 防并发工作树串染，本 Spec 创建阶段暂不修改 `production/TASKS.md`；执行端开工前请先核对 `production/TASKS.md` 确认 `WXG-T-1460` 未被占用后再登记）
- **Base Commit**: `1d4d3bc00`（M2 现网基线；注意当前工作树已有同主题前置 WIP 改动，详见 §1.2）
- **Authoritative Sources**:
  - 设计定稿：`games/beads/design/proposals/2026-12-28-vfx-workshop-classic-upgrade-design.md`（v1.1，已锁定 D1–D3）
  - VFX 主题清单：`games/beads/src/config/vfx-theme-manifest.ts`
  - VFX 事件与画质契约：`games/beads/src/config/vfx-events.ts`
  - 烘焙脚本：`tools/scripts/bake-vfx-atlas.py`
  - 主题加载器：`games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`
- **Status**: Ready for Execution

## 上下文读取预算声明

执行端仅需读取以下核心文件即可完成全部开发与自测，禁止泛读无关玩法模块或 M3 目录：
1. 本目录 `spec.md`、`tasks.md`、`checklist.md`
2. 设计定稿 `games/beads/design/proposals/2026-12-28-vfx-workshop-classic-upgrade-design.md`（§3–§6）
3. `games/beads/src/config/vfx-theme-manifest.ts` 与 `games/beads/src/config/vfx-events.ts`
4. `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`（只读核对接口）
5. 本次待改 4 个运行时文件：`vfx-pool-runner.ts`、`powerup-gpu-fx.ts`、`vfx-director.ts`、`vfx-lab-controller.ts` 与 `vfx-classic/theme-manifest.json`
6. `tools/scripts/bake-vfx-atlas.py`（执行 Step 1A 烘焙命令）

---

## 1. Why & 现网基线盘点

### 1.1 问题背景与已锁定决策（D1–D3）
M2 基线（`1d4d3bc00`）中的 `vfx-classic/atlas_256.png` 是纯数学绘制的极淡黄点/六边形/椭圆，叠加纯 Additive 混合到《千面拼豆》真实对局的 `#F1E8D8` 暖米棉纸浅底后发生严重过曝发白，缺乏手绘工坊器物质感；扩散环通过 `setScale(1.4 → 9.6)` 拉伸导致锯齿发糊；4 件道具演出缺少器物三拍节奏与连续丝带拖尾。

项目方已正式拍板以下 3 项核心决策：
- **D1（合图规格）**：`vfx-classic` 从 `256×256`（4 格）升级为 `512×256`（8 格，8-bit 量化 PNG），整包目标 `≤ 48 KB`（硬上限 `60 KB`），同时保留 `atlas_256.png` 兼容回退。
- **D2（通关高潮基调 `victory-finale`）**：采用**选项 1 — 纯粹「工坊装裱仪式」**：暖黄射灯光锥 + `vfx-glaze-sheen` 成品画釉面扫光 + 双侧 3D 翻滚折光烫金礼带（`foilRibbon`）与金箔（`primarySprite`）飘落 + 丁达尔浮尘；**不叠加礼花**。
- **D3（三花店猫微彩蛋）**：在 **Lv4 Fever 爆发瞬间（280ms）** 与 **`victory-finale`（360ms）** 叠加一枚极克制的暖橘小猫肉垫微光印记（`cat_paw_64.png`，`≤ 2.5 KB`），提供独立可开关控制，零对局遮挡。

### 1.2 工作树基线盘点（严禁重复造轮子）
截至本 Spec 编写时，以下前置基建**已在当前工作树就位**，执行端只需核验并直接复用，**不得重写或回退**：
- **5 个预乘混合（`one / one_minus_src_alpha`）公共 Shader**（`games/beads/cocos/assets/bundles/vfx-common/effects/`）：
  - `vfx-particle-add.effect`（`glowParams = (brightness, coreEmissive, edgeEmissive, legacyAdditive)`）
  - `vfx-ring-dissolve.effect`（极坐标 UV + `ringParams` + `styleParams`，支持暖金/霜纹双模与 `legacyAdditive`）
  - `vfx-ring-lite.effect`（零贴图采样，预乘混合，`ringParams.w = legacyAdditive`）
  - `vfx-rim-flow.effect`（`flowParams` + `styleParams`，支持暖金/霜纹与 `legacyAdditive`）
  - `vfx-glaze-sheen.effect`（含 `.meta`，45° 双峰陶瓷/烤釉斜向扫光，`sheenParams` + `styleParams` + `noiseTexture`）
- **RGB 三通道噪声包**：`games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png`（及 `tools/scripts/gen-vfx-noise.mjs`，已原位升级为 R 柔雾 fBM / G Worley 冰裂纹 / B 棉纸高频肌理）。
- **离线烘焙工具**：`tools/scripts/bake-vfx-atlas.py`（支持黒底光效表 + 白底器物表 + 猫爪印记自动抠图防黑边、8-bit 量化、输出 `atlas_classic_512x256.png` / `atlas_256.png` / `cat_paw_64.png` 与三底色 `ΔE` 对比度预览图）。
- **配置与加载器底座**：
  - `games/beads/src/config/vfx-theme-manifest.ts`（含 `VfxAtlas8Slot`、`VFX_ATLAS_8_WIDTH_PX = 512`、`VFX_ATLAS_8_HEIGHT_PX = 256`、`VFX_ATLAS_8_SLOTS`、`VFX_THEME_BUNDLE_BUDGET_BYTES`、`DEFAULT_CLASSIC_MANIFEST` 已含 `atlas8Path` / `catPawPath` 与浅底深金配色）
  - `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`（已暴露 `VfxSlotMatKind = 'ring' | 'ringFrost' | 'rim' | 'rimFrost' | 'sheen' | 'particle'`、7 套材质、`frameForSlot(slot)`、`selectMaterial(matKind, useLite)`、`setLegacyAdditiveMode(enabled)` 与 `legacyAdditiveMode`）

### 1.3 本 Spec 要闭环的核心缺口
1. **Step 1A（美术烘焙与主题清单）**：产出 3 张 AI 精绘源图并经 `bake-vfx-atlas.py` 烘焙落盘 `atlas_classic_512x256.png`、`atlas_256.png`、`cat_paw_64.png`，同步更新 `vfx-classic/theme-manifest.json`。
2. **Step 1B（运行时三拍编排与丝带池）**：升级 `vfx-pool-runner.ts`、`powerup-gpu-fx.ts`、`vfx-director.ts`，打通 8 格槽位、固定尺寸极坐标扩散环、24 槽贝塞尔丝带拖尾池、粒子旋转与 3D 翻滚阻尼、4 道具三拍器物化、8 事件演出（含 D2 装裱高潮与 D3 猫爪印记）及 `beadStyle` 珠面材质微联动。
3. **Step 1C（VfxLab v2 黄金样板验收台）**：升级 `vfx-lab-controller.ts`，切回 `#F1E8D8` 暖米棉纸默认真机底（支持暖米/冷紫灰/深木三切）、接入 4 款珠面材质挤压联动、新增「旧版 Additive ⇄ 新版午后工坊」A/B 切换、`CatPaw` 开关与 3 套连播剧本钮。
4. **Step 1D（契约单测与编辑器验收）**：新增 `games/beads/tests/vfx-workshop-classic-lab.test.ts` 验证包体、清单、槽位、预算与静态红线；完成 Cocos 编辑器 `.meta` 自动签发与 VfxLab 视觉验收。

---

## 2. What Changes

### Track 1：AI 精绘源图、离线烘焙与 `vfx-classic` 清单更新（Step 1A）
1. 在 `games/beads/design/art/vfx-src/classic/` 产出 3 张高分辨率手绘源图：
   - `luminous_2x2.png`（纯黑底 `#000000` 2×2：左上 `softGlow` 暖金柔光晕、右上 `sparkle` 锐利菱形星芒、左下 `steamPuff` 手绘水彩热汽云团、右下 `ribbonBrush` 麦穗流光丝带笔触）
   - `craft_2x2.png`（纯白底 `#FFFFFF` 2×2：左上 `primarySprite` 手绘不规则烫金金箔片、右上 `secondarySprite` 温润樱木花瓣/木屑、左下 `frostCrystal` 青瓷六棱冰晶、右下 `foilRibbon` 3D 双面折光烫金礼带）
   - `cat_paw.png`（纯白底 `#FFFFFF` 单件：极简暖橘三花店猫小肉垫微光印记）
2. 运行 `python3 tools/scripts/bake-vfx-atlas.py` 生成：
   - `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`（512×256，8-bit 量化）
   - `games/beads/cocos/assets/bundles/vfx-classic/atlas_256.png`（256×256 兼容合图，刷新为新版 4 格精绘）
   - `games/beads/cocos/assets/bundles/vfx-classic/cat_paw_64.png`（64×64，≤ 2.5 KB）
   - `games/beads/design/art/vfx-src/classic/preview_3bg.png`（暖米 `#F1E8D8` / 冷紫灰 `#ECEAF3` / 深木 `#36261C` 三底色预览图，用于人工复核与 ΔE 留档）
3. 更新 `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`，补齐 `atlas8Path: "atlas_classic_512x256"`、`catPawPath: "cat_paw_64"` 及与 `DEFAULT_CLASSIC_MANIFEST` 对齐的浅底深金色彩与轮廓参数。

### Track 2：8 格粒子池、24 槽贝塞尔丝带池与三拍器物化编排（Step 1B）
1. **`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`**：
   - 将粒子槽位从旧 4 象限升级为 `VfxAtlas8Slot | 'catPaw' | 'white'`，通过 `VfxThemeLoader.frameForSlot()` 获取对应 `SpriteFrame`（4 格资源下自动无报错回退）。
   - **固定尺寸极坐标扩散环**：扩散环使用固定节点尺寸（例如 `320×320` 或按目标最大直径一次性设 `UITransform`），不再在帧更新中对 `node.setScale(1.4 → 9.6)` 做巨幅缩放；半径扩张与溶解仅由 `vfx-ring-dissolve` / `vfx-ring-lite` 的 `u_progress` 与 `ringParams` 驱动。
   - **新增 24 槽连续贝塞尔丝带拖尾池（`RibbonPool`）**：
     - 预分配 24 个固定节点（复用 `ribbonBrush` 槽位与 `matParticle` 预乘材质，1 个 DrawCall 合批，零运行期 `new`）；
     - 支持 6–8 段沿二次贝塞尔曲线连续采样发射，段间按切线自动旋转、首尾宽细与透明度渐变，专供扫豆刷三束麦穗弧扫、沙漏青瓷彗星轨迹及 Lv3+ 连击拖尾使用。
   - **粒子动力学与缓动升级**：支持 `easeOutCubic` / `easeOutExpo` 速度阻尼、角速度 `rotSpeed`、3D 纸片/礼带翻滚投影（`scaleY = Math.max(0.2, Math.abs(Math.cos(flipPhase)))`），全程使用确定性 PRNG（零 `Math.random()`）。
   - **8 个常规事件三拍升级**：
     - `bead-place` / `bead-batch-place`：依据可选 `beadStyle`（`facet-4` / `jelly` / `pearl` / `celadon-crackle`）微调星芒比例、柔光色偏与釉面微闪；
     - `combo-tier-up`：Lv1–Lv4 阶梯升级，Lv4 Fever 爆发在启用猫爪彩蛋时于安全偏置位叠加 280ms 极克制 `catPaw` 暖橘微光印记；
     - `row-or-region-clear` / `board-clear`：斜向 `vfx-glaze-sheen` 釉面扫光 + `primarySprite`/`secondarySprite` 纸片翻滚；
     - `victory-finale`（D2 选项 1）：严格执行「工坊装裱仪式」——暖黄柔光射灯光锥 + `vfx-glaze-sheen` 成品画釉面扫光 + 双侧 `foilRibbon` & `primarySprite` 3D 翻滚飘落 + 丁达尔浮尘 + 可选 360ms `catPaw` 肉垫微光印记；**严禁生成礼花爆裂**。
2. **`games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`**：
   - 将 `PowerupMatKind` 扩展并与 `VfxSlotMatKind` 对齐（支持 `'ring' | 'ringFrost' | 'rim' | 'rimFrost' | 'sheen' | 'particle'`），同时支持请求 `RibbonPool` 贝塞尔丝带段。
   - 4 件道具全部按真实手作三拍重构：
     - **熨贴片（Iron）**：热压预兆光晕 → 固定尺寸极坐标暖金热波 + `vfx-glaze-sheen` 烤釉扫光 → 多簇手绘水彩 `steamPuff` 缓升消散；
     - **抖豆筛（Sieve）**：竹筛轻震起势 → 双重交错极坐标竹金扩散环 → `secondarySprite` 樱木屑与 `primarySprite` 金箔 3D 翻滚落定；
     - **扫豆刷（Brush）**：起手微闪 → 3 束 `ribbonBrush` 6–8 段贝塞尔麦穗弧扫丝带（走 24 槽丝带池）→ 尾端 `sparkle` 星芒轻收；
     - **定格沙漏（Hourglass）**：青瓷彗星弧线降落（丝带池 + `frostCrystal`）→ 抵顶触发固定尺寸 `ringFrost`（G 通道 Worley 冰裂纹）+ `rimFrost` 霜纹流光 → `frostCrystal` 冰晶漂浮悬停。
3. **`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`**：
   - 透传并暴露 A/B 对照与彩蛋控制接口：
     - `setLegacyAdditiveMode(enabled: boolean): void` & `get legacyAdditiveMode(): boolean`
     - `setCatPawEasterEggEnabled(enabled: boolean): void` & `get catPawEasterEggEnabled(): boolean`
   - 在落豆 / 事件载荷中支持可选 `beadStyle?: string`（兼容现有调用方，不破坏已有 `BeadsVfxEventPayload` 必选字段）。

### Track 3：VfxLab v2 黄金样板验收台（Step 1C）
升级 `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`：
1. **三底色切换（默认真机暖米底）**：默认背景改为 `#F1E8D8`（暖米棉纸），提供一键循环切换：`暖米棉纸 #F1E8D8` → `冷紫灰 #ECEAF3` → `深木工坊 #36261C`。
2. **珠面材质联动测试区**：提供 4 款珠面材质切换（`facet-4` 切面晶豆、`jelly` 果冻透豆、`pearl` 珠光温润豆、`celadon-crackle` 青瓷开片豆），点击画布落豆时执行真实微挤压动画（squash & stretch）并把 `beadStyle` 传入 `director` 触发对应材质光泽/星闪联动。
3. **A/B 实时对照钮**：一键切换「新版午后工坊（预乘 Uber Blending）」⇄「旧版 Additive（legacyAdditive = 1.0）」，用于同屏同参数直观对比浅底显色差异。
4. **猫爪彩蛋开关钮**：一键开关 `CatPaw: ON / OFF`，实时控制 Lv4 与 `victory-finale` 的三花店猫肉垫微光印记。
5. **3 套沉浸连播剧本钮**：
   - `剧本 A · 手作日常`：连续落豆（含材质切换）→ Lv1→Lv4 连击爆发（触发猫爪彩蛋）→ 区域完成釉面扫光；
   - `剧本 B · 四器连展`：按间隔依次完整演示 熨贴片 → 抖豆筛 → 扫豆刷 → 定格沙漏 三拍演出；
   - `剧本 C · 装裱高潮`：模拟最后 3 颗收官落豆 → 整板完成 → `victory-finale` 工坊装裱仪式（射灯光锥 + 釉面扫光 + 双侧 3D 烫金礼带 + 猫爪印记）。
6. **扩展 HUD 监控条**：实时显示当前 `底色`、`渲染模式(Workshop/LegacyAdd)`、`画质档(T3~T0)`、`倍速(1.0x/0.5x/0.25x)`、`CatPaw(ON/OFF)`、`珠面(beadStyle)`、活跃粒子/丝带/环槽位数与总触发计数。

### Track 4：自动化契约单测与静态红线门禁（Step 1D）
新增 `games/beads/tests/vfx-workshop-classic-lab.test.ts`（单文件 `≤ 400` 行）：
1. 校验 `vfx-classic` 资源完整存在：`atlas_classic_512x256.png`（PNG 头宽 512 高 256）、`atlas_256.png`（宽 256 高 256）、`cat_paw_64.png`（宽 64 高 64 且 `≤ 2.5 KB`）。
2. 校验 `vfx-classic` 全目录（不含 `.meta`）总包体 `≤ 48 KB`（目标）且严格 `< 60 KB`（硬顶）。
3. 校验 `vfx-classic/theme-manifest.json` 字段与 `DEFAULT_CLASSIC_MANIFEST` 一致（含 `atlas8Path`、`catPawPath`、非纯白/非旧淡黄配色）。
4. 源码静态红线扫描：`vfx-pool-runner.ts`、`powerup-gpu-fx.ts`、`vfx-director.ts`、`vfx-lab-controller.ts` 中禁止出现 `Math.random(`、禁止出现相对路径 `.js` 后缀 import、禁止扩散环仍存在 `endScale` 超过 `2.0` 的暴力放大拉伸；验证 `vfx-pool-runner.ts` 声明了 24 槽丝带池与 `catPaw` 彩蛋逻辑、`vfx-lab-controller.ts` 默认底色包含 `241, 232, 216`（`#F1E8D8`）且具备 A/B 与 3 套剧本入口。

---

## 3. 接口、数据与数值契约

### 3.1 `vfx-classic/theme-manifest.json` 契约
```json
{
  "themeId": "classic",
  "atlasPath": "atlas_256",
  "atlas8Path": "atlas_classic_512x256",
  "catPawPath": "cat_paw_64",
  "ringProfile": {
    "tintHex": "#D99438",
    "softness": 0.14,
    "ringWidth": 0.085,
    "dissolveStrength": 0.24
  },
  "rimProfile": {
    "tintHex": "#D98E34",
    "secondaryHex": "#FFF6E2",
    "flowSpeed": 1.35,
    "intensity": 1.15
  }
}
```
> 其余既有字段（如 `version`、`palette`、`quadrants` 等）保持与 `VfxThemeManifest` 类型定义兼容，不删减必选键。

### 3.2 `BeadsVfxDirector` 新增公开方法契约
```ts
// games/beads/cocos/assets/scripts/vfx/vfx-director.ts
setLegacyAdditiveMode(enabled: boolean): void;
get legacyAdditiveMode(): boolean;
setCatPawEasterEggEnabled(enabled: boolean): void;
get catPawEasterEggEnabled(): boolean;
```
- `setLegacyAdditiveMode(enabled)` 透传至 `this._loader.setLegacyAdditiveMode(enabled)`，即时刷新所有已加载材质的 `legacyAdditive` uniform，无需重启场景或重新加载 bundle。
- `setCatPawEasterEggEnabled(enabled)` 透传至 `this._runner.setCatPawEasterEggEnabled(enabled)`，默认 `true`。

### 3.3 `VfxPoolRunner` 池容与预算契约
| 池类型 | 槽位上限 | 材质 / DrawCall 策略 | 帧更新约束 |
| --- | --- | --- | --- |
| 粒子池（ParticlePool） | 维持现有预算（T3 满载、T2 75%、T1 50%、T0 0） | 复用 `matParticle` + `atlas_classic_512x256`（8 格），单 DrawCall 合批 | 零 `new` / 零临时对象 / 确定性 PRNG |
| 贝塞尔丝带池（RibbonPool） | **24 槽**（T3: 24, T2: 18, T1: 12, T0: 0） | 复用 `matParticle` + `ribbonBrush` 槽位，与粒子同图集合批 | 预分配节点与状态数组，6–8 段/束 |
| 扩散环池（RingPool） | 维持预分配槽位 | `ring`（`matDissolve`）/ `ringFrost`（`matRingFrost`）/ T1 `matLite` | **固定节点尺寸**，仅驱动 `u_progress`，禁用 `setScale(1.4→9.6)` |
| 釉面扫光 / 边框池（Sheen/Rim） | 维持预分配槽位 | `sheen`（`matGlazeSheen`）/ `rim`（`matRimFlow`）/ `rimFrost`（`matRimFrost`） | 仅驱动 uniform `u_progress` 与透明度 |
| 猫爪微彩蛋槽（CatPaw） | 复用粒子或 1 枚专用预分配槽位 | `matParticle` + `catPaw` `SpriteFrame` | Lv4 时长 `280ms`，`victory-finale` 时长 `360ms`；开关关闭或 `reduceMotion` 时跳过 |

### 3.4 画质降级与无障碍规则
- **T3（高端）**：全量 8 格粒子 + 24 槽丝带 + 极坐标溶解环 + 釉面扫光 + 猫爪微彩蛋。
- **T2（中端）**：粒子与丝带发射数按 `0.7`–`0.75` 缩放，保留极坐标溶解环与釉面扫光。
- **T1（低端）**：扩散环自动切 `vfx-ring-lite`（零纹理采样），丝带段数降为 `6`，粒子数减半。
- **T0（极简/降级）** 或 `reduceMotion = true`：跳过高频丝带、3D 翻滚、射灯光锥与猫爪闪烁，仅保留极克制的单次淡入淡出反馈，确保零卡顿与零报错。

---

## 4. 文件变更白名单 (Hard Whitelist)

### 允许新增的文件
- `games/beads/design/art/vfx-src/classic/luminous_2x2.png`
- `games/beads/design/art/vfx-src/classic/craft_2x2.png`
- `games/beads/design/art/vfx-src/classic/cat_paw.png`
- `games/beads/design/art/vfx-src/classic/preview_3bg.png`
- `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
- `games/beads/cocos/assets/bundles/vfx-classic/cat_paw_64.png`
- `games/beads/tests/vfx-workshop-classic-lab.test.ts`

### 允许修改的文件
- `games/beads/cocos/assets/bundles/vfx-classic/atlas_256.png`（由 `bake-vfx-atlas.py` 重新烘焙覆盖）
- `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`

### 明确禁止触碰（硬红线）
- **L1（资产红线）**：禁止手写或修改任何 `.scene`、`.prefab`、`.meta` 文件（新生成的 `atlas_classic_512x256.png` 与 `cat_paw_64.png` 的 `.meta` 必须交由 Cocos Creator 编辑器自动签发）。
- **L2/L3（依赖红线）**：禁止修改 `games/beads/src/` 中的纯逻辑层代码来引入 `cc`；除非测试暴露真实类型缺口，否则不改动工作树中已就位的 `vfx-theme-manifest.ts`、`vfx-theme-loader.ts`、5 个 `.effect` Shader 与 `bake-vfx-atlas.py`。
- **K-045（并发隔离）**：禁止 `git add -A` / `git add .`；禁止触碰 `production/specs/beads-vfx-gpu-m3-full-cutover/` 及任何与本 Spec 无关的玩法层脚本（如 `bead-board-controller.ts`、`main-hud-controller.ts`）。

---

## 5. Out of Scope

1. **不做 `vfx-window-sakura` 主题美术重绘**：本 Spec 仅打造 `vfx-classic` 黄金样板，樱花主题沿用现有 4 格回退机制，待 `vfx-classic` 验收通过后再另立 Spec。
2. **不做 M3 正式玩法层全量接线**：主棋盘接入由 `WXG-T-1459`（`beads-vfx-gpu-m3-full-cutover`）负责，本 Spec 仅在 `VfxLab` 闭环验收并保持 `BeadsVfxDirector` 对外向后兼容。
3. **不修改 `systems-index.md §3` 冻结常量**，不引入 `cc.ParticleSystem2D` 或任何第三方渲染插件。
4. **不新增礼花类特效**：严格遵守 D2 选项 1，通关高潮仅为工坊装裱仪式。

---

## 6. 验收场景 (WHEN / THEN)

### 场景 1：浅底对比度与包体硬预算（Step 1A）
- **WHEN** 使用 3 张 AI 源图执行 `python3 tools/scripts/bake-vfx-atlas.py` 生成 `vfx-classic` 资源与 `preview_3bg.png`；
- **THEN** `atlas_classic_512x256.png` 尺寸为 `512×256`、`cat_paw_64.png` 尺寸为 `64×64` 且体积 `≤ 2.5 KB`、`vfx-classic` 目录下所有运行资源总和 `≤ 48 KB`（硬顶 `< 60 KB`），且脚本输出的 `#F1E8D8` 浅底实色格（`primarySprite`/`secondarySprite`/`frostCrystal`/`foilRibbon`/`catPaw`）平均对比度 `ΔE ≥ 14`。

### 场景 2：固定尺寸极坐标扩散环与 24 槽丝带池（Step 1B）
- **WHEN** 在 VfxLab 中以 `0.25x` 慢放连续触发 **扫豆刷** 与 **定格沙漏**；
- **THEN** 扫豆刷呈现 3 束 6–8 段平滑连续的麦穗弧扫丝带（由 24 槽 `RibbonPool` 合批渲染，无断节方块感）；定格沙漏抵顶触发固定尺寸 `ringFrost`（清晰可见 G 通道冰裂纹边缘溶解，节点 `scale` 保持稳定无暴力拉伸发糊）与 `rimFrost` 青瓷霜纹流光。

### 场景 3：A/B 实时对照（Step 1C）
- **WHEN** 在 VfxLab 默认 `#F1E8D8` 暖米棉纸底色下点击「旧版 Additive ⇄ 新版午后工坊」切换按钮，并触发 `剧本 B · 四器连展` 或落豆连击；
- **THEN** 切至旧版 Additive 时立即呈现旧版浅底泛白状态，切回新版午后工坊时金箔/樱木屑/水彩蒸汽/青瓷冰晶边缘实色显形、中心保留克制针尖微光，肉眼对比具有明显代差，且切换全程零报错、无需重新加载场景。

### 场景 4：D2 装裱仪式高潮与 D3 三花店猫微彩蛋开关（Step 1B + 1C）
- **WHEN** 触发 `剧本 C · 装裱高潮` 或 `victory-finale`：
  1. 当 `CatPaw = ON` 时，依次呈现暖黄射灯光锥、`vfx-glaze-sheen` 45° 釉面扫光、双侧 3D 翻滚折光烫金礼带与丁达尔浮尘，并伴随一枚 360ms 极克制暖橘肉垫微光印记，**全程无礼花**；
  2. 当 `CatPaw = OFF` 时，装裱仪式完整播放但不再出现猫爪印记；同样地，Lv4 连击爆发在 `CatPaw = OFF` 时跳过 280ms 猫爪印记。

### 场景 5：珠面材质联动（Step 1B + 1C）
- **WHEN** 在 VfxLab 中分别切换 `facet-4`、`jelly`、`pearl`、`celadon-crackle` 并点击画布落豆；
- **THEN** 落豆点执行挤压回弹动画，且 4 款珠面触发的落豆粒子/微闪在星芒比例、暖柔光或釉面反光表现上呈现可感知的差异。

### 场景 6：高频连点稳帧、降级与 4 格向后兼容（边界与红线）
- **WHEN** 在 VfxLab 中以 12 次/秒高频连点触发落豆与连击，随后依次切换画质 `T3 → T2 → T1 → T0` 与开启 `reduceMotion`，以及模拟仅加载 4 格合图的主题清单；
- **THEN** 全程无未捕获异常、无热路径 GC 抖动、VFX 图层新增 DrawCall `≤ 3`；T1 自动回落 `vfx-ring-lite`；T0 / `reduceMotion` 下平滑降级无卡顿；4 格清单下 8 格槽位自动映射到兼容象限无贴图缺失或黑块。
