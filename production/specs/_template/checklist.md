# Checklist: <Feature Title>

> 关联：`production/specs/<feature>/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-xxxx`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `spec.md` 文首含「上下文读取预算声明」（必读文件 tok 估算；>60k 已标 `#region` / 行区间分段读）
- [ ] 导出类、函数签名、枚举、常量与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与数据驱动：`update` / `step` / `buildRenderModel` 热路径零不必要对象分配，无遗留无闸门 `console.log`，色值进 `palette.ts`，魔法数字进 `tuning` / 关卡配置

## 3. 测试覆盖与自动化门禁
- [ ] 测试文件真实断言了正常路径、空状态、越界索引/极端数据与异常态（未削弱既有断言）
- [ ] 新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」，未向千行大测堆砌
- [ ] `games/beads/src` 新增/迁出切片文件直连 `config/tuning/<subfile>.js`，无新增 `config/tuning.js` barrel 导入
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 若改动 `packages/framework/src/**`：已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] 若改动 UI 几何/颜色/渲染流：已使用 `ui-golden-capture.ts` 重抓金样本（禁止手改夹具）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-xxxx` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-xxxx` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
