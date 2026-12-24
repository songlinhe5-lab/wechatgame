# Checklist: Wave F5d · 收回对局宿主下划线外直面

> 关联：`production/specs/beads-refactor-wave-f5d-host-visibility-shrink/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1415`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `spec.md` 文首含「上下文读取预算声明」，且施工按 `#region` 分段读宿主
- [ ] `BeadsGame` 无下划线公共签名、构造选项、`createBeadsGame` 与 `spec.md §3.1` 一致
- [ ] §3.2 的 61 个成员均为 `protected`；基线 5 个名字仍公开；无成员被改成 `private`
- [ ] 宿主 `as unknown as` 仍恰 1 处；22 处操作调用已改吃保存下来的擦除句柄
- [ ] 未触碰 `spec.md §5` Out of Scope（含规划归档与 Track 5）

### 1.1 开工基线（K-051 / K-183）
- 开工 HEAD：
- 宿主官方行数 / tok：
- 无修饰符下划线成员 / 显式 public 翻出 / 保持公开 / 收回：
- 宿主 `as unknown as` 处数：

### 1.2 完工体量与可见性
- 宿主官方行数 / tok：
- 无修饰符下划线成员剩余：
- `protected` 收回名数：
- 协调器 / wiring 是否改动（默认零改；若改须登记文件与 typecheck 证据）：

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与数据驱动：`update` / `step` / `buildRenderModel` 热路径零不必要对象分配，无遗留无闸门 `console.log`，色值进 `palette.ts`，魔法数字进 `tuning` / 关卡配置

## 3. 测试覆盖与自动化门禁
- [ ] 白名单测试只改访问方式，未削弱既有断言
- [ ] 新增 `beads-game-host-visibility.test.ts` ≤400L，且覆盖 `spec.md §3.4.3` 三条
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] 本单不改 UI 几何/颜色/渲染流；金样本不重抓

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1415` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1415` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
