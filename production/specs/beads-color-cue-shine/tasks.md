# Tasks: 拼豆单色齐备光带可感知性升级

> 关联 Spec：`production/specs/beads-color-cue-shine/spec.md` ｜ Task ID：`WXG-T-1211` ｜ Base：`06c776f6`

> **✅ 中断点裁决已重锁（规划端 2026-12-08 · 用户拍板方案 ①）**：
> - **裁决**：`CUE_INK_LIGHT_THRESHOLD` 由 `~~0.45~~` 重锁为 **`0.27`**（`TRAY_DOT_INK` Y≈0.930 对 3:1 的解析上界 = `0.2767`，取 `0.27` 留安全余量 ⇒ 品牌色板 1,710 枚 **0 失败**，最差 `Cr=3.06` `#D668A7` / `ΔL*=12.04` `#FF208D`；Demo 中调色 `#F59B23`/`#3FBF6B` 切入 `shadeMid` 后均达 `Cr>5.1`、`ΔL*>18.7`）。
> - **衔接纠正（⚠️ 非零改动续做）**：Task 1–6 结构零返工，但已入库的 4 处 `0.45`（`src/view/palette.ts`、`cocos/.../view/palette.ts`、`ux-spec.md §5`、`CHANGELOG-ux-spec.md`）**且** `420ceae0` 上移 `TRAY_DOT_INK` 打破了 `tests/bead-render.test.ts:1165` 色表锁 sha1（`3ced7c3efd04`，WXG-T-1207 盲审暴露）⇒ 续做首步新增 **`SubTask 7.0`**（一并改 4 处阈值 `0.45→0.27` + 还原 `TRAY_DOT_INK` 声明位保色表锁绿），再顺序跑 `SubTask 7.1–7.3` → Task 8 → Task 9。
> - **规划单勘误已吸收**：① 剔除仓内不存在的 `games/beads/tests/ui-render-model.test.ts`（断言并入 `color-cue-perceptibility.test.ts` ⑥）；② `BeadInks` 构造点实为**五处**（补录 `beadDimInksFor`），已同步回写 `spec.md §3.3` 与 `SubTask 7.1 ⑤`。

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy · 续做入口）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并从 **Task 7（含前置 SubTask 7.0）** 续做 `production/specs/beads-color-cue-shine/`：
1. 完整阅读重锁后的 `spec.md`、`tasks.md`、`checklist.md`（重点看 §3.3 `CUE_INK_LIGHT_THRESHOLD = 0.27`、色表锁 `3ced7c3efd04` 约束、§6 全色板口径）与教训 K-052 / K-053 / K-082 / K-083 / K-110 / K-114 / K-144 / K-243 / K-051。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 `palette.ts`、禁 `Math.random()`）；`spec.md §5` Out of Scope 一律不碰；**`games/beads/src/game/**` 与 `design/audio/**` 零改动**；工作树既有 `M games/beads/package.json` / `D games/beads/cocos/assets/themes.meta` 属非本单变更，只报不碰（K-243）。
4. **先执行 `SubTask 7.0`**（4 处 `0.45→0.27` 回填 + 还原 `TRAY_DOT_INK` 声明位让 `bead-render.test.ts` 色表锁回绿 + `src`/`cocos` 同批镜像），再顺序完成 `SubTask 7.1–7.3` → Task 8 → Task 9。
5. 每项跑通对应验证命令后再勾 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run cocos:check`、`pnpm run framework:sync:check`、定向 vitest（含 `bead-render.test.ts`）与 `pnpm run verify`，回填 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 规格回写（先文档后代码，K-053）｜`1f205209` check:links + ctx:check 绿
  - [x] SubTask 1.1: 改写 `ux-spec.md §5`「单色齐备提示」行的 `pulse` 段
    - **目标文件**：`games/beads/design/ux/ux-spec.md`（§5 表内该行）
    - **具体改法**：把「横穿 600ms（`COLOR_WAVE_TRAVEL_MS`）+ 单珠闪 200ms（`COLOR_WAVE_FLASH_MS`）」改为「**横穿 400ms + 单珠闪 400ms（通道仍 800 = `WAVE_MS`）**」；把「墨 = 本格目标色 `endpoints.lit`、罩层 α≤0.14、环 α≤0.9（线宽 2）」改为「**宣告墨 `cueInks`（浅珠 `endpoints.shadeMid` / 中暗珠 `TRAY_DOT_INK`，阈值 L=0.45）、罩层 α≤0.42、环 α≤0.9（线宽 3）**」；把「⛔ 不新建曲线：三档共用 `waveEnvelope` 同一条单峰」改注为「`pulse` 档另走 `scene-vfx::colorWavePulse` 快起慢落单峰（`jump`/G4 仍共用 `waveEnvelope` 本体不变）」；末列时长改「**400ms 横穿 + 400ms 单珠闪**」。**旧口径按 K-053 用 `~~划线~~` 留档，⛔ 删除**；⛔ 不改任何 `##` / `###` 标题行；头注版本号 +1
    - **验证命令**：`pnpm run check:links && pnpm run ctx:check`
  - [x] SubTask 1.2: `CHANGELOG-ux-spec.md` 追加一条变更记录
    - **目标文件**：`games/beads/design/ux/CHANGELOG-ux-spec.md`
    - **具体改法**：在变更记录正文按既有条目格式追加一条（新版本号 + 日期 2026-12-08 + `WXG-T-1211` + 一句话改判理由「用户令：单色齐备光影不明显且过快 ⇒ 通道内重分配时序、包络换快起慢落、墨按亮度分流」）；⛔ 不动「版本链」节的既有行
    - **验证命令**：`pnpm run ctx:check`

