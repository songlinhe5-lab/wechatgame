# Checklist: Wave F5c · `game/beads-game.ts` 状态容器化收到千行内

> 关联：`production/specs/beads-refactor-wave-f5c-beads-game-container-thin/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1413`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内
- [ ] `spec.md` 文首含「上下文读取预算声明」，且施工按 `#region` 分段读宿主
- [ ] `BeadsGame` 公共签名、构造选项、`createBeadsGame` 与 `spec.md §3.1` 一致
- [ ] 未改 `flow-modifiers.ts` / `bead-outline.ts` / `dialog-shell.ts`
- [ ] 未触碰 `spec.md §5` Out of Scope（含规划归档与 Track 5）
- [ ] 新文件均平铺在 `game/beads-game/`，无新建嵌套目录，无反引宿主，无 sibling runtime 互引
- [ ] 每个新文件 ≤500L / ≤7,500 tok；字段袋已拆成至少两份

### 1.1 开工基线（K-051 / K-183）
- 开工 HEAD：
- 宿主官方行数 / tok：
- 静态门硬句是否仍全部位于宿主：

### 1.2 完工体量
- 宿主官方行数 / tok：
- 新文件清单与各自 L / tok：
- `fileRatchets["game/beads-game.ts"]` 是否已收到实测：

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：无 `cc` / DOM / `wx` 渗入 core 或 `games/*/src`
- [ ] L4/L5：未使用 `Math.random()`；视图层不持有游戏状态
- [ ] 热路径无新增每帧分配；直连 `config/tuning/<subfile>.js`，无新增 barrel

## 3. 测试覆盖与自动化门禁
- [ ] 静态门断言未削弱；若改路径，新文件已进入对应白名单
- [ ] `WXG-T-1412`：锚仅含仍会 TS6133 的 private 未用成员，或已整锚删除
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 vitest 全绿（无跳过/假绿）
- [ ] 宿主 `< 1000L`，`check:split-candidates` 不再列出 `beads-game.ts`
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] 本单不改 UI 几何/颜色/渲染流；金样本应零漂移。若漂移，先停工回报

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1413`；`WXG-T-1412` 已随本单闭合
- [ ] `pnpm run kb:sync -- --task=WXG-T-1413` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`，并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
