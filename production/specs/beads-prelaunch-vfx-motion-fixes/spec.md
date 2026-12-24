# 一期上线前动效与渲染热路径 P0/P1 修复 Spec

- **Feature**: `beads-prelaunch-vfx-motion-fixes`
- **Task ID**: `WXG-T-1416`
- **Target**: `beads`（含 `packages/framework/src/adapters/cocos`）
- **Task Type**: `non-pure-refactor`（修真机性能、表现与无障碍缺陷；静态帧零漂移，金样 15/15 与封箱 12/12 不变）
- **Orchestration Mode**: `跨域编排子包`（总控 `production/plans/2026-12-24-beads-prelaunch-master-plan.md` 包 1；与 `WXG-T-1417` 并行零交集）
- **Base Commit**: `60e18597c6e26ebdd820b526d895efa04d2c99ff`
- **Authoritative Sources**:
  - `docs/architecture/adr/ADR-0030-beads-cocos-production-blit-carrier.md`（生产图集载体）
  - `docs/architecture/adr/ADR-0033-ui-container-layer-ordering.md`（同作用域 Label sibling 序）
  - `docs/architecture/adr/ADR-0040-framework-layering-and-contract-freeze.md`（L0 契约冻结）
  - `docs/architecture/control-manifest.md`（L1–L5 + 热路径零分配）
  - 命中教训：`K-045`、`K-051`、`K-183`、`K-243`、`K-249`、`K-258`
- **上下文读取预算声明**：只按区间分段读——`bindings.ts` L835–924；`draw-tray.ts` L235–275 与 L455–520；`draw-grid.ts` L45–190；`cell-filled-draft.ts` L265–325；`primitives.ts` L265–340；`finish-screen.ts` L45–90 与 L200–245；`draw-powerup-band.ts` L60–110 与 L395–497；`gesture-ops.ts` L135–160 与 L280–345；`board-camera-controller.ts` L340–365；`draw-hud.ts` L75–115；`beads-blit-carrier.ts` L120–215；`ux-spec.md` L405–430；`assets-spec.md` L1095–1125。合计约 **22k tok**，⛔ 整读大文件。

## 1. Why

2026-12-24 动效与特效全量只读审计定位到 4 类上线前必修问题（E1–E4）：
1. **E1（P0）**：弹窗与连击飘字过渡帧动态拼 `'bold Npx sans-serif'`，`CocosRenderer._drawText` 每帧透传 `setFontSize`，触发 `cc.Label` 逐帧 TTF 重光栅化与字库图集抖动；
2. **E2（P1）**：生产 Cocos tint 臂只吃 `scaleX/scaleY` 而忽略 `scale`，导致托盘落珠弹跳 `tlScale` 与单色波浪 `jump` 缩放在真机静默消失；
3. **E3（P1）**：`drawLiftBeadShadow`、`drawConfetti`、`drawFinishContent`、`drawTray`、`drawGrid`、`drawPowerupBand` 在活跃动效帧存在闭包、`.subarray()` 与临时对象分配；
4. **E4（P1）**：相机甩动惯性未守 `reduceMotion`、`drawOpeningTag` 在 `reduceMotion` 下 1.5s 硬切、4 款匠艺珠面 8 枚 mask 缺真实 `.meta` UUID 回填、`ux-spec §5` / `assets-spec §1.6.8` 台账滞后。

## 2. What Changes

- **E1**：新增纯函数 `label-font-bucket.ts`（8px 向下分桶 + 节点 `scale`），在 `bindings.ts::wrapLabel` 内复用缓存并同步框架镜像（⛔ 不碰 L0 冻结契约 `contracts/render.ts` 与 `frameFont`）。
- **E2**：`draw-tray.ts` 与 `cell-filled-draft.ts` 同步写入 `scaleX / scaleY`。
- **E3**：把热路径闭包/临时数组/options 对象改为模块级复用槽并严格全量复位（守 `K-258`）。
- **E4**：`endGesture` 透传 `reduceMotion`；`drawOpeningTag` 保持柔和淡出；回填 `beads-blit-carrier.ts` 的 8 枚真实 UUID；同步两处规格文档状态。

