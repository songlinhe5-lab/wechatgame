# Beads 烫豆演出「熔融感知」升级（方案 A）Spec

- **Feature**: `beads-iron-melt-upgrade`
- **Task ID**: `WXG-T-1177`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `6f1379050529ce47ec50688739af5be9e06698f5`
- **Authoritative Sources**:
  - `production/specs/beads-av-01-ironing-finale/spec.md`（WXG-T-1164 现行 3 段式演出契约，本单在其上叠加，⛔ 不改其时序/音震/快进/相机/D1 骨架）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源：`BEAD_CELL = 30`、`BEAD_PITCH = 32`；`TILE_BLEED` 真源 `config/tuning`）
  - `games/beads/design/ux/ux-spec.md §5`「过关庆祝」行（v1.60 现行口径）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）；`ADR-0023 DEC-7`（⛔ 不新增第二把尺子）、`ADR-0029 §8.2`（fx 经效果模块）
  - `knowledge/lessons/`：`K-042`（几何单一真源）、`K-046`（领号读工作树全文）、`K-110`（改渲染真源先 grep 两侧消费方）、`K-117`（tint mask 逐通道审计）、`K-167`（金样漂移单变量归因）、`K-243`（存量红只报不修）
  - 行业案例（2026-12-05 调研实证）：电子拼豆（TapTap 1053908，「圆孔一点点收小…逐格插值熔化…冒蒸汽」）、小猫拼豆（TapTap 1011761，「受热鼓胀…豆孔随熔度缩小…圆润波浪轮廓」）、Let's Bead!（融化融合 + ASMR）、真实熨烫教程（MakeBead/diycandy：孔渐缩、边缘模糊熔接、揭纸要慢、熔后光泽）

## 1. Why

用户反馈（2026-12-05）：「烫豆动画看起来就是空心珠子变成实心珠子，整体效果感觉不强」。确诊三根因：
1. **孔二值瞬切**：`fuseP > 0` 当帧即 `maskGauge='holeless'` + `hideHole=true`，孔在 120ms 融合窗起点整颗消失 ⇒ 主感知 =「空心→实心」而非「熔化」；
2. **只有尺寸微胀**：唯一连续量是边长 30→33px，无受热鼓胀过冲、无熔后光泽；
3. **热与纸叙事缺失**：助烫纸 1050ms 瞬间消失（无揭纸动作）、无蒸汽粒子。

行业共识爽点排序 = 孔渐缩 > 鼓胀/熔接 > 熔后光泽 > 蒸汽/揭纸叙事。本单按用户拍板**方案 A** 一次补齐五要素（孔渐缩、鼓胀过冲、熔后光泽、蒸汽粒子、揭纸滑出），全部走既有双端图元通道：**零新贴图、零 Shader、零新快照字段、零 §3 冻结常量改动、零金样重抓**。方案 C（烫制档位系统）作远期预留（§7），本单不做。

## 2. What Changes

- `games/beads/src/config/tuning/motion.ts`：新增 7 个 `IRON_*` 表现层常量（经 `tuning.ts` 既有 `export *` 自动导出，⛔ 不改 `tuning.ts`）。
- `games/beads/src/view/bead-render.ts`：`FilledBeadOptions` 新增 `melt?: number` 连续熔度通道——矢量臂孔层半径渐缩、tint 臂 holed/holeless 双 blit α 交叉淡变（仅 0<melt<1 窗内）。
- `games/beads/src/view/play-page.ts`：`draft.melt = fuseP` 接线 + 鼓胀过冲项 + 段2 蒸汽粒子 + 段3 光泽扫带与揭纸滑出。
- `games/beads/tests/iron-finale.test.ts`：扩展命令层断言（先红后绿），⛔ 不削弱既有断言。
- `games/beads/design/ux/ux-spec.md`（v1.61 头注 + §5 过关庆祝行注记）& `CHANGELOG-ux-spec.md`（追加）。
- 镜像：`pnpm run framework:sync`（⛔ 禁手改镜像）。

## 3. 接口、数据与数值契约

### 3.1 新增常量（`config/tuning/motion.ts`，表现层，⛔ 不进 §3）

