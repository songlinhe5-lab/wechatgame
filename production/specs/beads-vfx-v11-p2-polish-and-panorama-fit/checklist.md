# Checklist — `WXG-T-1475`（`beads-vfx-v11-p2-polish-and-panorama-fit`）

## 1. 契约与白名单自检
- [x] 所有改动严格落在 `spec.md §4` 白名单内，零新增 `src/`/`scripts/` `.ts` 文件，零手改 `.meta`/`.scene`/`.prefab`
- [x] 保留工作树内 `WXG-T-1470`/`1471`/`1473`/`1474` 与 14 份 Cocos 自动刷新 `.meta`，未触碰仓内并发脏文件（K-045 / K-243）
- [x] `layout.ts` / `lifecycle-debug-coordinator.ts` / `grid.ts` / `board-camera.ts` 及全链路调用点完成全景上下左右双向适配（四边 ≥ 1 豆宽间隙 + 进度条↔托盘走廊居中）
- [x] `view-model.ts` P2-1 顶部「过关！」暖胡桃浮标收紧为 `188×34`（`radius=17`、`pillY=barBottom-18`），1696 高屏底缘 `1477 > 1475.16`，与 27 行玫瑰严格零重叠（零 `snap.phase`）
- [x] 双主题 `iron-steam.plist` 升级 `maxParticles=18 / emissionRate=30 / startColorAlpha=0.38`（预乘 `1/771`）；`patch-vfx-classic-atlas8.py` 先从 `HEAD` 还原 4 格原手绘后重生成（加深 `steamPuff` 暖灰底影，`vfx-classic = 42,206 B ≤ 52 KB`）
- [x] `vfx-pool-runner.ts`（318L ≤ 320L）Stage 3 8 星升级为 4 大主星（`64×64`, `pal.flashHex`）+ 4 副星（`48×48`, `pal.accentHex`）`580ms` 错峰闪耀

## 2. 行数、预算与自动化门禁（执行端实跑并贴真实退出码）
- [x] `vfx-pool-runner.ts = 318L (≤ 320L)`、`board-camera-controller.ts = 435L`（0 行增量）、`board-interaction-coordinator.ts = 885L`（0 行增量）、新单测 `vfx-p2-and-panorama-fit.test.ts = 191L (≤ 300L)`
- [x] `vfx-classic = 42,206 B (41.22 KB ≤ 52 KB)`、`vfx-sakura = 44,548 B (43.50 KB ≤ 50 KB)`
- [x] `pnpm run framework:sync && pnpm run framework:sync:check`（退出码 `0`；beads 写入 10、与源码一致）
- [x] `pnpm run check:es5spread`（`0`）、`pnpm run check:tasks`（`0`）、`pnpm run check:links`（`0`）、`pnpm run check:arch`（`1`，25 条均为既有基线违例，本单 0 新增违例）
- [x] `pnpm run typecheck`（`2`，本单 0 报错；仅既有 `tests/table-mat-phase1-closeout.test.ts(36,10)` 与 `tests/table-mat-phase1-upgrade.test.ts(74,10)` TS6133）
- [x] 全部定向相机/全景/VFX Vitest（二次盲审复验 **21/22 套 192/192 全绿**，含 `vfx-p2-and-panorama-fit` 5/5、`wave3b` 6/6、`wave3c` 7/7、`wave3` 11/11、`camera-feel` 22/22、`confetti` 14/14、`flight-fx` 23/23；另 4 套存量红与并发会话正在改动的 `powerup-gpu-vfx-polish.test.ts:142` 按 K-243 披露不越界改动）

## 3. 真机实拍人工目检 `[R]`（执行端勿代勾）
- [ ] `[R]` 修长图形（如第 2-4 关玫瑰）开局、点「全景」与过关回全景时，自动在顶部进度条与底部托盘之间压缩居中，上下左右四边均留 ≥ 1 颗豆宽间隙，顶部与底部零触碰
- [ ] `[R]` 烫豆期间顶部 `188×34` 暖胡桃「过关！」浮标完全不碰玫瑰顶瓣；蒸汽柔和有层次无白灯珠过亮；第 3 拍 4 主星 + 4 副星清晰闪耀
