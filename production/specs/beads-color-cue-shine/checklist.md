# Checklist: 拼豆单色齐备光带可感知性升级

> 关联：`production/specs/beads-color-cue-shine/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1211`

> **规划端重锁（2026-12-08 · 用户裁决方案 ①）**：§3.3 `CUE_INK_LIGHT_THRESHOLD` 已由 `~~0.45~~` 重锁为 **`0.27`**
> （全色板 1,710 枚双门 0 失败）；同时登记 `420ceae0` 上移 `TRAY_DOT_INK` 致 `bead-render.test.ts` 色表锁 sha1 变更问题。
> 执行端续做顺序：**`SubTask 7.0`（4 处阈值回填 + 还原 `TRAY_DOT_INK` 声明位保色表锁绿）→ `SubTask 7.1–7.3` → Task 8 → Task 9**。
> 以下已勾项 = Task 1–6 已证项；受重锁影响的 §1 常量项已重置为未勾，待 `SubTask 7.0` 落地复验后复勾。

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（8 改 + 1 新增测试 + 文档 2 + 台账 2 + 三件套自身）；⛔ 未夹带工作树既有的 ` M games/beads/package.json`（K-243 只报不碰；并发 dialog* 暂存已隔离还原）
- [x] `games/beads/src/game/**` **零改动**：`feedback-fx.ts` / `state.ts` / `snapshot-shards.ts` 未被触碰，快照字段与 `_colorWaveTotalMs()` 乘数对原样（`git diff 1f205209..420ceae0 -- src/game design/gdd tuning/audio.ts` 空）
- [x] 导出与常量签名与 `spec.md §3` 逐项一致：`COLOR_WAVE_TRAVEL_MS = SWEEP/2`、`COLOR_WAVE_FLASH_MS` **仍为 `SWEEP − TRAVEL` 派生式**、`COLOR_WAVE_RING_LINEWIDTH = 3`、`CUE_INK_LIGHT_THRESHOLD = 0.27`（`ba9c9ebf` 四处同步 + `TRAY_DOT_INK` 原声明位复原，色表锁绿复证）、`FALLBACK_CUE_INK = TRAY_DOT_INK`、`BeadInks.cueInks`、`cueInkOf()`、`colorWavePulse()`
- [x] **硬不变式实测成立**：`COLOR_WAVE_SWEEP_MS === 800` 且 `TRAVEL + FLASH === SWEEP`（无截尾、无空转；iron-finale 常量腿 + 源码正则探针双证）
- [x] 未新增任何裸 hex / 新色相：宣告墨只取既有两枚 token（`TRAY_DOT_INK` 与 `endpoints.shadeMid`）
- [x] `spec.md §5` Out of Scope 零越界：`jump`/`off` 档数值、`lock` 档 α 与线宽、音频件、`systems-index.md §3`、Focus Dim、`IRON_*` / `SWEEP_*` / G4 波浪本体均未改
- [x] 旧口径按 K-053 以 `~~划线~~` 留档于 `ux-spec.md §5` 该行与 `CHANGELOG-ux-spec.md`，⛔ 未删除、未改任何 `##` / `###` 标题行

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 / 新建 `.scene` / `.prefab` / `.meta`（本单不新增需编辑器签发产物）
- [x] L2/L3：`packages/framework/src/core/**` 零改动；`games/beads/src` 无新增 `import 'cc'`（check:arch OK，1 WARN 为存量编辑器件计数非本单）
- [x] L4：无 `Math.random()`（`colorWavePulse` 为纯数学、无随机）
- [x] L5：游戏状态零进视图层——`cwFlash` 由快照 `colorWaveProgress` × `COLOR_WAVE_SWEEP_MS` **直算**，`buildRenderModel()` 保持只读，`pulse` 档不再写 `wave` 帧内粘槽
- [x] 热路径零分配：`cueInks` 在烘焙期经 WeakMap 派生，逐帧只按下标查表；`update` / `step` / 绘制循环内无 `new` / `map` / `filter` 新增集合
- [x] 数据驱动：时序与 α/线宽全部落 `config/tuning/motion.ts`，色值全部落 `view/palette.ts`；`play-page.ts` 内无魔法数字

