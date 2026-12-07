# Checklist: 拼豆心流视觉微态与免费寻珠钮（WXG-T-1206）

> 关联：`production/specs/beads-flow-hint-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1206`
> 执行端开工基线 Commit（合入 WXG-T-1205 后实填）：`de07a9477fba4c9eefe22977c735437056d10e65`（`develop`，2026-12-08 实测 `git rev-parse HEAD`）
> 施工批提交：`f577430f`（2026-12-08；金样 §12 同笔登记）｜S3 复评批：`ad9ca6e4`（2026-12-08；见 §6 漂移登记）

## 1. 契约与白名单
- [x] 已确认前置依赖 `WXG-T-1205` 已合入当前分支
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰存量 `themes.meta` / `package.json`）——**核对通过后另有 4 件白名单外文件经用户 2026-12-08 授权改动（封箱复评通道），见 §6 漂移登记；存量 `games/beads/package.json` 依 spec 仅报不碰（工作树遗留改动，未提交）**
- [x] 导出符号、布局几何、常量与 `spec.md §3` 完全一致——**一处执行口径偏差（§20-3 铁律优先），见 §6-①**
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`dimMix` 仍恒 0、`palette.ts` 零裸 hex、`systems-index.md` 零改动）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [x] 性能与视觉红线：热路径零对象分配；0 新增文字气泡；常态托盘微标零闪烁；无 `fx.dim` 键回归

## 3. 测试覆盖与自动化门禁
- [x] `flow-hint-ui.test.ts` 覆盖 `spec.md §6` Scenario 1–6（含禅意可用、冷却吞点击、热区零重叠、箭头避让、`reduceMotion`）——17 例全绿；Scenario 6 = 金样/镜像/全量门禁，按文件头口径归 `ui-golden.test.ts` + `pnpm run verify`
- [x] `tests/snapshot-shards.test.ts` 通过（9 例）
- [x] `pnpm run typecheck` 通过（beads + breakout + opendata）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run verify` 全量门禁通过（**PASS 26 / WARN 0 / SKIP 0 / FAIL 0**，2026-12-08 实测；无 SKIP 项）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已使用官方脚本 `ui-golden-capture.ts` 重抓 `wxg-t-298-ui-golden.json`（禁止手改），且菜单/非对局态帧 SHA 逐字节未漂移——**仅 `play` 帧漂移（total 590→596 = rect +5 / circle +1，恰为寻珠钮）；§12 已同笔登记（`ui-architecture-beads.md`，白名单外登记件）**
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（K-110 Canvas2D 与 Cocos 双端齐步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1206` 完成状态与实测摘要（一轮盲审 PASS，零 P0/P1，§6 四项偏移均已核验追认）
- [x] `pnpm run kb:sync -- --task=WXG-T-1206` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0；活跃 249，nextId 253）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 执行漂移登记（诚实记录，移交盲审核对）

1. **相位门收投影（§20-3 铁律 > spec §3.4-1 字面）**：spec 第 94 行字面要求视图内 `snap.phase === 'playing'` 直判，被 `check:arch §20-3` 硬门拦截。按既有 `showZoomControl` 口径改为投影布尔 `showLocateHint`（`snapshot-projection` 写 `machine.current === 'playing'`，入 `PLAY_SHARD_FIELDS` + 快照默认值 `false`），视图只读该布尔；行为语义（仅 playing 绘制、金样其余十帧零漂移）与 spec 完全一致。**快照契约因此比 spec §3 多一个派生布尔字段**。
2. **WXG-T-211-S3 封箱第三十次复评（用户 2026-12-08 授权走复评通道）**：寻珠钮给两帧各 +6（rect +5 / circle +1），S3 字节锁红。已走 §K.5.1 完整手续：官方复取器在干净锚 `f577430f` 重抓（两遍确定性自证 PASS）→ 流级差分归因未解释 0 条（帧尾恰 6 条寻珠钮命令）→ 夹具 `wxg-t-211-s3-seal.json` 两键/flow/provenance `s3_frame_recheck_t1206`/台账 `recheck-27-locate-hint`（6/6）→ QA 正本 `test-cases-k-ledger-2.md` **K.5.1-补21** → 判据 `bead-style-seal.test.ts` 新增登记常数 + 腿 4a/4b/差分自洽/前态锁同步。**白名单外文件 ×3**（fixture / 判据 / QA 正本）。
3. **腿 4b 反演语义改写（K-053 划线留档）**：寻珠钮复占缩放控件条退役后的同一净空带（`LOCATE_HINT_RECT` y∈[466,514] ⊂ 控件条带 [456,544]）⇒ `reconcileToHead` 结构上无法区分退役遗留与登记现役段，「反演零丢弃」（T-462 批口径）作废，改为「丢弃 = 恰为登记的寻珠钮段 6 条」。未登记漂移仍由腿 4a 字节锁兑住。
4. **`bead-style-settings.test.ts` 排空推进 300ms→900ms**：本单 §3.4-4 按规范把 1205 §3.6 智能续选链挂的定位脉冲（`SMART_AUTO_SELECT_DELAY_MS` 180 + `LOCATE_PULSE_MS` 700 = 880ms）画进帧后，该用例取样帧不再静默（脉冲半径只随 `gridCell` 不随豆径档 ⇒ max 比较被污染）。修法 = 延长排空（同文件 `[WXG-T-1149]` 排空判例），零断言放宽。
