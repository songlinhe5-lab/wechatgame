# Checklist: Beads 烫豆演出「熔融感知」升级（方案 A）

> 关联：`production/specs/beads-iron-melt-upgrade/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1177`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
  - 盲审归属注（P2 非阻断）：`play-page.ts` 内 `drawFlights` 屏外钳边飞入 hunk（含镜像）属 **WXG-T-1149 根因①**，其归属提交 `c2c6b825` 正文已显式披露「已随 cda4b776 入库」；非本单契约内容、非隐匿夹带，flight-fx 守卫全绿，归属已登记台账详情节。
- [x] 7 个新常量名/值与 `spec.md §3.1` 逐字一致；既有 `IRON_*` 与 `ironFinaleEnvelope`/`ironCellFuseProgress` 签名零改动
- [x] `melt` 语义与 `spec.md §3.2` 一致：undefined/≤0/≥1 逐字节 = 改前；仅 hideHole 上下文生效；⛔ 原地写风格 layer
- [x] 未触碰 `spec.md §5` Out of Scope（含方案 C 档位系统不施工）；快照字段零新增；时序/音震/快进/相机/面板零改动

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：蒸汽/光泽/星屑全确定性（无 `Math.random()`）；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与数据驱动：演出循环纯标量零堆分配（scratch 复用）；色只走 `palette.panel`/`woodSheen` 既有档；魔法数字进 `motion.ts`；无遗留无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [x] 先红后绿：Task 1 新断言对旧实现红（记录红输出），实现后转绿；既有断言零削弱
- [x] S1 五要素断言真实覆盖：孔渐缩（双臂）、双 blit α 和=1、鼓胀过冲、蒸汽确定性、光泽/揭纸、定型帧负断言
- [x] S3 D1 / S4 边界（1×1、48×48、melt 判别力自证、跨关复位）/ S5 守卫波及面全绿
- [x] `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks` 通过
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [x] **零漂移硬不变式**：`ui-golden.json` 11 帧零重抓零漂移（`git diff` 为空）；`wxg-t-211-s3-seal.json` 零改动；若漂移 ⇒ 停下回报（K-167），⛔ 擅自重抓
- [x] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过（⛔ 手改镜像）
- [x] ux-spec v1.61 头注 + §5 过关庆祝行注记 + CHANGELOG 追加完成（时序/音震列零改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1177` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1177` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 执行端 / 盲审证据记录（回填区）

- **Task 1 先红证据（2026-12-05，Trae 执行端）**：`vitest run tests/iron-finale.test.ts` ⇒ **7 failed / 23 passed**；红项 = 新增 S1-①矢量臂孔渐缩 / S1-② tint 双 blit α / S1-③ 鼓胀过冲 / S1-④ 蒸汽 / S1-⑤ 光泽+揭纸 / S3 D1 孔渐缩 / S4-③ melt 判别力（`not.toBe(plain)` 腿当场红 = 通道未实现的判别力自证）；S1-⑥ 定型帧负断言对旧实现即绿（预期，属守卫腿）；既有 23 条全绿零削弱。
- **Task 2/3 转绿证据（2026-12-05，Trae 执行端）**：`vitest run tests/iron-finale.test.ts` ⇒ **30/30 全绿**（Task 1 的 7 红全转绿，既有 23 条零削弱）；扩至 S5 波及面 10 文件（iron-finale / bead-size-tier / bead-tint-arm / bead-style-settings / bead-style-seal / ux03-render-baseline / flow-audit-regressions / scene-vfx / confetti / snapshot-shards）⇒ **252/252 全绿、守卫零改动**。
- **测试口径修正（非削弱断言）**：Task 1 在途帧原用 `{ ...snap(ironFused=true), waveProgress }` ⇒ `fuseP` 被定型位短路为 1，且默认相机 fit=2 把 `gridCell/gridPitch` 烘焙成 60/64 ⇒ spec 绝对 px（33.1/31.5/33）失真。修正 = ① 在途帧改 `{ ...unfused, waveProgress }`（真链段2 `ironFused=false` 同口径）；② 熔融四测 `ironSnap(key, true)` 钉 `setZoomForDebug(1)`（断言内加 `gridCell===30` 自证）。断言文本与判据零删改。
- **零漂移核验**：`git diff HEAD -- games/beads/tests/__fixtures__/` **为空**（ui-golden 11 帧零重抓、seal 夹具零改动）；工作树改动 = spec §4 白名单内 11 文件（src 3 + 测试 1 + 文档 2 + 镜像 3 + tasks/checklist 2）。
- **门禁实测（2026-12-05）**：`typecheck` ✅；`check:arch` OK（1 WARN = 编辑器生成件存量提示，非本单）；`check:es5spread` OK（303 文件）；`check:frozen-values` OK（三方零不一致）；`check:links` OK（agents=7 skills=56）；`check:tasks` 通过（H/I note 为存量观察哨，非红）；`framework:sync` 写入 3 + `framework:sync:check` ✅ 一致；**`pnpm run verify` = PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0（全达标）**。

- **盲审收口证据（2026-12-05，Qoder 独立盲审，range `6f137905..cda4b776`，施工变更集 = `cda4b776^..cda4b776` 14 件）**：
  - 定向复跑：S5 波及面 10 文件 **252/252** 全绿（守卫零改动）；`ui-golden.test.ts` **13/13** + `flight-fx.test.ts` 合 36/36 绿；`verify` **26 PASS / 0 SKIP / 0 FAIL**；typecheck / arch / es5spread / frozen-values / sync:check / links / tasks 全绿。
  - 零漂移硬不变式实证：`cda4b776` 对 `tests/__fixtures__/` **零触碰**（含 seal）；区间内金样夹具仅变于并发 `6c1e80f9`（1145 P2-1 自述字段 2 行，十一帧 sha 零漂移，归属另案）。
  - **独立变异自证（两轮，验毕还原、工作树干净）**：① `draft.melt = fuseP` → `undefined` ⇒ 恰 **3 红**（S1-①矢量孔渐缩 / S1-② tint 双 blit / S3 D1）余 27 绿；② 鼓胀项→0 + 蒸汽循环→`k<0` + `p3`→0 ⇒ 恰 **3 红**（S1-③④⑤）余 27 绿 ⇒ 五要素新断言全部有牙非凑绿；还原后 30/30。
  - 测试口径修正审计：在途帧 `{...unfused, waveProgress}` 与真链一致（`ironFused=true` 短路 `fuseP=1`，源码实证）；`setZoomForDebug(1)` 钉绝对 px 口径含 `gridCell===30` 自证 ⇒ 非削弱断言。
  - L1–L5：新增行 `Math.random` 命中 2 处均为注释内 ⛔ 警示文本；framework 零触、无 `import 'cc'`、裸 hex 0、console 0；快照/时序/相机/面板/palette/bead-styles 文件零触。
  - 结论：**PASS**（1 条 P2 归属披露已登记，见 §1 注脚）。
  - **kb:sync（2026-12-05，--task=WXG-T-1177）**：新增 0 / 修改 0 / 激活 0 / 归档 0（活跃 246，nextId=K-250，写入无）；台账主表/领号锚/详情节已回填 ✅ 完成。