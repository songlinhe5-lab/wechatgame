# TODO-UX-04 · 真机大倍率触控采样率与 ShellPerfProbe 叠加压测规程（WXG-T-1163）

> 状态：**仪表已落地，真机实测 BLOCKED**（见 §0）。本文件只落**测法、判据与空白回填表**；
> ⛔ 任何格子严禁在实测前预填数字（K-036 未执行≠通过 / K-051 纸面推论须实测）。
> 读数口径与预算线沿用 `render-perf-device-baseline.md` §14.1 / §1（D1 通过线），本单不自建第二套阈值；
> 卡顿判定唯一真源 = 框架 `judgeMotionJudder`（`verdict` 字段直接来自它）。

## 0. 当前状态与解除条件

| 项 | 状态 | 说明 |
|---|---|---|
| 压测仪表（`moveEventCount` + `ShellPerfProbe` 压测会话 + `__ux04` 抄录柄） | ✅ 已落地 | 确定性单测 `games/beads/tests/ux04-stress-probe.test.ts` 全绿 |
| 三组压测场景真机执行 | **BLOCKED** | 无物理 iOS / Android 真机在手，且微信预览需项目 AppID 开发成员权限 |
| 解除条件 | — | 用户在手 iOS + Android 各 ≥1 台，`pnpm run build:cocos` 后经微信开发者工具**预览二维码**扫码进入真机调试模式 |

## 1. 前置（两台设备各自走一遍）

1. **构建**：`pnpm run build:cocos`（默认即 release 基线档，判例 K-111）；beads 工程用微信开发者工具**预览**生成二维码，真机扫码。
2. **进调试态**：真机右上角「…」→ 开发调试（vConsole）。性能覆层无需手动开——`__ux04.start()` 会自动 `setDebugInfo(true)`。
3. **挂柄确认**：vConsole Console 执行 `typeof __ux04` ⇒ 必须返回 `"object"`。返回 `"undefined"` = 该包 `debugAllowed=false`，**停测**，检查构建档位。
4. **进对局**：任意进行中关卡（有托盘豆可拖即可）；缩放滑条或双指把 `zoom` 拉到大倍率档（判据按 `zoom ≥ 1.5` 与 `≈ 2.0` 各跑一轮，`__ux04.report()` 的 `zoomMax` 复核实际倍率，不足 1.5 的轮次作废重跑）。
5. **热降频防护**（沿用 baseline §6.2）：三组场景之间间隔 ≥60s 静置；同一轮 iOS / Android 分开时段执行。

### 1.1 抄录方法（无需日志通道）

每组场景 `__ux04.stop()` 之后，在 Console 执行：

```text
__ux04.line()
```

返回值即单行读数（`[UX04][<tag>] n=… zoom=… touch=…Hz(…ev) fps=…(p95=… max=… <verdict>) glide=… flt=… hap=… tick=… draw=… idle=… heap=…M`），**手抄回本文件 §4 对应格子**；需要全字段时用 `JSON.stringify(__ux04.report())`。一行抄录完再 start 下一组，⛔ 同时开两组。

## 2. 三组标准压测场景（每设备 × 每倍率档各跑一组套）

> 通用节拍：`__ux04.start('<tag>')` → 执行操作 **≥10 秒且 ≥ 60 帧**（面板会显示 `压测采集中 N 帧`，N<60 作废重跑——`judgeMotionJudder` n<24 判 `insufficient` 同样不作判据）→ `__ux04.stop()` → 抄录。

| # | tag | 操作脚本 | 采到的目标叠加 |
|---|---|---|---|
| **S-GLIDE** | `glide-<dev>-<zoom>` | 单指在盘面做**大幅快速平移**（每趟 ≥1/3 屏宽），每趟末端**急抬手甩出惯性滑行**，滑行停稳后立即再来一趟；循环 ≥8 趟 | 平移窗 + 抬手 Gliding 窗帧间隔（现役拖动窗盲区①） |
| **S-FLIGHT** | `flight-<dev>-<zoom>` | 保持大倍率下，从托盘**连续快速拖放**拼入整行/整列同色豆（≥6 枚连放、每放不等动画落定），让 32 槽飞行池与惯性滑行尽量同窗叠加；循环 ≥5 轮 | 飞行池满叠 + 滑行并发帧间隔（盲区①的满配态） |
| **S-HAPTIC** | `haptic-<dev>-<zoom>` | 设置里确认震动**开启**；重复 S-FLIGHT 的连放操作，且额外快速点按落子提示位（触发高频落子短震），尽量让 250ms 内 ≥6 次短震；循环 ≥5 轮 | 高频 `wx.vibrateShort` 与飞行/滑行叠加时的帧间隔与短震峰值频率（盲区③） |

