# Checklist: 阶段 2 感官升级包 D2——暖木卷帘进关轻转场、微动效收口与 48×48 全感官终验

> 关联：`production/specs/beads-phase2-transition-polish-and-perf-verify/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1294`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（1 拷入贴图 + 1 新增专项测试 + 1 新增真机验收卡 + 源码与同步 Cocos 镜像 + 4 宿主/harness/bench 文件 + 随迁测试 + 2 交接单；零改动 `packages/framework/**`、`.meta`、`systems-index.md`、`sprint.ts`、音频资产及金样夹具）
- [x] `ui_curtain_linen.jpg`（方案 B 49.2 KB）已原样拷入 `cocos/assets/textures/` 并登记于 `DIALOG_CONTENT_TEXTURES`（15 键）与 `beads-blit-carrier.ts`，`check:assets` 0 孤儿 0 断链 0 死登记
- [x] `P2-1` 已闭环：`serve-harness.mjs` 开放 `/play-assets/`，`dev/harness/main.ts` 登记 `comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge` / `curtainLinen` 4 键
- [x] `P2-2` 已闭环：`CrashSnapshot` 增可选 `runFlowScore?: number`（`CRASH_VERSION` 保持 `1`），崩溃恢复保值且兼容老快照
- [x] 380ms 亚麻卷帘进关转场、110ms 取消选中缓落、220ms 托盘扩容抽屉展开签名与行为与 `spec.md §3` 完全一致
- [x] `JV-1` `beads-ux03-bench.mjs` `C4` 全感官满载实跑取证完成，`JV-2` `production/qa/beads/phase2-juice-device-acceptance.md` 已落盘

## 2. 工程红线（L1–L5、§3.8 与性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`；零新增 `games/beads/src/**/*.ts`
- [x] L2/L3：`packages/framework/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：源码零 `Math.random()`；`buildRenderModel()` 纯只读；8 个新 FX 字段全部登记于 `FX_SHARD_FIELDS`；`resetForLevel()` 与 `clearComboPresentations()` 完整清零
- [x] 热路径零分配 & ES5 合规：单槽复用、零对象 spread（过 `check:es5spread`）、零裸 hex
- [x] §3.8 红线：零位移屏震、所有振荡周期 ≤ `1.5Hz`（< 3Hz）、单峰包络 0 往复、`reduceMotion` 全链路优雅退化

## 3. 测试覆盖与自动化门禁
- [x] `tests/phase2-transition-polish-and-perf.test.ts` 覆盖 S1–S5，随迁测试未削弱覆盖
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check`、`node tools/scripts/check-assets.mjs` 通过
- [x] `tests/ui-golden.test.ts`（11 态 0 漂移）与 `tests/bead-style-seal.test.ts`（12/12 0 漂移）全绿
- [x] `pnpm run verify` 全量门禁通过（PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0，禁止把 SKIP 报 PASS）

## 4. 镜像同步与 2.8 统一真机人工门 `[R]`
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] `[R]` **2.8 统一真机验证**（不阻塞代码盲审）：在 Cocos Creator 导入 4 张新切图生成 `.meta` 后构建扫码，按 `production/qa/beads/phase2-juice-device-acceptance.md` 逐项验完包 A–D2（iOS / Android / 鸿蒙）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行）
- [ ] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1282/1283/1284`）、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8d-2`）与 `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` 已更新
- [ ] `pnpm run kb:sync -- --task=WXG-T-1294` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
