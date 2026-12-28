# Tasks: GPU 光效固定框架拆分、ParticleSystem2D 池与 2×2 合图规范（M2-0）

> 关联：`spec.md` ｜ `checklist.md` ｜ Task ID：`WXG-T-1456`

## 1. 纯逻辑主题清单契约（`games/beads/src/`）
- [x] 新增 `games/beads/src/config/vfx-theme-manifest.ts`（`VfxAtlasQuadrant`、`VfxParticlePresetKey`、`VfxFinaleTemplate`、`VfxThemeManifest`、2×2 象限矩形表、包体预算常量、`validateVfxThemeManifest`、`resolveActiveVfxThemeId`、`DEFAULT_CLASSIC_MANIFEST`、`DEFAULT_SAKURA_MANIFEST`）
- [x] 执行 `pnpm run framework:sync` 同步至 `games/beads/cocos/assets/scripts/game/config/vfx-theme-manifest.ts`

## 2. 公共扩散环 Shader 多实例并发修复
- [x] 升级 `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect`：支持 `ringParams.x < 0` 时从 `v_color.a` 解码单槽 `progress`，保持 0 `cc_spriteTexture`
- [x] 升级 `games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-lite.effect`：同步支持 `v_color.a` 解码单槽 `progress`，严格保持 0 `texture(` 采样

## 3. 拆分 `vfx-director.ts` 并补齐 `ParticleSystem2D` 对象池
- [x] 新增 `games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts`（加载 `vfx-common` 与主题分包、解析 `theme-manifest.json`、切分 2×2 `atlas_256` 象限 `SpriteFrame`、加载 6 份 `ParticleAsset`、1×1 屏外预热与回退）
- [x] 新增 `games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts`（Sprite Quad 池 + 顶点色进度驱动 + `ParticleSystem2D` 定长池 `6/2/1` + 3 套 `finaleTemplate` 编排器）
- [x] 重构 `games/beads/cocos/assets/scripts/vfx/vfx-director.ts` 为薄协调层，保持既有导出接口与 `PowerupGpuFxHost` 100% 兼容

## 4. 测试与静态门禁
- [x] 新增 `games/beads/tests/vfx-theme-manifest.test.ts` 覆盖 Scenario 1–3
- [x] 运行 `pnpm run framework:sync:check`、`pnpm run typecheck`、`pnpm run check:es5spread`、定向 `vitest`（含既有 `vfx-quality-governor.test.ts`、`vfx-gpu-foundation-static.test.ts`、`powerup-gpu-vfx-events.test.ts`）全绿（4 文件 / 27 用例）
