# Tasks — `WXG-T-1471`（`beads-vfx-v11-wave3-finale-and-assets` · Wave 3）

> **一键复制给执行端 IDE（Trae / Qoder / Cursor / CodeBuddy）的启动指令**：
> ```text
> 请使用 wxgame-handoff-exec 技能执行任务 WXG-T-1471（beads-vfx-v11-wave3-finale-and-assets，光效 v1.1 重做 Wave 3：方案 B + 爽感仪式感）。
>
> 请先完整阅读以下规划三件套：
> - production/specs/beads-vfx-v11-wave3-finale-and-assets/spec.md
> - production/specs/beads-vfx-v11-wave3-finale-and-assets/tasks.md
> - production/specs/beads-vfx-v11-wave3-finale-and-assets/checklist.md
>
> 核心纪律（严守）：
> 1. 严格在 spec.md §4 文件白名单内施工，零新增 src/scripts .ts 文件，零手改 .meta/.scene/.prefab；严守 K-045/K-243，保留工作树内已盲审 PASS 的 WXG-T-1470 改动且严禁触碰仓内无关脏文件。
> 2. 严守硬红线：vfx-pool-runner.ts ≤ 320L、vfx-classic 整包 ≤ 52KB、vfx-sakura 整包 ≤ 50KB；全部 12 份 .plist 统一预乘 blendFuncSource=1 / blendFuncDestination=771；双主题 8 格合图全格 4px 全透明安全边、零同心色带与断缝；零 Math.random()、零裸 wx./tt.、零 .js 相对后缀（Cocos 脚本）、零硬编码主题 ID。
> 3. 完成后执行 pnpm run framework:sync && pnpm run framework:sync:check、pnpm run check:es5spread、pnpm run check:tasks、pnpm run check:arch、pnpm run typecheck（披露既有 table-mat-phase1-closeout.test.ts TS6133）、wc -l 核验行数，并运行 T-06 列出的全部 15 套 Vitest，全绿后回填 checklist.md（留 [R] 人工目检未勾）并汇报真实退出码与双分包字节数。
> ```

---

## SubTasks（按依赖顺序执行）

### T-01：升级公共 Shader（`vfx-glaze-sheen.effect` & `vfx-ring-dissolve.effect`）
- **目标文件**：
  - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-glaze-sheen.effect`
  - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
- **具体改法**：
  1. `vfx-glaze-sheen.effect`：删除刺眼双激光 `razor` / `subRidge`，改为单道宽柔暖金丝绒热浪（`bandW=0.36`、`exp(-pow(d/(bandW*0.58),2.0))` + fBM 热流扰动 + 圆角/椭圆柔边衰减 + `em ≤ 0.30`），保 `one / one_minus_src_alpha` 与零 `cc_spriteTexture`；
  2. `vfx-ring-dissolve.effect`：加宽有机承色带（`ringWidth=0.20`、`softness=0.085`、`dissolveStrength=0.62`、`radialJitter=0.11`），降低内锋死白比例（`0.75 → 0.48`、`innerFilament` 权重 `0.85 → 0.55`），保留 `lutTexture`/`lutParams` 与预乘混合。

### T-02：重制双主题 8 格合图、1D LUT 与全量 12 份 `.plist`
- **目标文件**：
  - 新增 `tools/scripts/patch-vfx-classic-atlas8.py`（确定性零随机）→ 更新 `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
  - 更新 `tools/scripts/gen-vfx-sakura-atlas8.py` → 更新 `games/beads/cocos/assets/bundles/vfx-sakura/atlas_sakura_512x256.png`
  - 更新 `tools/scripts/gen-vfx-lut-ramp.py` → 更新双主题 `lut_ramp_64x4.png`
  - 更新 `games/beads/cocos/assets/bundles/{vfx-classic,vfx-sakura}/particles/*.plist`（12 档）