- [x] Task 2: 时序与亮度常量（`pulse` 腿）｜`420ceae0` iron-finale+scene-vfx 56 例绿
  - [x] SubTask 2.1: 重分配 TRAVEL / FLASH 并抬升罩层 α、新增环线宽常量
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`（L398–416 一带）
    - **具体改法**：`COLOR_WAVE_TRAVEL_MS = COLOR_WAVE_SWEEP_MS / 2`（600→400）；`COLOR_WAVE_FLASH_MS` 保持 `SWEEP − TRAVEL` 派生式（→400）；`colorWaveColDelayMs` 式不改；新增 `export const COLOR_WAVE_RING_LINEWIDTH = 3;`；`COLOR_WAVE_GLAZE_ALPHA` 0.14→**0.42**；`COLOR_WAVE_SWEEP_MS`(800) / `COLOR_WAVE_RING_ALPHA`(0.9) / `COLOR_WAVE_LOCK_RING_ALPHA`(0.5) / `COLOR_WAVE_MS` / `_COL_DELAY_MS` / `_LIFT_PX` **逐字不动**。头注按代码风格改写：注明「二十一批·用户裁『光影不明显且过快』：800ms 通道内把时序从横穿挪给单珠（600/200→400/400）+ 快起慢落 + 按亮度分流墨；⛔ 通道总长不动 ⇒ 禁软预选窗零变（K-052）」，并把旧「两者之比 3:1」「⛔ 不新建曲线」两句改判说明留档
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts tests/scene-vfx.test.ts`

