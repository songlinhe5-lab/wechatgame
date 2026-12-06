# WXG-T-1183 · tasks — 告急通道混音修复批

> 依赖序 T1→T2→T3→T4→T5；每项跑通验证命令再勾选。Base `752c6bfb`；Q1/Q2 未拍板前 ⛔ 动工。

## Task 0 · 拍板门（用户）
- [x] 0.1 Q1/Q2 已由用户拍板并回写 spec §3（2026-12-06：**Q1 = A 双层心跳 / Q2 = A 维持 170Hz + 设备轴注**）。

## Task 1 · 配方改造（gen-sfx.mjs）
- [x] 1.1 按 Q1 拍板结果改 `sfx_urgent_beat` 函数体 + 行注（`[WXG-T-1183]` 标记，注明辐射下限依据 K-250）；高频层主能量 ≥250Hz（A2 判据）。
- [x] 1.2 本地单条生成自检：FFT/分音表核对 A2 + 时长 ≤235ms；`temp/` 试听产物用后即删。（Goertzel 逐 bin：330=0.185 / 660=0.072 / 300=0.063 / 600=0.025，≥250Hz 合计 0.344；235ms ✓；脚本 `/private/tmp` 用后即删）

## Task 2 · 资产再生成与接线
- [x] 2.1 走 `wxgame-audio-gen` 管线再生成 `sfx_urgent_beat`（lame/ffmpeg CLI 优先，缺失才回退纯 JS）→ 更新 `audioAssets.ts` base64 + `AUDIO_ASSET_SIZES`/`AUDIO_ASSET_DURATIONS_MS` 表项（其余 21 条 clip 字节零变化，diff 自证）。（lame-cli 96kbps；diff 仅 2 行 = 时间戳 + urgent base64；SIZES/DURATIONS 数值恰等不变 4.5KB/235ms）
- [x] 2.2 `pnpm run framework:sync && pnpm run framework:sync:check`；`vitest run tests/audio-asmr-assets.test.ts` 预算守卫绿（A1）。（sync:check 一致；15 例全绿）

## Task 3 · 文档三处注
- [x] 3.1 `audio-events.md` §1/§2 心跳行：包络注（新层频点/增益，替换 `[TODO]` 或加实测注，遵 §4.3 占位纪律）。
- [x] 3.2 `bgm-main-composition.md`：让位线补设备轴注（K-250-③；引 r12 先例 L330-351 同根因）；Q2 拍板结果落地。（§2.1 L75 + §4 汇总 L309 同句注）
- [x] 3.3 `audio-spec.md`：情绪曲线/混音小节心跳可感知注（A4 听检结论回填）。（§1 曲线行 + §3 防糊第 4 条 + §4.3 配方行；A4 结论留 `[TODO·A4听检]` 待 4.2 回填）
- [x] 3.4 `pnpm run check:links` 绿。

## Task 4 · 验证与真机听检
- [x] 4.1 定向：`vitest run tests/audio-asmr-assets.test.ts tests/audio-cadence.test.ts` + beads 全量（A05/A3 派发例原样绿）。（cadence 15 绿；beads 全量 163 文件 2291 绿 7 skip = 存量环境性跳过，非本批引入）
- [x] 4.2 真机扫码听检（A4，人工门 K-251）：告急段心跳可感知、与落座音不糊混；结论回写 spec §6-A4 行 + `production/qa/beads/` 听检记录。（**PASS 2026-12-06**：「心跳可感知」「与落座音可区分」；§G.7 已记；用户另提「倒计时结束边界音」设计候选 → 另单）
- [x] 4.3 G3 顺检：`sfx_reject` 主能量 vs 辐射下限对照，只登记不改（结论进 checklist）。（基频 150Hz **低于**辐射下限 180–250Hz，但 partial 2.4/4.9 = 360/735Hz + 第二 strike 296Hz 在地板上方 ⇒ 小喇叭可闻但低频质感薄；1179 扫码仅报心跳未报 reject 不可闻 = 旁证。不改，若听感需另单）
- [x] 4.4 `pnpm run verify` 全绿 0 SKIP（含 ui-golden 零漂移自证「本批不触渲染」）。（PASS 26 / WARN 0 / SKIP 0 / FAIL 0）

## Task 5 · 收口
- [x] 5.1 台账回填（主表行 + DETAIL 施工记录）；`pnpm run check:tasks` 绿。
- [x] 5.2 沉淀候选回传（0–3 条）；`kb:sync` 统计摘入会话结论。（候选：①资产↔配方无内容交叉核验守卫（M1 绿实证）②频谱类判据须逐 bin 勿总量阈值（M2 实证）；三片全贴 8000 顶 ⇒ 入账走再切批另单，详见 checklist §5）
- [x] 5.3 提交 + push（pathspec 隔离，并发披露同 1182 口径）；`git ls-remote` 取证。（机械批 `96462bdc` 已推；收口批本提交）

## Review Fix Queue
（盲审端追加 `T-Fix-*`；当前空）
