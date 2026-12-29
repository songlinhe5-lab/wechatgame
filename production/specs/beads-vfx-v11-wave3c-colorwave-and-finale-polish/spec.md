# Spec — 《千面拼豆》光效 v1.1 单色正位去孤立大环、过关礼花避文字与烫豆蒸汽/收光/落点精修

- **Feature**: `beads-vfx-v11-wave3c-colorwave-and-finale-polish`
- **Task ID**: `WXG-T-1474`
- **Target**: `games/beads`（`vfx-pool-runner.ts` + `vfx-event-coords.ts` + `view-model.ts` + `vfx-ring-dissolve.effect` + 双主题 `iron-steam.plist`）
- **Orchestration Mode**: 轻量单域（承接工作树内已盲审 PASS 的 `WXG-T-1470` / `WXG-T-1471` / `WXG-T-1473`；基于 `SVID_20261229_191228_1.mp4` 真机实拍复盘，用户拍板 **选项 1**）
- **Base Commit**: `242732dce71a1fbd6a8361decc6948521d49639a`
- **Authoritative Sources**:
  - `games/beads/design/art/specs/vfx-design-principles.md`（v1.1，§2 / §3.2 / §3.5 / §6 / §8）
  - `games/beads/src/config/wood-palette.ts`（`WOOD_CONTROL_INK`）
  - 知识库必读：`K-045`（脏工作树隔离）、`K-243`（存量红只报不修）、`K-258`（池槽复位）

## 上下文读取预算声明（`WXG-T-1400`）

