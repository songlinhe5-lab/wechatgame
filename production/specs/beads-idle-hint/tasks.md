# Tasks: 闲置选珠提示

> 关联 Spec：`production/specs/beads-idle-hint/spec.md` ｜ Task ID：`WXG-T-1173`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-idle-hint/`：
1. 完整阅读 `production/specs/beads-idle-hint/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 K-012、K-046、K-052、K-053、K-055。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
5. 不要暂存工作树里已有的 `games/beads/package.json` 和 `production/specs/beads-focus-dim-multiply/spec.md`。
```

## Tasks

- [x] Task 1: 挑选函数与时长常量
  - [x] SubTask 1.1: 落下四个常量
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：按 spec §3 表新增 `IDLE_HINT_DELAY_MS = 10000`、`IDLE_HINT_REPEAT_MS = 20000`、`IDLE_HINT_MAX_COLORS = 3`、`IDLE_HINT_ALPHA = 0.85`。头注写明只决定环何时出现，不决定落子帧，不进 `systems-index` §3。删除不再被引用的 `TAP_HINT_NO_SELECTION_TEXT`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tuning.test.ts`
  - [x] SubTask 1.2: 纯函数选定 1–3 组
    - **目标文件**：`games/beads/src/systems/idle-hint.ts`
    - **具体改法**：实现 spec §3.1 的 `pickIdleHints`。复用槽写入，模块级 `Int16Array(32)` 统计，禁止在调用里分配集合。第 2、3 档的代表珠按到带中心的距离平方挑选，禁止把 `collectMisplacedGroup` 的第 0 颗当成最近。托盘无空位时跳过第 2 档。色号大于 30 忽略。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts`

- [x] Task 2: 时钟、快照与点击分档
  - [x] SubTask 2.1: 快照三字段
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **具体改法**：`createPlayShard` 预分配三个长度 3 的数组和 `idleHintCount = 0`。`PLAY_SHARD_FIELDS` 登记这三个名字。`projectPlayShard` 保持单行签名，在函数体内写下 `idleHintCount`、`idleHintRows`、`idleHintCols`、`idleHintSlots`。无提示时 count 为 0。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/in-level-snapshot.test.ts`
  - [x] SubTask 2.2: 累加、锁存、点击后的 10 秒 / 20 秒
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/board-tap-router.ts`
    - **具体改法**：时钟按 spec §3.2。只在盘面格与托盘点击结束时按 spec §3.3 分档。选中任一珠回到 10 秒并清空避开位图；没选中则 20 秒并记下本轮颜色。离开 `playing` 全部清掉。飞行、扫光、烫熨、首关引导只冻结累加器。自动续选造成的抬起按「已有选中」处理。删掉无选中点空格时的 `showTapHint(TAP_HINT_NO_SELECTION_TEXT)`。`tryDirectFill` 的有洞不收纳保持原样。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/board-wrong-fx.test.ts tests/selection-anchor.test.ts tests/feedback-vfx.test.ts`

