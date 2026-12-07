# Checklist: Beads 音频协调、音量平衡与沉静克制优化

> 关联：`production/specs/beads-audio-calm-balance/spec.md` ｜ `tasks.md` ｜ `upgrade-options.md` ｜ Task ID：`WXG-T-1194`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [x] `packages/framework/src/contracts/audio.ts` 与 `contracts.lock.json` 零改动（`check:contracts` 绿）
- [x] 未在 `games/beads/src/` 或 `packages/framework/src/` 新增 `.ts` 文件（零新增 `.ts.meta` 需求）
- [x] 导出符号、常量与数值与 `spec.md §3` 完全一致，未触碰 `spec.md §5 Out of Scope`（含未提前施工 `upgrade-options.md`）

## 2. 工程红线（L1–L5、BD-51 与性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 未改动且零引擎/DOM 依赖；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：`gen-sfx.mjs` 与业务代码零 `Math.random()`；`buildRenderModel()` 只读、零 UI 状态改动
- [x] **BD-51 微信 iOS 铁律**：`audio-synth.ts` 全部 Ducking / 并发衰减仅写静态 `.value` / `inner.volume`，零 `AudioParam` 时间轴自动化、零 `start(when > 0)`
- [x] 热路径零分配：`placeVolumeForRate`、并发 4 槽环、批拍计数全为标量/预分配，无对象 spread（`check:es5spread` 绿）

## 3. 声学指标与自动化门禁
- [x] `node tools/scripts/audio-audition-report.mjs` 全项通过并留存 22 条 SFX 实测表（下表，2026-12-07 实测；SR=44100；BGM 参考 = −22.3 dBFS 实测档）

| clip | 档 | ms/cap | Peak | RMS原始 | voice.gain | 有效RMS | ΔdB vs BGM | 250–2k% | >2.5k% | >4k% |
|---|---|---|---|---|---|---|---|---|---|---|
| sfx_place | L2 | 110/120 | 0.885 | 0.2583 | 0.336 | 0.0868 | +1.1 | 84.6 | 1.1 | 0.0 |
| sfx_select | L1 | 92/100 | 0.885 | 0.3217 | 0.260 | 0.0838 | +0.8 | 96.7 | 0.0 | 0.0 |
| sfx_reject | L3 | 185/200 | 0.885 | 0.3445 | 0.386 | 0.1331 | +4.8 | 99.9 | 0.0 | 0.0 |
| sfx_denied | L1 | 105/120 | 0.885 | 0.4727 | 0.202 | 0.0953 | +1.9 | 100.0 | 0.0 | 0.0 |
| sfx_dissolve | L4 | 190/200 | 0.885 | 0.2271 | 0.336 | 0.0763 | −0.0 | 47.9 | 36.5 | 8.0 |
| sfx_powerup | L4 | 380/400 | 0.885 | 0.3678 | 0.420 | 0.1545 | +6.1 | 98.7 | 0.3 | 0.0 |
| sfx_combo_t1 | L4 | 190/200 | 0.885 | 0.3330 | 0.336 | 0.1119 | +3.3 | 99.1 | 0.0 | 0.0 |
| sfx_combo_t2 | L4 | 140/150 | 0.885 | 0.2926 | 0.336 | 0.0983 | +2.2 | 99.6 | 0.0 | 0.0 |
| sfx_combo_t3 | L4 | 340/350 | 0.885 | 0.3050 | 0.336 | 0.1025 | +2.5 | 99.3 | 0.2 | 0.0 |
| sfx_combo_break | L3 | 140/150 | 0.885 | 0.3485 | 0.328 | 0.1142 | +3.5 | 100.0 | 0.0 | 0.0 |
| sfx_urgent_beat | L3 | 235/1000 | 0.885 | 0.2744 | 0.361 | 0.0991 | +2.2 | 77.0 | 0.0 | 0.0 |
| sfx_tray_full | L3 | 480/500 | 0.885 | 0.3363 | 0.328 | 0.1102 | +3.1 | 98.6 | 1.4 | 0.0 |
| sfx_stage | L4 | 490/500 | 0.885 | 0.2192 | 0.336 | 0.0736 | −0.4 | 55.7 | 28.6 | 5.6 |
| sfx_star | L4 | 145/150 | 0.885 | 0.4943 | 0.280 | 0.1384 | +5.1 | 95.7 | 0.3 | 0.1 |
| sfx_panel_in | L1 | 190/200 | 0.885 | 0.2383 | 0.182 | 0.0434 | −5.0 | 80.8 | 1.4 | 0.1 |
| sfx_panel_out | L1 | 140/150 | 0.885 | 0.2160 | 0.182 | 0.0393 | −5.8 | 71.6 | 2.1 | 0.1 |
| sfx_revive_ok | L4 | 240/400 | 0.885 | 0.3877 | 0.420 | 0.1628 | +6.5 | 99.5 | 0.5 | 0.0 |
| sfx_clear | L4 | 780/800 | 0.885 | 0.3071 | 0.420 | 0.1290 | +4.5 | 98.7 | 0.2 | 0.0 |
| sfx_ui_tap | L1 | 36/40 | 0.885 | 0.3444 | 0.202 | 0.0694 | −0.9 | 84.9 | 0.1 | 0.0 |
| sfx_iron_steam | L4 | 745/750 | 0.885 | 0.2214 | 0.302 | 0.0670 | −1.2 | 90.0 | 1.6 | 0.1 |
| sfx_color_complete | L4 | 395/400 | 0.885 | 0.2803 | 0.420 | 0.1177 | +3.7 | 99.3 | 0.2 | 0.0 |
| sfx_timeup | L3 | 380/400 | 0.885 | 0.2866 | 0.399 | 0.1144 | +3.5 | 99.0 | 0.0 | 0.0 |