## 3. 接口、数据与数值契约

### 3.1 E1 · `cc.Label` 字号分桶与节点缩放
- 新增 `packages/framework/src/adapters/cocos/label-font-bucket.ts`（纯 TS，零 `cc`/DOM/`wx` 依赖，**不进** `packages/framework/src/index.ts` barrel）：
  - `export const LABEL_FONT_BUCKET_STEP = 8;`
  - `export const LABEL_FONT_BUCKET_MIN = 8;`
  - `export interface LabelFontBucket { readonly bucketSize: number; readonly nodeScale: number; }`
  - `export function resolveLabelFontBucket(size: number): LabelFontBucket`：
    - `const safe = Math.max(LABEL_FONT_BUCKET_MIN, size);`
    - `const bucketSize = Math.ceil(safe / LABEL_FONT_BUCKET_STEP) * LABEL_FONT_BUCKET_STEP;`
    - `const nodeScale = safe / bucketSize;`（恒 `∈ (0, 1]`；8 的倍数如 `16/24/32/48/64` 恒 `nodeScale === 1`）。
- 修改 `packages/framework/src/adapters/cocos/bindings.ts::wrapLabel`：
  - 缓存 `lastBucket = -1`、`lastScale = -1`、`lastLogicalSize = -1`；
  - `setFontSize(size)` 调用 `resolveLabelFontBucket(size)`：
    - `lastLogicalSize = size`；
    - 仅当 `bucketSize !== lastBucket` 时更新 `label.fontSize = bucketSize`、`label.lineHeight = Math.ceil(bucketSize * 1.25)`、`lastBucket = bucketSize`；
    - 描边伪粗门槛 `outlineWidthFor` 继续按逻辑字号 `lastLogicalSize` 判定（保持 `< 50 ? 0 : 1`）；
    - 仅当 `Math.abs(nodeScale - lastScale) > 1e-4` 时调用 `label.node.setScale(nodeScale, nodeScale, 1)` 并更新 `lastScale`；
  - `measureWidth` 返回 `(ut ? ut.width : 0) * (lastScale > 0 ? lastScale : 1)`；
  - 运行 `pnpm run framework:sync` 同步 `beads` / `breakout` 镜像。

### 3.2 E2 · 生产 tint 臂缩放对齐
- `games/beads/src/view/play-page/draw-tray.ts`：在 `tb.scale = tlScale;` 旁同步赋值 `tb.scaleX = tlScale; tb.scaleY = tlScale;`（静息态 `tlScale === 1` 零漂移）。
- `games/beads/src/view/play-page/draw-grid/cell-filled-draft.ts`：在 `if (isWave)` 块内同步 `draft.scaleX = wave.scale; draft.scaleY = wave.scale;`（`!isWave` 静态帧零漂移）。

### 3.3 E3 · 热路径每帧堆分配清理（严格守 `K-258`）
- `games/beads/src/view/bead-render/primitives.ts`：`bottomAt` 提为模块级纯函数；模块级预分配 `LIFT_SHADOW_PTS = new Float32Array(52)` 与可复用 paint 槽，按索引写入后调 `builder.polygon(LIFT_SHADOW_PTS, liftShadowPaint, 52)`（`overTiles: true` 保持不变）。
- `games/beads/src/view/view-model/finish-screen.ts`：`drawConfetti` 改用模块级 `CONFETTI_QUAD = new Float32Array(8)` + `builder.polygon(CONFETTI_QUAD, ..., 8)` 消除 44 次 `.subarray()`；`drawFinishContent` 改用 `starPointsInto` 消除 `starPoints()` 分配。
- `games/beads/src/view/play-page/draw-tray.ts`、`draw-grid.ts`、`draw-powerup-band.ts`：将每帧新建的固定 scratch/options 对象（`trayEmptySocketOpts`、`trayFilledSocketOpts`、`trayBeadDraft`、`pop`、`wave`、`tileOpts`、`GridFrameCtx`、`drawSweep` 临时数组）提为模块级复用槽，每次使用前完整覆写全部可变字段。
- ⛔ 若修改触及 `arch-baseline.json` 棘轮行数/tok 上限，精简注释或复用辅助表达，**禁止放宽棘轮**。

