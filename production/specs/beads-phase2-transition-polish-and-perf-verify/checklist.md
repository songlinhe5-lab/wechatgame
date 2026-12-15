# Checklist: 阶段 2 感官升级包 D2——暖木卷帘进关轻转场、微动效收口与 48×48 全感官终验

> 关联：`production/specs/beads-phase2-transition-polish-and-perf-verify/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1294`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（1 拷入贴图 + 1 新增专项测试 + 1 新增真机验收卡 + 源码与同步 Cocos 镜像 + 4 宿主/harness/bench 文件 + 随迁测试 + 2 交接单；零改动 `packages/framework/**`、`.meta`、`systems-index.md`、`sprint.ts`、音频资产及金样夹具）
- [x] `ui_curtain_linen.jpg`（方案 B 49.2 KB）已原样拷入 `cocos/assets/textures/` 并登记于 `DIALOG_CONTENT_TEXTURES`（15 键）与 `beads-blit-carrier.ts`，`check:assets` 0 孤儿 0 断链 0 死登记
- [x] `P2-1` 已闭环：`serve-harness.mjs` 开放 `/play-assets/`，`dev/harness/main.ts` 登记 `comboPlaqueWood` / `comboPlaqueGold` / `newBestBadge` / `curtainLinen` 4 键
- [x] `P2-2` 已闭环：`CrashSnapshot` 增可选 `runFlowScore?: number`（`CRASH_VERSION` 保持 `1`），崩溃恢复保值且兼容老快照
- [x] 300ms 亚麻卷帘进关转场、110ms 取消选中缓落、220ms 托盘扩容抽屉展开签名与行为与 `spec.md §3` 完全一致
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
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1282/1283/1284`）、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8d-2`）与 `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` 已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1294` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 一轮盲审收口记录（2026-12-15 · Antigravity/Neon）

- **审阅范围**：`2c032968..3964d266`（执行提交 `3964d266`，Base `2c032968`；43 件变更 100% 落在 `spec.md §4` 白名单内 + pre-commit 自动重建 `ctx/{hot-files.md,index.json}`，零越界、零 `.scene/.prefab/.meta` 修改）。
- **结论**：**`PASS`**（**0 P0 / 0 P1**，3 条非阻断 P2 记注）：
  - **P2-1**：`production/qa/beads/phase2-juice-device-acceptance.md` §2 第 5–7 行时长上限为方案初稿值 `650/420/750ms`（实落库 v3 精裁实长 `725/365/1020ms`），§3.2 B1 仍沿用包 B `[2,4,7]` 口径（实际运行时已由包 D1 统一为四阶 `[3,6,10,15]`，见 §3.5 D1-1）。
  - **P2-2**：`beads-game.ts:3715` 与 `effects-dispatch.ts:104`（后者不在白名单内）残留 2 处 `v2.26` 纯注释，零行为影响。
  - **P2-3**：`drawTray` `12→24` 展开初帧 `fromLay = trayLayout(1)`（严格按 `spec §3.4` 实现），比展开前含预览行的 2 行面板略矮一格再弹至 3 行；2.8 真机目检观感若需微调可再收口。
- **资产与门禁取证**：
  - `ui_curtain_linen.jpg` SHA256 与 `cocos-ready/ui_curtain_linen.jpg` 逐字节一致（`c4dfc850e8dbb3931c7a6ca15f0a9d94dc29ef5edfd4439c8d597125acc67cce`）；`check:assets` 78 件 / 1259.9 KB，0 孤儿 / 0 断链 / 0 死登记。
  - 定向单测 **11 文件 / 200 用例 PASS**（含 `phase2-transition-polish-and-perf.test.ts` 19/19、`ui-golden` 13/13 零漂移、`bead-style-seal` 12/12 零漂移）；`beads-ux03-bench.mjs` `SYN-48x48 C4`（Apple M4，warmup=10/frames=60）视图 `p50=0.532ms / p95=1.176ms`，逻辑 `p50=0.060ms`，命令 `5356`（较 `C3` 仅 `+286`）。
  - 全量 `pnpm run verify`：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**。
  - `kb:sync --task=WXG-T-1294`：活跃 263，本次新增 0 / 修改 0 / 激活 0 / 归档 0。
  - 并发/本地工作树未跟踪文件守卫（K-045）：工作树中既有 `M games/beads/cocos/settings/v2/packages/information.json` 与本地 Cocos Creator 为包 D1 生成的 3 件 `ui_*.png.meta` 均未暂存、保持原状；`§4 [R]` 2.8 全阶段统一真机终验保持未勾，待 Cocos Creator 导入第 4 张新图 `ui_curtain_linen.jpg` 生成 `.jpg.meta` 后真机实测。
