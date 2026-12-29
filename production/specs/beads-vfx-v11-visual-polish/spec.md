# Spec — `beads-vfx-v11-visual-polish`（真机录屏 4 项视觉质感拔高：宽丝带笔触、星尘粒子、连击环避让与通透落座闪）

- **Task ID**：`WXG-T-1468`
- **Status**：规划就绪（待执行端施工）
- **Orchestration Mode**：`轻量单域`（承接 `WXG-T-1467` 真机 20fps 逐帧目检反馈，聚焦 4 项可感视觉拔高与 1 项盲审 P2 首帧 alpha 卫生）
- **Base Commit**：`5ec4d732fa5d6cb292a774f1bbb8116a5fb66f0b`（在工作树 `WXG-T-1467` 已审 PASS 版本上增量施工）
- **Owner**：规划端（Neon）→ 执行端 IDE（施工）→ 盲审端（Neon）
- **Created**：2026-12-29
- **Authoritative Sources**：
  - `games/beads/design/art/specs/vfx-design-principles.md`（v1.1：§2.2 剪影优先、§3.5 不遮挡 UI 文字、§6.2 8 格合图 ≥ 4px 安全边与厚实 `ribbonBrush`）
  - `games/beads/src/config/vfx-theme-manifest.ts`（`VFX_ATLAS_8_SLOTS`、`VFX_THEME_BUNDLE_BUDGET_BYTES`：`classic ≤ 52KB`、`window-sakura ≤ 50KB`）
  - `tools/scripts/gen-vfx-sakura-atlas8.py`（确定性 512×256 8 格图生成正本）
  - `knowledge/INDEX.md`：`K-045` / `K-243`（脏工作树隔离）、`K-110`（双宿主镜像同步）、`K-258`（复用槽全字段复位）
- **Context Read Budget（施工端必读上限 ≤ 18k tok）**：
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（317L）
  - `games/beads/src/config/vfx-theme-manifest.ts`（仅读 L155–210）
  - `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`（65L）
  - `tools/scripts/gen-vfx-sakura-atlas8.py`（203L）
  - `games/beads/tests/vfx-flight-start-polish.test.ts`（仅读 L290–315）
- **既有脏工作树披露（K-045 / K-243）**：
  - 工作树内含 `WXG-T-1467` 与其他并发未提交改动；执行端仅在 §4 白名单内增量修改，严禁暂存、提交或还原白名单外任何文件（尤其禁止触碰 `.plist` 与 `.meta`）。

---

## §1 背景与 4 项真机录屏诊断

基于 `WXG-T-1467` 真机 20fps 逐帧复核（`00:04.25–04.70` 2 颗蓝豆、`00:09.55–10.25` 19 颗绿豆 + `×19` 连击），核心轨迹、上拱方向与满批清爽度已达标，但检出 4 处直接影响观感高级感的瓶颈：
1. **丝带像 2–4px 细针线**：`atlas_classic_512x256.png` 的 `ribbonBrush` 格（`128×128` @ `(128, 128)`）有效笔触仅占格高 ~20%，上下绝大部分透明留白；`atlas_sakura_512x256.png` 的 `rib_y = exp(-14·v²)` 同样过窄且中轴有白折痕，导致即使把 `bw0` 硬拉到 `62px` 画面仍偏细。
2. **Classic 飞豆颗粒读成“白色小卷钩/小问号”**：`vfx-classic` 的 `flight-trail` 与 Quad 余韵微尘指向 `secondarySprite`（木刨花卷曲图元），缩小到 12–24px 叠在深蓝豆底上像逗号/问号，而合图第 3 格 `sparkle` 已有精致四角暖金星芒。
3. **`×19` 连击大金环盖糊木牌数字**：GPU `combo` 环直径硬编码 `240×240`、时长 `360ms`、满不透明 `peakAlpha = 1`，上半圆直接覆盖位于触发格上方 `50–75px` 的连击木牌文字（`×19 / +3420`）。
4. **落座首帧 `softGlow` 偏白盖住豆面**：`impact` 首帧 `softGlow` 尺寸 `cell * 1.4`、时长 `95ms`、且 `_activateQuad` 首帧直接写入 `a = 255`（盲审 P2），导致蓝豆触底 50ms 内被实心白圆盖掉切面色。

