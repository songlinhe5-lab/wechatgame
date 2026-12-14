# Checklist: 阶段 2 感官升级包 C——4 条手作真采样与三道具专属演出

> 关联：`production/specs/beads-phase2-craft-audio-and-powerup-vfx/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1290`（收编 `WXG-T-1279` `TODO-J3-2` + `WXG-T-1281` `TODO-J4-2`）

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（5 新增 + 5 规范文档 + 4 音频脚本/审计件 + 14 源码 + 14 Cocos 镜像 + 3 随迁测试 + 2 交接单；零新增 `games/beads/src/**/*.ts`，未触碰既有 22 条 `sfx-raw/*.mp3`、`ctx/savings-baseline.json` 与 `cocos/settings/**`）
- [x] 六方原子批闭环：`ux-spec.md §5`、`audio-events.md`、`audio-spec.md`、`systems-index.md`（v2.25 `AUDIO_CLIP_TOTAL = 29`）、`systems-index-changelog.md`、`tuning/audio.ts`、`audio-voices.ts`、`audioAssets.ts`、`SFX_TABLE`、`SPEC_CLIPS` 全部同步对齐（K-190 / A05-24）
- [x] `powerupClipForType`、`AUDIO_TRAY_LAND_*`、`FeedbackFxHost.trayLandBeat`、`PowerupWindowRect`、`startPowerupFx`、`registerCellImpact`、10 个快照特效片字段与 4 个 `scene-vfx.ts` 纯函数签名及行为与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 任何 Out of Scope 事项（零改 `packages/framework/**`、`beads-game-types.ts`、`sprint.ts`、金样本/封箱期望值与既有解环器 200+80ms 提交时序）

## 2. 工程红线（L1–L5、§3.8 与声学预算）
- [x] L1：未手工编辑或新增任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：源码与 `gen-sfx.mjs` 均零 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态；新增 10 字段全部登记进 `FX_SHARD_FIELDS`
- [x] 热路径零分配 & ES5 合规：演出包络/贝塞尔点/顶点 scratch 均预分配复用；源码零对象展开（过 `check:es5spread`）；零裸 hex
- [x] §3.8 红线：零位移屏震（抖豆筛 `±2px` 仅作用点名格内珠体）、所有 α 包络单峰 0 往复（≤3Hz）；`sfx_tray_land` 1–2 拍节拍与落子音阶/`groupLanding` 硬隔离；`reduceMotion` 全链路优雅退化
- [x] 音频包体与 S8/S9 硬门：base64 总量 ≤ `120 KB`、估算解码 PCM ≤ `1,258,291 B`（1.2 MB）、S8 全 26 条 PASS（4 新 clip 过 `CORE_RITUAL`）、S9 截伤门全 26 条 PASS（`sr === 22050`）；实测数值已记录于下方

**实测音频读数**：base64 = `111.4` KB / 120 KB（余 8.6 KB）｜ PCM = `845.5` KB / 1228.8 KB（865,820 B / 1,258,291 B）｜ 音源 = **ElevenLabs 云端真采样**（4 条 raw mp3 均为 MPEG-1 L3 @ 44.1kHz、md5 互异，非 22.05kHz DSP 兜底）；新 clip：`sfx_tray_land` 1.4KB/195.5ms · `sfx_powerup_iron` 2.2KB/359.1ms · `sfx_powerup_sieve` 4.4KB/783ms · `sfx_powerup_brush` 4.4KB/757.6ms

## 3. 测试覆盖与自动化门禁
- [x] `tests/craft-audio-and-powerup-vfx.test.ts` 覆盖全部 Scenario 1–6，3 份随迁测试未削弱覆盖
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [x] `pnpm run check:links`、`pnpm run check:tasks`、`pnpm run ctx:check` 通过
- [x] 定向 `vitest`、`tests/scene-vfx.test.ts`、`tests/ui-golden.test.ts`（13/13 零漂移）与 `tests/bead-style-seal.test.ts`（12/12 零漂移）全绿
- [x] `pnpm run verify` 全量门禁通过（如实披露 PASS/WARN/SKIP/FAIL，禁止把 SKIP 报 PASS）——实测 **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**

