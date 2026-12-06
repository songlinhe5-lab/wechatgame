# Checklist · beads-lv04-timing-recalib-gate（WXG-T-1180）

> 执行端逐项勾选须附实测读数；盲审端零信任复核（⛔ 勾了不算，diff/门禁/断言才算）。
> 执行端 = Qoder（本会话规划+执行同轨），2026-12-06。Base Commit `74e273fd`。
> **状态（2026-12-06）：开闸批 T1–T5 全部完成并逐项取证**（下述全部门禁退出码 0，`verify` PASS 26 / FAIL 0）；
> 定案批不在本批范围，需真机样本过规程 §3 门槛后另领号（草案 §6 动作序）。

## 契约与白名单

- [x] 变更文件全集 ⊆ spec §4 白名单（逐笔 `git show --name-only`：`c600bf8c` 交接三件套+台账两件 / `b78f91a5` src×5 + 镜像×5 + 测试×2 / `c48715f8` qa×2 / `3c8be4fc` tools×2 + 根 package.json + 基线报告 / `5b47042b` 草案×1；提交面含 `ctx×3` 钩子自动件（同 1179/1181 口径，已披露）；range `74e273fd..HEAD` 内另有并发会话 1181 的 `bead-style-*`×3 / `seal-fixture.ts` / `games/beads/package.json` / `idle-hint.ts.meta` / `test-cases-k-ledger-2.md` / lv03+seal-recapture 交接件 ⇒ **非本单提交**，归属已核）
- [x] 事件 payload 只增不改既有键（`levelId/remaining/ratio/stars` 逐字保留；`analytics-feature.ts` 映射仅追加）；⛔ 无 filledRatio
- [x] `TIMING_SAMPLE_RING_MAX` 注释标明「诊断层 ⛔ 不进 systems-index §3」；`systems-index.md` / changelog 零 diff（`git diff --name-only 74e273fd..HEAD` 无该件）
- [x] `tuning/**` 零 diff；207 关 JSON `time/starTierK/pricing` 零 diff（`git status --short games/beads/design/levels/` 仅 `levels-spec.md` 本批 §5.0.1b 追加，singles/ 空）
- [x] 零新增 src 文件 ⇒ 镜像零新 `.meta`（`framework:sync:check` 绿 = 拷贝件与源码一致；镜像仅既有 5 件改写）
- [x] 其余 `level:cleared` 测试核对结论登记：**emit 侧旧形状不受影响，本批零改动** —— `effects-dispatch.test.ts`（:106/:187 广播零发声，不读新字段）、`audio-dispatch.test.ts`（:527/:727 同上）、`confetti.test.ts`（:313 只验 TRACKED 名单）、`sprint.test.ts`（:90 只读 `stars`）、`iron-finale.test.ts`（:644 仅注释）；全部消费方走 `?? ` 兜底 ⇒ 已由 `verify`（test 项 PASS 56.0s）整体跑过

## L1–L5 红线

- [x] L1：零 `.scene`/`.prefab`/`.meta` 手工改动（diff 文件集核验：仅 `framework:sync` 机械同步的 `.ts` 镜像；`check:arch` 的 611 件 WARN = 既存编辑器产物普查，非本批改动）
- [x] L2/L3：`packages/framework/**` 零 diff；`games/beads/src` 零 `import 'cc'`（`check:arch` OK，1 warning 即上条）
- [x] L4：零 `Math.random()`（新代码无随机源；环下标 = 单调写指针）
- [x] L5：`src/view/**` 零 diff
- [x] 热路径零分配：样本环 push 仅事件驱动（过关/失败），64 槽预分配；⛔ 每帧 new

## 采集通道（spec §6.1–6.3）

- [x] 过关/失败事件五字段（failed 四字段）与 getter 逐值一致；首通 true / 复刷 false —— timing-sample-probe.test.ts 读数：**9/9 绿**（环腿 3 + 真 game 腿 2 + 壳腿 4）；真 game 腿钉住 **actions 滞后语义**（payload = 发射瞬时值，终局 `actionsThisLevel` = 发射值 + 1；`_countAction` 在 `placeSelected`（内含 `level:cleared` 发射）返回后才计数 ⇒ 测试钉语义，⛔ 不改结算链）
- [x] 环满 64 覆盖最旧；rows() 逐行 JSON.parse；debugAllowed=false 零柄；dispose 删柄 —— 同上（含「不误删后继柄」一例）
- [x] analytics track 新字段断言更新后绿 —— architecture-features.test.ts 读数：**与上件合跑 13 passed (2 files)**（旧形状 emit ⇒ 新键全 `0`/`false` 兜底）

