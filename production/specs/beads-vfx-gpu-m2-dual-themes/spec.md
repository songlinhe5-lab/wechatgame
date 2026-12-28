# 《千面拼豆》一期双主题 GPU 光效分包交付（vfx-classic + vfx-sakura）（M2-1/M2-2）Spec

- **Feature**: `beads-vfx-gpu-m2-dual-themes`
- **Task ID**: `WXG-T-1457`（待工作树 `production/TASKS.md` 并发提交收口后登记）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（GPU 光效重构 M2-1/M2-2：一期双主题分包资产交付）`
- **Prerequisite**: `WXG-T-1456`（M2-0 固定框架拆分、`ParticleSystem2D` 对象池、`VfxThemeManifest` 与 2×2 合图加载器已合入）
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（§3.2 / §4 / §8.2 2×2 合图与三钩子规范）
  - `games/beads/src/config/vfx-theme-manifest.ts`（M2-0 冻结的 `VfxThemeManifest` 契约与包体预算）
  - `tools/scripts/gen-vfx-noise.mjs`（确定性无随机美术资产生成脚本先例）
- **上下文读取预算声明**：
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（≈ 4.8k tok）
  - `games/beads/src/config/vfx-theme-manifest.ts`（≈ 1.6k tok）
  - `tools/scripts/gen-vfx-noise.mjs`（≈ 1.2k tok）
  - 合计 ≈ **7.6k tok**（远低于 60k 上限）。

## 1. Why

在 M2-0 冻结「80% 玩法骨架 + 2×2 合图 + `theme-manifest.json` + 3 套局部重设计钩子」后，本单按同一套工业化清单一次性交付一期两套主题分包：
- **M2-1 默认主题 `vfx-classic`（经典原木，≤ 35 KB）**：温润护眼的手作原木质感（暖琥珀柔光核 + 琥珀碎片 + 细微原木金屑 + 暖金星点，`finaleTemplate: 'burst-confetti'`）；
- **M2-2 旗舰主题 `vfx-sakura`（晴窗樱落，≤ 50 KB）**：第一眼即可区分的旗舰付费质感（柔粉水彩花雾核 + 双姿态手绘樱花瓣 + 花蕊星尘，`finaleTemplate: 'ambient-rain'`）。

两套主题全程**零改动任何 `.ts` 运行时逻辑代码**，完全验证「换主题 = 换 Asset Bundle 资产包」的工业化目标。

## 2. What Changes

- **新增确定性资产生成脚本** `tools/scripts/gen-vfx-theme-assets.mjs`（零 `Math.random()`，可复现生成两套 `256×256` RGBA8888 PNG 2×2 合图、两套 `theme-manifest.json` 与 12 份 Cocos 3.8.8 兼容 `.plist` 粒子配置）。
- **交付 M2-1 分包 `games/beads/cocos/assets/bundles/vfx-classic/`**（总计 ≤ 35 KB）：
  - `atlas_256.png`（256×256，严格对齐 Q0 `softGlow` / Q1 `primarySprite` / Q2 `secondarySprite` / Q3 `sparkle`）
  - `theme-manifest.json`（`schemaVersion: 1`, `themeId: "classic"`, `finaleTemplate: "burst-confetti"`）
  - `particles/{impact,flight-trail,combo-burst,color-wave,iron-steam,victory-finale}.plist`
- **交付 M2-2 分包 `games/beads/cocos/assets/bundles/vfx-sakura/`**（总计 ≤ 50 KB）：
  - `atlas_256.png`（256×256，Q0 柔粉水彩花雾 / Q1 舒展樱瓣 / Q2 侧翻樱瓣 / Q3 花蕊星尘）
  - `theme-manifest.json`（`schemaVersion: 1`, `themeId: "window-sakura"`, `finaleTemplate: "ambient-rain"`）
  - `particles/{impact,flight-trail,combo-burst,color-wave,iron-steam,victory-finale}.plist`
- **新增双主题静态门禁测试** `games/beads/tests/vfx-dual-themes-static.test.ts`（≤ 260L）：自动校验两套分包的 `theme-manifest.json`、PNG 头部尺寸（`256×256`）、12 份 `.plist` 必需字段、单包体预算（`vfx-classic ≤ 35 KB`、`vfx-sakura ≤ 50 KB`、硬上限 `≤ 60 KB`）以及脚本零 `Math.random()`。

## 3. 资产与数值契约

### 3.1 2×2 合图象限契约（`atlas_256.png`）
- 尺寸强制 `256×256`、RGBA8888、边缘 2px 安全内边距防 mip/双线性采样串色：
  - **Q0 `(0,0,128,128)` `softGlow`**：径向柔和光核，边缘平滑归零 alpha（无硬方边）。
  - **Q1 `(128,0,128,128)` `primarySprite`**：`classic` 为温润切角琥珀粒；`window-sakura` 为带微缺口与花脉渐变的舒展樱花瓣（姿态 A）。
  - **Q2 `(0,128,128,128)` `secondarySprite`**：`classic` 为细长温润木屑微粒；`window-sakura` 为透视侧翻樱花瓣（姿态 B）。
  - **Q3 `(128,128,128,128)` `sparkle`**：`classic` 为暖金四角星芒；`window-sakura` 为淡粉白花蕊微星。

### 3.2 `theme-manifest.json` 与 `.plist` 差异化参数基线
- **`vfx-classic`**：
  - `ringProfile`: `tintHex: "#FFD480"`, `ringWidth: 0.13`, `softness: 0.08`, `dissolveStrength: 0.38`
  - `rimProfile`: `tintHex: "#FFCC70"`, `secondaryHex: "#FFF1D0"`, `flowSpeed: 0.42`, `bandWidth: 0.055`
  - `.plist` 运动特征：高初速向心/径向短距爆散（`gravity y = -180`），短生命（`0.28–0.55s`），克制护眼；`victory-finale.plist` 采用向上礼花抛物线喷射（配合 `burst-confetti`）。
- **`vfx-sakura`**：
  - `ringProfile`: `tintHex: "#FF9EB8"`, `ringWidth: 0.16`, `softness: 0.11`, `dissolveStrength: 0.58`
  - `rimProfile`: `tintHex: "#FF8FAB"`, `secondaryHex: "#FFE3EC"`, `flowSpeed: 0.28`, `bandWidth: 0.065`
  - `.plist` 运动特征：低重力 + 横风切向漂移（`gravity x = -38, y = -65`）+ 明显自旋（`startSpinVariance = 180`, `endSpinVariance = 240`），柔粉渐变；`victory-finale.plist` 采用顶边宽幅飘落（配合 `ambient-rain`）。
- 所有 `.plist` 必须为合法 XML Property List，包含 Cocos `ParticleSystem2D` 核心键（`maxParticles`、`duration`、`emissionRate`、`particleLifespan`、`startParticleSize`、`finishParticleSize`、`startColorRed/Green/Blue/Alpha`、`finishColorRed/Green/Blue/Alpha`、`emitterType`），且**不内嵌 base64 `textureImageData`**（强制复用 `atlas_256.png` 切片 `SpriteFrame` 以保包体与合批）。

### 3.3 包体硬红线
- `vfx-classic` 全目录（不含 `.meta`）总字节数 **≤ 35,840 B（35 KB）**；
- `vfx-sakura` 全目录（不含 `.meta`）总字节数 **≤ 51,200 B（50 KB）**；
- 单套主题绝不得超过架构硬上限 **60 KB**。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `tools/scripts/gen-vfx-theme-assets.mjs`
- `games/beads/cocos/assets/bundles/vfx-classic/atlas_256.png`
- `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`
- `games/beads/cocos/assets/bundles/vfx-classic/particles/impact.plist`
- `games/beads/cocos/assets/bundles/vfx-classic/particles/flight-trail.plist`
- `games/beads/cocos/assets/bundles/vfx-classic/particles/combo-burst.plist`
- `games/beads/cocos/assets/bundles/vfx-classic/particles/color-wave.plist`
- `games/beads/cocos/assets/bundles/vfx-classic/particles/iron-steam.plist`
- `games/beads/cocos/assets/bundles/vfx-classic/particles/victory-finale.plist`
- `games/beads/cocos/assets/bundles/vfx-sakura/atlas_256.png`
- `games/beads/cocos/assets/bundles/vfx-sakura/theme-manifest.json`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/impact.plist`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/flight-trail.plist`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/combo-burst.plist`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/color-wave.plist`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/iron-steam.plist`
- `games/beads/cocos/assets/bundles/vfx-sakura/particles/victory-finale.plist`
- `games/beads/tests/vfx-dual-themes-static.test.ts`