```ts
export const IRON_BULGE_PX = 1.6;        // 鼓胀过冲峰值 px（单峰 sin(π·fuseP)，仅 0<fuseP<1 且非 D1）
export const IRON_SHEEN_ALPHA = 0.35;    // 段3 光泽扫带峰值 α（复用 palette.woodSheen）
export const IRON_STEAM_COUNT = 10;      // 段2 蒸汽粒子枚数（确定性布点，⛔ Math.random）
export const IRON_STEAM_CYCLES = 3;      // 扫光窗内蒸汽生命周期数
export const IRON_STEAM_RISE_PX = 18;    // 蒸汽上升距离 px（Y-up 为正）
export const IRON_STEAM_R_PX = 3;        // 蒸汽基础半径 px（r = 基值 × (0.5 + 0.5×life)）
export const IRON_PEEL_DRIFT_PX = 24;    // 段3 揭纸右上斜向滑出位移 px
```

既有 `IRON_*` 全部**逐字不动**（`IRON_FINALE_MS=1400`、三段界、`IRON_CELL_FUSE_MS=120`、`IRON_LIFT_PEAK_SCALE=1.04`、`IRON_PAPER_BASE_ALPHA=0.22`、`IRON_PAPER_EDGE_ALPHA=0.55`、`IRON_SPARKLE_COUNT=8`、D1/快进常量）。`ironFinaleEnvelope` / `ironCellFuseProgress` 签名与 7 字段语义**冻结不动**（`scene-vfx.ts` 零改动）。

### 3.2 `bead-render.ts`：`melt` 连续熔度通道

- `FilledBeadOptions` 新增 `readonly melt?: number`，语义钉死：
  - **仅在 `hideHole === true` 上下文生效**；`undefined` / `≤0` / `≥1` ⇒ 输出与今日**逐字节相同**（≥1 = 今日二值孔隐）；
  - `0 < melt < 1` = 孔渐缩窗：
    - **矢量臂**：hole-role 跳过条件改为 `hideHole && layer.role === 'hole' && !(melt > 0 && melt < 1)`；circle 回放分支对 hole-role 取 `r = layer.r * (1 - melt)`，`r < 0.5` 跳过该命令（亚像素防御）。⛔ **不原地改写 layer 对象**（模块级复用，K-042 几何真源仍在风格层集）；
    - **tint 臂**：`maskGauge === 'holeless'` 且 0<melt<1 时另取 `getMaskId('bead', 'holed', tintStyleId)`；双 mask 齐备 ⇒ **两条 blit**：先 holed（`alpha = 1 - melt`）后 holeless（`alpha = melt`），fx 同值（既有 `focusDimFx`/`tintFx` 通道，演出期 dimMix=0）；完毕 `tintBlitOpts.alpha = undefined` 严格复位（既有惯用法）。holed mask 缺失 ⇒ 优雅降级今日单 holeless blit；
    - **烘焙臂**：零改动（`hideHole=true` 已 bypass）。
- 图集键**零新增**（holed/holeless 均既有定稿 mask）；演出窗内每格临时 +1 blit，静态/定型帧零增量。

### 3.3 `play-page.ts` 接线（双端一致，热路径零分配）

- **draft 复位**：常驻复位段（`draft.lift = undefined` 同族）加 `draft.melt = undefined;`；`fuseP > 0` 分支加 `draft.melt = fuseP;`（`maskGauge`/`hideHole`/`drawInset` 现行三行不动）。
- **鼓胀过冲**：size 式改为
  `(snap.gridCell + (snap.gridPitch + TILE_BLEED * 2 - snap.gridCell) * fuseP + (fuseP < 1 && !snap.reduceMotion ? IRON_BULGE_PX * Math.sin(Math.PI * fuseP) : 0)) * boardScale`。
  `fuseP = 1` 时过冲项恒 0 ⇒ 定型边长仍恰 33px。
- **蒸汽（段2，非 D1）**：锋线 polygon 之后，`k < IRON_STEAM_COUNT` 纯标量循环：
  - `phase = (k * CONFETTI_GOLDEN_ANGLE / 360) % 1`；`life = (ironState.sweepProgress * IRON_STEAM_CYCLES + phase) % 1`；
  - 锚点 = 盘面中心在锋线 `x − y = uc` 上的投影：`P = (boardCx + (uc - (boardCx - boardCy)) / 2, boardCy - (uc - (boardCx - boardCy)) / 2)`；沿锋向 `(1,1)/√2` 偏移 `((k + 0.5) / IRON_STEAM_COUNT - 0.5) * L`，`L = Math.min(boardW, boardH) * 1.2`（近似弦长，蒸汽可飘出盘缘，无需裁剪）；
  - `y += life * IRON_STEAM_RISE_PX`；`r = IRON_STEAM_R_PX * (0.5 + 0.5 * life)`；`α = IRON_PAPER_BASE_ALPHA * Math.sin(Math.PI * life)`；`α ≤ 0.005` 跳过；
  - `builder.circle(x, y, r, { fill: withAlpha(palette.panel, α) })`（复用既有暖白，⛔ 不动 DEFAULT_PALETTE）。
