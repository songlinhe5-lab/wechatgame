# Focus Dim 改乘暗、不透格底

- **Feature**: `beads-focus-dim-multiply`
- **Task ID**: `WXG-T-1172`
- **Target**: `beads`（Canvas 消费侧落在 `packages/framework`）
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `b6fffd3c29e2e5f55416775311f67b079f2f670c`
- **Authoritative Sources**:
  - `games/beads/src/config/tuning/motion.ts` 的 `FOCUS_DIM_MS = 120`、`FOCUS_DIM_MIX = 0.26`（表现层参数，**不在** `systems-index.md §3`；本单不改这两个数）
  - `docs/architecture/adr/ADR-0028` §2.1 合成式 `out = base·d + (1−base)·l`，`alpha = shape`
  - `docs/architecture/adr/ADR-0030`（生产 blit 走 `BeadsBlitCarrier` 的 CPU 图集 + `Sprite` 池，不走 `tint-mask.effect`）
  - `knowledge/lessons/engine-cocos.md` K-110；`knowledge/lessons/criteria-render.md` K-117

## 1. Why

选中后非目标珠与非目标底图把整张贴图透明度收到 `1 − 0.26`。透明度会把该格目标色从珠面透出来，炭黑亮面被抬成中灰，和选中的灰撞色。方向 3：仍用这 26% 把非目标压暗来凸显选中组，但乘在合成后的颜色上，形状透明度不动，格底透不出来。

## 2. What Changes

- 命令：退让不再写 `blit.alpha`。非目标 tint blit 在 `fx` 上带斜坡量 `dim` 与满档 `dimStop`。`fx.base` 仍是色板原色。
- 真机载体：图集仍只烘原色。斜坡用 `Sprite.color` 的 RGB 乘 `(1 − dim)`，`UIOpacity` 保持 255。
- 浏览器：同一满档只烘一张更暗的贴图，斜坡中间帧也贴这张。`globalAlpha` 保持 1。
- 未选中帧不带 `dim` / `alpha`，与 Base 的默认帧命令一致。

## 3. 接口、数据与数值契约

数值：`FOCUS_DIM_MIX = 0.26`，`FOCUS_DIM_MS = 120`，来源 `tuning/motion.ts`。满档系数 `k = 1 − FOCUS_DIM_MIX`。禁止把 0.26 / 0.74 写进框架或载体。

像素公式（合成之后再乘，禁止先把基色乘暗再合成）：

```
straight = base·d + (1−base)·l
outRgb   = straight · k
alpha    = shape
```

`k = 1` 时与今日合成逐通道一致。先乘基色再合成不等于上式，禁止。

`packages/framework/src/core/bake/tint-composite.ts` 新增（现有 `tintFx` / `tintFxBase` 签名不动）：

- `TINT_FX_DIM = 'dim'`
- `TINT_FX_DIM_STOP = 'dimStop'`
- `tintFxDim(base: string, dim: number, dimStop: number): BlitFx`  
  返回恰好 `{ base, dim, dimStop }` 一个对象。`dim` 为当前斜坡上的 dimMix，`dimStop` 恒为 `FOCUS_DIM_MIX`。
- `tintFxDimRead(fx): number | undefined`：`dim` 是有限数且 `> 0` 才返回，否则 `undefined`。
- `tintFxDimStop(fx): number | undefined`：`dimStop` 是有限数且 `> 0` 且 `≤ 1` 才返回。
- `scaleStraightRgb(dst: Uint8ClampedArray, k: number): void`：就地乘 R/G/B，A 不动；`k` 钳在 0..1。

命令（`bead-render.ts` 的珠 tint 臂与底 tile tint 臂）：

- `dimMix > 0`：`fx = tintFxDim(原色, dimMix, FOCUS_DIM_MIX)`，`alpha` 保持 `undefined`（键不出现）。
- `dimMix` 缺省或 0：仍 `tintFx(原色)`，不写 `dim` / `dimStop` / `alpha`。
- 飞行珠继续 `dimMix = 0`，只保留现有 `flight` 标记。
- 矢量臂、烘焙臂继续不读 `dimMix`。

真机 `BeadsBlitCarrier.accept`：

- 读到 `dim`：该池位 `Sprite.color` 的 R=G=B=`round((1−dim)·255)`、A=255，`UIOpacity` = 255。颜色对象按池位复用，等值不写。
- 读不到 `dim`：颜色恢复白 `(255,255,255,255)`，`UIOpacity` 仍按今日 `cmd.alpha`（菜单等非珠 blit 的透明度不改）。
- 图集键仍是 `(maskId, base)`。禁止把 `dim` 或乘暗后的 hex 放进 `TintSpriteCache`。

浏览器 `createTintBlitResolver`：

- `dim > 0` 且 `dimStop` 可读：取满档贴图，`k = 1 − dimStop`，缓存键只含 mask、base、量化后的 `dimStop`（`round(dimStop·256)`）。不同 `dim`、相同 `dimStop` 命中同一张。
- 烘焙步骤：先 `compositeTintMask`，再 `scaleStraightRgb`。绘制时 `globalAlpha` 仍是命令的 `alpha`；本单命令不带 `alpha`，故为 1。
- 未带 `dim` 的命令走原缓存，不得进满档缓存。

斜坡分工：命令里的 `dim` 在 120ms 内从 0 走到 `FOCUS_DIM_MIX`（`reduceMotion` 当帧即满档，现逻辑不动）。真机按 `dim` 逐帧乘。浏览器只要 `dim > 0` 就贴满档，不跟随中间值。这是两端的既定差异，禁止为对齐斜坡去逐帧重烘。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- 无

