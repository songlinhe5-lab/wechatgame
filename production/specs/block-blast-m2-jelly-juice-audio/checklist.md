# Checklist: Block Blast M2（果冻 Duangduang 弹簧物理、粒子飘字与 7+1 组离线 PCM 音效）

> 关联：`production/specs/block-blast-m2-jelly-juice-audio/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1512`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `src/core/**`、`systems-index.md §3`、`pnpm-lock.yaml`）
- [ ] `spec.md` 文首含「上下文读取预算声明」（≈ 24.2k tok < 60k）
- [ ] 导出类、函数签名、8 组 clip ID 与曲线常量与 `spec.md §3` 一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（无拖拽斜切惯性、无静息常驻呼吸、无外部音频文件）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/block-blast/src/**` 无 `cc`/DOM/`wx`/`window`/`document`
- [ ] L4/L5：零 `Math.random()`、零 `setTimeout`；热路径 `update` / `buildRenderModel` 零不必要对象分配、零 `exportSave()`
- [ ] 脏帧门控（K-102）：桌垫脉冲仅连消触发，衰减 `< 0.005` 归零，静息 `isAnimating() === false`
- [ ] `SkinPainter` 独立 `(w, h)` 绘制生效，已消除旧 `Math.min(drawW, drawH)`
- [ ] `findNearestMagneticPreview` 已改引 `MAGNET_SNAP_RADIUS_CELLS`

## 3. 测试覆盖与自动化门禁
- [ ] 主包内新增外部音频资产 = 0 KB（`BLOCK_BLAST_AUDIO_VOICES` 全部 8 条无 `asset`/`assetFile`）
- [ ] 2 份新增聚焦单测（各 ≤ 400L）真实断言了 `spec.md §6` 全部 6 组场景（未削弱既有断言）
- [ ] `./node_modules/.bin/tsc -p games/block-blast/tsconfig.json --noEmit` 通过
- [ ] `node tools/scripts/check-frozen-values.mjs --game=block-blast` 通过
- [ ] `node tools/scripts/check-architecture.mjs` 对 `games/block-blast/` 0 违规
- [ ] `pnpm run check:es5spread` 通过
- [ ] `pnpm --filter @wxgame/block-blast test` 全绿（无跳过/假绿）
- [ ] `pnpm run framework:sync` 后 `node tools/scripts/sync-framework-to-cocos.mjs --check` 通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1512` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1512` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/block-blast/develop` 取证
