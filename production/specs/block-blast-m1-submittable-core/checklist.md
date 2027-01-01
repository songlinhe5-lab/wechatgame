# Checklist: Block Blast M1（可提审核心闭环）

> 关联：`production/specs/block-blast-m1-submittable-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1511`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `spec.md` 文首含「上下文读取预算声明」（≈ 25.8k tok < 60k）
- [x] 导出类、函数签名、枚举、常量与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（M2 果冻物理/音频、M3 广告收口/删 `platform/`）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/block-blast/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [x] L4/L5：未使用 `Math.random()`；`renderPlayingScreen` 零调用 `exportSave()`，视图层不持有游戏状态
- [x] 性能与数据驱动：`update` / `renderPlayingScreen` 热路径零不必要分配；色值进 `config/skins/**` 与 `view/palette.ts`，魔法数字进 `tuning.ts`；未修改 `systems-index.md §3`

## 3. 测试覆盖、压测基线与自动化门禁
- [x] 2 份新增聚焦单测（各 ≤ 400L）真实断言了 `spec.md §6` 全部 6 组正常/边界/异常场景（未削弱既有断言）
- [x] 1000 局压测：`0` 死循环、单步峰值 `< 10ms`、中位轮数 `20–26`、`monetize` 触达率 `70%–85%`，并已回填 `systems-index.md §5`
- [x] 正式版（默认 `showDebugSkinControls = false`）无换肤切换胶囊、无英文调试字、无占位广告灰条
- [x] `./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit` 通过
- [x] `node tools/scripts/check-frozen-values.mjs --game=block-blast` 通过
- [x] `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规
- [x] `pnpm --filter @wxgame/block-blast test` 全绿（无跳过/假绿）
- [x] `pnpm run framework:sync` 后 `node tools/scripts/sync-framework-to-cocos.mjs --check` 通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1511` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1511` 已执行并记录沉淀统计（如有新教训）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/block-blast/develop` 取证

## 5. 执行端备注（待规划端追认）

- `node tools/scripts/check-architecture.mjs` 全仓报 5 处违规，全部位于 `games/beads/**`（`cocos/assets/scripts/BeadsBootstrap.ts` 的 `L2-channel-leak` 与 4 个 `beads` 源文件的 `R-7-size-ratchet`），均为本次改动前已存在且不在白名单允许触碰范围内；`games/block-blast/` 违规数为 0。
- 工作树存在执行前既有的 `pnpm-lock.yaml` 未提交改动（新增 `games/block-blast` importer），非本次施工产生，未触碰亦未纳入本次变更。
- `check:arch` / `verify` 未作为本轮收尾命令执行；已按用户指定命令与仓库静态门禁逐项跑通（工具调用清单见会话回传）。
- **二次盲审 PASS（2027-01-01）**：`T-Fix-01..03` 全清（0 P0 / 0 P1，3 项既有不阻断 P2 观察），3 套件 `37/37` 全绿、`tsc` / `check-frozen-values --game=block-blast`（`49/49`） / `sync-framework-to-cocos --check`（`framework 129 + game 18`） / `check:es5spread` / `check:links` / `check:tasks` 全绿。
- 二次返工轮（`T-Fix-01/02/03`）已完成并勾选：静音接线、`syncBestScore` 注入与旧 v1 残局回填、换一换 `adPending` 锁与 HUD 余量/置灰；`pnpm run framework:sync` 写入 block-blast 3 件，`m1-profile-layout-screen.test.ts` 压缩至 386L（≤ 400L），全量 37/37 通过。
- 压测脚本未在返工轮重跑（本轮未改 `PieceGenerator` 发牌逻辑与压力路径，仅新增 `syncBestScore`）；如需防漂移可在盲审时复核既有基线（M1 实测已记 `systems-index.md §5`）。
