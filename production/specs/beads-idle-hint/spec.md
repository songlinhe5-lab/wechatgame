# 闲置选珠提示 Spec

- **Feature**: `beads-idle-hint`
- **Task ID**: `WXG-T-1173`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`
- **Base Commit**: `b499ca51557b811e1ea58460bd4897fb517c0fb5`
- **基线说明**：规划时工作树停在 `64b9d700`。提交前远端已落入 Focus Dim 实现 `b499ca51`，盲审差分从这一笔起算，不含乘暗改动。施工叠在其上，不要回滚 `play-page.ts` 与 `motion.ts` 里的乘暗。
- **Authoritative Sources**:
  - 用户 2026-12-05 多轮裁定（本对话定稿，执行端不得再改间隔、颗数、消失条件和视觉）
  - `games/beads/design/ux/ux-spec.md` §1 原则 3（0 文字教学）、§6.1 首关三步
  - `games/beads/design/gdd/input-control.md` §2.1 路由 5 的 2C（行为保留，只改叠画）
  - `games/beads/design/gdd/systems-index.md` §3（本单**不改**；`HINT_PULSE_MS` 不在 §3，表现层时长落 `config/tuning/motion.ts`）
  - `games/beads/src/config/tuning/layout.ts`：`PUZZLE_BAND` y 560–1120、`DESIGN_W` 750、`HUD_BAND`、`TRAY_BAND`
  - `games/beads/src/view/palette.ts`：`palette.hintBlue`（禁止新裸 hex）
  - `docs/architecture/control-manifest.md` L1–L5、热路径零分配
  - 教训：`K-012`（数值不进 §3）、`K-046`（领号）、`K-052`（本时长不决定落子帧，留在表现层）、`K-053`（旧文案与示意环划线，不删标题）、`K-055`（「最近」不得直接取连通组的行主序）

## 1. Why

玩家知道规则，图案也不该被常驻提示打乱。长时间盘面和托盘都没有抬起的珠时，用静止蓝环点出 1 到 3 颗不同颜色的珠，点击后消失。同时收掉与之重复或一直在动的旧提示。

已定稿、禁止再打开的取舍：

1. 闲置环静止，不走 600 毫秒呼吸。呼吸只留给已经选中后的同色空槽。
2. 不抬起、不压暗、不推镜头、不发声、不进录像、不写存档。
3. 拿掉「抬起且该色没有洞时去点亮托盘空槽」。手里已有高亮，再点同一颗会收进托盘。
4. 10 秒与 20 秒、最多 3 色、托盘无空位时不提示「拿下来」，均已拍板。

## 2. What Changes

- 新增纯函数 `games/beads/src/systems/idle-hint.ts`：过阈值时选定 1–3 组，之后只跟镜头更新「谁在带内」。
- `beads-game.ts` 持有累加器和已锁定的组；`snapshot-projection.ts` 把最多 3 组抄进 play 片。
- `play-page.ts` 画静止蓝环；删点击波纹；空槽已有同色呼吸时不再叠蓝环；托盘小亮点只在满槽告警进度大于 0 时画。
- `board-tap-router.ts` 去掉「先选一颗珠子」。2C「有洞则不收进托盘」保持。
- `board-camera-controller.ts` 只补一条：没有选中、但闲置组已锁定且全部不在盘面带内、且已放大时，箭头指向最近一颗。点箭头不结束这轮提示。
- 文档按 `K-053` 划线：`ux-spec.md` §6.1 的「示意环」；`input-control.md` 里 2C「闪烁引导」改为「空槽呼吸已在，不再另画蓝环」。
- 新测试 `tests/idle-hint.test.ts`。改写仍断言旧文案或波纹的现有测试，禁止删例充绿。

## 3. 接口、数据与数值契约

数值落 `games/beads/src/config/tuning/motion.ts`，**不写入** `systems-index.md` §3。`K-052`：这几个毫秒只决定环何时出现，不决定 `bead:placed` 在哪一帧。

| 常量 | 值 | 含义 |
|---|---|---|
| `IDLE_HINT_DELAY_MS` | `4000` | 没有任何抬起的珠，累计这么久后出现提示（2026-12-16 修订：由 `10000` 改 `4000`，直接出强档蓝环） |
| `IDLE_HINT_REPEAT_MS` | `20000` | 点了盘面或托盘、却没有选中任何珠之后，下一轮要等这么久 |
| `IDLE_HINT_MAX_COLORS` | `3` | 一轮最多三种颜色，每种一颗 |
| `IDLE_HINT_ALPHA` | `0.85` | 静止蓝环透明度。`reduceMotion` 用同一值，不另做呼吸 |

色只用 `palette.hintBlue`。箭头填色沿用现有 `endpointOf(inks, colorIdx).lit`，不新造墨。

### 3.1 挑选（只在越过阈值的那一帧调用一次）

```ts
// [WXG-T-1174 · 复审 P2-d] 去 `readonly`：`pickIdleHints` 复用定长 out 槽原地复写（热路径零分配），
// 原文误标只读 ⇒ 与实现矛盾；以本写法为准。
export interface IdleHintPick {
  row: number;
  col: number;
  slot: number; // 托盘槽下标；盘面珠为 -1
  colorIdx: number;
}