## 4. 视觉基线、Cocos 镜像与真机人工门 `[R]`
- [x] 静态默认帧零新增图元，未修改任何金样本/封箱夹具期望值
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（镜像写入 14 件 = 白名单源码）
- [ ] `[R]` 真机听感与目检（不阻塞代码盲审）：复听 4 条新采样（`sfx_tray_land` 进木槽清脆度与三道具专属音小喇叭可闻度），目检熨贴片 6×6 铜框热波 / 抖豆筛微晃跳落 / 扫豆刷金流线弧的声画同拍与暖木调性

## 5. 收尾闭环（盲审 PASS 后由盲审端执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/BACKLOG.md`（核销 `WXG-T-1279` / `WXG-T-1281`）、`production/plans/2026-12-14-beads-phase1-launch-roadmap.md`（勾选 `2.8c`）与 `production/plans/2026-12-14-beads-gameplay-juice-upgrade.md` 已更新
- [x] `pnpm run kb:sync -- --task=WXG-T-1290` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 规划/盲审端复核记录
- **复核轮次与结论**：2026-12-15 一轮独立盲审 **PASS**（审计区间 `525ae631..fd7a344d`，零 P0 / 零 P1，3 条 P2 非阻断记注）。
- **独立取证摘要**：
  - 音源真伪复核：`file` + `md5` 核验 4 条新增 raw MP3 均为 ElevenLabs 云端真实采样（44.1 kHz Stereo 128 kbps MPEG-1 L3、4 枚互异 MD5，非 DSP 兜底）；烧入 22050 Hz / 32 kbps 过 S9 截伤门，base64 = `111.4 KB / 120 KB`，估算 PCM = `845.5 KB / 1228.8 KB`。
  - 定向单测与基线：13 套件 266/266 PASS（含专项 `craft-audio-and-powerup-vfx.test.ts` 19/19、金样 `ui-golden.test.ts` 13/13 零漂移、封箱 `bead-style-seal.test.ts` 12/12 零漂移）；含子进程套件 `powerups-account.test.ts` 于全量 `pnpm run verify` 内同绿（`packages/framework` 69/69 = 797、`games/breakout` 12/12 = 239、`games/beads` 192/192 = 2886 passed | 7 skipped）。
  - 全量门禁：`pnpm run verify` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（56s，`check:frozen-values` §3 88 / A 面 77 / B 面 119 零漂移，`check:contracts` 7 文件 116 符号 OK，`framework:sync:check` 与 `cocos:check` OK，`check:es5spread` 314 件 0 违例）。
  - `kb:sync`：`node tools/scripts/kb-sync.mjs --task=WXG-T-1290` → 活跃 263 / 归档 0 / nextId 267（新增 0 / 修改 0 / 激活 0 / 归档 0）。
- **P2 非阻断记注与白名单追认**：
  1. **白名单外既有版本腿追认（K-045）**：`fd7a344d` 带入 `games/beads/package.json`（`1.0.283 → 1.0.284` 共 1 行，与拉取前本机既有构建自增 blob `e2903f99` 逐字节一致），无功能影响，比照 `WXG-T-1231` 追认放行。
  2. **DSP 兜底配方尾音截断微瑕**：`audio-voices.ts` 中 `sfx_powerup_iron`（480ms）/ `sfx_powerup_brush`（420ms）的纯合成兜底第二音 `startMs=360, durMs=150` 延至 510ms 按总长截尾（不影响 ElevenLabs 真采样主链），留后续微调。
  3. **材质差分断言深化建议**：`beads-game.ts:1024-1030` 已将 `sfx_tray_land` 完整接入 `resolveBeadMaterialFeedback` 音高/音量调制，后续可在 `craft-audio-and-powerup-vfx.test.ts` 顺手补一条跨材质（`facet-4` vs `jelly`）对比回归断言。
  4. **真机人工门 `[R]` 保留未勾**：待微信开发者工具/真机实测听感与视觉层次后人工勾销 §4 `[R]`。
