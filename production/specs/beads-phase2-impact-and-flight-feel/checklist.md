# Checklist: 阶段 2 感官升级包 A——核心打击与飞行手感

> 关联：`production/specs/beads-phase2-impact-and-flight-feel/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1285`（收编 `WXG-T-1274` / `1275` / `243` / `1280`）

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/**/*.ts`，未触碰 `ctx/savings-baseline.json` 与并发脏件）；执行期扩单随迁 `seal-fixture.ts`（用户 2026-12-14 授权，spec §4 已补记，仅排空预算随迁非改期望值）
- [x] `motion.ts` 新常量、`BeadMaterialImpactProfile` / `resolveBeadMaterialImpact` / `hapticForBatchImpact`、`scene-vfx.ts` 5 个纯函数包络、`BeadsSnapshot` 11 个特效片字段、`FeedbackFx` 与 `FilledBeadOptions.scaleX/scaleY` 签名与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`packages/framework/**`、`systems-index.md`、`audio.ts`、`effects-dispatch.ts`、`combo-vfx.ts`、`view-model.ts` 与金样本/封箱夹具均零改动）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（微星屑角度走黄金角确定性派生）；`buildRenderModel()` 只读、视图层不持有游戏状态；新增 11 个字段全部登记进 `FX_SHARD_FIELDS`
- [x] 热路径零分配：`_impacts` 16 槽、快照数组、`impactScratch`/`impactRingScratch` 与 `beadDraft` 全量预分配复用，逐格显式复位 `scaleX/scaleY`（K-245 防串漏）；源码零对象 spread（过 `check:es5spread`）；零裸 hex（全部复用 `BEAD_HIGHLIGHT_HEX` / `WOOD_CONTROL_INK.goldAccent` / `endpointOf(inks, c).lit`）
- [x] §3.8 红线：`batchPulseScale` 与 `neighborRippleScale` 仅缩放零位移；所有包络单峰 0 往复（≤3Hz）；跨格错点降级 `armDenied` 不重启红框闪烁（≤2 次/秒）；`hapticForBatchImpact` 绝不输出 `heavy`；`reduceMotion` 全链路干净退化

## 3. 测试覆盖与自动化门禁
- [x] `tests/impact-and-flight-feel.test.ts` 覆盖全部 Scenario 1–5（30 例），且既有 `fill-pop` / `flight-fx` / `feedback-vfx` / `bead-material-feedback` / `denied-press` / `ux03-render-baseline` 未削弱任何断言（beads 全量 vitest 绿）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [x] 定向 `vitest`、`tests/ui-golden.test.ts`（13/13 零漂移）与封箱测试全绿（bead-style-seal 12/12 + 夹具一致性 1/1）
- [x] `pnpm run verify` 全量门禁通过（盲审端独立实跑 **26 PASS / 0 WARN / 0 SKIP / 0 FAIL**，含 `check:cocos-mask` 1.5s PASS；执行端记录的 `check:cocos-mask` 红已证实为执行端本地旧产物环境差）

## 4. 视觉基线与 Cocos 镜像
- [x] 静态默认帧零新增图元，未改动任何金样本或封箱夹具期望值（逐字节零漂移：ui-golden 13/13 + seal 12/12；封箱夹具仅随迁排空预算，见 §1 扩单记录）
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（镜像写入 9 件 = 白名单源码，meta 由编辑器生成零触碰）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1274/1275/243/1280`）与 `production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8a`）已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1285` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 独立盲审结案记录（2026-12-14 · Antigravity / Neon）
- **裁决**：**一轮盲审 PASS（零 P0 / 零 P1，3 条非阻断 P2 记注）** · 审阅范围 `99a67173..9a87a56b`（施工提交 `9a87a56b`）
- **实测门禁**：定向 12 套件 **246/246**（`impact-and-flight-feel` 30/30、`ui-golden` 13/13 零漂移、`bead-style-seal` 12/12、`bead-render` 39/39）、`framework:sync:check` OK、`pnpm run verify` **26/26 PASS / 0 WARN / 0 SKIP / 0 FAIL**、`kb:sync` 0/0/0/0。
- **非阻断 P2 记注**：① `play-page.ts:1595-1616` 邻珠涟漪前 30ms 延迟窗（`rs===1`）若同格叠加 `deniedP>0` 会短暂覆写 `deniedS`，后续微调可补 `deniedP<=0` 或 `rs!==1` 守卫；② `scene-vfx.ts:624-639` 挤压回弹三段现为线性插值（端点/单峰/退化全合规），真机盲测 `JV-2` 可按体感微调缓动；③ 追认用户授权扩单 `seal-fixture.ts` 排空预算 `0.3→0.55s`（零改期望哈希/计数）。
- **遗留移交（2026-12-14 · 用户选③）**：执行端本机 `check:cocos-mask` 环境红（构建产物 10:51 早于 `detail/` 8 张源件 13:49 量化重出，「包旧源新」BD-61 型）**不随本单清红**——重建两步（`pnpm run build:cocos` + 复跑 `check:cocos-mask`/`verify` 应 26/26）已并入并发单 `WXG-T-1231` 收尾清单（`production/specs/beads-phase2-artisan-orders/checklist.md` §5），其收尾构建时一并清除；Task 5 的「全量门禁全绿」腿以该重建为最终闭环条件。 ✅ **已清红（2026-12-14 复核销账）**：`WXG-T-1231` 收尾全量重建（发现增量构建不重出 `subpackages/textures` ⇒ 删 gitignore 产物目录强制全量；无 GUI 会话 Electron sandbox 崩溃 ⇒ `build-cocos.mjs` 增 `COCOS_NO_SANDBOX=1` headless 开关；版本腿 1.0.277→**1.0.279**），本端独立复核 `check:cocos-mask` **OK（35 件全绿）**、`pnpm run verify` **26/26 PASS / 0 WARN / 0 SKIP / 0 FAIL**，Task 5 全绿腿闭环（其施工 `ed68ef5a` + 收口 `260e561b`）。
