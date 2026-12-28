# 《千面拼豆》GPU 光效固定框架拆分、ParticleSystem2D 池与 2×2 合图规范（M2-0）Spec

- **Feature**: `beads-vfx-gpu-m2-framework-split-and-particles`
- **Task ID**: `WXG-T-1456`（待工作树 `production/TASKS.md` 并发提交收口后登记）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包（GPU 光效重构 M2-0：固定框架底座升级）`
- **Prerequisite**: `WXG-T-1452`（M1 已收口，commit `5bc25f422`）& `WXG-T-1455`（`powerup-gpu-fx.ts` 落盘后再合入 `vfx-director.ts` 拆分，避免并发冲突 `K-045`）
- **Authoritative Sources**:
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（§3 / §5 / §7 / §8 固定框架与 2×2 合图规范）
  - `games/beads/src/config/vfx-events.ts`（现役事件契约与四档预算）
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（现役导演组件）
  - `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（`WXG-T-1455` 四道具 GPU 爆发宿主接口）
  - `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect` & `vfx-ring-lite.effect`
- **上下文读取预算声明**：
  - `games/beads/design/proposals/2026-12-27-vfx-gpu-architecture-design.md`（≈ 4.5k tok）
  - `games/beads/src/config/vfx-events.ts`（≈ 1.4k tok）
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`（≈ 3.8k tok）
  - `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（≈ 2.1k tok）
  - `vfx-ring-dissolve.effect` + `vfx-ring-lite.effect`（≈ 1.1k tok）
  - 合计 ≈ **12.9k tok**（远低于 60k 上限）。

## 1. Why

M1（`WXG-T-1452`）完成了 `vfx-common` 底座与 `VfxLab.scene`，但在进入双主题资产制作（M2-1/M2-2）前暴露出 4 个结构性短板：
1. `vfx-director.ts` 已达 ~350L，承担了坐标映射、Bundle 加载、预热、材质管理、对象池与 `powerup-gpu-fx` 适配，继续塞入 `ParticleSystem2D` 池与主题清单将突破 500L 红线；
2. 导演池目前仅有 `Sprite` Quad 槽位，尚未接入真正的 Cocos `ParticleSystem2D` 粒子发射器池与 2×2 `atlas_256.png` 象限切片，无法消费 M2 主题的 `.plist` 与花瓣/琥珀合图；
3. 多槽并发扩散环共享同一 `_matDissolve` / `_matLite` 时，每帧逐槽 `mat.setProperty('ringParams', ...)` 会导致后槽覆写前槽的 `progress`；
4. 缺少引擎无关的 `VfxThemeManifest` 契约与旧主题 ID 回退映射函数，M2-1/M2-2 与 M3 缺少统一静态守卫。

本单（M2-0）一次性补齐以上四项能力，为 M2-1 (`vfx-classic`) 与 M2-2 (`vfx-sakura`) 提供「只换资产包、零改代码」的工业化底座。

## 2. What Changes

- **新增纯逻辑清单契约** `games/beads/src/config/vfx-theme-manifest.ts`（+ `framework:sync` 镜像至 `games/beads/cocos/assets/scripts/game/config/vfx-theme-manifest.ts`）：定义 `VfxThemeManifest`、2×2 合图四象限常量、`VfxFinaleTemplate`（`'burst-confetti' | 'ambient-rain' | 'radial-bloom'`）、6 个标准 `.plist` 槽位键、清单校验函数 `validateVfxThemeManifest`、以及旧 3 套主题 ID 无损回退函数 `resolveActiveVfxThemeId`。
- **修复多环并发 `progress` 覆写**：升级 `vfx-ring-dissolve.effect` 与 `vfx-ring-lite.effect`，支持 `ringParams.x < 0.0` 合批模式（从 `v_color.a` 解码 `progress = clamp(1.0 - v_color.a, 0.0, 1.0)`，保持 1 DrawCall，同时兼容编辑器 `ringParams.x >= 0.0` 静态预览）。
- **拆分 `vfx-director.ts` 为三模块**（每文件严格 ≤ 320L）：
  - `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`：加载 `vfx-common` 与当前主题 Bundle（`vfx-classic` / `vfx-sakura`）、解析并校验 `theme-manifest.json`、将 `atlas_256.png` 零拷贝切片为 4 个固定象限 `SpriteFrame`（`softGlow` / `primarySprite` / `secondarySprite` / `sparkle`）、加载 6 份 `ParticleAsset`（`.plist`）并执行 1×1 px 屏外预热；分包缺失时优雅回退内置占位帧与默认清单。
  - `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`：管理两类定长对象池——(a) `Sprite` Quad 池（8 impact / 4 flight / 1 overlay，用于溶解环、流光带与 `powerup-gpu-fx` 槽位，支持顶点色 `progress` 驱动）；(b) **`ParticleSystem2D` 池**（6 burst + 2 trail + 1 finale，共享同主题 `atlas_256` 象限 `SpriteFrame` 与 `_matParticle`，按 `finaleTemplate` 驱动 `burst-confetti` / `ambient-rain` / `radial-bloom`），热路径零 `instantiate`、零分配。
  - `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`：瘦身为纯协调层，保留全部既有公开 API（`isReady`、`prewarmTheme`、`switchTheme`、`emit`、`setTierOverride`、`setTimeScale`、`setPaused`、`setReduceMotion`、`stepOnce`、`getHudStats`、`mapDesignToVfxLocal`）与 `PowerupGpuFxHost` 适配，对 `VfxLabController` 与 `powerup-gpu-fx.ts` 保持 100% 向后兼容。