## 3. 测试覆盖与自动化门禁
- [x] `tests/color-cue-perceptibility.test.ts` 六组用例齐全且真实断言（不 `expect(true)`）：
  - [x] ① 时序不变式（`SWEEP=800` / `TRAVEL+FLASH=SWEEP`）
  - [x] ② `colorWaveColDelayMs` 在 `cols = 1 / 2 / 6 / 14 / 31` 的派生值（含 `cols<2 ⇒ 0` 除零腿）
  - [x] ③ `colorWavePulse` 端点 0 + `p=0.25` 取峰 + `(0,1)` 内**极值点恰 1** + 高于 0.5 时长占比 ≥ 0.45
  - [x] ④ **全色板感知门（K-083）**：去重全 1,710 枚 hex 在 `CUE_INK_LIGHT_THRESHOLD = 0.27` 下逐色 `ΔL* ≥ 12` 且环墨对珠色对比度 `≥ 3:1`（0 失败，最差 Cr=3.06 / ΔL*=12.04；分流两侧 917/793 皆有成员防假绿）；最亮 `#FFFFFF` 与 Demo 中调色 `#F59B23`/`#3FBF6B` 命中 `shadeMid`，最暗色命中 `TRAY_DOT_INK`；另加注册表首品牌实构路抽验等值
  - [x] ⑤ **五条构造点腿**（`beadInksFor`/`beadGrayInksFor`/`beadFadedInksFor`/`beadDimInksFor`/`DEMO_BEAD_INKS`）各配一例 + 越界落 `FALLBACK_CUE_INK`（K-144 两条独立机制各配一例）
  - [x] ⑥ 渲染腿：峰值帧罩层 fill == `withAlpha(cueInk, 0.42)` ∧ 环 α=0.9 ∧ `lineWidth=3`、**同帧邻色格与静息帧逐字节等长**（零串色，吸收原 `ui-render-model` 腿）、参与格恰 1 rect + 1 ring、`colorWaveProgress` 归零后零 cw 图元
- [x] 既有断言**零削弱**：`iron-finale.test.ts` 的 `WAVE_MS=800` / `COLOR_WAVE_MS=400` / `COLOR_WAVE_SWEEP_MS=800` 三腿原样保留，只**追加** `TRAVEL=400` / `FLASH=400`；`scene-vfx.test.ts` 的 `firstLit3 > firstLit0`、`lastLit×20 > COLOR_WAVE_MS`、`sawWash`、`ringAlphaAt` 归零与 lock `== COLOR_WAVE_LOCK_RING_ALPHA` 全部仍绿；**`bead-render.test.ts:1165` 色表锁 59 条 / sha1 `3ced7c3efd04` 恢复绿灯**
- [x] `pnpm --filter @wxgame/beads run typecheck` 通过（`BeadInks` 增字段后构造点若漏一处必报错，不得用 `as any` / 可选字段绕过；实测**五处**含 `beadDimInksFor`，见 tasks.md）
- [x] 定向 vitest 全绿：`color-cue-perceptibility` 6/6 / `bead-render` 39/39 / `iron-finale`+`scene-vfx`+`smart-cadence`+`flow-audit-regressions`+`flight-fx`+`idle-hint` 158/158 / `play-page`（随 7.2 批）；`audio-dispatch` 随全量 `test` 项在 `verify` 内绿
- [x] `pnpm run check:frozen-values` 通过（OK —— §3 / 落码 / 下游文档三方零不一致；本单数值不在 GDD §3 亦未误登记）
- [x] `pnpm run check:arch`、`check:es5spread`、`check:links`、`check:tasks`、`ctx:check` 通过（收尾批台账 .md 改动后 `ctx:build` + `ctx:check` 复跑绿）
- [x] `pnpm run cocos:check` 通过（镜像腿语法与 import 形态）+ `framework:sync:check` 绿
- [x] `pnpm run verify` 全量门禁通过：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（无 SKIP，全项实跑）