触控采样率（盲区②）随三组自动采集：`touch=<hz>Hz(<ev>ev)`，其中 `<hz>` = 原生 `touch-move` 事件数 ÷ 会话时长。另跑一次**基准腿**：`__ux04.start('touchbase-<dev>')` 后单指在屏上任意区域**快速画∞字 10 秒**（不进任何动画），stop 抄录——该轮 `touch` 读数即设备触控事件投递率上限的估计。

## 3. 判据（唯一真源 = `judgeMotionJudder` + baseline §1/§14）

| 级别 | 条件（任一命中即定级，自上而下先命中先出） | 依据 |
|---|---|---|
| **FAIL** | 任一场景 `verdict=stall`（存在 dt>40ms 尖刺） | `judgeMotionJudder` 判定表 2 |
| **FAIL** | `fps`（=1000/dtMedian）< 50 且 n≥60 稳定复现 ≥2 轮 | baseline §1 D1 失败线（p10<30 另触发 ADR-0005 §5 复评，本单先记 stall 同路径上报） |
| **WARN** | `verdict=accumulator-jitter`，或 `p95` ≥ 1.5×设备 vsync 名义间隔 | 判定表 4；vsync 没锁住的指纹 |
| **WARN** | `verdict=refresh-halved`（高刷屏同图连贴） | 判定表 3；登记机型，非本单缺陷 |
| **WARN** | S-HAPTIC 相对 S-FLIGHT 同机同倍率 `fps` 掉幅 >10%，或 `hap` 峰值相近但 `max` 显著抬升 | 短震归因候选——**只登记证据，改不改节流待用户拍板（K-225 先拿读数再优化）** |
| **PASS** | 三组均 `verdict=smooth` 且 `p95` ≤ 2×vsync 名义间隔、`glide/flt` 计数与操作脚本吻合（drag 与 glide 窗都 >0） | 判定表 5 |
| 参考 | `touchbase` 轮 `touch` Hz 记入台账与机型标称对比；**当前不定通过线**（本轮取证目的即建立分布），iOS 若恒 ≤60Hz 登记为微信投递钳位证据 | K-051 |

## 4. 实测回填表（⛔ 预填 = 结论作废；全部 [待真机回填]）

### 4.1 设备与环境

| 字段 | iOS | Android | HarmonyOS（首轮实测 · 2026-12-04） |
|---|---|---|---|
| 机型 / 系统版本 | [待真机回填] | [待真机回填] | 华为畅享 70 Pro Max / 鸿蒙系统 |
| 微信版本 / 基础库 | [待真机回填] | [待真机回填] | 基础库 3.18.1（真机调试通道） |
| 屏幕刷新率（标称） | [待真机回填] | [待真机回填] | [未测标称] |
| 触控采样率（标称） | [待真机回填] | [待真机回填] | [未测标称] |
| 构建 commit | [待真机回填] | [待真机回填] | `6fb70a56` |

### 4.2 场景读数（每格抄 `__ux04.line()` 原文，一行一格）