执行端必读文件总估算约 **14k tokens**（远低于 60k 阈值）：
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（L125–220 & L270–290，~4.5k tok）
- `games/beads/src/view/vfx-event-coords.ts`（L70–100，~1.0k tok）
- `games/beads/src/view/view-model.ts`（L1–45 & L310–369，~2.2k tok）
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`（L95–135，~1.5k tok）
- `games/beads/cocos/assets/bundles/{vfx-classic,vfx-sakura}/particles/iron-steam.plist`（~1.5k tok）
- `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`（L215–235，~0.8k tok）

---

## §1 真机实拍缺陷与本单目标（选项 1 · 6 项收口）

基于 `SVID_20261229_191228_1.mp4` 真机实拍逐帧 Review，一次收口以下 6 项问题：

1. **P0 移除单色正位（`color-wave`）屏幕中心 460px 孤立大光圈，改为真实色块重心星芒 + 轻柔斜扫**：
   - `vfx-event-coords.ts`：`color-wave` 锚点改为优先取 `anchorCol/anchorRow`，否则零分配计算盘面中该色（`cell.color === ev.tier && !cell.void`）的真实几何重心（无匹配才回落 `boardCx/boardCyDown`）；
   - `vfx-pool-runner.ts`：删除 `color-wave` 的 `460×460` 巨型圆环，只保留一道柔和珠色丝绒斜扫（`380ms`、`peakAlpha = 0.45`）与 6 枚从色块重心绽放的珠色星芒（半径 `85..121px`、`320ms`、`peakAlpha = 0.85`）。
2. **P0 修复过关弹窗粒子横穿 `+35 豆` 文字区**：
   - `vfx-pool-runner.ts`：`spawnParticlePreset` 中将 `victory-finale` 粒子发射器抬升条件由仅 `ambient-rain` 改为所有非 `radial-bloom` 模板（涵盖 `vfx-classic` `celebration-burst` 与 `vfx-sakura` `ambient-rain`），统一锚定于木牌上方留白区 `(0, designH * 0.36)`，彻底禁止粒子横穿木牌文字；
   - 左右 16 枚外圈 Quad 礼花水平内射程由 `110 + randFn() * 140` 收敛为 `70 + randFn() * 95`，沿木牌两侧与顶拱外圈环抱不入文字区。
3. **P1 消除烫豆开始前 0.2s 中屏巨型灰条闪跳 + 暖胡桃木浮标升级**：
   - `view-model.ts` `drawBanners` 在 `gpuVfxActive` 下将触发条件由 `snap.waveProgress > 0` 扩为 `snap.waveProgress > 0 || snap.subBanner !== ''`（严守 `§20-3`，**不比较 `snap.phase`**），覆盖最后一颗豆落地到起波前的 200ms 过渡态；
   - 顶部浮标胶囊改用 `WOOD_CONTROL_INK.walnutInset`（`0.90α`）底色 + `WOOD_CONTROL_INK.goldAccent`（`2px`）描边 + `WOOD_CONTROL_INK.contentText` 文字，与木牌/顶栏同族统一。
4. **P1 升级烫豆蒸汽（告别“一排白亮小灯珠”→ 蓬松柔和升腾热汽）**：
   - 双主题 `iron-steam.plist`：`startColorAlpha` `1 → 0.52`、`startParticleSize` `38 → 56`、`finishParticleSize` `96 → 132`、`gravityy` `85 → 120`、`sourcePositionVariancey` `45 → 70`、`particleLifespan` `0.72 → 0.90`（保 `blendFuncSource=1 / blendFuncDestination=771`）；
   - `vfx-pool-runner.ts` `emitSteam`：尺寸升至 `150×150`、缩放 `0.58 → 1.78`、时长 `960ms`、上升位移 `py + 150 + randFn() * 90`、柔和透明度 `peakAlpha = 0.56`。
5. **P1 柔和烫豆第 3 拍收光斜带 + 增强 8 枚收尾暖金星芒**：
   - Stage 3 `sheen` 由惨白 `pal.flashHex / 0.72α` 改为温暖香槟金 `pal.accentHex / 0.45α`（同步 Stage 0 预览第二道 `sheen`）；
   - Stage 3 的 8 枚外缘星芒尺寸 `46 → 56`、时长 `420 → 560ms`、交替使用高反差暖金 `i % 2 === 0 ? pal.accentHex : manifest.rimProfile.tintHex`，浅绿/暖纸底上清晰闪耀。
6. **P2 柔化落点 `impact` 环的珠色融合**：
   - `vfx-pool-runner.ts` `impact` 环色改用 `blendFlightColorHex(ev.colorHex, manifest.ringProfile.tintHex, 0.45)`（`celadon-crackle` 仍保留青瓷色）并传 `peakAlpha = 0.72`；
   - `vfx-ring-dissolve.effect` 将 `highlightRgb` 白混权由 `0.48 → 0.30`、`innerFilament` 权重由 `0.55 → 0.28`，消除深红/深棕豆面上的“白圆圈”感。

---

## §2 架构红线与既有约束

1. **零新增 `src/` 与 `scripts/` `.ts` 文件**，零手改 `.scene`/`.prefab`/`.meta`；
2. **行数硬红线**：`vfx-pool-runner.ts` **严守 `wc -l ≤ 320`**（当前 318L）；`vfx-v11-wave3c-colorwave-and-finale-polish.test.ts` **≤ 300L**；
3. **架构 §20-3 红线**：`view-model.ts` **禁止**读取/比较 `snap.phase`，仅用 `snap.waveProgress > 0 || snap.subBanner !== ''`；
4. **热路径零分配**：`vfx-event-coords.ts` 计算 `color-wave` 色块重心严禁 `filter`/`map`/新建数组或对象，仅用标量累加器 `sumX/sumY/cnt`；
5. **K-045 / K-243 工作树隔离**：严禁触碰并发 `WXG-T-1472` 等脏文件，保留 `WXG-T-1470`/`1471`/`1473` 与 14 份 Cocos 自动刷新 `.meta`。

---

## §3 详细契约

### 3.1 `games/beads/src/view/vfx-event-coords.ts`
- `resolveGameplayVfxDesignCoords` 中新增 `ev.kind === 'color-wave'` 分支（位于 `impact/flight-end/combo` 之后）：
  - 若 `ev.anchorCol >= 0 && ev.anchorRow >= 0`：取该格中心 `cellCenterX` / `cellCenterYDown`；
  - 否则遍历 `snap.cells`（`i = 0..gridRows-1`, `j = 0..gridCols-1`），累加所有 `!cell.void && cell.color === ev.tier` 格的屏幕坐标 `sumX/sumY/cnt`；`cnt > 0` 时设 `ev.x = sumX / cnt`, `ev.y = sumY / cnt`，否则回落 `boardCx, boardCyDown`；
  - 纯标量零分配。

### 3.2 `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严守 `≤ 320L`）
1. **`impact`**：
   - `col = st === 'celadon-crackle' ? '#6CC6B5' : blendFlightColorHex(ev.colorHex, manifest.ringProfile.tintHex, 0.45)`；
   - 环发射调用 `peakAlpha = 0.72`（`outCubic`, `false`, `0.72`）。