---

## §2 冻结不变项与工程红线

1. **零新增 `src/`/`scripts/` `.ts` 文件，零编辑 `.scene`/`.prefab`/`.meta`（L1）**：原地覆写既有 `512×256` PNG（尺寸不变、UUID 不变，零 `.meta` 债）；仅允许新增 1 个离线 Python 工具脚本 `tools/scripts/patch-vfx-classic-ribbon.py`（确定性、零 `random`）与 1 个聚焦单测 `games/beads/tests/vfx-v11-visual-polish.test.ts`（≤ 300L）。
2. **`vfx-pool-runner.ts` 硬行数门禁 ≤ 320 行**：当前 317 行，本单净增 ≤ 2 行（目标 317–319 行）；零 `Math.random()`、零 `.js` 后缀、零裸 `wx.`/`tt.`、零硬编码主题 ID。
3. **分包预算红线**：原地更新两张 `512×256` 合图后，`vfx-classic` 总包体严格 `≤ 52 KB`（`48 KB` 内优先），`vfx-sakura` 严格 `≤ 50 KB`；两张合图其余 7 格像素在 classic 侧严格保持原手绘图不动。
4. **Cocos 镜像一致（K-110）**：修改 `vfx-theme-manifest.ts` 后必跑 `pnpm run framework:sync` 并经 `pnpm run framework:sync:check` 验绿。

---

## §3 详细改动契约

### 3.1 拔高点 #1：重制双主题 `ribbonBrush` 格厚度与 4px 安全边
1. **Classic 合图原地修补脚本 `tools/scripts/patch-vfx-classic-ribbon.py`（确定性，零 `random`）**：
   - 读取现有 `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`（RGBA），**逐像素保留其余 7 格不动**，仅重绘 `ribbonBrush` 格 `(x=128..256, y=128..256)`（`128×128`）：
     - 水平方向（`u ∈ [-1, 1]`）：主体平滑延伸、两端 `|u| ∈ [0.74, 0.94]` 柔顺渐隐至 0（`≥ 4px` 绝对透明安全边防 UV 渗色），确保相邻段首尾无缝叠接；
     - 垂直方向（`v ∈ [-1, 1]`）：饱满厚度 `rib_y = exp(-(v * v) * 4.2)`（有效可见带宽 `alpha ≥ 0.25` 占格高的 **52%–62%**，即 ~66–79px，而非旧图 ~20px），叠加中心亮暖金高光芯 `core = exp(-(v * v) * 14.0)` 与极轻微水平丝绸笔触纹理（确定性正弦叠加，零随机）；
     - 色彩：暖金底边 + 柔和乳金亮芯（`R: 1.0`, `G: 0.74 + 0.24 * core`, `B: 0.36 + 0.56 * core`），兼顾浅底承色与顶点色混珠色；外圈 `4px` 全透明 + RGB 外溢防黑边；
     - 以 8-bit FASTOCTREE 量化（`colors=192`）写回 `atlas_classic_512x256.png`，打印有效厚度占比与新字节数，确保 `vfx-classic` 整包 `≤ 52 KB`。
2. **Sakura 合图脚本升级 `tools/scripts/gen-vfx-sakura-atlas8.py` 并重新运行生成 `atlas_sakura_512x256.png`**：
   - `finalize_cell` 四周绝对透明安全边由 `2px` 提升至 **`4px`**（符合 v1.1 §6.2）；
   - `ribbonBrush`（Slot 5）将 `rib_y = np.exp(-(v * v) * 14.0)` 改为 **`np.exp(-(v * v) * 4.5)`**、`rib_core = np.exp(-(v * v) * 14.0)`，消除细线与中轴硬折痕，使有效厚度占格高 **50%–62%**，重新生成 `atlas_sakura_512x256.png` 并确保 `vfx-sakura` 整包 `≤ 50 KB`。
3. **`vfx-pool-runner.ts` 丝带宽度回归精致比例**：
   - 因双主题 `ribbonBrush` 有效像素厚度翻升 ~2.5×，`flight-start` 的 `bw0` 由补偿性 `Math.min(62, Math.max(44, cell * 1.15)) * batch.ribbonWidthMul` 回调为 **`Math.min(34, Math.max(24, cell * 0.66)) * batch.ribbonWidthMul`**（实机有效视觉宽 ~18–22px，饱满清晰不压邻行）。

