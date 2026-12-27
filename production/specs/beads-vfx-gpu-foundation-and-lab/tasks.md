# Tasks: 《千面拼豆》GPU 原生光效底座、四档防卡顿导演与 VfxLab 工坊（M1）

> 关联 Spec：`production/specs/beads-vfx-gpu-foundation-and-lab/spec.md` ｜ Task ID：`WXG-T-1452`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-vfx-gpu-foundation-and-lab/`：
1. 完整阅读 `production/specs/beads-vfx-gpu-foundation-and-lab/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045`/`K-046` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止 Math.random()、禁止手改 .scene/.prefab/.meta、禁止夹带工作树并发脏文件）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 开启引擎 `particle-2d` 裁剪配置与落地引擎无关事件契约
  - [x] SubTask 1.1: 开启 Cocos 3.8.8 `particle-2d` 模块
    - **目标文件**：`games/beads/cocos/settings/v2/packages/engine.json`
    - **具体改法**：将 `modules.configs.defaultConfig.cache["particle-2d"]._value` 改为 `true`，并在 `includeModules` 数组中按字母序插入 `"particle-2d"`；确认 `"spine"` / `"spine-3.8"` / `"spine-4.2"` 仍保持 `false`。
    - **验证命令**：`node -e "const j=require('./games/beads/cocos/settings/v2/packages/engine.json'); const c=j.modules.configs.defaultConfig; if(!c.cache['particle-2d']._value || !c.includeModules.includes('particle-2d') || c.cache.spine._value) process.exit(1); console.log('engine.json OK');"`
  - [x] SubTask 1.2: 新增引擎无关光效事件契约与四档预算表
    - **目标文件**：`games/beads/src/config/vfx-events.ts`
    - **具体改法**：按 `spec.md §3.1` 导出 `VfxThemeId`、`VfxQualityTier`、`VfxQualityPreference`、`VfxEventKind`、`VfxPriority`、`VFX_EVENT_BUS_TOPIC`、`VfxEmitEvent`、`VfxTierBudget`、`VFX_TIER_BUDGETS`、`VFX_GOVERNOR_TUNING`、`priorityForVfxEvent`、`createVfxEmitEvent`、`resetVfxEmitEvent`（≤ 200L，零 `cc`/DOM/`wx` 依赖，零 `Math.random()`）。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 落地纯逻辑四档定档与双环防卡顿导演核心
  - [x] SubTask 2.1: 实现 `resolveStaticVfxTier` 与 `VfxQualityGovernor`
    - **目标文件**：`games/beads/src/systems/vfx-quality-governor.ts`
    - **具体改法**：按 `spec.md §3.2` 实现 4 信号静态定档（含 iOS `-1` 机型代际映射、WebGL1 封顶、高分屏物理像素填充率扣分、连续 2 局历史降级记忆、`reduceMotion` 强制 T0）与双环运行时控制（内环 O(1) 预算与 P0–P3 优先级抢占、80ms 狂点折半节流、400ms 全屏 Overdraw 互斥、`dt > 33ms` 触控优先门 + 外环预分配 `Float32Array(30)` 30 帧 P90 迟滞降级、`>250ms` 离群帧过滤、单局只降不升锁定、`onMemoryWarning` 即时降档、`resetForNewLevel` 跨局记忆与 `setTierOverride`）。热路径零对象分配、零 `Math.random()`、文件 ≤ 360L。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: 同步 `games/beads/src` 新模块至 Cocos 镜像
    - **目标文件**：`games/beads/cocos/assets/scripts/game/config/vfx-events.ts`、`games/beads/cocos/assets/scripts/game/systems/vfx-quality-governor.ts`
    - **具体改法**：执行 `pnpm run framework:sync` 自动生成镜像件（禁止手工编辑镜像件）。
    - **验证命令**：`pnpm run framework:sync:check`

- [x] Task 3: 落地 4 个公共自定义 Shader 与 128×128 确定性无缝 Perlin 噪点图
  - [x] SubTask 3.1: 编写确定性噪点 PNG 生成脚本并产出 `noise_perlin_128.png`
    - **目标文件**：`tools/scripts/gen-vfx-noise.mjs`、`games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png`
    - **具体改法**：使用纯 Node.js（`node:zlib` + 确定性哈希梯度 2D 周期性 Perlin/Value Noise，零外部依赖、零 `Math.random()`）生成 128×128 四方连续无缝灰度 PNG（体积 ≤ 16 KB），落盘至 `games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png`。
    - **验证命令**：`node tools/scripts/gen-vfx-noise.mjs && ls -lh games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png`
  - [x] SubTask 3.2: 编写 4 个公共 `.effect` Shader
    - **目标文件**：
      - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-particle-add.effect`
      - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
      - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-lite.effect`
      - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-rim-flow.effect`
    - **具体改法**：严格参照 `games/beads/cocos/assets/effects/tint-mask.effect` 与 `spec.md §3.3` 编写 Cocos 3.8.8 `CCEffect` + `CCProgram vs/fs`；全套显式声明 `uniform sampler2D`，严禁出现 `cc_spriteTexture`；`vfx-ring-lite.effect` 片段着色器严禁出现任何 `texture(` 调用（0 纹理采样）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-gpu-foundation-static.test.ts`

- [x] Task 4: 落地 Cocos 壳层 `BeadsVfxDirector` 与 `VfxLabController`
  - [x] SubTask 4.1: 实现 `BeadsVfxDirector` 组件
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
    - **具体改法**：按 `spec.md §3.4` 实现 `BeadsVfxDirector`（≤ 450L）：`mapDesignToVfxLocal` 坐标映射、`VfxBundleLoader`（`vfx-common` 与主题分包异步加载 + M1 占位纹理/材质回退）、`prewarmTheme()`（屏外 `1×1 px` 节点渲染 1 帧预热 + 固定容量环形对象池 `impact:8 / flight:4 / overlay:1`，局内 0 `instantiate`/0 GC）、单合图/单材质合批约束、接入 `VfxQualityGovernor` 与 `globalThis.wx` 设备信息/内存告警监听、逐帧驱动 Shader `progress`/`time` 与 `getHudStats()`。相对导入 `../game/...` 不带 `.js` 后缀，严禁裸 `wx.`/`tt.`。
    - **验证命令**：`pnpm run check:es5spread && pnpm run check:arch`
  - [x] SubTask 4.2: 实现 `VfxLabController` 调试工坊组件
    - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`
    - **具体改法**：按 `spec.md §3.4` 与设计案 `§6` 实现 `VfxLabController`（≤ 380L）：自动搭建 750×1334 棋盘参考舞台（支持点击落子）与悬浮调试面板——双主题秒切（`classic` ⇄ `window-sakura`）、8 事件一键触发、时间缩放（`0.1x / 0.25x / 0.5x / 1.0x` + 暂停单步）、四档切换（`T3/T2/T1/T0/Auto`）、12 次/秒狂点雪崩压测开关、实时性能 HUD（`FPS / P90 / DrawCall / Particles / Pool / Tier / Prewarm`）。
    - **验证命令**：`pnpm run check:es5spread && pnpm run check:arch`