2. **`color-wave`**：
   - **删除** `q('color-wave', sL.x, sL.y, ..., 'ring', ..., 460, 460, ...)`；
   - 仅保留：`let ok = q('color-wave', bL.x, bL.y, bL.x, bL.y, 1, 1, 380, 3, 'sheen', false, cw, bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine', false, 0.45);` + 6 枚以 `sL` 为中心的星芒（`d = 85 + (i % 2) * 36`、`320ms`、`peakAlpha = 0.85`）。
3. **`iron-finale`**：
   - `emitSteam`：`py + 150 + randFn() * 90`、`0.58, 1.78, 960`、`150, 150`、`peakAlpha = 0.56`；
   - Stage 3 `sheen`：`pal.accentHex`、`peakAlpha = 0.45`（Stage 0 预览 `s2` 同步）；
   - Stage 3 8 枚星芒：`56, 56`、`560ms`、色值 `i % 2 === 0 ? pal.accentHex : manifest.rimProfile.tintHex`。
4. **`victory-finale`**：
   - 16 枚侧翼礼花水平偏移改为 `(left ? 1 : -1) * (70 + randFn() * 95)`（保留 `edgeX = Math.round(designW * 0.40)` 与 `1180 + Math.round(randFn() * 380)` 守既有单测）；
   - `spawnParticlePreset`：`const topFinale = presetKey === 'victory-finale' && assets.manifest.finaleTemplate !== 'radial-bloom';`，`slot.node.setPosition(topFinale ? 0 : local.x, topFinale ? designH * 0.36 : local.y, 0);`。

### 3.3 `games/beads/src/view/view-model.ts`
- 引入 `WOOD_CONTROL_INK`（`from '../config/wood-palette.js'`）；
- `drawBanners`：`if (gpuVfxActive && (snap.waveProgress > 0 || snap.subBanner !== ''))` 绘制 `240×56`、`radius = 28` 暖胡桃木浮标胶囊（`fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.90)`、`stroke: WOOD_CONTROL_INK.goldAccent`、`lineWidth: 2`、文字 `fill: WOOD_CONTROL_INK.contentText`、`font: UI_FONT.panelButton`）；默认 `gpuVfxActive = false` 逐字节不变。

### 3.4 `vfx-ring-dissolve.effect` & 双主题 `iron-steam.plist`
- `vfx-ring-dissolve.effect`：`highlightRgb = mix(baseTint, vec3(1.0, 0.96, 0.86), 0.30);`、`finalAlbedo = mix(pigmentRgb, highlightRgb, clamp(innerFilament * 0.28 + crackleBoost, 0.0, 1.0));`；
- `games/beads/cocos/assets/bundles/{vfx-classic,vfx-sakura}/particles/iron-steam.plist`：`startColorAlpha = 0.52`、`startParticleSize = 56`、`finishParticleSize = 132`、`gravityy = 120`、`sourcePositionVariancey = 70`、`particleLifespan = 0.90`（保 `blendFuncSource=1 / blendFuncDestination=771`）。

---

## §4 文件变更白名单（Hard Whitelist）

