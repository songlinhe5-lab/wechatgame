# Checklist: Block Blast M1（可提审核心闭环）

> 关联：`production/specs/block-blast-m1-submittable-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1511`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `spec.md` 文首含「上下文读取预算声明」（≈ 25.8k tok < 60k）
- [ ] 导出类、函数签名、枚举、常量与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（M2 果冻物理/音频、M3 广告收口/删 `platform/`）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/block-blast/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [ ] L4/L5：未使用 `Math.random()`；`renderPlayingScreen` 零调用 `exportSave()`，视图层不持有游戏状态
- [ ] 性能与数据驱动：`update` / `renderPlayingScreen` 热路径零不必要分配；色值进 `config/skins/**` 与 `view/palette.ts`，魔法数字进 `tuning.ts`；未修改 `systems-index.md §3`

## 3. 测试覆盖、压测基线与自动化门禁
- [ ] 2 份新增聚焦单测（各 ≤ 400L）真实断言了 `spec.md §6` 全部 6 组正常/边界/异常场景（未削弱既有断言）
- [ ] 1000 局压测：`0` 死循环、单步峰值 `< 10ms`、中位轮数 `20–26`、`monetize` 触达率 `70%–85%`，并已回填 `systems-index.md §5`
- [ ] 正式版（默认 `showDebugSkinControls = false`）无换肤切换胶囊、无英文调试字、无占位广告灰条
- [ ] `./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit` 通过
- [ ] `node tools/scripts/check-frozen-values.mjs --game=block-blast` 通过
- [ ] `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规
- [ ] `pnpm --filter @wxgame/block-blast test` 全绿（无跳过/假绿）
- [ ] `pnpm run framework:sync` 后 `node tools/scripts/sync-framework-to-cocos.mjs --check` 通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1511` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1511` 已执行并记录沉淀统计（如有新教训）
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/block-blast/develop` 取证