- **光泽扫带（段3，非 D1）**：`p3 = ironState.sparkleProgress`；复用 `ironBandQuad`，`uc3 = uMin - bandW / 2 + p3 * (uMax - uMin + bandW)`（与段2 锋线同式独立扫一遍），`bandW = SWEEP_WIDTHS[0]`；`fill = withAlpha(palette.woodSheen, IRON_SHEEN_ALPHA * Math.sin(Math.PI * p3))`。绘制序：珠体 → 揭纸 rect → 光泽带 → 星屑（既有）。
- **揭纸滑出（段3，非 D1）**：`α = IRON_PAPER_BASE_ALPHA * (1 - p3)`；`dx = dy = IRON_PEEL_DRIFT_PX * p3`（右上，Y-up）；`builder.rect(boardX0 + dx, boardY0 + dy, boardW, boardH, { fill: withAlpha(palette.panel, α), radius: 0 })`；`α ≤ 0.005` 跳过。段2 助烫纸（envelope `paperAlpha`）现行逻辑不动。
- **D1**：stage ≡ 2 ⇒ 蒸汽/光泽/揭纸/鼓胀天然不触发（stage 门 + reduceMotion 门）；孔渐缩与线性去缝保留。

### 3.4 硬不变式（零漂移守卫）

1. **静态 playing 帧**（`waveProgress === 0 && !ironFused`）：命令流逐字节 = 今日（seal / ux03 / flow-audit 守）。
2. **定型帧**（`ironFused === true, waveProgress === 0`）：melt=1 单 blit、过冲项 0、无蒸汽/光泽/揭纸 ⇒ 命令流逐字节 = 今日 ⇒ **`ui-golden.json` 11 帧零重抓零漂移**。若实测漂移 ⇒ **停下回报**，⛔ 擅自重抓（K-167）。
3. **确定性**：同快照两次 build 命令流逐字节相同（蒸汽/光泽/星屑全确定性，L4）。
4. 快照字段零新增（`state.ts` / `snapshot-shards.ts` 不碰）；时序/音震/快进/相机/面板零改动。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
-（无）