- **具体改法**：
  1. `patch-vfx-classic-atlas8.py` 逐像素保留 `primarySprite`/`secondarySprite`/`sparkle`/`frostCrystal` 四格，重绘 `softGlow`（平滑纯白-暖奶白高斯核，零橙红同心环）、`steamPuff`（6 瓣立体体积蒸汽云）、`ribbonBrush`（52%–60% 平滑丝绒笔触）、`foilRibbon`（亮暖金箔立体彩带），4px 透明边 + RGB 外溢 + 平滑抖动量化，确保 `vfx-classic ≤ 52 KB`；
  2. `gen-vfx-sakura-atlas8.py` 重绘全部 8 格消除色带阶梯与 `ribbonBrush` 青色中缝，提升 `steamPuff` 立体云团与 `foilRibbon` 樱金质感，4px 透明边 + 平滑抖动量化，确保 `vfx-sakura ≤ 50 KB`；
  3. `gen-vfx-lut-ramp.py` 深化 Row 0 环外承色与 Row 3 终幕金/樱亮色，重新运行生成双 `lut_ramp_64x4.png`（≤ 1536B）；
  4. 12 份 `.plist` 全部将 `blendFuncSource/Destination` 统一为 `1 / 771`，并按 `spec.md §3.2` 重调 `iron-steam.plist`（`38→96px` 膨大上升）、`victory-finale.plist`（外圈/顶拱礼花）、`color-wave.plist`（鲜明单色齐备星芒）。
- **验证**：运行 Python 脚本并打印双分包字节数（`classic ≤ 53248 B`、`sakura ≤ 51200 B`）。

### T-03：重做 GPU `iron-finale`/`victory-finale` 与日常飞豆/连击/单色编排（`vfx-pool-runner.ts` ≤ 320L）
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- **具体改法**：
  1. `flight-start`：`bw0` 上限由 `34` 提至 `52`（`Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul`），随弧头光核 `softGlow` 收为 `cell * 1.05 * mp.flashScale`、`peakAlpha = 0.62`；
  2. `combo`：环收敛至 `cDiam = Math.round(cell * 2.4)`、`220ms`、`peakAlpha = 0.45`；
  3. `color-wave`：环 `peakAlpha = 0.85` 并补 6 枚径向扩散珠色 `sparkle`（340ms）；
  4. `iron-finale`（爽感仪式感 3 拍）：升级 `emitSteam` 至 `6–11` 朵 `0.62→1.72` 向上蓬松膨大蒸汽（`780ms`, `132×132`, `0.78α`）；Stage 1 增 4 朵起汽 + 丝绒热浪；Stage 2 丰盈蒸汽 + 柔和暖光（`0.34α`）；Stage 3 柔和暖金收光（`0.72α`）+ 8 枚边缘错峰金星；
  5. `victory-finale`（零煎蛋零劈弹窗）：删除顶部 `designW * 0.85` 巨型 `softGlow` 及压弹窗的 `rim` / 2 次 `sheen`；升级为左右外圈 16 枚高饱和礼花彩带 + 顶拱 6 枚错峰星芒（`y = designH * 0.32..0.42`）+ 右上角三花猫爪微章；
  6. 严格保持 `wc -l ≤ 320`。

### T-04：修复烫豆期相机淡出误杀 + 2D 烫豆退让 + 跳分投影 + 镜像同步
- **目标文件**：
  - `games/beads/src/view/vfx-event-coords.ts`
  - `games/beads/src/view/play-page/draw-grid/overlays-finale.ts`
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`
- **具体改法**：
  1. `vfx-event-coords.ts`：`evaluateVfxLifecycle` 相机淡出条件补充 `&& !(snap.waveProgress > 0)`，防止 `snapFinale` 回全景误杀烫豆 Stage 1/2；
  2. `overlays-finale.ts`：`gpuVfxActive === true` 时收敛助烫纸白膜透明度至 `ironState.paperAlpha * 0.42`（去硬黑矩形描边）并退让 2D `ironBandQuad` 褐色斜条与 Stage 3 `woodSheen` 斜条；`gpuVfxActive === false` 保持零行为变化；
  3. `draw-combo-vfx.ts`：`FLOW_TOAST_POINTS_FONT_SIZE` 20 → 22，为 `+{points}` 补 1px 深色投影（`WOOD_CONTROL_INK.confirmTop`, `0.55 * a`）；
  4. 运行 `pnpm run framework:sync && pnpm run framework:sync:check`。

### T-05：升级 `VfxLab` 3×3×3 验收矩阵（`vfx-lab-controller.ts`）
- **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`
- **具体改法**：
  1. 新增 `EXTREME_BEAD_COLORS`（纯黑 `#1C1C22` / 纯白 `#FBFBF8` / 饱和红 `#D9483B`）循环切换按钮，并在发射 `flight-start`/`impact`/`color-wave` 时注入当前选中豆色；
  2. 升级 3 套连播剧本对齐 v1.1 §8（A 高频连点、B 20 颗满批含 `TRAY_TO_BOARD`+`BOARD_TO_BOARD`、C 连击+道具+单色+烫豆 3 拍+过关外圈礼花）；
  3. 严守零 `Math.random()`、零 `.js` 相对后缀、零裸 `wx.`/`tt.`。

