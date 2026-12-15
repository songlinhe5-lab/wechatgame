# Checklist: 阶段 2 感官升级包 D1——真机托盘热修、心流四阶连击、关卡分与通用飞钟结算

> 关联：`production/specs/beads-phase2-flow-combo-score-and-tray-fix/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1291`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（1 新增测试 + 3 张拷入 UI 切图 + 4 规范文档 + 18 源码 + 18 Cocos 镜像 + 随迁测试/`clear` 单态金样 + 2 交接单；零新增 `games/beads/src/**/*.ts`，未触碰 `packages/framework/**`、`.meta`、`sprint.ts`、音频资产与 `cocos/settings/**`）
- [x] `systems-index.md`（v2.27）、`systems-index-changelog.md`、`score-combo.md`、`ui-architecture-beads.md §12` 与 `config/tuning/gameplay.ts` 同步对齐，冲刺 C2/C3/C4 与匠人订单 `combo-flow` 零回归
- [x] 已接线 `WXG-T-1292` 3 张暖木切图（`menuBitmapReady` 双腿，`check:assets` 0 孤儿 0 死登记）与 `WXG-T-1293` 3 条真采样（`AUDIO_CLIP_COMBO_FEVER` / `AUDIO_CLIP_TIME_BONUS` / `AUDIO_CLIP_NEW_BEST`）
- [x] `_trayCanExpand()` 单源收口修复无广告/禅意托盘 12 槽点不中，`drawBrushPowerupFx` 同步预览行
- [x] `FLOW_COMBO_*`、`LEVEL_SCORE_*`、`computeNormalLevelScore`、通用 `+Xs` 飞钟、暖木心流胶囊、四阶铜牌/光晕飘字、Fever 盘缘与 `ClearPanel` 总分滚动/新纪录/星屑签名与行为与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` Out of Scope 项（进关卷帘、取消缓落、扩容抽屉、`JV-1`/`JV-2` 留归包 D2）

## 2. 工程红线（L1–L5、§3.8 与存档兼容）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：源码零 `Math.random()`；`buildRenderModel()` 纯只读；全部新增快照字段已登记 `snapshot-shards.ts`；`resetForLevel()` 完整清零新状态
- [x] 热路径零分配 & ES5 合规：飞钟池 / 飘字池 / 顶点 scratch 均预分配复用；零对象展开（过 `check:es5spread`）；零裸 hex
- [x] §3.8 红线 & D-4 防逃课：零位移屏震；Lv4 Fever 盘缘呼吸 ≤ `1.5Hz`（< 3Hz）；高阶连击加时按 D-4 累计到账补偿不破坏判星公平性；`reduceMotion` 全链路退化
- [x] 存档兼容：`SAVE_VERSION` 保持 `7`，`settleBestByUid` 老档 0–4200 无损保留，`bestComboByUid` 缺省 `{}` 且云端 CRDT `Math.max` 合并

## 3. 测试覆盖与自动化门禁
- [x] `tests/flow-combo-score-and-tray-fix.test.ts` 覆盖全部 Scenario 1–6，随迁测试未削弱覆盖
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [x] 定向 `vitest`、`tests/ui-golden.test.ts`（仅 `clear` 1 态更新，其余 10 态零漂移）与 `tests/bead-style-seal.test.ts`（12/12 零漂移）全绿
- [x] `pnpm run verify` 全量门禁通过（如实披露 PASS/WARN/SKIP/FAIL，禁止把 SKIP 报 PASS）

## 4. 视觉基线、Cocos 镜像与真机人工门 `[R]`
- [x] 静态默认对局帧零新增图元；`clear` 单态金样经干净 detached worktree 两遍确定性自证重抓并完成 §12 登记
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 与 `check:assets` 通过（镜像写入 18 件 = 白名单源码，0 孤儿 0 死登记）
- [ ] `[R]` 真机实测（不阻塞代码盲审）：验证无广告位下托盘 12 槽全可点选、四阶递减窗口手感与紧迫感、暖木心流胶囊与铜牌/锻金光晕飘字层次、Lv3/Lv4 与清色 `+Xs` 飞钟弹跳、结算总分滚动与新纪录印章

## 5. 收尾闭环（盲审 PASS 后由盲审端执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8d-1`）与 `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` 已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1291` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 一轮盲审收口记录（2026-12-15 · Antigravity/Neon）
- **审阅范围**：`3c0942a6..60a2e9f9`（施工 `06e0bc3f` + 金样重抓与 §12 登记 `60a2e9f9`）+ 工作树（排除 K-045 本机 `information.json`）。
- **结论**：**PASS（零 P0 / 零 P1，3 条非阻断 P2 记注）**。
  - 自动化门禁：定向 12 套件 **222/222 PASS**（含专项 `flow-combo-score-and-tray-fix.test.ts` 13/13、`ui-golden.test.ts` 13/13 仅 `clear` 1 态更新、`bead-style-seal.test.ts` 12/12）；`pnpm run verify` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（`check:assets` 77/77，0 孤儿 0 断链 0 死登记；`check:frozen-values` OK；3 张拷贝 PNG 与方案 B SHA256 逐字节一致）。
  - `[P2-1]` 白名单路径勘误追认：`spec.md §4` 原误写 `src/config/bitmap-assets.ts`，执行端正确改写实际真源 `cocos/assets/scripts/host/beads-blit-carrier.ts`，予以追认；`dev/harness/main.ts` 未在白名单内，浏览器 harness 暂走程序化兜底腿，留包 D2 顺带补 3 行映射。
  - `[P2-2]` `CrashSnapshot` 未持久化 `_runFlowScore`（`crash-snapshot*.ts` 不在白名单内，执行端未越界修改），强杀重进时仅丢失崩溃前已累计连击落珠分，留包 D2 顺补 1 字段。
  - `[P2-3]` `gameplay.ts` / `save-schema.ts` / `state.ts` / `clear-panel.ts` 若干新增注释误标 `v2.26`（实际 `systems-index.md` 与 `changelog` 已正确写 `v2.27`），零运行影响。