- [x] Task 3: 宣告墨表（`palette.ts`，热路径零分配）｜`420ceae0` beads typecheck 绿（五构造点全产 cueInks）
  - [x] SubTask 3.1: `BeadInks` 增 `cueInks` 并四处构造点同批烘焙
    - **目标文件**：`games/beads/src/view/palette.ts`
    - **具体改法**：新增 `CUE_INK_LIGHT_THRESHOLD = 0.45`、`FALLBACK_CUE_INK = TRAY_DOT_INK`、`function bakeCueInks(hexes, endpoints)`（逐色 `relativeLuminance(hexes[i]) >= 0.45 ? endpoints[i].shadeMid : TRAY_DOT_INK`，`Object.freeze` 返回）；`BeadInks` 接口增 `readonly cueInks: readonly string[]`；在 `beadInksFor` / `beadGrayInksFor` / `beadFadedInksFor` / `DEMO_BEAD_INKS` 四处构造点补齐；新增导出 `cueInkOf(inks, colorIdx)`（越界 → `FALLBACK_CUE_INK` 并复用既有 `warnIndexOutOfRange` 门）。⛔ 不新增任何裸 hex、不新增色相、不改 `mix`/`relativeLuminance` 本体
    - **具体改法（构造点清单）**：`beadInksFor` L115–122、`beadGrayInksFor` L131–138、`beadFadedInksFor` L146–、`DEMO_BEAD_INKS` L644–647 —— 四处全部产 `cueInks`，漏一处即类型不过（`tsc` 报错，不是静默）
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck`

- [x] Task 4: 包络纯函数｜`420ceae0` scene-vfx 26 例绿
  - [x] SubTask 4.1: 新增 `colorWavePulse`
    - **目标文件**：`games/beads/src/view/scene-vfx.ts`（紧邻 `waveEnvelope` 之后，G4 段内另起小节注释）
    - **具体改法**：`export function colorWavePulse(p: number): number { return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(p)); }`；注释写明「峰在 p=0.25、端点 0、窗口内极值点 = 1（零往复，§3.8 ≤3Hz 与『α 极值点 ≤1』判例）；⛔ 不改 `waveEnvelope` 本体（G4 / `jump` 共用）」
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts`