- [x] Task 3: 绘制、箭头与旧提示
  - [x] SubTask 3.1: 静止环，并收掉波纹、叠环、常亮点
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：按 `idleHintCount` 给带内珠或托盘槽画 `drawStateRing`，透明度用 `IDLE_HINT_ALPHA`，颜色 `palette.hintBlue`。不改 `dimMix` 和 `lift`。删除 `drawOnboardingTapRipple` 及三处调用。空格若已画同色呼吸环，不再画 hint 蓝环；有珠格上的蓝环保留。托盘小亮点增加 `trayFullAlertProgress > 0`，且该槽已有闲置环时不画点。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/onboarding.test.ts tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts`
  - [x] SubTask 3.2: 闲置组全在带外时补箭头
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：按 spec §3.6。没有选中且不是终局少量错位珠时，仅当闲置组已锁存、代表珠全部不在 `PUZZLE_BAND`、且倍率高于适配加 `PANORAMA_SHOW_DELTA`，才沿用现有插边指向最近一颗。不要把在带判定改成整屏。点箭头的函数不清理闲置锁存。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/board-camera.test.ts`
  - [x] SubTask 3.3: 文档划线
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/gdd/input-control.md`
    - **具体改法**：§6.1 表格里「示意环」划线留档，三步蓝环的句子保留，不改任何标题。2C「闪烁引导直填」加注：空槽同色呼吸已在时不再另画蓝环，零事件与不收纳不变。不改 `systems-index`。
    - **验证命令**：`pnpm run check:links`

- [x] Task 4: 门禁
  - [x] SubTask 4.1: 定向测试与类型
    - **目标文件**：`games/beads/tests/idle-hint.test.ts` 及 Task 2、Task 3 点名的既有测试
    - **具体改法**：覆盖 spec §6 每一条。旧文案例改成断言 `tapHintText` 为空，不要删掉用例。波纹例改为断言不再有外扩圆，首关蓝环仍在。默认未选中帧的命令数不得因本单增加。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/onboarding.test.ts tests/feedback-vfx.test.ts tests/selection-anchor.test.ts tests/board-wrong-fx.test.ts tests/board-camera.test.ts tests/snapshot-shards.test.ts tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts`
  - [x] SubTask 4.2: 全量门与金样
    - **目标文件**：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅官方脚本需要时）
    - **具体改法**：跑下面的门禁。金样若仅因删除波纹变红，只用官方捕获脚本重抓那一帧，禁止手改。闲置提示不得成为重抓理由（时钟 0 的默认帧不能有环）。不跑 `framework:sync`（本单不改 framework）。勾选 `checklist.md`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run check:tasks && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts && pnpm run verify`
    - **执行结果（WXG-T-1173 施工端）**：逐条命令均转绿；金样**未重抓**即 13/13 通过（⇒ 删波纹 + 新增静止环未改既有帧命令面）。`pnpm run verify` = 25/26，唯一 FAIL 为 `selftest:fast` 内的 `ctx:check` C 项（`memory/INDEX.md` 与 `ctx/index.json` 不同源，自规划提交 `9b0ce7ec` 起既存——该提交动了 `ctx/index.json` 而未动 `memory/INDEX.md`）；修复需跑 `pnpm run ctx:build` 并改 `ctx/`、`memory/` 两件，均在 §4 白名单外 ⇒ 未自行处理，已停下回报。
    - **两项白名单缺口（已回报、用户 2026-12-05 裁定）**：
      1. `ctx:check` C 项——未单独处理：本笔提交的 pre-commit 钩子步骤 ② 本就自动重建并重新暂存 `ctx/index.json` / `ctx/BUDGET.md` / `ctx/hot-files.md` / `memory/INDEX.md`（钩子设计行为），不同源已随钩子自愈。
      2. **Cocos 镜像不在 §4 白名单**：`pnpm run verify` 的 harness 步骤会跑 `sync-framework-to-cocos.mjs`，把 `games/beads/cocos/assets/scripts/game/**` 同步为新源码副本（不入库 ⇒ 干净检出 `framework:sync:check` 必红）。用户裁定：补一笔 `chore(beads)` 镜像提交（先例 = `b499ca51`）⇒ `df0fc62b`，9 件均为脚本生成、零手改，`.meta` 仍由编辑器生成。**建议规划端后续把镜像路径写进 §4「允许修改（仅限同步脚本）」。**

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`

- [x] `T-Fix-01` **[P1]** `games/beads/src/view/play-page.ts:1140` — 蓝环让位条件是死代码：spec §3.5 要求「空格若会画同色呼吸环（已选中且 `cell.colorIdx === activeColor`）⇒ 跳过 hint 蓝环」，实现却写成 `!(idleLatched && dimOn && cell.colorIdx === activeColor)`。选中必清闲置锁存（`_stepIdleHint` / `_settleIdleTap`）⇒ `idleLatched && dimOn` 永不同真 ⇒ 跳过分支永不生效。盲审取证（临时 vitest，已删）：选中色 2 锚 + 2C 直填闪烁帧，色 2 呼吸空格上实测仍叠 1 枚 `hintBlue` 环（spec §6 场景 7 要求 0）。
  - **目标文件**：`games/beads/src/view/play-page.ts`
  - **修改要求**：把该条件中的 `idleLatched &&` 删掉，改为 `!(dimOn && cell.colorIdx === activeColor)`（同步改注释）。⛔ 不得动有珠格引导环、满槽色拒蓝环与 `idleBoard` 静止环腿。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/play-page.test.ts tests/feedback-vfx.test.ts tests/onboarding.test.ts tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts tests/ui-golden.test.ts`
  - **执行结果（2026-12-05 施工端）**：条件已改为 `!(dimOn && cell.colorIdx === activeColor)`，注释同步写明「门只取呼吸环成立条件，叠 `idleLatched` 即死代码」。有珠格引导环（`play-page.ts` 约 1441 行）、满槽色拒蓝环、`idleBoard` 静止环腿均零改动。验证命令 7 文件 146 例全绿；beads 全量 suite 161 文件 2253 例全绿（零回归）。
  - **连带修（白名单内 `tests/onboarding.test.ts`，需盲审确认）**：本修复暴露该文件 §6-7 夹具的两个既存缺陷——① `f0/f1/f2a/f2b` 都取自 `h.game.snapshot`（同一复用对象），四「步」渲染实为末态，故「step0 呼吸环 +1」一直靠死代码侥幸通过 ⇒ 已改为逐步浅拷 `{ ...snapshot }`；② 修好后 step2b（引导目标 = 已选中锚同色的空格）按 §3.5 必须让位 ⇒ 净增 0。步间期望已写成 `HINT_RING_DELTA = {step0:1, step1:1, step2a:1, step2b:0}` 常量表（有牙：多画/少画都会红）。**提请规划端注意 §3.5 第 3 条「首关三步仍可画原来的呼吸蓝环」与第 4 条「同色呼吸格跳过蓝环」在 Step 2b 相交**，本次按第 4 条（更具体、且 §3.5 第 5 条 directFill let 证）定性为让位。
- [x] `T-Fix-02` **[P1]** `games/beads/tests/idle-hint.test.ts` — spec §6 场景「旧提示收掉，直填行为还在」的 THEN「同色呼吸环在的空格上不再叠蓝环」无任何测试断言（T-Fix-01 漏网的直接原因）。
  - **目标文件**：`games/beads/tests/idle-hint.test.ts`
  - **修改要求**：新增用例：造错位锚（色 c）+ 同色空洞，`selectBoardBead` 后 2C 同锚再点触发直填闪烁（`hintRow/hintCol` 指向该空洞、`activeColorIdx = c`、`idleHintCount = 0`）；断言渲染帧中 `stroke === palette.hintBlue` 的 rect 环数为 0，且该格同色呼吸环（`endpointOf(inks, c).lit`）仍在。先跑红（证 T-Fix-01 病灶）再随 T-Fix-01 转绿；⛔ 禁止删例充绿。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts && pnpm run verify`
  - **执行结果（2026-12-05 施工端）**：新增例「T-Fix-02 直填闪烁帧：同色呼吸空格上不再叠引导蓝环」——用 `tapDesign` 同格两下（走真实 5a→2C 路由，不用低层 `selectBoardBead` ⇒ 能同时验证 `_settleIdleTap` 副作用）；前置钉住 `boardSelected=(0,0)`、`activeColorIdx=2`、`hintRow/Col=(0,1)`、`idleHintCount=0`；断言按**格心**定位（不只按 stroke 全帧计数，免得别处蓝环掩盖本处病灶）：该格 `hintBlue` rect = 0、`endpointOf(inks,2).lit` 呼吸环 = 1。**先跑红已取证**：修复前该格实测 1 枚蓝环（`expected 1 to be 0`），与盲审结论一致；修复后转绿。未删任何既有例（文件 23 例 → 24 例）。

> **复审裁定（2026-12-05 盲审端）**：T-Fix-01 / T-Fix-02 核验通过，连带修接受；复审门禁定向 8 文件 160 例全绿、`pnpm run verify` 26/26 PASS ⇒ **PASS 收口**。§3.5 第 3/4 条相交采第 4 条（同色呼吸格让位），提请规划端在 spec 划线对齐。遗留 P2 见 `checklist.md` §3c（不阻断）。