- [x] Task 5: 聚焦单元测试、静态门禁与全量自验
  - [x] SubTask 5.1: 编写 `VfxQualityGovernor` 全场景单元测试
    - **目标文件**：`games/beads/tests/vfx-quality-governor.test.ts`
    - **具体改法**：按 `spec.md §6` Scenario 1–3 编写聚焦单测（≤ 400L），覆盖静态四档（Android/iOS `-1`/WebGL1/高分屏/历史记忆/`reduceMotion`/偏好覆盖）、内环防爆（预算抢占/80ms 狂点/400ms Overdraw 互斥/`dt>33ms` 触控优先/T1-T0 `useLiteRingShader`）、外环迟滞（30 帧 P90/离群帧过滤/连续 2 窗口降档/单局只降不升/`onMemoryWarning`/跨局记忆）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-quality-governor.test.ts`
  - [x] SubTask 5.2: 编写 GPU 光效底座静态门禁测试
    - **目标文件**：`games/beads/tests/vfx-gpu-foundation-static.test.ts`
    - **具体改法**：按 `spec.md §6` Scenario 4 编写静态门禁单测（≤ 260L），验证 `engine.json`、4 个 `.effect` 语法结构与零 `cc_spriteTexture`、`vfx-ring-lite.effect` 零 `texture(`、`noise_perlin_128.png` 合法 PNG 头/128×128/≤ 16 KB、`src/` 零 `cc`/`wx`/`Math.random`、壳层脚本零裸 `wx.`/零 `.js` 导入后缀。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-quality-governor.test.ts tests/vfx-gpu-foundation-static.test.ts`
  - [x] SubTask 5.3: 全量门禁自验（零触碰并发脏件）
    - **目标文件**：`production/specs/beads-vfx-gpu-foundation-and-lab/checklist.md`
    - **具体改法**：依次运行 `pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:links`、`pnpm run check:tasks` 与定向 vitest；如遇工作树并发脏件导致 `verify` 中非本单测试项红，按 `K-243` 如实披露不越界修改；勾选 `checklist.md` 已完成项（保留 §4 `[R]` 项未勾）。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:links && pnpm run check:tasks`

## Task Dependencies

- Task 2 depends on Task 1
- Task 4 depends on Task 2, Task 3
- Task 5 depends on Task 1, Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] **T-Fix-01 [P1] 补齐 `vfx-common` 4 个 Shader 与噪点贴图的真实材质加载、预热及逐帧 Uniform 驱动**
  - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（当前 418L，改动后仍须严守 `≤ 450L` 上限）、`games/beads/tests/vfx-gpu-foundation-static.test.ts`
  - **问题定位**：`vfx-director.ts:138, 206-215, 232-237, 250-335` 中：
    1. `_sharedMaterial` 声明后从未赋值；`slot.useLiteShader = decision.useLiteRingShader` 写入后全程未读取；
    2. `prewarmTheme()` 调用 `assetManager.loadBundle('vfx-common', (commonErr) => ...)` 直接丢弃 `commonBundle` 参数，未加载 `effects/vfx-ring-dissolve`、`effects/vfx-ring-lite`、`effects/vfx-particle-add`、`effects/vfx-rim-flow`（`EffectAsset`）及 `textures/noise_perlin_128`（`Texture2D`），也未创建对应共享 `Material` 实例并挂到 1×1 px 预热节点完成真实 Shader 首帧编译预热；
    3. `_tickPoolArray()` 仅改 `node.setScale` 和 `sprite.color.a`，未按 `slot.useLiteShader` 切换溶解环/极速环共享材质，也未逐帧驱动自定义 Shader 的 `ringParams`（`progress`）或 `flowParams`（`time`）。
  - **具体改法**：
    1. 在 `prewarmTheme()` 回调中保留 `commonBundle`，通过 `commonBundle.load(...)` 加载 `effects/vfx-ring-dissolve`、`effects/vfx-ring-lite`、`effects/vfx-particle-add`、`effects/vfx-rim-flow`（`EffectAsset`）与 `textures/noise_perlin_128`（`Texture2D`），用 `Material.initialize({ effectAsset })` 构建 4 份共享材质（`vfx-ring-dissolve` 绑定 `noiseMap = noiseTex`），若加载失败再安全回退至占位默认材质；
    2. 将 4 份共享材质分别挂到屏外 1×1 px 预热节点（或轮替挂在同一预热节点并渲染 1 帧）以完成真实管线预热，而非仅挂默认 `Sprite`；
    3. 在 `_spawnInPool` / `_tickPoolArray` 中：根据 `slot.useLiteShader` 为环类槽位绑定 `vfx-ring-lite`（T1/T0）或 `vfx-ring-dissolve`（T3/T2）共享材质（边栏/扫描类使用 `vfx-rim-flow`、光斑/粒子类使用 `vfx-particle-add`），并在 `_tickPoolArray` 中通过 `mat.setProperty`（或复用的预分配 `Vec4`，严禁每帧 `new Vec4()`）驱动 `ringParams.x = progress` / `flowParams.x = elapsed`；
    4. 保持 `vfx-director.ts ≤ 450L`（可精简冗余注释/样板），并在 `tests/vfx-gpu-foundation-static.test.ts` 补一条静态断言确认 `vfx-director.ts` 引用了 `vfx-ring-dissolve`、`vfx-ring-lite`、`noise_perlin_128` 并消费 `useLiteShader`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-gpu-foundation-static.test.ts tests/vfx-quality-governor.test.ts && pnpm run check:es5spread && wc -l games/beads/cocos/assets/scripts/vfx/vfx-director.ts`

- [x] **T-Fix-02 [P1] 修复 `readDeviceProbe()` 的 WebGL2 判据错误（避免将 WebGL1 误判为 WebGL2）**
  - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（第 89 行附近）、`games/beads/tests/vfx-gpu-foundation-static.test.ts`
  - **问题定位**：`vfx-director.ts:89` 写为 `const webgl2 = gfxDevice ? gfxDevice.gfxAPI !== 2 : true;`。在 Cocos Creator 3.x `gfx.API` 枚举中，`GLES2 = 1`、`GLES3 = 2`、`WEBGL = 6`、`WEBGL2 = 7`；`!== 2` 会把 WebGL1（`6`）误判为 `webgl2 = true`（导致 WebGL1 老机无法按 `spec.md §3.2` 封顶 T0），反而把 `GLES3`（`2`）误判为 `false`。
  - **具体改法**：
    1. 从 `'cc'` 导入 `gfx`（或读取 `gfx.API`），将判断改为明确排除旧版 API：`gfxAPI !== gfx.API.WEBGL && gfxAPI !== gfx.API.GLES2`（若运行时 `gfx?.API` 不可用则回退检测 `gfxAPI !== 6 && gfxAPI !== 1`），绝不写死 `!== 2`；
    2. 在 `tests/vfx-gpu-foundation-static.test.ts` 补静态检查，禁止 `vfx-director.ts` 出现 `gfxAPI !== 2`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/vfx-gpu-foundation-static.test.ts && pnpm run typecheck`

- [x] **T-Fix-03 [P1] 修复 `VfxLabController` 舞台点击坐标 Y 轴上下颠倒**
  - **目标文件**：`games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts`（第 76–79 行附近）
  - **问题定位**：`stage.on(Node.EventType.TOUCH_END, (e) => { const loc = e.getUILocation(); this.triggerEvent('impact', loc.x, loc.y); })` 中，Cocos `e.getUILocation()` 返回 Y 轴向上（底=0、顶=1334）的 UI 坐标，而 `BeadsVfxDirector.emit()` 内部 `mapDesignToVfxLocal(x, y, 750, 1334)` 约定输入为 Y 轴向下（顶=0、底=1334），导致在 `VfxLab.scene` 点击屏幕上方时特效在屏幕下方镜像生成。
  - **具体改法**：将点击位置先经 `stage` 的 `UITransform.convertToNodeSpaceAR`（或用 `DESIGN_H - loc.y` 配合设计视口换算）转换为 Y 轴向下的 750×1334 设计坐标，再传入 `this.triggerEvent('impact', designX, designY)`，确保点击点与特效落点精确重合（无临时对象泄漏）。
  - **验证命令**：`pnpm run check:es5spread && pnpm --filter @wxgame/beads exec vitest run tests/vfx-gpu-foundation-static.test.ts`