export function pickIdleHints(
  grid: BeadGrid,
  tray: Tray,
  avoidColorMask: number,
  out: IdleHintPick[],
): number;
```

`out` 由调用方提供长度 `IDLE_HINT_MAX_COLORS` 的复用槽。函数返回写入个数 `0..3`。禁止在函数内 `new` 数组、`Set`、`Map`。颜色统计复用模块级 `Int16Array(32)`，用完即覆盖。色号只接受 `1..30`（与现有位图一致，`1 << n` 不得回绕）。

没有选中的定义：`boardSelected == null` 且 `tray.selectedSlot < 0`。自动续选抬起珠也算选中，闲置时钟不走。

候选按档取，凑满 3 色即停。同一颜色只留一组。`avoidColorMask` 里的颜色能跳过就跳过；跳过之后不足 1 组，才允许再用这些颜色。

1. **托盘可放**：托盘持有、且 `emptyColorMask` 含该色。代表是该色组首槽（现有「组首」口径）。`row/col` 写 `-1` 无效，`slot` 为槽下标。视图用槽心画环。
2. **拿开能露出可填的洞**：盘面错位珠的底色也被别的错位珠持有（与 `onboarding.ts` Step 0 的闭环候选同一条件）。托盘 `freeCount === 0` 时整档跳过。优先「整组颗数 ≤ 空槽数」，其次组更小。一组用 `collectMisplacedGroup` 得到成员后，**不得**把返回数组的第 0 颗当成「最近」（`K-055`）。代表珠 = 组内格心落在 `PUZZLE_BAND` 且离带中心最近的一颗；带中心 = `(DESIGN_W / 2, (yMin + yMax) / 2)`，距离用平方，平局行主序。全组都不在带内时，代表珠取离带中心最近的一颗，`slot = -1`，这一组只参加箭头、不画环。
3. **盘上已有同色洞、可直接填**：错位珠颜色已在 `emptyColorMask`。代表珠规则同第 2 档。

三档都没有则返回 0，画面不加点。

选定的组存下来。之后每帧只根据当前镜头重算「这颗格心是否在带内」，**禁止**因平移重跑 `pickIdleHints`。

### 3.2 时钟

持有者是 `BeadsGame`，不在视图。

- 对局中、没有选中、没有飞行、没有单色扫光、没有过关烫熨、首关引导未占着画面：按真实 `dt` 累加。
- 飞行、扫光、烫熨、首关引导进行中：累加器**冻结不归零**，结束后接着加。
- 离开 `playing`（暂停、面板、换关、重试）：环清掉，累加器归零，下一轮间隔回到 `IDLE_HINT_DELAY_MS`，避开颜色位图清零。
- 越过当前间隔的那一帧调用一次 `pickIdleHints` 并锁存。锁存期间不再累加，直到本轮被点掉。
- 出现选中（玩家或自动续选）：清环，累加器归零，下一轮间隔回到 `IDLE_HINT_DELAY_MS`，避开位图清零。

### 3.3 点击后

只认落在盘面格或托盘上的点击。点全景、点箭头、点顶栏、点道具、点暂停、平移，都不结束这轮。

- 这次点击之后有珠被选中（被点亮的或玩家另选的）：清环，下一轮 `IDLE_HINT_DELAY_MS`，避开位图清零。
- 这次点击没有选中任何珠：清环，下一轮 `IDLE_HINT_REPEAT_MS`，本轮颜色并入避开位图。
- 点箭头只走现有 `centerOffscreenTarget`，锁存保留。镜头把珠带进盘面带后改画环，箭头灭。

### 3.4 快照

`BeadsSnapshot` / `createPlayShard()` 预分配长度 3 的数组，逐帧只写数字：

- `idleHintCount: number`
- `idleHintRows: number[]`
- `idleHintCols: number[]`
- `idleHintSlots: number[]`

三者记入 `PLAY_SHARD_FIELDS`。`projectPlayShard` 保持单行签名、行末 `{`，在函数体内把这三个字段写上（`snapshot-shards.test.ts` 会扫函数体）。没有提示时 `idleHintCount = 0`。

### 3.5 绘制

- 带内的盘面珠或托盘珠：`drawStateRing(..., palette.hintBlue, IDLE_HINT_ALPHA)`。不调用 `hintAlpha`，不调用已删除的波纹。
- 不改 `dimMix`，不改 `lift`。
- 删除 `drawOnboardingTapRipple` 及其三处调用。首关三步仍可画原来的呼吸蓝环（`hintAlpha`），只是不再加外扩圆。~~无条件~~ [WXG-T-1174 · 复审裁定] 本条与下条在引导 Step 2b（目标 = 已选中锚同色的空格）相交：采第 4 条让位（更具体，与 §6 场景 7 同源），该步蓝环净增 0（`onboarding.test.ts` §6-7 `HINT_RING_DELTA` 钉死）。
- 空格上的蓝色 `hint` 环：若该格会画同色呼吸环（已选中且 `cell.colorIdx === activeColor`），跳过蓝环。有珠格上的引导环、满槽被拒时指到另一颗珠的蓝环，保留。
- `directFill` 的坐标和「有洞不收纳」不变，只是空格上不再为它另画一层蓝环。
- 托盘组首小亮点：`trayActionableMask !== 0` **并且** `trayFullAlertProgress > 0` 才画。同一槽已有闲置蓝环时不画点。现有三处测试把「掩码非 0」当成「必有点」（`play-page.test.ts` 满槽告警例、`ux03-render-baseline.test.ts` S3、`flow-audit-regressions.test.ts` S2），按本条改断言，禁止把点画回去迁就旧例。`play-page.ts` 约 1696 行的注释写「无选中才关」，与代码不符，改成「只在满槽告警进度大于 0 时画」。

### 3.6 箭头

`_refreshOffscreenArrow` 现有早退「没有选中且不是终局少量错位珠则直接隐藏」改为：若闲置组已锁存、每一组的代表珠格心都不在 `PUZZLE_BAND`（x 不在 `0..DESIGN_W` 或 y 不在带内）、且 `zoom > fitZoom + PANORAMA_SHOW_DELTA`，则用现有插边公式指向最近一颗，颜色用该珠 `colorIdx`。否则维持原逻辑。

禁止把「在带内」改成整屏高。格心落在 `TRAY_BAND` 或 `HUD_BAND` 时，现有不等式已经不算在带内，不要改松。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增

- `games/beads/src/systems/idle-hint.ts`
- `games/beads/tests/idle-hint.test.ts`

### 允许修改

- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/design/ux/ux-spec.md`（只划「示意环」，不改任何标题行）
- `games/beads/design/gdd/input-control.md`（只给 2C「闪烁引导」加划线注，不改路由表结构，不改 §3）
- `games/beads/tests/onboarding.test.ts`
- `games/beads/tests/feedback-vfx.test.ts`
- `games/beads/tests/selection-anchor.test.ts`
- `games/beads/tests/board-wrong-fx.test.ts`
- `games/beads/tests/play-page.test.ts`（满槽告警例：`trayFullAlertProgress = 0` 时改为 0 枚点；告警期的放大与外环断言保留）
- `games/beads/tests/ux03-render-baseline.test.ts`（S3：掩码单独不再出点；`progress > 0` 时仍是 5 枚、在途组首仍是 4 枚）
- `games/beads/tests/flow-audit-regressions.test.ts`（S2：坐标断言改在 `trayFullAlertProgress > 0` 的帧上；未告警帧断言 0 枚点。组首、右上角算式不放宽）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅当官方捕获脚本证明删除波纹使某帧命令变化；禁止手改）
- `production/specs/beads-idle-hint/tasks.md`
- `production/specs/beads-idle-hint/checklist.md`

### 明确禁止触碰

- ⛔ `.scene` / `.prefab` / `.meta`
- ⛔ `systems-index.md` 与 changelog（不把 10000/20000 写进 §3）
- ⛔ `packages/framework/**`、`games/breakout/**`、Cocos 镜像手改
- ⛔ 工作树里已有的 `games/beads/package.json` 与 `production/specs/beads-focus-dim-multiply/spec.md`（别的单，禁止暂存）
- ⛔ 关卡 JSON、音频、色板 hex、存档字段、录像命令

## 5. Out of Scope（明确不做）

- ❌ 抬起后该色没有洞时，点亮托盘空槽
- ❌ 闲置期间压暗其余珠、自动放大、自动平移（箭头点击除外，且不因此清环）
- ❌ 给闲置环加声音、触觉、文字
- ❌ 已经选中时再开一套长时间提示
- ❌ 改 2C 的三条行为（有洞不收纳、无洞收纳、满槽告警）
- ❌ 改同色空槽呼吸、挡路豆轻环、自动续选、终局少量错位珠箭头
- ❌ 改道具买不成、托管接管的短句
- ❌ 首关三步的呼吸蓝环本身（只删外扩波纹）

## 6. 验收场景（WHEN / THEN）

### Scenario: 10 秒后点出珠，点中后下一轮仍是 10 秒

- **WHEN** 对局中连续 10 秒没有选中，且至少有一种可提示的颜色
- **THEN** 出现 1 到 3 个静止蓝环，透明度 0.85，不同颜色，不抬起、不压暗。点中其中一颗后环全部消失，该珠按原规则选中，再空闲时仍是 10 秒

### Scenario: 点了但没选中

- **WHEN** 环已出现，点击落在盘面或托盘，且点击结束后仍然没有选中
- **THEN** 环消失。下一轮要再等 20 秒，并优先换颜色。没有别的颜色时才允许再点上一批

### Scenario: 自己选了别的珠

- **WHEN** 环已出现，玩家点中一颗没被点亮的错位珠或托盘珠
- **THEN** 环消失，该珠正常选中。下一轮间隔回到 10 秒，避开位图清零

### Scenario: 看图不算结束

- **WHEN** 环已出现，玩家平移、点全景或点箭头
- **THEN** 锁定的组不变。带内的那颗继续画环。点箭头只把最近的带外珠移向带中心，环不因此消失。平移不重新挑颜色

### Scenario: 离开对局与冻结

- **WHEN** 累加途中暂停、打开面板、换关；或途中发生飞行、扫光、烫熨、首关引导
- **THEN** 离开对局：环和累加器都清掉，回到 10 秒档。飞行等四项：累加器停住不归零，结束后继续

### Scenario: 托盘已满、没有可提示的珠、色号越界

- **WHEN** 托盘没有空槽，且没有「托盘可放」或「可直接填」的颜色；或盘上只剩就位珠和锁格；或色号大于 30
- **THEN** `pickIdleHints` 返回 0，不画环，不抛错。大于 30 的色号不进位图

### Scenario: 旧提示收掉，直填行为还在

- **WHEN** 没有选中时点可填空格；首关引导步；已选中且同色空槽正在呼吸时发生直填闪烁；托盘未满时静置
- **THEN** 空格上不再出现「先选一颗珠子」。引导不再画外扩圆。同色呼吸环在的空格上不再叠蓝环。有洞时再点同一颗仍不收进托盘。托盘小亮点仅在 `trayFullAlertProgress > 0` 时出现。未选中且时钟为 0 的默认帧不新增图元

### Scenario: 全部在带外

- **WHEN** 锁定的每一组代表珠格心都在 `PUZZLE_BAND` 外，且倍率高于适配倍率加 `PANORAMA_SHOW_DELTA`
- **THEN** 不在带外画环，带边出现指向最近一颗的箭头。倍率未超过该阈值时箭头不出现。格心在托盘带或顶栏时不得被算成「还在带内」