- **新增聚焦单测** `games/beads/tests/vfx-theme-manifest.test.ts`（≤ 300L）：覆盖 2×2 象限校验、`VfxThemeManifest` 合法/非法分支、旧 3 套主题回退映射、Shader 顶点色 `progress` 门禁与三模块拆分体积/红线门禁。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/config/vfx-theme-manifest.ts`（≤ 240L）
- `export type VfxAtlasQuadrant = 'softGlow' | 'primarySprite' | 'secondarySprite' | 'sparkle';`
- `export type VfxParticlePresetKey = 'impact' | 'flight-trail' | 'combo-burst' | 'color-wave' | 'iron-steam' | 'victory-finale';`
- `export type VfxFinaleTemplate = 'burst-confetti' | 'ambient-rain' | 'radial-bloom';`
- `export const VFX_ATLAS_SIZE_PX = 256 as const;`
- `export const VFX_ATLAS_QUADRANTS: Readonly<Record<VfxAtlasQuadrant, { readonly x: number; readonly y: number; readonly w: number; readonly h: number }>>`:
  - `softGlow`: `{ x: 0, y: 0, w: 128, h: 128 }`
  - `primarySprite`: `{ x: 128, y: 0, w: 128, h: 128 }`
  - `secondarySprite`: `{ x: 0, y: 128, w: 128, h: 128 }`
  - `sparkle`: `{ x: 128, y: 128, w: 128, h: 128 }`
- `export const VFX_THEME_BUNDLE_BUDGET_BYTES = { classic: 35 * 1024, 'window-sakura': 50 * 1024, hardCap: 60 * 1024 } as const;`
- `export const VFX_PARTICLE_POOL_CAPS = { burst: 6, trail: 2, finale: 1 } as const;`
- `export interface VfxRingProfile { readonly tintHex: string; readonly ringWidth: number; readonly softness: number; readonly dissolveStrength: number; }`
- `export interface VfxRimProfile { readonly tintHex: string; readonly secondaryHex: string; readonly flowSpeed: number; readonly bandWidth: number; }`
- `export interface VfxThemeManifest`:
  ```ts
  export interface VfxThemeManifest {
    readonly schemaVersion: 1;
    readonly themeId: VfxThemeId;
    readonly bundleName: string;
    readonly atlasPath: string; // 默认 'atlas_256'
    readonly finaleTemplate: VfxFinaleTemplate;
    readonly ringProfile: VfxRingProfile;
    readonly rimProfile: VfxRimProfile;
    readonly presets: Readonly<Record<VfxParticlePresetKey, {
      readonly plistPath: string;
      readonly quadrant: VfxAtlasQuadrant;
      readonly maxParticlesT3: number;
    }>>;
  }
  ```
- `export const DEFAULT_CLASSIC_MANIFEST: VfxThemeManifest` & `export const DEFAULT_SAKURA_MANIFEST: VfxThemeManifest`（内置安全回退清单）。
- `export function validateVfxThemeManifest(raw: unknown): { ok: true; value: VfxThemeManifest } | { ok: false; errors: string[] }`
- `export function resolveActiveVfxThemeId(rawId: string | null | undefined): VfxThemeId`：`'window-sakura'` 返回 `'window-sakura'`，其余（含 `'classic'` 与旧版 `'starlight' | 'celadon' | 'neon'` 及未知值）均安全回退为 `'classic'`。

### 3.2 Shader 顶点色 `progress` 契约
- `vfx-ring-dissolve.effect` 与 `vfx-ring-lite.effect`：
  - `float useVertexProgress = step(ringParams.x, -0.001);`
  - `float progress = mix(clamp(ringParams.x, 0.0, 1.0), clamp(1.0 - v_color.a, 0.0, 1.0), useVertexProgress);`
  - `float vertexAlpha = mix(v_color.a, 1.0, useVertexProgress);`
  - `alpha` 使用 `fadeOut * tintColor.a * vertexAlpha`；
  - `vfx-ring-lite.effect` 片段着色器仍**严禁出现 `texture(`**；两份 Shader 仍**严禁出现 `cc_spriteTexture`**。
- 运行时 `vfx-theme-loader.ts` 初始化 `_matDissolve` 与 `_matLite` 时，将 `ringParams.x` 设为 `-1.0`，并将 `ringParams.y/z/w` 写入当前主题 `manifest.ringProfile`；`vfx-pool-runner.ts` 每帧仅更新对应槽位 `slot.sprite.color` 的 alpha 为 `Math.max(1, Math.round((1 - p) * 255))`，不再逐槽调用 `mat.setProperty('ringParams', ...)`。

### 3.3 三模块拆分与向后兼容
- `vfx-director.ts` ≤ 260L、`vfx-theme-loader.ts` ≤ 280L、`vfx-pool-runner.ts` ≤ 320L；
- `vfx-director.ts` 继续导出 `BeadsVfxDirector`、`VfxDirectorHudStats`、`mapDesignToVfxLocal`，`VfxLabController` 与 `powerup-gpu-fx.ts` 零修改即可编译运行；
- 所有 `scripts/vfx/*.ts` 相对导入无 `.js` 后缀、无裸 `wx.`/`tt.`、零 `Math.random()`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/config/vfx-theme-manifest.ts`
- `games/beads/cocos/assets/scripts/game/config/vfx-theme-manifest.ts`（`pnpm run framework:sync` 生成）
- `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`
- `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`
- `games/beads/tests/vfx-theme-manifest.test.ts`

### 允许修改
- `games/beads/cocos/assets/scripts/vfx/vfx-director.ts`
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`
- `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-lite.effect`
- `production/specs/beads-vfx-gpu-m2-framework-split-and-particles/tasks.md`
- `production/specs/beads-vfx-gpu-m2-framework-split-and-particles/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/cocos/assets/scripts/vfx/powerup-gpu-fx.ts`（归属 `WXG-T-1455`）
- ⛔ `games/beads/src/game/**`、`games/beads/src/view/**`、`games/beads/src/config/vfx-themes.ts`（留待 M3 接线与清理）
- ⛔ 工作树中任何其他并发脏文件（`K-045`）

## 5. Out of Scope
- ❌ `vfx-classic` / `vfx-sakura` 实际图片与 `.plist` 美术资产（归属 M2-1/M2-2 `WXG-T-1457`）
- ❌ `BeadsGame` 玩法接线与旧程序化特效下线（归属 M3 `WXG-T-1458`）

## 6. 验收场景（WHEN / THEN）

### Scenario 1: `VfxThemeManifest` 校验与旧主题无损回退
- **WHEN** 传入合法 `DEFAULT_CLASSIC_MANIFEST` / `DEFAULT_SAKURA_MANIFEST`、缺键对象、非法 `finaleTemplate` 或超限 `maxParticlesT3` 给 `validateVfxThemeManifest`，并对 `'classic' | 'window-sakura' | 'starlight' | 'celadon' | 'neon' | '' | undefined` 调用 `resolveActiveVfxThemeId`
- **THEN** 合法清单返回 `ok: true`，非法清单返回明确 `errors`；仅 `'window-sakura'` 解析为 `'window-sakura'`，其余全部安全回退 `'classic'`。

### Scenario 2: 多环并发零覆写与 1 DrawCall 门禁
- **WHEN** 检查 `vfx-ring-dissolve.effect`、`vfx-ring-lite.effect` 与 `vfx-pool-runner.ts`
- **THEN** 两个 Shader 均含 `ringParams.x < 0` 顶点色 `v_color.a` 进度解码逻辑、零 `cc_spriteTexture`、`vfx-ring-lite.effect` 零 `texture(`；`vfx-pool-runner.ts` 的 tick 循环内**不再**逐槽调用 `mat.setProperty('ringParams'`。

### Scenario 3: 三模块拆分与 `ParticleSystem2D` 对象池
- **WHEN** 检查 `vfx-director.ts`、`vfx-theme-loader.ts`、`vfx-pool-runner.ts`
- **THEN** 每个文件 ≤ 320L；`vfx-pool-runner.ts` 预建 `ParticleSystem2D` 定长池（`6/2/1`）并支持 3 套 `finaleTemplate`；`vfx-theme-loader.ts` 支持从 256×256 `Texture2D` 切分 4 象限 `SpriteFrame`；`typecheck`、`framework:sync:check` 与聚焦 `vitest` 全绿。
