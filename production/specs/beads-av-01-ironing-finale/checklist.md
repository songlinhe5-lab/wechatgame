# Checklist: Beads AV-01 过关 3 段式「烫熨融合成型」收尾演出

> 关联：`production/specs/beads-av-01-ironing-finale/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1164`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未修改 `clear-panel.ts`、`palette.ts`、`systems-index.md §3`、`wxg-t-211-s3-seal.json`、`packages/framework/**`）
- [x] 未触碰或暂存工作区原有并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [x] 导出常量、函数签名与字段（`IRON_*`、`WAVE_MS = 800`、`ironFinaleEnvelope`、`ironCellFuseProgress`、`ironFused`、`tweenToFit`、`snapFinale`、`canSkipWave`、`skipWave`、`syncPhase(..., clearPanelVisible)`）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `AUDIO_CLIP_TOTAL = 20`，未新增纹理/Shader）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/**` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（星屑坐标完全确定性）；`play-page.ts` 只读快照、不持演出状态
- [x] 性能与数据驱动：`play-page.ts` 在循环外预分配 `ironState`，`waveProgress === 0 && !ironFused` 时零额外图元与零堆分配；无裸色值、无裸魔法数字、无无闸门 `console.log`
- [x] 双端一致：Canvas2D 矢量臂与 Cocos tint-blit 臂均实现 `holeless` + `hideHole` + `drawInset → 0` + `size → gridPitch + TILE_BLEED*2` + `boardScale`；演出期 `clear:scrim` 不提前遮暗盘面；快进点击不穿透至 `ClearPanel` 按钮

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/iron-finale.test.ts` 覆盖 S1–S4 全部场景（未削弱既有断言）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest` 用例全绿（`iron-finale`、`scene-vfx`、`confetti`、`audio-dispatch`、`bead-style-seal`、`ui-golden`、`snapshot-shards`）
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 已使用官方 `ui-golden-capture` 重抓 `games/beads/tests/__fixtures__/ui-golden.json`，且仅 `clear` 场景变动、其余 10 场景逐字节零漂移
- [x] `games/beads/tests/bead-style-seal.test.ts` 无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1164` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1164` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，2026-12-04 Trae 端）

- 提交链：源码批 `0caa9220`（30 files，含 framework:sync 镜像 10 文件）→ 金样 fixture `50cad0df`（仅 clear 帧 6 行变动，锚 `WXG298_SOURCE_REV=0caa9220`，capture 十一帧确定性自证 PASS）。推送前因远端 `31bb03c3` 变基，本地哈希改为源码批 `b0188b43` / fixture `d1030267`（内容逐字不变，capture 锚仍指变基前 `0caa9220` 的同内容树）。
- `pnpm run verify`：PASS 25 / FAIL 0 / SKIP 1（`check:size` 子命令自报 SKIP，与前轮基线一致，非本单引入）。
- 白名单外缺口①：`effects-dispatch.ts` L144 `level:cleared → sfx_clear` + HAPTIC_MAP `success` 震动与段界"叮"同 clip/同 kind 双响（全程各 2 次）；`iron-finale.test.ts` 已如实断言 2 并注释，**收编/去重归规划端裁定**。
- 白名单外缺口②：QA 台账 `production/qa/beads/test-cases-k-ledger-1.md` 仍记 `CLEAR_PANEL_DELAY_MS = WAVE_MS = 800ms`，已过时（现 = `IRON_FINALE_MS = 1400ms`）；K-243 只报不改。
- 已定标口径：旧 G4 逐列弹跳退役（plan §3.6 取代），`WAVE_MS = 800` 仅留 `COLOR_WAVE_*` 派生真源与纯函数测试口径；ux-spec §5 / assets-spec §1.6.4 已同批写明。
- **[T-Fix-01..03 返工批，2026-12-04 二次执行]**：`beads-shell.test.ts` 已按 `git checkout 31bb03c3 --` 逐字还原（壳级蒙版用例迁入 `iron-finale.test.ts` 末段「S1 壳级」describe，内联最小 rig，断言逐字保留）；`play-page.ts` 的 `ironState` 改模块级 `ironStateScratch`（`ironFinaleEnvelope` 无条件调用归零，静态帧零分配）、斜扫注释改为 `u = x − y` 左上→右下口径；`framework:sync` 镜像同步（写入 1）；tint-blit 用例补 `blit.w/h === gridPitch + TILE_BLEED×2` 全量断言。返工批 `919865b8` → 金样重锚 `6b0ee766`（`capturedFrom=919865b8` 可达，十一帧内容零漂移 = T-Fix-03 均为非命令流改动所致）。
