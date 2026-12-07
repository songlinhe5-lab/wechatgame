# Checklist: Beads 音频协调、音量平衡与沉静克制优化

> 关联：`production/specs/beads-audio-calm-balance/spec.md` ｜ `tasks.md` ｜ `upgrade-options.md` ｜ Task ID：`WXG-T-1194`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] `packages/framework/src/contracts/audio.ts` 与 `contracts.lock.json` 零改动（`check:contracts` 绿）
- [ ] 未在 `games/beads/src/` 或 `packages/framework/src/` 新增 `.ts` 文件（零新增 `.ts.meta` 需求）
- [ ] 导出符号、常量与数值与 `spec.md §3` 完全一致，未触碰 `spec.md §5 Out of Scope`（含未提前施工 `upgrade-options.md`）

## 2. 工程红线（L1–L5、BD-51 与性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 未改动且零引擎/DOM 依赖；`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：`gen-sfx.mjs` 与业务代码零 `Math.random()`；`buildRenderModel()` 只读、零 UI 状态改动
- [ ] **BD-51 微信 iOS 铁律**：`audio-synth.ts` 全部 Ducking / 并发衰减仅写静态 `.value` / `inner.volume`，零 `AudioParam` 时间轴自动化、零 `start(when > 0)`
- [ ] 热路径零分配：`placeVolumeForRate`、并发 4 槽环、批拍计数全为标量/预分配，无对象 spread（`check:es5spread` 绿）

## 3. 声学指标与自动化门禁
- [ ] `node tools/scripts/audio-audition-report.mjs` 全项通过并留存 22 条 SFX 实测表（含有效 RMS、与 BGM dB 差、`250–2000Hz`、`>2.5kHz`、`>4kHz`）
- [ ] 包体预算达标：`base64 ≤ 120 KB`（`AUDIO_SFX_BASE64_BUDGET_KB`）、`PCM ≤ 1.2 MB`（`AUDIO_SFX_PCM_BUDGET_BYTES`）、逐条 `ms ≤ capMs`、`AUDIO_CLIP_TOTAL = 23`
- [ ] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过（`beads` + `breakout` 镜像均一致）
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest` 全绿（`audio-synth` + beads 5 份音频单测，无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 对比试听与真机听检人工门（`K-251` 硬约束，不得由 harness 替代）
- [ ] `[B]` 浏览器打开 `dev/harness/audio-audition.html` 试听 6 组情景连播（含 BGM 叠播 + Ducking），零 console 报错
- [ ] `[R]/[P]` **真机扫码小喇叭听检（人工门，待用户真机体验后勾选）**：
  - [ ] 沉静度：连续操作 2 分钟无躁动/疲劳感，BGM 温润托底不抢戏
  - [ ] 音量层级：`ui_tap`/`denied`/`select` 克制不抢、`place` 温润舒适、`reject`/`urgent`/`timeup` 手机小喇叭清晰可闻（`K-250`）
  - [ ] 反刺耳：连落最高音阶、`powerup`/`star`/`clear` 无尖刺刮耳感，与 G 大调 BGM 和谐融合
  - [ ] 决策去向：真机体验后决定「保持现版结项」或「按 `upgrade-options.md` 择一发起二期对比升级」

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1194` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1194` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