### 允许修改
1. `games/beads/src/view/vfx-event-coords.ts`（+ Cocos 镜像）
2. `games/beads/src/view/view-model.ts`（+ Cocos 镜像）
3. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（**严守 ≤ 320L**）
4. `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
5. `games/beads/cocos/assets/bundles/vfx-classic/particles/iron-steam.plist`
6. `games/beads/cocos/assets/bundles/vfx-sakura/particles/iron-steam.plist`
7. `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`（仅同步 L227 蒸汽参数字面量 `0.62, 1.72, 780 → 0.58, 1.78, 960`）

### 允许新增
8. `games/beads/tests/vfx-v11-wave3c-colorwave-and-finale-polish.test.ts`（≤ 300L 聚焦测试）

### 允许更新（自检与台账）
9. `production/specs/beads-vfx-v11-wave3c-colorwave-and-finale-polish/{checklist,tasks}.md`、`production/TASKS.md`、`production/TASKS-DETAIL.md`

### 严格禁止触碰
- ⛔ 禁止改动 `feedback-fx.ts`、`beads-shell.ts`、`vfx-events.ts`、`vfx-director.ts`、`vfx-theme-loader.ts`、任何 PNG/LUT/其他 `.plist`/`.meta`/`.scene`/`.prefab`；
- ⛔ 禁止触碰仓内并发 `WXG-T-1472` 等脏文件。

---

## §5 Out of Scope

1. 不重绘 `atlas_classic_512x256.png` / `atlas_sakura_512x256.png`（仅调整粒子参数与 Quad 透明度/时长/位移，保两包字节数近零变化）。
2. 不改动 2D 同色齐备脉冲逻辑（2D 格边脉冲本就贴合色块，予以保留）。

---

## §6 验收场景（WHEN / THEN）

- **S1（`color-wave` 去 460px 中心大环 + 真实色块重心）**：
  - `resolveGameplayVfxDesignCoords` 对仅分布在盘面下半部的颜色 `tier = 2` 计算出的 `ev.y` 落在下半部色块重心（明显偏离整盘中心 `boardCyDown`），且 `anchorRow/Col >= 0` 时优先使用锚定格；
  - `vfx-pool-runner.ts` 的 `color-wave` 分支**无 `'ring'`**、**无 `460, 460`**，保留 `sheen`（`0.45`）与 6 枚星芒。
- **S2（过关粒子顶拱发射不穿木牌文字）**：
  - `vfx-pool-runner.ts` `spawnParticlePreset` 对非 `radial-bloom` 的 `victory-finale`（含 `celebration-burst`）均将位置设为 `(0, designH * 0.36)`，侧翼 Quad 横向内射程收窄为 `70 + randFn() * 95`。
- **S3（烫豆前 0.2s 过渡态无灰条闪跳 + 暖胡桃浮标）**：
  - `buildBeadsView(..., { gpuPowerupVfxActive: true })` 在 `banner='过关！', subBanner='下一关来了…', waveProgress=0` 时直接渲染 `240×56` 暖胡桃木金边浮标（`WOOD_CONTROL_INK.walnutInset` / `goldAccent`），无 `h=200` 灰幕布；`gpuPowerupVfxActive=false` 保持原 200px 幕布；`view-model.ts` 零 `snap.phase`。
- **S4（蒸汽柔和升腾 + 第 3 拍香槟金不惨白 + 8 星增显 + 落点珠色环）**：
  - 双主题 `iron-steam.plist` 均满足 `startColorAlpha=0.52`、`startParticleSize=56`、`finishParticleSize=132`、`gravityy=120`、`blendFuncSource=1`、`blendFuncDestination=771`；
  - `vfx-pool-runner.ts ≤ 320L`：`emitSteam` 含 `0.58, 1.78, 960` 与 `0.56`，Stage 3 `sheen` 用 `pal.accentHex` + `0.45`、8 星 `56, 56` + `560`，`impact` 环混色 `blendFlightColorHex(..., 0.45)` + `0.72`；
  - `vfx-ring-dissolve.effect` 含 `innerFilament * 0.28` 与 `0.30`。
- **S5（全量静态门禁与定向单测）**：
  - `framework:sync:check`、`check:es5spread`、`check:tasks`、`check:links`、`check:arch`（本单 0 新增违例）及全部 22 套 VFX/连击/彩带 Vitest 全绿。
