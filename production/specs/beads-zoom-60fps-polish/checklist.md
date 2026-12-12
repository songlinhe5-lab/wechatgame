# Checklist: 快速缩放冲 60fps：帧指纹去反射、命令对象池复用与离屏滞后回收

> 关联：`production/specs/beads-zoom-60fps-polish/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1258`

## 1. 契约与白名单
- [ ] 全部修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带并发工作树既有未提交改动）
- [ ] 导出符号、签名与常量（`RenderModelBuilderOptions`、`endLive`、`blitPoolCapacity`、`WORLD_DEACTIVATE_GRACE_FRAMES`、`WorldKeyedSlotPool(keyCap, graceFrames)`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项，未改动 `packages/framework/src/contracts/**`（ADR-0040）与 `games/beads/src/view/play-page.ts`

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且未在 `src/` 下新增 `.ts` 文件（零新增 `.ts.meta` 需求）
- [ ] L2/L3：`packages/framework/src/core/render/render-model.ts` 与 `games/beads/src/view/bead-tint-mask.ts` 无 `cc`/DOM/`wx`/`window`/`document`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与热路径：`signature()` 消除命令层 `for..in` 反射；`reuseCommands: true` + `endLive()` 热路径零 `BlitCommand` 分配与数组拷贝；无无闸门 `console.log`，无 ES5 spread 违例

## 3. 测试覆盖与自动化门禁
- [ ] 测试文件真实断言了 `spec.md §6` 全部 5 类场景（未削弱既有断言，`ADR-0024 J-2` 独立快照契约仍绿）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:es5spread`、`pnpm run check:contracts`、`pnpm run cocos:check` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] `@wxgame/framework` 全量单测与 beads 定向单测全绿
- [ ] `pnpm run verify` 已跑并核实全部结果（并发既有脏件引发的红项按 `K-243` 如实标注，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过（5 处镜像同步到位）
- [ ] `play-page.ts` 命令流未改，UI 金样零漂移（无需重抓金样）
- [ ] 真机/模拟器复验 `[R]`：快速缩放期间观察左上角性能面板，确认 `tick` 明显下降且帧率稳定接近 60fps、切回主菜单无残珠

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1258` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1258` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