### 3.4 E4 · `reduceMotion`、UUID 回填与规格同步
- `games/beads/src/game/beads-game/board-camera/gesture-ops.ts` + `board-camera-controller.ts`：`endGesture(st, reduceMotion = false)`（在 `board-camera-controller.ts::endGesture` 透传 `this._host.reduceMotion`，在 `gesture-ops.ts:148` 透传 `ops.host.reduceMotion`）；`reduceMotion === true` 时 `gliding` 恒为 `false`，直接清零 `glideVx/glideVy` 回 `idle`。
- `games/beads/src/view/play-page/draw-hud.ts`：`drawOpeningTag` 保持 `drift = snap.reduceMotion ? 0 : p * 16`，`fade` 统一改为 `p > 0.8 ? (1 - p) / 0.2 : 1`（与 `toastState` 口径一致）。
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`：在 `MASK_ASSETS` 回填 4 款匠艺珠面**已入库** `.meta` 真实 UUID（⛔ 禁止改 `.meta` 文件）：
  - `mask__bead__wood-lacquer__holed`: `7be3ad2b-9977-4382-a3c7-67bb49a180f2`
  - `mask__bead__wood-lacquer__holeless`: `4ace5308-34d5-4da2-bca4-507ac5579a46`
  - `mask__bead__ceramic-glaze__holed`: `ce6377f7-28c0-4300-9222-1342bc705db4`
  - `mask__bead__ceramic-glaze__holeless`: `9635f5c6-827d-4c82-8239-d15ccad28f98`
  - `mask__bead__celadon-crackle__holed`: `dfbe5673-48a4-4652-8861-77284486032e`
  - `mask__bead__celadon-crackle__holeless`: `d73df9aa-b2a6-43ed-860d-dae15e675871`
  - `mask__bead__amber-beeswax__holed`: `29cea7a1-6efd-46e1-9b76-22f7bd896cd1`
  - `mask__bead__amber-beeswax__holeless`: `9bf111fc-d74d-4fa5-9a6b-15ee42c96273`
- `games/beads/design/ux/ux-spec.md §5` 与 `games/beads/design/art/specs/assets-spec.md §1.6.8`：同步 4 拍 1650ms 烫熨现状、三道具专属演出已落码，标注「续时未看完主钮轻抖 200ms」延至 1.1 接入激励广告补齐。

### 3.5 新增聚焦单测
- `packages/framework/tests/adapters/label-font-bucket.test.ts`（≤150L）：覆盖 `8/16/24/32/48/64`（`nodeScale === 1`）、非 8 倍数（`10/22/57`：`bucketSize` 向上取 8 倍数且 `nodeScale ∈ (0,1]`）、低于最小值（`0/4` 钳至 `8`）。
- `games/beads/tests/vfx-motion-prelaunch-fixes.test.ts`（≤400L）：覆盖 E2 `tlScale`/`isWave` 透传 `scaleX/scaleY`、E3 `drawLiftBeadShadow`/`drawConfetti` 输出非空有效顶点且无跨次污染、E4 `reduceMotion` 下 `endGesture` 零滑行与 `drawOpeningTag` `p=0.9` 柔淡出。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `packages/framework/src/adapters/cocos/label-font-bucket.ts`（及其 `beads`/`breakout` Cocos 镜像）
- `packages/framework/tests/adapters/label-font-bucket.test.ts`
- `games/beads/tests/vfx-motion-prelaunch-fixes.test.ts`

### 允许修改
- `packages/framework/src/adapters/cocos/bindings.ts`（及其 `beads`/`breakout` Cocos 镜像）
- `games/beads/src/view/play-page/draw-tray.ts`（及 Cocos 镜像）
- `games/beads/src/view/play-page/draw-grid.ts`（及 Cocos 镜像）
- `games/beads/src/view/play-page/draw-grid/cell-filled-draft.ts`（及 Cocos 镜像）
- `games/beads/src/view/play-page/draw-powerup-band.ts`（及 Cocos 镜像）
- `games/beads/src/view/play-page/draw-hud.ts`（及 Cocos 镜像）
- `games/beads/src/view/bead-render/primitives.ts`（及 Cocos 镜像）
- `games/beads/src/view/view-model/finish-screen.ts`（及 Cocos 镜像）
- `games/beads/src/game/beads-game/board-camera/gesture-ops.ts`（及 Cocos 镜像）
- `games/beads/src/game/beads-game/board-camera-controller.ts`（及 Cocos 镜像）
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `games/beads/design/ux/ux-spec.md`
- `games/beads/design/art/specs/assets-spec.md`
- `production/specs/beads-prelaunch-vfx-motion-fixes/{tasks,checklist}.md`

### 明确禁止触碰
- ⛔ `packages/framework/src/contracts/**` 与 `contracts.lock.json`（L0 冻结）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/design/levels/**`、`games/beads/src/config/levels-data.ts`、`games/beads/design/gdd/systems-index.md`（并发包 `WXG-T-1417` 领域）
- ⛔ `tools/scripts/arch-baseline.json`、`production/TASKS*.md`、`tests/__fixtures__/**`

## 5. Out of Scope（明确不做）

- ❌ 不做常驻呼吸动画脏帧隔离重构（P2）
- ❌ 不做 `RenderModel` L0 旋转 / 混合模式扩展（1.1 ADR）
- ❌ 不改任何金样本夹具或封箱夹具像素/期望
- ❌ 不引入 PAG / Rive / Lottie / Spine 等任何外部动效 SDK
- ❌ 不改 `games/beads/src/view/modal-frame.ts` 的 `frameFont` 契约

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（字号分桶与缩放对齐）
- **WHEN** 弹窗或连击飘字连续以 `48 -> 45.2 -> 42.1 -> 48` 调 `setFontSize`，以及托盘落珠 `tlScale = 1.12` / 单色波浪 `wave.scale = 1.08` 渲染
- **THEN** `label.fontSize` 仅在跨 8px 桶时写入（`48` 桶下零重复 TTF 重光栅化），`node.scale` 平滑跟随；`drawTray` 与 `isWave` 均向 `drawFilledBead` 传递 `scaleX/scaleY`。

### Scenario: 边界与无障碍（热路径零分配 & `reduceMotion`）
- **WHEN** 20+ 颗珠同时抬起、44 枚纸屑绘制、`reduceMotion = true` 下甩手平移或播放 `drawOpeningTag`（`p = 0.9`）
- **THEN** `drawLiftBeadShadow` / `drawConfetti` 复用 `Float32Array` 缓冲且坐标与改前一致、无跨次污染；`endGesture` 零惯性滑行；`drawOpeningTag` 保持 `drift=0` 且 `alpha < 1` 柔淡出。

### Scenario: 异常与全仓门禁
- **WHEN** 跑 `pnpm run framework:sync:check && pnpm run check:contracts && pnpm run check:arch && pnpm run verify` 与 `ui-golden` / `bead-style-seal`
- **THEN** 0 类型错误、0 契约违例、0 棘轮越线、金样 15/15 与封箱 12/12 零漂移、`verify` 28/28 全绿。
