# Checklist: Beads AV-01 过关 3 段式「烫熨融合成型」收尾演出

> 关联：`production/specs/beads-av-01-ironing-finale/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1164`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未修改 `clear-panel.ts`、`palette.ts`、`systems-index.md §3`、`wxg-t-211-s3-seal.json`、`packages/framework/**`）
- [ ] 未触碰或暂存工作区原有并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [ ] 导出常量、函数签名与字段（`IRON_*`、`WAVE_MS = 800`、`ironFinaleEnvelope`、`ironCellFuseProgress`、`ironFused`、`tweenToFit`、`snapFinale`、`canSkipWave`、`skipWave`、`syncPhase(..., clearPanelVisible)`）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `AUDIO_CLIP_TOTAL = 20`，未新增纹理/Shader）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/beads/src/**` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（星屑坐标完全确定性）；`play-page.ts` 只读快照、不持演出状态
- [ ] 性能与数据驱动：`play-page.ts` 在循环外预分配 `ironState`，`waveProgress === 0 && !ironFused` 时零额外图元与零堆分配；无裸色值、无裸魔法数字、无无闸门 `console.log`
- [ ] 双端一致：Canvas2D 矢量臂与 Cocos tint-blit 臂均实现 `holeless` + `hideHole` + `drawInset → 0` + `size → gridPitch + TILE_BLEED*2` + `boardScale`；演出期 `clear:scrim` 不提前遮暗盘面；快进点击不穿透至 `ClearPanel` 按钮

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/iron-finale.test.ts` 覆盖 S1–S4 全部场景（未削弱既有断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 用例全绿（`iron-finale`、`scene-vfx`、`confetti`、`audio-dispatch`、`bead-style-seal`、`ui-golden`、`snapshot-shards`）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] 已使用官方 `ui-golden-capture` 重抓 `games/beads/tests/__fixtures__/ui-golden.json`，且仅 `clear` 场景变动、其余 10 场景逐字节零漂移
- [ ] `games/beads/tests/bead-style-seal.test.ts` 无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1164` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1164` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