### T-06：新增 Wave 3 聚焦测试、同步既有断言并跑齐 15 套 Vitest 与门禁
- **目标文件**：
  - 新增 `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`（≤ 400L）
  - 视需同步更新 `games/beads/tests/vfx-v11-visual-polish.test.ts`（仅已追认演进的 `bw0`/`combo`/`impact` 字面量断言）与 `games/beads/tests/vfx-flight-start-polish.test.ts`（如检查 `.plist` blend 参数）
- **具体改法**：
  1. 在新测试中覆盖 `spec.md §6` 全部 S1–S5（Shader 去双白激光/宽柔热浪/软化环、双主题 8 格 4px 安全边+`softGlow` 零同心橙环+`steamPuff` 立体度+12 份 `.plist` 预乘 `1/771`+`iron-steam` 膨大+整包预算、`victory-finale` 零煎蛋零劈弹窗、`waveProgress > 0` 豁免相机淡出、2D 烫豆 `ironBandQuad` GPU 退让与 `+pts` 双命令投影、`VfxLab` 3×3×3 静态接线与行数红线）；
  2. 运行全量门禁与 15 套定向 Vitest：
     - `pnpm run framework:sync:check`
     - `pnpm run check:es5spread`
     - `pnpm run check:tasks`
     - `pnpm run check:arch`（核验白名单 0 新增违例）
     - `pnpm run typecheck`（披露既有 `table-mat-phase1-closeout.test.ts` TS6133）
     - `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`
     - `pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-wave3-finale-and-assets.test.ts tests/vfx-v11-lifecycle-and-dedupe.test.ts tests/vfx-v11-visual-polish.test.ts tests/vfx-v11-core-remake.test.ts tests/vfx-1d-lut-ramp.test.ts tests/vfx-dual-themes-static.test.ts tests/vfx-flight-start-polish.test.ts tests/vfx-theme-manifest.test.ts tests/vfx-m3-full-cutover.test.ts tests/vfx-workshop-classic-lab.test.ts tests/vfx-m4-wiring-and-sakura-atlas.test.ts tests/vfx-gpu-foundation-static.test.ts tests/powerup-gpu-vfx-polish.test.ts tests/combo-audio-sync.test.ts tests/combo-toast-edge-clamp.test.ts`

---

## Review Fix Queue

### T-Fix-01 [P0 · 既有单测回归] 同步 `flow-combo-score-and-tray-fix.test.ts` 连击跳分投影文本计数
- **目标文件**：`games/beads/tests/flow-combo-score-and-tray-fix.test.ts`（已由盲审端在 `spec.md §4` 追认入白名单）
- **根因**：`draw-combo-vfx.ts:503-508` 按 `spec.md §3.4` 为 `+{points}` 新增 1px 深色投影 `builder.text(...)`，导致 `comboToast` 的 `text` 绘制命令增量由 `3`（文案投影 + 文案主体 + `+120`）变为 `4`（文案投影 + 文案主体 + `+120` 投影 + `+120` 主体）；执行端仅跑了 T-06 的 15 套单测，漏跑本套既有单测导致 L802（及 L808）失败。
- **修改要求**：
  1. 仅将 `games/beads/tests/flow-combo-score-and-tray-fix.test.ts` 第 802 行（`t1`）与第 808 行（`t2`）的 `expect(deltaKind(..., weak, 'text')).toBe(3)` 更新为 `.toBe(4)`（可补简短行内注释说明含 `+{points}` 1px 投影）；
  2. 严禁修改或放宽该测试文件内任何其他断言。
- **验证命令**：
  `pnpm --filter @wxgame/beads exec vitest run tests/flow-combo-score-and-tray-fix.test.ts tests/flight-fx.test.ts`

### T-Fix-02 [P1 · 运行时逻辑 Bug] 修复 `iron-finale` Stage 1/2 的 JS `||` 短路死代码
- **目标文件**：
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（L154–155，严守 `wc -l ≤ 320`）
  - `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts`（≤ 400L）