### 允许修改

- `packages/framework/src/core/bake/tint-composite.ts`
- `packages/framework/src/adapters/canvas2d/tint-blit-resolver.ts`
- `packages/framework/tests/adapters/canvas2d-renderer-tint.test.ts`
- `games/beads/src/view/bead-render.ts`（退让从 `alpha` 改为 `tintFxDim`；热路径不得为 dim 再分配第二个对象）
- `games/beads/src/view/play-page.ts`（只改 Focus Dim 注释里「alpha / 暖色混入」的过时说法；`dimMix` 的计算与赋值不动）
- `games/beads/src/config/tuning/motion.ts`（只改 `FOCUS_DIM_MIX` 上方「向底板暖色混入」注释；两个常量的值不动）
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `games/beads/tests/flow-audit-regressions.test.ts`（只改 S1 Focus Dim 的断言与标题）
- `games/beads/tests/ux03-render-baseline.test.ts`（只改 S1 的 alpha 断言与标题；S5「默认帧无 alpha」保留并加上无 `dim`）
- `games/beads/tests/blit-carrier-reuse.test.ts`（T-Fix-01 授权，仅追加 WXG-T-1172 静态门 describe，⛔ 改既有断言；盲审 2026-12-05 补列）
- `games/beads/cocos/assets/scripts/framework/**` 与 `games/breakout/cocos/assets/scripts/framework/**` 中由 `pnpm run framework:sync` 重写的镜像（禁止手改）
- `games/beads/cocos/assets/scripts/game/view/bead-render.ts` 与 `play-page.ts`（仅 `framework:sync` 产物）
- `games/beads/cocos/assets/scripts/game/config/tuning/motion.ts`（仅 `framework:sync` 产物，执行期补列 2026-12-05：本单改了 `FOCUS_DIM_MIX` 注释，sync 必然重写该镜像）
- `production/specs/beads-focus-dim-multiply/tasks.md`
- `production/specs/beads-focus-dim-multiply/checklist.md`
- 预提交钩子改写的 `ctx/BUDGET.md`、`ctx/hot-files.md`、`ctx/index.json` 允许入提交

### 明确禁止触碰

- ⛔ `.scene` / `.prefab` / `.meta`，含 `games/beads/cocos/assets/effects/tint-mask.effect`（生产珠不走这张着色器）
- ⛔ `systems-index.md`、`palette.ts`、`packages/framework/src/contracts/**`、`packages/framework/src/core/render/render-model.ts`
- ⛔ `games/breakout/src/**`
- ⛔ 工作区已有脏文件，不暂存、不回滚：`games/beads/package.json`；以及 5 个未跟踪 `.meta`：`framework/contracts/audio.ts.meta`、`framework/platform/minigame/weapp-open-data.ts.meta`、`game/config/bead-material-feedback.ts.meta`、`game/systems/onboarding.ts.meta`、`game/systems/smart-select.ts.meta`

## 5. Out of Scope（明确不做）

- ❌ 改 `FOCUS_DIM_MIX` / `FOCUS_DIM_MS`，或把它们写进 §3
- ❌ 取消抬起、阴影、同色空格呼吸环、挡路环
- ❌ 只淡底图不淡珠，或只淡珠不淡底图（两条 tint 臂一起改）
- ❌ 用 `UIOpacity`、`globalAlpha`、`globalCompositeOperation` 做这层退让
- ❌ 把乘暗后的颜色写进 `fx.base` 或图集键
- ❌ 为斜坡在浏览器逐帧烘新图
- ❌ 重抓 UI 金样或封箱夹具。未选中默认帧若因此变红，停下回报，不要重抓

## 6. 验收场景（WHEN / THEN）

### Scenario: 选中满档

- **WHEN** tint 臂开、`focusDimProgress = 1`、存在选中色
- **THEN** 非目标珠与非目标底图的 blit：无 `alpha` 键；`fx.base` 为原色 6 位 hex；`fx.dim = 0.26`；`fx.dimStop = 0.26`。目标色 blit 无 `dim`、无 `alpha`。`(textureId, base)` 键数不因退让变多。

### Scenario: 斜坡中段与未选中

- **WHEN** 斜坡约 60ms 再采一帧；以及没有任何选中的默认帧
- **THEN** 中段 `fx.base` 集合与满档相同，`fx.dim` 严格小于 `0.26` 且大于 0。默认帧所有 blit 都没有 `alpha` 和 `dim`。`reduceMotion` 下第一帧即为满档。

### Scenario: 浏览器满档缓存与像素

- **WHEN** 同一 mask、同一 base、同一 `dimStop`，先后用两个不同的 `dim`（都 `> 0`）解析
- **THEN** 第二次不重新合成。贴图像素：不透明纹素的 RGB 等于合成结果乘 `k = 1 − dimStop` 后再取整，A 与未乘暗的合成相同；形状为 0 的纹素仍是 0。绘制 `globalAlpha` 为 1。

### Scenario: 真机池位不串味

- **WHEN** 一个池位先画带 `dim` 的 blit，下一帧画不带 `dim` 但带 `alpha` 的其他 blit
- **THEN** 颜色回到白，透明度回到该 `alpha`。带 `dim` 的帧不得把系数写入 `UIOpacity`。图集格数不因 `dim` 增加。

### Scenario: 矢量臂与飞行珠

- **WHEN** tint 运行时未注入，或飞行珠
- **THEN** 不出现 `dim` 键。飞行珠的 `flight` 标记仍在。