### 3.2 拔高点 #2：Classic 飞豆颗粒切至 `sparkle` 四角星芒（纯数据驱动）
1. **`games/beads/src/config/vfx-theme-manifest.ts` & `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`**：
   - 将 Classic 主题的 `presets['flight-trail'].slot8` 从 `'secondarySprite'` 改为 **`'sparkle'`**（`vfx-sakura` 保持 `'secondarySprite'` 侧翻樱瓣不变）。
2. **`vfx-pool-runner.ts`**：
   - `flight-start` 的 Quad 空气余韵微尘不再硬编码 `'secondarySprite'`，改为先读取 `const trailSlot: VfxSpriteSlotKey = manifest.presets['flight-trail'].slot8 ?? 'sparkle';`，微尘使用 `i % 2 === 0 ? 'sparkle' : trailSlot`（Classic 全走精致四角星芒，Sakura 自动呈星芒+樱瓣交替，零主题 ID 硬编码）。
   - `presetSlotFor8Atlas` 中 `'flight-trail'` 默认兜底同样改回 `'sparkle'`（显式 `slot8` 优先，不影响 Sakura）。

### 3.3 拔高点 #3：`combo` 环尺寸/透明/时长收敛，消除压糊 `×19` 木牌文字
- **`vfx-pool-runner.ts`（`ev.kind === 'combo'` 分支）**：
  - 环尺寸由硬编码 `240, 240` 改为按格径自适应的 **`const cDiam = Math.round(cell * 3.1)`**（`cell = 56` 时约 `174px`，半径收至 `87px`，大幅减少向上侵入木牌区）；
  - 时长由 `360ms` 收紧至 **`260ms`**，并传入 **`peakAlpha = 0.62`**（`q('impact', sL.x, sL.y, sL.x, sL.y, 1, 1, 260, count, 'ring', useLite, manifest.ringProfile.tintHex, cDiam, cDiam, 0, 0, undefined, 0, 0, 0, 0, 'outCubic', false, 0.62)`），确保木牌文字 `×19 / +3420` 全程清晰通透。

### 3.4 拔高点 #4：柔化落座 `softGlow` 并修复 `_activateQuad` 首帧 `peakAlpha`（清除盲审 P2）
- **`vfx-pool-runner.ts`**：
  1. `_activateQuad`：写入颜色时即应用 `peakAlpha`：
     `const c = parseHexColor(colorHex, this._tmpColor); c.a = Math.max(1, Math.min(255, Math.round(255 * peakAlpha))); slot.sprite.color = c;`
     （彻底消除 `delayMs === 0 && peakAlpha < 1` 槽位首帧满不透明白闪）。
  2. `clearActiveSlots`：`clrQ` 中同步复位 `s.peakAlpha = 1; s.upArcOnly = false;`（守 K-258）。
  3. `impact` 首帧 `softGlow` 闪点：尺寸从 `cell * 1.4` 收至 **`cell * 1.12`**，时长从 `95ms` 收至 **`75ms`**，传入 **`peakAlpha = 0.54`**，让蓝豆/彩豆本体切面色在落座瞬间清晰透出。

---

## §4 文件变更白名单（Hard Whitelist）

