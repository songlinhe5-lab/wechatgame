# Checklist: 快速缩放冲 60fps：帧指纹去反射、命令对象池复用与离屏滞后回收

> 关联：`production/specs/beads-zoom-60fps-polish/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1258`

## 1. 契约与白名单
- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带并发工作树既有未提交改动）——本单改动 13 文件 + 台账 2 件全部在白名单；工作树另有并发脏件 `games/beads/package.json`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` **非本单所改**（K-243 只报不修）
- [x] 导出符号、签名与常量（`RenderModelBuilderOptions`、`endLive`、`blitPoolCapacity`、`WORLD_DEACTIVATE_GRACE_FRAMES`、`WorldKeyedSlotPool(keyCap, graceFrames)`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项，未改动 `packages/framework/src/contracts/**`（ADR-0040）与 `games/beads/src/view/play-page.ts`（`check:contracts` 116 冻结符号绿；play-page 工作树零 diff）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且未在 `src/` 下新增 `.ts` 文件（零新增 `.ts.meta` 需求）
- [x] L2/L3：`packages/framework/src/core/render/render-model.ts` 与 `games/beads/src/view/bead-tint-mask.ts` 无 `cc`/DOM/`wx`/`window`/`document`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与热路径：`signature()` 消除命令层 `for..in` 反射（12 种命令单态 `switch` 直读 + T-Fix-02 可选字段存在位图纯位运算，仅未冻结 `fx` 袋保留逐值遍历）；`reuseCommands: true` + `endLive()` 热路径零 `BlitCommand` 分配与数组拷贝（`vertices` 走零拷贝 `subarray`、`transform`/`backPan` 外壳复用）；T-Fix-01 `_worldCanDefer` 判据为实例字段复用回调（⛔ 帧内建闭包）、视口宽高 `setWorldTransform` 一次性缓存；无无闸门 `console.log`，`check:es5spread` 绿

## 3. 测试覆盖与自动化门禁
- [x] 测试文件真实断言了 `spec.md §6` 全部 5 类场景（未削弱既有断言，`ADR-0024 J-2` 独立快照契约仍绿——framework 全量 760/760）；T-Fix 轮新增：`isWorldSlotOffscreen` 边界 + `canDefer` 当帧停用回归（`board-world-gpu-zoom` 19 例）、signature 存在位图反碰撞 7 组（`render-model` 44 例）、App 槽池真复用双脏帧断言（`ref1 === ref2` + 跨帧清零，**变异自证**：去掉 `reuseCommands: true` 必红已实测）
- [x] `pnpm run typecheck` 通过（framework / breakout / beads 三包）
- [x] `pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run cocos:check` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `@wxgame/framework` 全量单测（760/760）与 beads 定向单测（`board-world-gpu-zoom` + `blit-carrier-reuse` + `blitdbg-switch` 36/36）全绿
- [x] `pnpm run verify` 已跑并核实全部结果：**24 PASS / 0 SKIP / 2 FAIL**（T-Fix 轮复跑）—— ① `check:arch` 11 处违规全在未触碰的 `play-page.ts:567-578,731` 硬编码 `#rrggbb`（该文件工作树零 diff ⇒ 提交内容存量红）；② `test` 腿 beads 23 例失败（11 文件）经**两轮** stash 本单文件于 HEAD 基线复跑逐例复现（首轮 17 例 / 8 文件；T-Fix 轮新增 6 例 `debug-flags` / `stars-total-hud` / `ui-golden` 在当前 HEAD 基线同样 6 failed / 19 passed 全复现）⇒ 均为并发工作存量红（K-243 只报不修，与本单无因果）。两项**均不当作 PASS**

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过（5 处镜像同步到位：beads framework×2 + game×1、breakout framework×2）
- [x] `play-page.ts` 命令流未改，UI 金样零漂移（无需重抓金样；`harness:smoke` / `mask:diff` / `check:cocos-mask` 绿。注：`wxg-t-298-ui-golden.json` 工作树脏为并发改动，非本单）
- [ ] 真机/模拟器复验 `[R]`：快速缩放期间观察左上角性能面板，确认 `tick` 明显下降且帧率稳定接近 60fps、切回主菜单无残珠（⛔ 本环境缺真机/AppID，留待真机腿）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1258` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1258` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
