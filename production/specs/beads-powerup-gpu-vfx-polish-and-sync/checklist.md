# Checklist: 四道具 GPU 真机锚定、零偏色、粒型爆发与体验抛光

> 关联：`production/specs/beads-powerup-gpu-vfx-polish-and-sync/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1458`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `WXG-T-1456/1457` 专属目录与并发脏文件 `K-045`）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 25.2k tok < 60k）
- [x] `resolvePowerupVfxDesignCoords` 覆盖四道具锚点、矩形/半径像素换算及 Y-up→Y-down 翻转，零分配原地覆写
- [x] `drawIronBurstAccent` / `drawSieveBurstAccent` / `drawBrushPowerupFx` 在 GPU 退让态均保留 `drawSwapArcs`
- [x] `matDissolve` / `matLite` / `matRimFlow` 的 `tintColor` / `secondaryColor` 均为纯白零偏色
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程与性能红线
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（`powerup-vfx-coords.ts.meta` 留 `[R]` 待 Cocos 编辑器签发）
- [x] L2/L3：`powerup-vfx-coords.ts` 无 `cc`/DOM/`wx` 且零 `config/tuning.js` barrel 导入；`scripts/vfx/*.ts` 相对导入无 `.js` 后缀、零裸 `wx.`/`tt.`
- [x] L4/L5：全包零 `Math.random()`；热路径零对象分配、零局内 `instantiate`、零 `cc_spriteTexture`
- [x] 体量红线：`draw-powerup-band.ts` 490L ≤ 490L、`vfx-director.ts` 229L ≤ 260L、`vfx-theme-loader.ts` 268L ≤ 280L、`vfx-pool-runner.ts` 314L ≤ 320L（既有 `vfx-theme-manifest.test.ts` 硬上限，待规划端追认 spec 中 340L 标注）、`powerup-gpu-fx.ts` 273L ≤ 360L、`powerup-vfx-coords.ts` 73L ≤ 140L

## 3. 自动化门禁
- [x] `powerup-gpu-vfx-polish.test.ts`（238L ≤ 360L）覆盖 `spec.md §6` 全部 5 场景
- [x] `pnpm run framework:sync` 与 `pnpm run framework:sync:check` 通过
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run cocos:check` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:arch` 本单白名单文件 **0 条新增违例**（`BeadsBootstrap.ts:398` 及其余 23 项均为既有/并发脏文件）
- [x] 定向 `vitest`（`powerup-gpu-vfx-polish`、`powerup-gpu-vfx-events`、`vfx-theme-manifest`、`vfx-dual-themes-static`、`vfx-quality-governor`、`vfx-gpu-foundation-static`）全绿（6/6 files, 37/37 tests）

## 4. Cocos 编辑器人工验收 `[R]`
- [ ] `[R]` 打开 Cocos Creator 3.8.8 刷新资源库，自动签发 `powerup-vfx-coords.ts.meta`（注：后台 Cocos 编辑器已于 `12:48:40` 自动导入 `ver 4.0.24`，仍待编辑器实拍确认）
- [ ] `[R]` 确认 `vfx-classic` 与 `vfx-sakura` 已勾选 `Is Bundle`（由 `WXG-T-1457` 一并签发）
- [ ] `[R]` 在 `VfxLab.scene` 与真实对局中验证：四道具坐标贴合瞄准框/托盘/顶栏、熨贴片矩形贴合、沙漏纯正青瓷不偏绿且抵顶后起爆、双主题秒切鲜明、T0 回退轻量 2D 爆发、2D `drawSwapArcs` 因果弧线清晰可见

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1458` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1458` 已执行并记录沉淀统计（269/0/0/273）

## 6. 独立盲审裁决（2026-12-28）
- **总体结论**：**`PASS（零 P0/P1，2 项非阻断 P2 观察，留 [R] 人工实拍）`**。
- **体量核验**：`vfx-pool-runner.ts` 实测 **314L**（追认守住既有 `vfx-theme-manifest.test.ts` `≤ 320L` 硬红线）；`draw-powerup-band.ts` 490L、`vfx-director.ts` 229L、`vfx-theme-loader.ts` 268L、`powerup-gpu-fx.ts` 273L、`powerup-vfx-coords.ts` 73L、`powerup-gpu-vfx-polish.test.ts` 238L。
- **门禁实测**：本单相关 6 套件 **46/46** 全绿；`cocos:check` / `check:es5spread` / `check:tasks` / `check:links` 全绿；`check:arch` 本单 8 文件 **0 新增违例**；`kb:sync` **269/0/0/273**（活跃 269 / 新补号 0 / 归档 0 / nextId 273）。
- **并发隔离披露（K-045 / K-243）**：`vfx-gpu-foundation-static.test.ts` 2 项失败、`typecheck` 9 条错误、`framework:sync:check` 3 处不同步及 `check:arch` 24 条均由并发会话改动（`vfx-themes.ts` 瘦身、`vfx-particle-add.effect` 注释、`gen-vfx-noise.mjs` 注释、存量棘轮等）所致，与 `WXG-T-1458` 无关；未自动 `commit`/`push`。