- **根因**：
  - L154（`stg === 1`）：`return emitSteam(80, 46, 4) || (!useLite && !rimFlowMuted && !reduceMotion && q('iron-finale', ..., 'rim', ...)) || s;` —— 常规模式下 `emitSteam(...)` 返回 `true`，触发 JS `||` 短路求值，**Stage 1 的暖琥珀盘缘 `rim`（640ms）永远不会被调用**；
  - L155（`stg === 2`）：`return emitSteam(0, 40, 10) || q('iron-finale', ..., 'softGlow', ..., 0.34);` —— 同样因 `emitSteam(...)` 返回 `true` 短路，**Stage 2 的柔和暖光底晕 `softGlow`（0.34α）永远不会被调用**。
- **修改要求**：
  1. 将 Stage 1 与 Stage 2 所有 `emitSteam(...)` 与 `q(...)` 改为**先全部求值存为局部布尔变量，再用 `||` 汇总返回**（保持 L154–155 不增行或总行数严格 `≤ 320L`）：
     - `stg === 1`：`const s = q(... 'sheen' ...), r = !useLite && !rimFlowMuted && !reduceMotion && q(... 'rim' ...); return emitSteam(80, 46, 4) || r || s;`
     - `stg === 2`：`const g = q(... 'softGlow' ..., 0.34); return emitSteam(0, 40, 10) || g;`
  2. 在 `games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts` 中新增静态/行为防回归断言：验证 `iron-finale` 的 `stg === 1` 与 `stg === 2` 分支不存在 `emitSteam(...) || ...q(` 短路写法（`rim` 与 `softGlow` 均先于 `emitSteam` 或独立求值）。
- **验证命令**：
  `wc -l games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts games/beads/tests/vfx-v11-wave3-finale-and-assets.test.ts && pnpm --filter @wxgame/beads exec vitest run tests/vfx-v11-wave3-finale-and-assets.test.ts`

### T-Fix-03 [P1 · K-261 量化色带] 消除双主题 8 格合图无效 PIL 抖动引发的阶梯色带
- **目标文件**：
  - `tools/scripts/gen-vfx-sakura-atlas8.py` → 重新生成 `games/beads/cocos/assets/bundles/vfx-sakura/atlas_sakura_512x256.png`
  - `tools/scripts/patch-vfx-classic-atlas8.py` → 先 `git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png` 还原无损 4 格底图，再重新生成 `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`
- **根因（肉眼读图实证 + 源码确认）**：
  - 两脚本（`gen-vfx-sakura-atlas8.py:211-220`、`patch-vfx-classic-atlas8.py:170-179`）先对 RGBA 图像调 `img.quantize(..., method=FASTOCTREE, dither=FLOYDSTEINBERG)`（Pillow 对 RGBA 模式静默忽略 `FLOYDSTEINBERG`，见 `K-261`），随后又转回 RGBA 清零 4px 边并用 `dither=Dither.NONE` **二次硬量化**；
  - 实测 `atlas_sakura_512x256.png` 仅 8.1 KB（整包 37.30 KB / 预算 50 KB，尚有 **12.7 KB 余量**）却全格存在严重阶梯色带；`atlas_classic_512x256.png` 仅 17.6 KB（整包 38.17 KB / 预算 52 KB，尚有 **13.8 KB 余量**），`steamPuff` / `ribbonBrush` 亦有轻度阶梯。
- **修改要求**：
  1. **首选无损 32-bit RGBA PNG**（直接保存 4px 边清零后的 8-bit/通道 RGBA `optimize=True`，彻底告别调色板量化与二次退化）：仅当整包字节数超出硬预算（`vfx-classic > 53248 B` 或 `vfx-sakura > 51200 B`）时，才退回**在 numpy 侧对 RGB 与 Alpha 施加确定性 4×4 Bayer 有序抖动**（严禁随机噪声、严禁依赖 Pillow RGBA 无效抖动、严禁二次量化）后再量化，且保留单次量化后的 4px 透明边清零校验；
  2. 执行 `patch-vfx-classic-atlas8.py` 前务必先执行 `git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`，防止 4 格保留手绘纹理经历二次量化衰减；
  3. 重新运行两脚本，确认 `vfx-classic ≤ 52 KB`、`vfx-sakura ≤ 50 KB`，且双图梯度顺滑零可见色带、4px 透明安全边与 `ribbonBrush` `[48%, 68%]` 全绿。
- **验证命令**：
  `python3 tools/scripts/gen-vfx-sakura-atlas8.py && git checkout HEAD -- games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png && python3 tools/scripts/patch-vfx-classic-atlas8.py`
  随后跑齐全部 17 套 Vitest（原 T-06 15 套 + `tests/flow-combo-score-and-tray-fix.test.ts` + `tests/flight-fx.test.ts`）与静态门禁。