> 注：`sfx_dissolve` 带通宽 Q 残留 >4kHz 曾恰压 8.0% 线 ⇒ 配方补一道 3000Hz 低通收边（`gen-sfx.mjs`，S8 机验门全绿）后重生成资产，表中为其收敛后读数（8.0% 为门槛内实测峰值）；`sfx_dissolve`/`sfx_stage` 属扫频噪声类（非核心/仪式音，非提醒音），`250–2k%`/`>2.5k%` 不受 §3.4 门槛管辖。

- [x] 包体预算达标：`base64 = 119.7 KB ≤ 120 KB`（`AUDIO_SFX_BASE64_BUDGET_KB`）、`PCM = 1055.7 KB ≤ 1.2 MB`（`AUDIO_SFX_PCM_BUDGET_BYTES`）、逐条 `ms ≤ capMs`（上表）、`AUDIO_CLIP_TOTAL = 23`
- [x] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过（`beads` 写入 1 + `breakout` 零漂移，镜像均一致）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest` 全绿：`packages/framework` audio-synth **50/50**；beads 5 份音频单测 **121/121**（audio-asmr 17 / audio-cadence 16 / audio-dispatch 46 / bead-material-feedback 14 / flow-audit 28），无跳过/假绿
- [x] `pnpm run verify` 全量门禁通过（**26/26 PASS，0 WARN / 0 SKIP / 0 FAIL**）

## 4. 对比试听与真机听检人工门（`K-251` 硬约束，不得由 harness 替代）
- [ ] `[B]` 浏览器打开 `dev/harness/audio-audition.html` 试听 6 组情景连播（含 BGM 叠播 + Ducking），零 console 报错
  - 执行端环境说明：沙箱拦截本地静态服监听连接（`ERR_CONNECTION_REFUSED`），浏览器走查未能机验；页面内联脚本已过语法检查（零依赖、零构建），试听步骤留待用户本机打开（`npx serve .` → `http://localhost:3000/dev/harness/audio-audition.html`）
- [ ] `[R]/[P]` **真机扫码小喇叭听检（人工门，待用户真机体验后勾选）**：
  - [ ] 沉静度：连续操作 2 分钟无躁动/疲劳感，BGM 温润托底不抢戏
  - [ ] 音量层级：`ui_tap`/`denied`/`select` 克制不抢、`place` 温润舒适、`reject`/`urgent`/`timeup` 手机小喇叭清晰可闻（`K-250`）
  - [ ] 反刺耳：连落最高音阶、`powerup`/`star`/`clear` 无尖刺刮耳感，与 G 大调 BGM 和谐融合
  - [ ] 决策去向：真机体验后决定「保持现版结项」或「按 `upgrade-options.md` 择一发起二期对比升级」

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1194` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1194` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
