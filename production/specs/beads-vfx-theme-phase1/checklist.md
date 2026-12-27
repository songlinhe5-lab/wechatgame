# Checklist: 装扮馆光效主题（`VfxTheme`）一期可感升级

> 关联：`production/specs/beads-vfx-theme-phase1/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1447`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动；既有并发脏件按 K-045/K-243 只报不修）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 39.7k tok ≤ 60k）
- [x] 导出类型、函数签名、色板与 `spec.md §3` 完全一致（`vfx-theme-phase1-effects.test.ts` 已锁）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（0 新 PNG/音频、0 冻结常量改动、0 存档升版；`SAVE_VERSION=7`/`META_SAVE_VERSION=3`）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与数据驱动：`overlays-finale.ts` / `finale-and-confetti.ts` / `theme-cards.ts` / `draw-tray.ts` 渲染热路径均用模块级预分配缓冲（零热路径分配）；无 `console.log`；非数据表零裸 hex
- [x] S1/S2/S4 门禁：`vfx-theme-and-tray-skins.test.ts` S1/S2/S4 全绿（`classic` 零漂移、U1/M2 优先、`reduceMotion` 降级）

## 3. 测试覆盖与自动化门禁
- [x] 新增聚焦单测 `games/beads/tests/vfx-theme-phase1-effects.test.ts`（395L ≤ 400L），8/8 全绿（含 `T-Fix-02` 补强的 `reduceMotion` / `drawSweep` / `drawFinaleFireworks` 阴性判别断言）；仅最小适配 `vfx-theme-and-tray-skins.test.ts` 中 5 处过期 S4/S5/S6 断言
- [x] 未新增 `config/tuning.js` barrel 导入（含测试文件已直连子文件）
- [x] `pnpm run typecheck` 通过（framework / beads + opendata / breakout 三包均 Done）
- [x] `pnpm run check:arch` 本任务零新增违例（`T-Fix-01` 已将 `draw-powerup-band.ts` 497L、`finale-and-confetti.ts` 499L、`draw-tray.ts` 679L 全部收敛至棘轮上限内，`meta-action-coordinator.ts` 675L 低于基线 676L）；`pnpm run check:es5spread` 通过（439 files OK）
- [x] `pnpm run check:links`（OK）与 `pnpm run check:tasks`（OK）通过；`pnpm run check:frozen-values` 仅报既有存量 `AUDIO_CLIP_TOTAL`（§3=35 vs 代码=38，本单未动）
- [x] 定向 `vitest` 实测：`vfx-theme-phase1-effects` 8/8、`skins-dual-tab` 9/9、`toast-view` 5/5、`confetti` 14/14（36/36 全绿）；`vfx-theme-and-tray-skins` 28/33（余 5 项全为既有并发脏件 K-243）
- [x] `pnpm run verify` 全量门禁运行完毕（既有存量红与并发脏件按 K-243 如实披露，本单零新增失败）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `node tools/scripts/sync-framework-to-cocos.mjs`（写入 11）且 `--check` 通过（beads framework 129 + game 295；breakout framework 129 + game 16）
- [x] `classic` 默认态下 `vfx-theme-and-tray-skins.test.ts` S2 字节级相等校验通过（未注册/空串/classic 命令流逐字节一致）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1447` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1447` 已执行并记录沉淀统计
- [ ] 已按 K-045 仅暂存本单白名单文件 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