## 台账 / 规程 / 分析器 / 草案（spec §6.4–6.5）

- [x] jsonl 逐行可解析（node 逐行 `JSON.parse` 45/45）、仅内部留档读数（A01 九关 + 2026-12-02 四档 36 条）、零新造数据；`git check-ignore` exit 1（未被忽略，已入库 `c48715f8`）
- [x] 规程 BLOCKED 表 + 解除条件 + 空白回填表在、零预填数字（K-036/K-051）：§4 三张表全 `[待真机回填]`
- [x] 分析器基线报告产出（显式「不定案·样本不足」 = 报告 :300）；阈值判定（**校准触发**：均值 −19.2%、单关越 25% 共 5 关）/ n 规则（T0/T1 `uniform-scale`、T2/T3/BOSS `playtest-only`）/ cap 越界 = **0/0** 输出在
- [x] 无 `--samples-confirmed` 跑 `--apply` **exit=1** 且 singles/ 零写回（stderr = `[LV-04 机械闸] …`；手跑取证 + selftest spawn 各一次）；⛔ 本批未跑带旗标 `--apply`
- [x] selftest 全绿并入根 test 脚本（自动进 verify）—— 读数：**11 tests / 11 pass / 0 fail**
- [x] 草案含候选值 600/1200 / 推导证据（现库 569/864 零越界 + 480s 门禁⑦ + 644s 最紧 BOSS + T3 越界 0/0）/ n 门槛三档 / 下游清单 11 件 / K-151 存档兼容 / 定案动作序

## 自动化门禁（退出码全 0，⛔ SKIP 当 PASS）

- [x] `pnpm run typecheck` —— beads + breakout 均 Done，exit 0
- [x] `pnpm run check:arch`（OK、1 warning = 既存编辑器产物普查）/ `check:es5spread`（OK、303 shipped 文件）/ `check:frozen-values`（OK、三方零不一致）
- [x] `pnpm run levels:check` —— OK（beads + breakout）
- [x] `pnpm run framework:sync:check`（拷贝件与源码一致：beads framework 128 + game 160）/ `cocos:check`（检查 2、跳过 0、失败 0）
- [x] 定向 vitest（timing-sample-probe 9 + architecture-features 4）= **13 passed / 0 failed**
- [x] `pnpm run verify`：PASS **26** ｜ WARN **0** ｜ SKIP **0** ｜ FAIL **0**（首跑 FAIL 1 = selftest「关表零污染」断言钉空的**假红**，因同批已改 `levels-spec.md` ⇒ 改为跑前/跑后 porcelain 快照比对，重跑全绿；非产线问题）
- [x] `pnpm run check:links`（OK、agents=7 skills=56）/ `check:tasks`（STATUS OK；note H 行数观察哨属结构性提醒，非本批引入）

## 收尾闭环

- [x] levels-spec 新增 **§5.0.1b「样本通道与门槛」**（历史读数表零改动，只在 §5.0.2 前插新节）；计划文件 LV-04 行进度注（不勾框，复选框仍 `[ ]`）
- [x] `production/TASKS.md`（1180 行改 ✅ 开闸批完成 + 四笔 commit 号）/ `TASKS-DETAIL.md`（§WXG-T-1180 追加「开闸批完成 T1–T5 全落」六条 + 遗留登记）
- [x] `pnpm run kb:sync -- --task=WXG-T-1180`：沉淀统计 = 新增 **0** / 修改 **0** / 激活 **0** / 归档 **0**（活跃 246、nextId 250，“写入：无”⇒ 本批未改 `knowledge/**`）；沉淀候选 2 条待汇编：① 工具 selftest 用 `git status --porcelain` 钉「零污染」时不能钉空，须跑前/跑后快照比对（同批合法文档改动会造假红）② 台账聚合函数输出形状（数组 vs 计数）需被 selftest 与消费方同时钉住（本批首跑即靠 selftest 抓住 `players is not iterable`）
- [x] commit + push：本批六笔 = `c600bf8c`（交接包）/ `b78f91a5`（T1）/ `c48715f8`（T2）/ `3c8be4fc`（T3）/ `5b47042b`（T4）/ `2aabdc68`（T5）；`git ls-remote origin develop` = `2aabdc68…` = 本地 HEAD，`git reflog show origin/develop` 顶条 `update by push`（K-142 双取证）；本批六笔均 pathspec 提交，与并发会话 1181 的 `d1f77646`/`10dc491d`/`5ec8430b`/`139f1a64` 交错共线（快进、无改写）
- [x] 回传工具调用清单（见会话结论）