| 轮次 | tag | 完整单行读数 | 定级 |
|---|---|---|---|
| HarmonyOS zoom2.0（真机调试） | `touchbase-iOS-z1.5`（占位 tag，实际鸿蒙） | `[UX04][touchbase-iOS-z1.5] n=985 zoom=2.00..2.00 touch=31.9Hz(591ev) fps=56(p95=29.0 max=54.0 stall) glide=0f flt=0(0f) hap=0(0.0Hz) tick=6.1 draw=4.9(b=1.8/v=1.9) idle=9.8 heap=0.0M` | **FAIL**（`verdict=stall`, `max=54.0ms`；注：含真机调试通道开销） |
| HarmonyOS zoom2.0（真机调试） | `glide-iOS-z1.5`（占位 tag，实际鸿蒙） | `[UX04][glide-iOS-z1.5] n=1756 zoom=2.00..2.00 touch=22.6Hz(704ev) fps=63(p95=22.0 max=45.0 stall) glide=436f flt=0(0f) hap=0(0.0Hz) tick=6.1 draw=4.5(b=1.5/v=1.8) idle=9.1 heap=0.0M` | **FAIL**（`verdict=stall`, `max=45.0ms`；注：含真机调试通道开销） |
| HarmonyOS zoom1.40（真机调试） | `flight-iOS-z1.5`（占位 tag，实际鸿蒙） | `[UX04][flight-iOS-z1.5] n=2566 zoom=1.40..1.40 touch=7.7Hz(394ev) fps=53(p95=46.0 max=96.0 stall) glide=98f flt=24(131f) hap=14(12.0Hz) tick=13.2 draw=8.6(b=2.8/v=4.8) idle=3.3 heap=0.0M` | **FAIL**（`verdict=stall`, `max=96.0ms`；`zoom=1.40 < 1.5`） |
| HarmonyOS zoom1.40（真机调试） | `haptic-iOS-z1.5`（占位 tag，实际鸿蒙） | `[UX04][haptic-iOS-z1.5] n=2124 zoom=1.40..1.40 touch=6.3Hz(256ev) fps=59(p95=22.0 max=39.0 accumulator-jitter) glide=8f flt=12(131f) hap=13(12.0Hz) tick=12.9 draw=8.3(b=2.7/v=4.7) idle=2.9 heap=0.0M` | **WARN**（`verdict=accumulator-jitter`, `max=39.0ms`；`zoom=1.40 < 1.5`） |
| iOS zoom1.5 | `touchbase-iOS-z1.5` | [待真机回填] | [待真机回填] |
| iOS zoom1.5 | `glide-iOS-z1.5` | [待真机回填] | [待真机回填] |
| iOS zoom1.5 | `flight-iOS-z1.5` | [待真机回填] | [待真机回填] |
| iOS zoom1.5 | `haptic-iOS-z1.5` | [待真机回填] | [待真机回填] |
| iOS zoom2.0 | `glide-iOS-z2.0` | [待真机回填] | [待真机回填] |
| iOS zoom2.0 | `flight-iOS-z2.0` | [待真机回填] | [待真机回填] |
| iOS zoom2.0 | `haptic-iOS-z2.0` | [待真机回填] | [待真机回填] |
| Android zoom1.5 | `touchbase-AND-z1.5` | [待真机回填] | [待真机回填] |
| Android zoom1.5 | `glide-AND-z1.5` | [待真机回填] | [待真机回填] |
| Android zoom1.5 | `flight-AND-z1.5` | [待真机回填] | [待真机回填] |
| Android zoom1.5 | `haptic-AND-z1.5` | [待真机回填] | [待真机回填] |
| Android zoom2.0 | `glide-AND-z2.0` | [待真机回填] | [待真机回填] |
| Android zoom2.0 | `flight-AND-z2.0` | [待真机回填] | [待真机回填] |
| Android zoom2.0 | `haptic-AND-z2.0` | [待真机回填] | [待真机回填] |

### 4.3 归因摘要（回填后填写）

| 问题 | 结论 |
|---|---|
| 触控投递率（`touch` Hz）iOS / Android 各是多少？与标称采样率差多少？ | iOS / Android `[待真机回填]`；HarmonyOS（畅享 70 Pro Max，真机调试态 `zoom=2.00`）`touchbase` 实测 **31.9Hz**（591ev / 985f）。 |
| 惯性滑行 / 32 槽飞行叠加是否引入 dt 尖刺（`stall` 帧出现在哪组）？ | iOS / Android `[待真机回填]`；HarmonyOS 四组里前 3 组均现 `stall`（`touchbase` 54ms、`glide` 45ms、`flight` 96ms）。关键对照：无飞行时 `tick=6.1ms, draw=4.5~4.9ms(v=1.8~1.9ms), idle=9.1~9.8ms`；飞行并发（`flt=12~24, 131f`）时 **`tick` 翻倍至 `12.9~13.2ms`、`draw` 翻倍至 `8.3~8.6ms(v=4.7~4.8ms)`、`idle` 压至 `2.9~3.3ms`**，总耗时超 16.7ms 预算（注：含真机调试通道开销，待无调试预览对照）。 |
| 短震高频时 `max`/`p95` 是否显著劣化（S-HAPTIC vs S-FLIGHT 对照）？若坐实 ⇒ 另立节流单 | iOS / Android `[待真机回填]`；HarmonyOS 实测 `haptic`（`hap=13, 12.0Hz`, `fps=59, p95=22.0, max=39.0`）**未劣于**同峰值 `flight`（`hap=14, 12.0Hz`, `fps=53, p95=46.0, max=96.0`），当前证据不支持短震主因（K-225）。 |
| `heap` 峰值与 `idle` 是否支持 GPU/present 反压假设（baseline §14.1「空」口径）？ | iOS / Android `[待真机回填]`；HarmonyOS `wx.getPerformance` 返回 `heap=0.0M`（未暴露堆读数），`idle` 在飞行并发期从 `9.1~9.8ms` 降至 `2.9~3.3ms`（`tick+draw` 约 `21.2~21.8ms` 已占满 CPU 主线程帧预算）。 |

## 5. 收尾纪律

- 回填完成后：本表结论回 `production/TASKS.md` WXG-T-1163 条目；WARN/FAIL 轮次按 baseline §10.2 缺陷分级开单，⛔ 不直接在仪表侧改行为。
- 任何「仪表没问题所以性能通过」的写法都违反 K-036：**只有 §4.2 抄录齐全并定级后，本单才算真机闭环**。