### 允许修改
- `production/specs/beads-vfx-gpu-m2-dual-themes/tasks.md`
- `production/specs/beads-vfx-gpu-m2-dual-themes/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.ts` 运行时脚本（证明换主题零改代码；若发现框架缺口须退回 M2-0 处理）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，留 `[R]` 由 Cocos 编辑器签发并勾选 `Is Bundle`）
- ⛔ 工作树中任何其他并发脏文件（`K-045`）

## 5. Out of Scope
- ❌ M3 玩法层接线、旧程序化矢量特效下线、装扮馆光效页签收口为 2 张卡（留待 `WXG-T-1458`）
- ❌ 二期主题（青瓷水韵 / 金箔星尘等）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: 静态资产、清单与包体预算全绿
- **WHEN** 运行 `node tools/scripts/gen-vfx-theme-assets.mjs` 与 `vitest` 执行 `vfx-dual-themes-static.test.ts`
- **THEN** 两套分包 `theme-manifest.json` 均通过 `validateVfxThemeManifest`；两张 `atlas_256.png` 均为合法 `256×256` PNG；12 份 `.plist` 均合法且不含 `textureImageData`；`vfx-classic ≤ 35 KB`、`vfx-sakura ≤ 50 KB`。

### Scenario 2: `VfxLab.scene` 实机/预览视觉与性能验收（`[R]` 人工门）
- **WHEN** 在 Cocos Creator 3.8.8 中将 `vfx-classic` 与 `vfx-sakura` 勾选为 `Is Bundle` 后运行 `VfxLab.scene`
- **THEN** 一键切换双主题 0 报错且视觉「第一眼可区分」；`0.25x` 慢放下可见原木暖琥珀礼花 vs 晴窗双姿态樱瓣飘旋与漫天樱雨；12 次/秒雪崩压测下整特效层 DrawCall ≤ 3、无卡顿掉帧。