- [x] Task 5: 绘制接线（`src` 腿）｜`420ceae0` scene-vfx+play-page 69 例绿（含 pulse/lock 墨换源）
  - [x] SubTask 5.1: `pulse` 档改直算 α + 三处墨换 `cueInks`
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：
      1. import 增 `COLOR_WAVE_RING_LINEWIDTH`、`colorWavePulse`、`cueInkOf`；
      2. L1264–1275 `pulse` 分支删掉 `waveEnvelope(..., cwFlashDelay, 1)` 借用，改 `spec.md §3.2` 锁定的 `tau` 直算式（⇒ `wave` 粘槽不再被 `pulse` 覆写，`isWave` 仍只判 `cue === 'jump'`，L1276–1281 的串色注改为「`pulse` 不再进本槽」）；
      3. L1494–1501 罩层与环的墨由 `endpointOf(inks, cell.colorIdx).lit` 改 `cueInkOf(inks, cell.colorIdx)`，环调用补第 6 参 `COLOR_WAVE_RING_LINEWIDTH`；
      4. L1503–1505 `lock` 常驻环墨同批改 `cueInkOf(inks, cell.colorIdx)`（α 与线宽不动）；
      5. `cwHere` 参与集、`cwTotalMs` 三目、`cwWindow`、`reduceMotion` 门**逐字不动**。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts tests/play-page.test.ts`（勘误：`ui-render-model.test.ts` 仓内不存在，对应腿并入 `SubTask 7.1 ⑥`）

- [x] Task 6: Cocos 镜像同批（判例 K-110）｜`420ceae0` framework:sync:check + cocos:check + es5spread 绿
  - [x] SubTask 6.1: 四件镜像逐字节同步
    - **目标文件**：`games/beads/cocos/assets/scripts/game/{config/tuning/motion.ts,view/palette.ts,view/scene-vfx.ts,view/play-page.ts}`
    - **具体改法**：与 `src` 对应文件逐字一致，**唯一差异 = `import` 路径不带 `.js` 后缀**（用 `diff <(sed 's/\.js'"'"'/'"'"'/g' src 文件) 镜像文件` 之类方式自查）；⛔ 不新建文件 ⇒ 无 `.meta` 需求（L1）
    - **验证命令**：`pnpm run cocos:check && pnpm run check:es5spread`

- [x] Task 7: 阈值重锁回填 + 机验与守卫｜`ba9c9ebf` + `85e6649d` + `c6a519a7`
  - [x] SubTask 7.0: 阈值重锁回填（0.45 → 0.27）与色表锁修复（文档 + src + cocos 同批）｜typecheck + bead-render 39（色表锁绿）+ scene-vfx + sync:check + cocos:check + links 全绿
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/ux/CHANGELOG-ux-spec.md`、`games/beads/src/view/palette.ts`、`games/beads/cocos/assets/scripts/game/view/palette.ts`（均已在 `spec.md §4` 白名单内）
    - **具体改法**：
      1. `ux-spec.md §5`「单色齐备提示」行：`relativeLuminance ≥ 0.45` 改为 **`relativeLuminance ≥ 0.27`**（可括号注 `~~0.45~~ 裁决 ① 重锁`）；`CHANGELOG-ux-spec.md` v1.65 条目：`L≥0.45` 改为 **`L≥0.27`**（注 2026-12-08 裁决 ①：解析界 0.2767 ⇒ 0.27 过全色板 3:1 + ΔL*≥12）；
      2. `src/view/palette.ts`：`CUE_INK_LIGHT_THRESHOLD = 0.27`（同步更新注释说明解析界 0.2767 与 1,710 色零失败）；**同时修复 `420ceae0` 引入的色表锁漂移**——把 `export const TRAY_DOT_INK = '#FFF6E8';` **还原回原位**（紧随 `EXPAND_BTN_TEXT` 之后），把不含任何 `#RRGGBB` 字面量的 `export const FALLBACK_CUE_INK = TRAY_DOT_INK;` 与 `export const DEMO_BEAD_INKS: BeadInks = ...` 移到 `TRAY_DOT_INK` 之后（零 TDZ 且 59 枚 hex 顺序不变，恢复 `bead-render.test.ts:1165` sha1 = `3ced7c3efd04`）；
      3. `cocos/assets/scripts/game/view/palette.ts`：与 `src` 逐字节同步（唯一差异 = `import` 去 `.js` 后缀）。
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/bead-render.test.ts tests/scene-vfx.test.ts && pnpm run framework:sync:check && pnpm run cocos:check && pnpm run check:links`
  - [x] SubTask 7.1: 新增可感知性与派生时序单测｜6/6 绿（④ 全色板 1,710 枚双门 0 失败）
    - **目标文件**：`games/beads/tests/color-cue-perceptibility.test.ts`（新增）
    - **具体改法**：至少 6 组用例 ——
      ① `COLOR_WAVE_SWEEP_MS === 800` 且 `TRAVEL + FLASH === SWEEP`（不变式）；
      ② `colorWaveColDelayMs` 在 `cols = 1 / 2 / 6 / 14 / 31` 的派生值（`cols<2 ⇒ 0` 除零腿）；
      ③ `colorWavePulse`：端点 0、`p=0.25` 取峰、`(0,1)` 内**极值点恰 1**（离散扫 0..1 步长 0.001 计符号变化）、高于 0.5 的时长占比 ≥ 0.45；
      ④ **全色板感知门（K-083）**：读 `games/beads/design/art/specs/*.json` 去重全 1,710 枚 hex，按 `palette.ts` 同源 `relativeLuminance` / `contrastRatio` / `mixWith(base, ink, COLOR_WAVE_GLAZE_ALPHA)` + CIE `L*` 逐色断言：`CUE_INK_LIGHT_THRESHOLD === 0.27`、每色 `cueInk` ∈ {`TRAY_DOT_INK`, `shadeMid`}、峰值混合色 vs 珠色 `|ΔL*| ≥ 12`、环墨 vs 珠色 `contrastRatio ≥ 3`（0 失败）；另显式断言最亮 `#FFFFFF` 与 Demo 中调色 `#F59B23` / `#3FBF6B` 落 `shadeMid`、最暗色落 `TRAY_DOT_INK`；
      ⑤ `beadInksFor` / `beadGrayInksFor` / `beadFadedInksFor` / `beadDimInksFor` / `DEMO_BEAD_INKS` **五条构造点腿**各断言 `cueInks.length === hexes.length` 且越界 `colorIdx`（`0` 与 `> length`）落 `FALLBACK_CUE_INK`（两条独立机制各配一例，K-144）；
      ⑥ 渲染腿：用 harness 建一盘并推 `colorWaveProgress`，断言参与格峰值帧 α == `COLOR_WAVE_GLAZE_ALPHA`、环 `lineWidth` == 3、非参与色格与该色静息帧绘制命令**逐字节等长**（零串色，吸收原 `ui-render-model` 腿）、`colorWaveProgress` 归零后参与格零 cw 图元。
      ⛔ 禁止削弱任何既有断言换取绿灯。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/color-cue-perceptibility.test.ts`
  - [x] SubTask 7.2: 既有守卫补腿与复核（白名单已含，勿新开文件）｜守卫六件 158/158 绿
    - **目标文件**：`games/beads/tests/iron-finale.test.ts`、`games/beads/tests/scene-vfx.test.ts`
    - **具体改法**：
      - `iron-finale.test.ts` L853 那条「常量零变更」`it`：**保留** `WAVE_MS=800` / `COLOR_WAVE_MS=400` / `COLOR_WAVE_SWEEP_MS=800` 三断言原样，**追加** `COLOR_WAVE_TRAVEL_MS=400` 与 `COLOR_WAVE_FLASH_MS=400` 两腿（改标题里的常量清单文字即可，⛔ 不改 `it` 的判定强度）；
      - `scene-vfx.test.ts` L513–554 `pulse` 用例：`steps` 仍按 `COLOR_WAVE_SWEEP_MS` 计；把「`firstLit3 > firstLit0`」「`lastLit × 20 > COLOR_WAVE_MS`」保留并按新时序复核（cols=4 ⇒ 错峰 ≈133ms、闪窗 400ms ⇒ 两断言应仍成立；若失败，先查 `cwT` 乘数对，⛔ 改数值迁就断言）；新增一条「同帧邻色格 `ringAlphaAt` 恒 0」的扫色守卫。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts tests/scene-vfx.test.ts tests/smart-cadence.test.ts tests/flow-audit-regressions.test.ts tests/flight-fx.test.ts tests/idle-hint.test.ts`
  - [x] SubTask 7.3: 玩法时序与门禁回归｜frozen-values OK、verify 26/26（见 Task 8/9 批）
    - **目标文件**：不适用（只跑不改）
    - **具体改法**：确认禁软预选窗、引爆帧音、让位门零变更；跑全量门禁
    - **验证命令**：`pnpm run check:frozen-values && pnpm run check:tasks && pnpm run check:links && pnpm run verify`

- [x] Task 8: 视觉基线核查（预期零漂移）
  - [x] SubTask 8.1: 金样 / 封箱 / 渲染基线复跑｜35/35 零漂移，夹具 `grep -c colorWave` = 0 双证，未触重抓
    - **目标文件**：不适用（⛔ 禁手改 `games/beads/tests/__fixtures__/**`）
    - **具体改法**：`wxg-t-298-ui-golden.json` 与 `wxg-t-211-s3-seal.json` 均不含 `colorWave` 帧 ⇒ 默认帧应逐字节零漂移。若红：先判定是否默认帧多画了图元（是实现越界，回 Task 5 修）；确属合法视觉变更 ⇒ 停下走封箱**复评归因**流程（K-082），需重抓则同笔在 `docs/architecture/ui-architecture-beads.md` §12 登记后用官方脚本（K-114 / `check:golden-reg`），⛔ 不得自更新基准
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/ux03-render-baseline.test.ts`

- [x] Task 9: 收尾闭环
  - [x] SubTask 9.1: 台账回填 + 提交推送取证｜主表行 + DETAIL 节已回填；`kb:sync` 0/0/0/0
    - **目标文件**：`production/TASKS.md`（主表 `WXG-T-1211` 行状态与摘要）、`production/TASKS-DETAIL.md`（`## WXG-T-1211` 节）
    - **具体改法**：状态由「🔄 规划就绪/待施工」改为实际进度并回填实测（定向用例数、`verify` 项数、kb:sync 沉淀统计）；每改完即 `commit` + `push` + 提交总结，禁 `--no-verify` / 强推；推送取证以 `git ls-remote` + `git reflog show origin/develop` 为准
    - **验证命令**：`pnpm run check:tasks && git ls-remote origin develop && git reflog show origin/develop | head -3`

## Task Dependencies

- Task 2 → Task 1（文档先行）
- Task 3 → Task 2（α 常量与墨分属两文件，但 play-page 同时 import）
- Task 4 → Task 3
- Task 5 → Task 2, Task 3, Task 4
- Task 6 → Task 5（src 定稿后镜像）
- Task 7 → Task 5, Task 6
- Task 8 → Task 7
- Task 9 → Task 8

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `games/beads/src/view/play-page.ts:1274` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
