# Checklist: Beads AV-05 普通关四类叠声退出播放

> 关联：`production/specs/beads-av-05-sfx-thin/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1171`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] 播放行为与 `spec.md §3` 四条契约一致；`attachAudioCues` 签名未变
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项
- [x] `AUDIO_CLIP_TOTAL` 仍为 22；`sfx_dissolve`、`sfx_combo_t1/t2/t3`、`sfx_combo_break`、`sfx_panel_in`、`sfx_panel_out` 仍在 clip 表内（`check:frozen-values` OK；`SPEC_CLIPS`/时长表存在性断言未删）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：未改 `packages/framework/src/core/**`；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；未改 `buildRenderModel()`
- [x] 派发热路径未新造对象；未改触觉映射

## 3. 测试覆盖与自动化门禁
- [x] `effects-dispatch.test.ts` 覆盖：只叮、空作用零发声、普通关三档零 clip、冲刺三档仍分流、wrong 断连零 clip、冲刺 timeout 仍响
- [x] `audio-dispatch.test.ts` 覆盖：面板入/出零次、按钮音与星级音仍在、clip 时长表未删行
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest` 全绿
- [x] `pnpm run verify` 全量通过

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 未改绘制。金样本不重抓
- [x] 若跑了 `framework:sync`，只入库本单两件脚本镜像；`framework:sync:check` 通过
- [x] 未把 `package.json` 与 `view/bead-render.ts`、`view/play-page.ts` 的既有改动纳入本单提交

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1171` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1171` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 本单实测摘要（执行端填写）

- Base Commit：`faf36dfcea37ed3cb2c5c9d613c1b89e93d206a8`
- 定向测试：`vitest run tests/effects-dispatch.test.ts tests/audio-dispatch.test.ts tests/audio-cadence.test.ts tests/iron-finale.test.ts` ⇒ 4 文件 100 例全绿（先红后绿，K-089 防假绿）
- `verify`：26 项全量逐项执行 —— PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0
- `kb:sync`：`pnpm run kb:sync -- --task=WXG-T-1171` → 新增 0 / 修改 0 / 激活 0 / 归档 0（活跃 240，`nextId: 244`）

## 7. 盲审记录（2026-12-04 · 独立复跑）

- **结论**：CONCERNS（无 P0 / P1）。播放契约与四条静音门、触觉分离、clip 账 22、镜像同步均与 `spec.md` §3 一致。
- **范围**：`faf36dfcea37ed3cb2c5c9d613c1b89e93d206a8..7606910670b614d977df0a5f1affe428c2e45ec9` 加工作树。§1–§4 已复核，维持勾选。§5 随本收口提交勾选。
- **门禁**：定向 vitest 4 文件 100 例通过。提权复跑 `pnpm run verify`：PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0。沙盒内曾因 Cocos 目录 `EPERM` 假红 5 项，不计入。
- **不阻断的 P2**：已在收口提交划线对齐。事件表 §2 行 6–9 / 15、§3.1 过关帧、§4 A05-07 / A05-08 / A05-10 / A05-18、Q-A05-1 / Q-A05-3，以及体验规格断连格里互相打架的三句话，都改成与现网播放一致；旧句保留划线。
- **提交隔离**：工作树另有 `games/beads/package.json` 版本号（1.0.157→1.0.169）与 5 个未跟踪 `.meta`，不属本单，收尾时不得 `git add`。