## 4. 视觉 / 金样本 / 框架镜像
- [x] **src ↔ mirror 逐字一致（K-110）**：`{motion,palette,scene-vfx,play-page}.ts` 四件双端 diff 唯一差异 = `import` 路径无 `.js` 后缀；逐件 diff 实测：motion/palette/scene-vfx = 0 行、play-page 仅 `RenderModelBuilder` 框架路径 1 处（sync 产出，`framework:sync:check` 绿）
- [x] `wxg-t-298-ui-golden.json` 与 `wxg-t-211-s3-seal.json` **默认帧零漂移**（两夹具 `grep -c colorWave` = 0 双证；`ui-golden`+`ux03` 35/35 绿，未触重抓）
- [x] ⛔ 未手改 `games/beads/tests/__fixtures__/**`（`git status` 夹具目录空）
- [x] 图元条数复核：参与格峰值帧实测恰 **1 rect（罩层）+ 1 ring（宣告环）**（⑥ 腿 `peakRingCount`/`peakWashCount` 各 = 1 钉死）；命令条数零变、数值参数变 ⇒ K-051 差分复算 = ⑥ 逐字节串色比对 + 金样零漂移双证
- [x] harness 目检（**文字结论代截图**，spec 允许）：`pulse` 峰值 α=0.42/0.9、线宽 3、墨 `cueInkOf` 由 ⑥ 命令级断言钉死；`jump`/`off` 数值与渲染零变更（守卫六件绿）；`lock` 环墨换源由 `scene-vfx` lock 用例（`== COLOR_WAVE_LOCK_RING_ALPHA`）钉死；浅珠/深珠两档 = ④ 阈值分流 917/793 双侧覆盖 + ⑤ 构造点腿。真机目检如需另批 `[R]`
- [x] `packages/framework/src/**` 零改动（framework:sync 仅反向产镜像 4 件；未改框架源）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 主表 `WXG-T-1211` 行 + `production/TASKS-DETAIL.md` 同名裸标题小节 已回填实际进度与实测摘要（定向 6/6 + 158/158 + 39/39、`verify` 26/26、金样/封箱 35/35 零漂移）
- [x] 头注「下一可用号」已随领号推进（1211 用后 → 1212），且 `check:tasks` F 项绿（规划端 `a03a51c9` 已推进，本轮复跑 OK）
- [x] `pnpm run kb:sync -- --task=WXG-T-1211` 已执行：**新增 0 / 修改 0 / 激活 0 / 归档 0**（活跃 249、nextId 253；执行端 2 条候选已登记 DETAIL，⛔ 未自行入账）
- [x] 每改完即 `commit` + `push` + 回传提交总结；禁 `--no-verify` / 强推（`1f205209`/`420ceae0`/`ba9c9ebf`/`85e6649d`/`c6a519a7` + 收尾批）
- [x] 推送取证以 `git ls-remote origin develop` + `git reflog show origin/develop` 为准（⛔ 靠 `git status` 推定，判例 K-142）：`ls-remote` = `fe62bc82`，reflog 链 `fe62bc82←c6a519a7←85e6649d` 三笔推送齐证
- [x] 真机/扫码复验：本单无真机依赖项（harness 目检以文字结论代，见 §4）；如后续真机判「中调珠像变暗」⇒ 走 spec §7 回退档另批 `[R]`

## 6. 独立盲审收口（Neon · 2026-12-08）
- **裁决**：`PASS`（一轮盲审通过，**0 P0 / 0 P1**，3 条非阻断 P2 记注；审阅范围 `06c776f6..2a88d86d`，并发 `WXG-T-1207` 四笔已隔离剔除）
- **实测门禁**：定向 vitest 12 文件 **298/298** PASS（含 `color-cue-perceptibility` 6/6、`bead-render` 39/39 色表锁 `3ced7c3efd04`、`ui-golden` 13/13、`ux03` 22/22）；`pnpm run verify` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**；`src` ↔ `cocos` 四件逐字节镜像核验通过；`kb:sync --task=WXG-T-1211` **新增 0 / 修改 0 / 激活 0 / 归档 0**
- **非阻断 P2 记注**：① `palette.ts:304` `warnIndexOutOfRange` 复用致 `cueInkOf` 越界告警文案仍印「炭黑 `#33333D`」（实际返回暖白 `FALLBACK_CUE_INK`）；② `color-cue-perceptibility.test.ts` 未为 `reduceMotion === true` 静态亮分支单配用例（源码 `play-page.ts:1272` 已逐行核验正确）；③ 执行端于盲审前提前勾选 §5（台账诚实标「待盲审」未越权）
- **并发工作树隔离警示（K-045/K-243）**：`D games/beads/cocos/assets/themes.meta`、`M games/beads/package.json` 属非本单脏文件，本单全提交均未触碰/混入
