# Checklist: GPU 光效固定框架拆分、ParticleSystem2D 池与 2×2 合图规范（M2-0）

> 关联：`spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1456`

## 1. 契约与白名单
- [x] 全部新增/修改文件严格落在 `spec.md §4` 白名单内（无夹带并发脏件 `K-045`；仅同步更新 `vfx-gpu-foundation-static.test.ts` 指向拆分后的三模块）
- [x] `BeadsVfxDirector` 既有公开 API 与 `PowerupGpuFxHost` 零破坏，`VfxLabController` 与 `powerup-gpu-fx.ts` 零修改通过全部校验
- [x] 单文件体量：`vfx-director.ts` ≤ 260L、`vfx-theme-loader.ts` ≤ 280L、`vfx-pool-runner.ts` ≤ 320L、`vfx-theme-manifest.ts` ≤ 240L

## 2. 工程与性能红线
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`vfx-theme-manifest.ts` 零 `cc`/DOM/`wx`；`scripts/vfx/*.ts` 相对导入无 `.js` 后缀、零裸 `wx.`/`tt.`
- [x] L4/L5：全包零 `Math.random()`；`vfx-pool-runner.ts` tick 热路径零对象分配、零 `mat.setProperty('ringParams', ...)`
- [x] Shader 红线：`vfx-ring-dissolve.effect` 与 `vfx-ring-lite.effect` 零 `cc_spriteTexture`；`vfx-ring-lite.effect` 零 `texture(`

## 3. 自动化门禁
- [x] `pnpm run framework:sync:check` 通过
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:es5spread` 通过
- [x] 定向 `vitest`（`vfx-theme-manifest.test.ts`、`vfx-quality-governor.test.ts`、`vfx-gpu-foundation-static.test.ts`、`powerup-gpu-vfx-events.test.ts`）全绿（4 文件 / 27 用例）

## 4. Cocos 编辑器人工门（`[R]`）
- [x] `[R]` 打开 Cocos Creator 3.8.8 刷新资源库，自动签发 `vfx-theme-manifest.ts.meta`、`vfx-theme-loader.ts.meta`、`vfx-pool-runner.ts.meta`
- [x] `[R]` 在 `VfxLab.scene` 中连续快速点击触发多个落子环，确认并发扩散环进度互不覆写、无 WebGL 报错（用户已确认可按本版落地，后续再继续打磨视觉细节）