### 允许修改
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/view/bead-render.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/tests/iron-finale.test.ts`
- `games/beads/design/ux/ux-spec.md`
- `games/beads/design/ux/CHANGELOG-ux-spec.md`
- `games/beads/cocos/assets/scripts/game/**`（仅经 `pnpm run framework:sync` 生成）
- `ctx/{index.json,BUDGET.md,hot-files.md}`（仅经钩子 / `pnpm run ctx:build` 生成）
- `production/specs/beads-iron-melt-upgrade/tasks.md`、`checklist.md`
- `production/TASKS.md`、`production/TASKS-DETAIL.md`（收尾回填）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `packages/framework/**`、`games/breakout/**`
- ⛔ `view/palette.ts` `DEFAULT_PALETTE` 键与色值（只复用 `panel` / `woodSheen`）
- ⛔ `design/gdd/systems-index.md §3`（`BEAD_CELL`/`BEAD_PITCH` 零修改）
- ⛔ `game/state.ts`、`game/snapshot-shards.ts`（零新快照字段）
- ⛔ `game/beads-game/feedback-fx.ts`、`game/beads-game.ts`、`game/beads-game/board-camera-controller.ts`、`ui/phase-route-binder.ts`、`game/beads-shell.ts`、`systems/clear-panel.ts`（时序/音震/快进/相机/面板全不动）
- ⛔ `view/scene-vfx.ts`（包络冻结）、`view/bead-styles/**`（孔渐缩在回放层，⛔ 改风格层集）
- ⛔ `tests/__fixtures__/ui-golden.json`（零重抓硬不变式）、`tests/__fixtures__/wxg-t-211-s3-seal.json`
- ⛔ 其余测试文件（bead-size-tier / bead-tint-arm / bead-style-settings / bead-style-seal / ux03 / flow-audit / scene-vfx / confetti / snapshot-shards 等守卫必须**零改动全绿**；若红 ⇒ 停下回报，K-243）
- ⛔ 工作区并发脏文件（K-045：只报不碰不夹带）

## 5. Out of Scope（明确不做）

- ❌ **方案 C 烫制档位系统**（轻烫/标准/深烫 + 工艺变体）——远期预留见 §7，本单不领号不施工
- ❌ 新增任何 PNG/WebP 纹理、自定义 Shader、音频 clip（`sfx_iron_steam` 已转正，音频零改动）
- ❌ 熨斗实体 sprite / 3D 演出
- ❌ `TODO-MT-01/02`（主菜单展厅与成品分享海报）
- ❌ 演出总时长、三段界、快进门、D1 窗长、相机补间的任何调整

## 6. 验收场景（WHEN / THEN）

### S1 正常主路径（熔融五要素）
- **WHEN** 通关进入 3 段式演出，取段2 中段帧（t=700ms，存在 0<fuseP<1 的格）与段3 中点帧（p3=0.5）
- **THEN**
  1. 矢量臂（forceVector）：该格 hole-role circle 半径严格介于 0 与基线半径之间，且随时间单调递减（孔渐缩，非瞬切）；
  2. tint 臂：该格恰 2 条 blit（holed + holeless mask），alpha 均 ∈(0,1) 且和 = 1（±1e-9）；
  3. fuseP=0.5 格边长 > 定型边长（鼓胀过冲存在）；fuseP=1 格边长恰 = 33×boardScale（过冲归零）；
  4. 段2 帧含蒸汽 circle（0 < 枚数 ≤ IRON_STEAM_COUNT），同快照两次 build 命令流逐字节相同；
  5. 段3 帧含光泽 polygon（woodSheen 色、α>0）与揭纸 rect（位移 ≠0、α < IRON_PAPER_BASE_ALPHA）；
  6. 1400ms 定型帧：无双 blit / 无蒸汽 / 无光泽 / 无揭纸残留，命令流与改前定型帧逐字节相同。

### S2 快进与防穿透（回归）
- **WHEN** 300ms 后任意点击快进
- **THEN** 立即定型（melt=1 单 blit）、无瞬态残留、防穿透与音震补齐口径与今日逐字一致（既有断言零改动全绿）。

### S3 D1 退化
- **WHEN** `reduceMotion` 通关
- **THEN** 400ms 均匀去缝保留孔渐缩（连续量）；**无**鼓胀过冲（fuseP=0.5 边长 = 线性插值）、**无**蒸汽/光泽/揭纸滑出；既有 D1 断言零改动全绿。

### S4 边界 / 零漂移 / 判别力自证
- **WHEN** ① 1×1 与 48×48 盘跑全曲线；② 静态 playing 帧与定型帧渲染；③ `drawFilledBead` 传 `melt: undefined` 与不传对比；④ 离开 level-clear 后渲染托盘/盘面
- **THEN** ① 无 NaN/Infinity（既有）；② seal 零改动全绿、ui-golden 11 帧零重抓零漂移；③ 输出逐字节相同（melt 通道判别力自证）；④ `draft.melt` 已复位，无跨格/跨关串漏。

### S5 守卫波及面（零改动全绿）
- **WHEN** 跑 bead-size-tier / bead-tint-arm / bead-style-settings / bead-style-seal / ux03-render-baseline / flow-audit-regressions / scene-vfx / confetti / snapshot-shards 各测试
- **THEN** 全部零改动通过（melt 未传 ⇒ 既有消费方逐字节不变）。

## 7. 远期预留（方案 C · 烫制档位系统，本单不施工）

- **形态**：轻烫 / 标准 / 深烫三档（对齐小猫拼豆「烫豆实验室」），孔残留半径、光泽强度、鼓胀幅度随档变化；远期可扩工艺变体（闪粉/亮面/纸纹）。
- **本单预留的钩子**：`melt` 已锁定为**连续 0..1 熔度参数**（⛔ 不得回退为二值）——未来档位只需把 melt 终值映射为 <1（孔残留 = partial melt）、把 `IRON_BULGE_PX` / `IRON_SHEEN_ALPHA` 档位化，渲染通道零重构。
- **届时所需（跨域，须走编排拆分）**：settings 存档字段 + 快照字段 + UI 入口 + `systems-index §3` 数值登记 + 金样重抓登记；独立 Epic 领号，不与本单混批。