仅允许新增或修改以下路径：
1. `tools/scripts/patch-vfx-classic-ribbon.py`（新建，确定性修补 classic `ribbonBrush` 格）
2. `tools/scripts/gen-vfx-sakura-atlas8.py`（升级 `ribbonBrush` 厚度与 4px 安全边）
3. `games/beads/cocos/assets/bundles/vfx-classic/atlas_classic_512x256.png`（仅原地更新 `ribbonBrush` 格，512×256）
4. `games/beads/cocos/assets/bundles/vfx-sakura/atlas_sakura_512x256.png`（由脚本重新生成，512×256）
5. `games/beads/cocos/assets/bundles/vfx-classic/theme-manifest.json`（仅改 `flight-trail.slot8` → `'sparkle'`）
6. `games/beads/src/config/vfx-theme-manifest.ts`（同步 `DEFAULT_CLASSIC_MANIFEST.presets['flight-trail'].slot8 = 'sparkle'`）
7. `games/beads/cocos/assets/scripts/game/config/vfx-theme-manifest.ts`（`framework:sync` 自动镜像）
8. `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（严守 **≤ 320L**）
9. `games/beads/tests/vfx-v11-visual-polish.test.ts`（新建，≤ 300L，覆盖 4 项拔高像素/契约校验）
10. `games/beads/tests/vfx-flight-start-polish.test.ts`（仅同步更新 `bw0` 断言 `Math.min(34, Math.max(24, cell * 0.66))`）
11. `production/specs/beads-vfx-v11-visual-polish/{tasks,checklist}.md`（仅回填执行结果，不改 `spec.md`）
12. `production/TASKS.md`、`production/TASKS-DETAIL.md`（结单状态回填）

**明确禁止**：禁止新增任何 `src/`/`scripts/` `.ts` 文件；禁止编辑 `.meta` / `.plist` / `.effect` / `vfx-events.ts` / `BeadsBootstrap.ts` / `vfx-director.ts` 及仓内无关脏文件。

---

## §5 范围外（Out of Scope）

- 相机缩放/拖拽 `60–80ms` 快淡出、弹窗避让、暂停/屏外同步与 2D `combo` Lv3+ 去重（留待后续 Wave 2 独立立项）。
- 调整 `flight-trail.plist` 参数（留待后续统一收口）。
- 修改 `atlas_256.png`、`cat_paw_64.png`、`lut_ramp_64x4.png` 或其余 7 格 classic 手绘像素。

---

## §6 验收场景（WHEN / THEN）

1. **S1 · 双主题 `ribbonBrush` 像素厚度与 4px 安全边验证**
   - **WHEN** 像素级解析 `atlas_classic_512x256.png` 与 `atlas_sakura_512x256.png` 的 `ribbonBrush` 格 `(128, 128, 128×128)`
   - **THEN** 两张图均保持 `512×256` RGBA，`ribbonBrush` 格中心列（`x=64`）有效像素（`alpha >= 64`）纵向跨度占格高 **`[48%, 68%]`**（告别旧图 20% 细针线），且上下左右外圈 `4px` 全透明（`alpha === 0`）；双分包体量严格在 `VFX_THEME_BUNDLE_BUDGET_BYTES` 预算内（classic `≤ 52KB`、sakura `≤ 50KB`）。
2. **S2 · Classic 飞豆颗粒数据驱动切至 `sparkle`（零木刨花卷钩）**
   - **WHEN** 读取 `vfx-classic/theme-manifest.json`、`DEFAULT_CLASSIC_MANIFEST` 与 `vfx-pool-runner.ts`
   - **THEN** Classic 的 `presets['flight-trail'].slot8 === 'sparkle'`（Sakura 仍为 `'secondarySprite'`）；`vfx-pool-runner.ts` 微尘改用 `manifest.presets['flight-trail'].slot8` 且零硬编码主题 ID。
3. **S3 · `combo` 环收敛避让与 `impact` 柔化 + `_activateQuad` 首帧 alpha 修复**
   - **WHEN** 静态核验 `vfx-pool-runner.ts`
   - **THEN** 行数 **≤ 320 行**；`bw0` 回调至 `Math.min(34, Math.max(24, cell * 0.66))`；`combo` 环尺寸为 `Math.round(cell * 3.1)`、时长 `260`、`peakAlpha = 0.62`；`impact` `softGlow` 为 `cell * 1.12`、时长 `75`、`peakAlpha = 0.54`；`_activateQuad` 首帧乘 `peakAlpha` 且 `clearActiveSlots` 复位 `s.peakAlpha = 1` / `s.upArcOnly = false`。
4. **S4 · 全部 10 套 GPU VFX 单测与静态门禁全绿**
   - **WHEN** 运行 `framework:sync:check`、`check:es5spread`、`check:tasks`、`check:arch`（本单 0 新增违例）、`typecheck`（本单 0 报错）及全部 10 套 VFX 单测
   - **THEN** 全量通过，无任何测试断言被削弱。
