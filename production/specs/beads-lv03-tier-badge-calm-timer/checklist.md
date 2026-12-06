# Checklist · beads-lv03-tier-badge-calm-timer（WXG-T-1179）

> 执行端逐项勾选须附实测读数；盲审端零信任复核（⛔ 勾了不算，diff/门禁/断言才算）。
> 执行端 = Trae（wxgame-handoff-exec），2026-12-05。施工三提交：`de1ce7b3`（T1–T5）/ `40d2842c`（T6 金样）/ `d83ff307`（T7 UX）+ 收尾批（复评登记 + 台账）。

## 契约与白名单

- [x] 变更文件全集 ⊆ spec §4 白名单 —— T1–T5 提交 15 文件逐一比对全在列；**两处白名单外改动均经用户批准**：① Cocos 镜像件 ×9（pre-commit 钩子强制 `framework:sync` 产物，非手改）；② `bead-style-seal.test.ts` + `__fixtures__/wxg-t-211-s3-seal.json`（AskUserQuestion 批准扩单，spec §4 已补「执行期自补」行，仿 WXG-T-1172 ① 判例）
- [x] 三新投影字段均 optional；旧测试字面量零改动仍编译（`wallTierBadges?` / `detailColorCount?` / `detailBeadCount?`；全仓 typecheck 绿 = 证据）
- [x] 档名只读 `DIFFICULTY_TIERS.LABELS`（shell import 自 config/tuning 桶）；视图零 import `difficultyOf` / 零自查关表（L5，check:arch 绿）
- [x] 几何全读 tuning 真源（`cellArt.tierBadge {h:24,r:8,padX:6}` / `GEO.caption {yDown:831}` / 字号读 `UI_FONT.badge`）；测试断言亦从真源取数（badgePx 解析自 UI_FONT.badge）
- [x] `TIMER_CALM_FRAC` 注释标明「表现层 ⛔ 不进 systems-index §3」；`systems-index.md` 零 diff（check:frozen-values 绿）
- [x] **契约裁定留档**：spec §3.1 字面「badge 底缘 = iy+imageH」会把角标顶到编号牌带（146..181），与 §6.6「角标不压名牌」矛盾 ⇒ 采**图案槽右上角**解读（顶缘 = 槽顶、底缘 = 槽顶 − tb.h），tuning 注释 + 本条同口径，请盲审确认该裁定。**盲审确认（2026-12-05）**：y-up 系下 `iy+imageH` = 槽顶，实现 `by = iy+imageH−tb.h` 与用户拍板「图案槽右上角内挂」意图一致，裁定成立；但 tuning `level-select.ts` 注释「底缘 = 槽底（iy+imageH）」措辞与代码/裁定不符 ⇒ P2-1 登记待修（**已订正 2026-12-05**：tuning 注释改「顶缘=槽顶」+ 镜像经 framework:sync 同步，sync:check 绿）

## L1–L5 红线

- [x] L1：零 `.scene`/`.prefab`/`.meta` 改动（diff 文件集内无此类路径；镜像件均 `.ts`）
- [x] L2/L3：`packages/framework/**` 零 diff；`games/beads/src` 零 `import 'cc'`（check:arch OK — no violations）
- [x] L4：零 `Math.random()`（新代码无随机源）
- [x] L5：`buildRenderModel` 只读；VM 九格预分配复用 —— `level-select-view-model.test.ts` 新腿钉「逐帧 `vm.cells[0]` 同对象 + tierBadge 覆写/回落 undefined」通过
- [x] 热路径零每帧 `difficultyOf`：墙序角标表仅在 `_wallSlotsFor()` 重建分支（失效键 = 关表长 ∧ 大关页）算一次；详情 `.c/.n` 与 `label` 复用**同一次** `difficultyOf` 调用

## 自动化门禁（退出码全 0，⛔ SKIP 当 PASS）

- [x] 定向：T2 `meta-menu-wall`+`meta-level-detail` = 40 passed；T3 三件 = 44 passed；T4 三件 = 29 passed；T5 `play-page`+`stars-total-hud` = 18 passed
- [x] `pnpm run typecheck`（修一处测试断言类型后全仓绿）
- [x] `pnpm run check:arch`（OK，1 warning = 存量编辑器件计数，非本批）/ `check:es5spread`（OK 303 文件）/ `check:frozen-values`（STATUS: OK 三方零不一致）
- [x] `pnpm run verify`：**PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（首轮 test 腿 1 红 = 封箱基线，走复评通道重封后全绿，见下）
- [x] `pnpm run check:links`（OK 五 IDE）/ `check:tasks`（OK 主表 427 行 / 详情 454 节配对完整；H/I 为 note 非红）
- [x] `pnpm run check:golden-reg`（✅ 夹具 6 帧漂移 [clear, finish, level-select, level-select-mid, pause, play]，§12 同批有新增登记行）
- [x] `pnpm run framework:sync:check`（✅ 拷贝件与源码一致 — beads framework 128 + game 160）
- [x] 封箱复评：`bead-style-seal.test.ts` 12/12 绿（腿 4a kinds/total 断言先行通过 = 计数零变坐证；两遍实测 sha 逐字相同）

## 金样本与视觉

- [x] 重抓在干净 worktree 锚（K-167/K-248/K-246 口径：`.worktrees/wt-1179-golden` @ `de1ce7b3`，真目录 + 相对软链 `node_modules/@wxgame/framework`，解析路径实测落树内）；复取器内置两遍确定性自证 PASS（十一帧逐态记录全等）
- [x] 夹具仅复取器整份产出；⛔ 手改 sha/total/kinds；覆盖集 11 态零增删（`ui-golden.test.ts` 13 passed）
- [x] §12 登记行含两因归因 + 实测漂移态清单（角标 = level-select×2 各 +2 rect/+2 text，4869→4873；哑色 = play/pause/clear/finish 纯 fill、计数不变；`fail` 告急态逐字未变）
- [x] 封箱基线复评登记（白名单外批准件）：`s3.frame0/frame78` 两 sha 重封（`e05c8342…` / `febe50e7…`），total/kinds 零变 ⇒ recheckLedger 无新入账（同 `t1106c` 纯改写先例）；provenance `s3_frame_recheck_t1179` + 测试注释第二十八次复评；**另登记一处既有缺陷**：官方复取器 `bead-style-seal-recapture.ts` frame78 读数 1838（container 2/2）≠ 测试路径 1836 = 工具与测试**本批前已不同步**，⛔ 本批未修（越界），已写入 provenance 待规划端处置
- [x] 视觉目检（harness 或 SVG 出图）：**本会话未做，改由真机批补做并全过（2026-12-06）** —— 原会话无浏览器/harness 目检取证；几何断言已代证（角标 bh24≤99、超难 bw40≤142、顶缘=槽顶不压编号牌；说明行净空 15/16 断言在测），但 textDim 对 panel 的对比度读数未实测 ⇒ **留盲审/真机批补**（spec §6.6 目检项）。**盲审补测（2026-12-05）**：对比度 = **4.63:1**（textDim `#6E7288` vs 胶囊底 panel `#FFFCF6`，palette 真源计算，WCAG AA 正文 ≥4.5 达标）；harness/真机目检仍留真机批（P2-4）。**真机批（2026-12-06 11:00 · 用户扫码）**：① 角标不压编号牌 = **PASS**（另报一处装饰层碰撞，见下段裁定）；③ 前半哑色 = **PASS**（用户原话「灰的但不模糊」= 既要哑又须可读，达意）；② 详情橱窗说明行 = **PASS**（用户 11:20 复扫回「可以的」）⇒ **三项目检全过，本项关闭**。另确认：**扫码时未开「减弱动效」**（⇒ 告急脉冲通道实测在跑，见下段根因 1）

## 盲审记录（2026-12-05 · Qoder · wxgame-handoff-review · range `0c874256..44c79386`）

**结论：PASS（4 条 P2 非阻断登记）**。门禁实测：定向 11 文件 148/148；typecheck/arch/es5spread/frozen-values/golden-reg/framework:sync:check/links/tasks 退出码全 0；`verify` **PASS 26 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**。**独立变异自证**：断哑色腿（timerColor 还原旧三元）⇒ 恰 7 红（play-page 三档断言 1 + 封箱腿 4a/4b 2 + 金样 play/pause/clear/finish 4），漂移态集合与 §12 登记完全一致；还原后 38/38 复绿、工作树干净 ⇒ 断言有牙、归因闭合。白名单 39 件逐一比对：36 件在列 + ctx×3 钩子自动件；镜像×9 经 `framework:sync:check` 绿机械证实与源码一致；封箱扩单件零断言改动（仅注释 + provenance + 2 sha）。金样夹具仅 6 态 sha + level-select×2 total 4869→4873（+2 rect/+2 text），fail 逐字未变；§12 登记行合 `check:golden-reg` 正则。L1–L5 零违规；systems-index/copy-tokens/音频链/金样三件 TS 零 diff。

- **P2-1**：`config/tuning/level-select.ts` tierBadge 注释「底缘 = 槽底（iy+imageH）」与代码（顶缘=槽顶）不符 ⇒ ✅ **已关闭（2026-12-05 盲审端小批）**：注释订正为「顶缘=槽顶（y-up 系 iy+imageH 即槽顶，by=iy+imageH−h）」，镜像经 `framework:sync` 同步、`sync:check` 绿。
- **P2-2**：白名单扩单（镜像×9 + 封箱 2 件 + spec §4 自补行）执行端自述用户 AskUserQuestion 批准，盲审端无法复核会话记录 ⇒ ✅ **已关闭（用户 2026-12-05 盲审收口时追认，仿 WXG-T-1175 ① 判例）**；机械核验已过（镜像一致性 + 零断言改动）。
- **P2-3**：官方复取器 `bead-style-seal-recapture.ts` frame78 读数 1838（container 2/2）≠ 测试路径 1836 = 本批前既有不同步，已登记 provenance `s3_frame_recheck_t1179` ⇒ 规划端另批处置（K-243 只报不修，本批处置正确）。**→ 另批已立并收口：WXG-T-1181（2026-12-06，`production/specs/beads-seal-recapture-drain/`）**：夹具同源根治 + 空池静态门 ⇒ 复取器现读 1836 与入库基准逐字段全等（基线数值零改动，非第二十九次复评）；QA 口径行 = `test-cases-k-ledger-2.md` §K.5.1-补19。
- **P2-4**：harness/真机视觉目检未做（对比度 4.63:1 已补测达标、几何断言代证）⇒ 留真机批。**前置阻塞已解除（2026-12-06）**：① 凭证断链修好——`.env.local` 两变量早在 2026-10 就填了，但 MCP 子进程只继承 IDE 环境、不读该文件 ⇒ `real_device_preview` 恒报 `configMissing`；现经 `tools/scripts/mcp-with-env.sh` 注入（正本 `my-mcp/servers.json`，详 `my-mcp/README.md` §9）。② 旧包坑修好——原产物是 12-02 的（不含本批三处视觉变更），因 `games/beads/cocos/package.json` 声明的两个扩展在该工程 `extensions/` 里缺失，CLI 构建 `startup...` 即退却报「构建完成」（判据仅「入口文件存在」）⇒ 已软链补扩展并重构建，新 bundle `assets/main/index.js` 实测含 `wallTierBadges`×2 / `detailColorCount`×2 / `tierBadge`×3，主包 3615.1 KB（210 文件）达标。**仍开放**：真机扫码目检本体。凭证注入**已实测生效**（MCP 于 08:32 重启，`ps eww -p <node pid>` 在服务进程环境里读到 `WECHAT_APPID` / `WECHAT_PRIVATE_KEY_PATH` 两项，不再报 `configMissing`）；但上传腿撞上第三个坑——npx 常驻装面 12-04 半截安装 ⇒ `Cannot find module 'glob'`（已按 `my-mcp/README.md` §10 修好，新进程 `filterdeps.js` require 全绿、包版本仍 0.1.13）。**解除条件**：再 reload 一次 MCP（常驻进程缓存了失败的解析路径，磁盘补完不重试）→ 重调 `real_device_preview`；若转报 `ipWhitelistError`（-10008）再往微信公众平台加本机公网 IP。

**进一步（2026-12-06 10:45）——预览码已出**：reload 后 MCP 不再报 glob，改报 `41001 access_token missing` → 根因为**产物 `project.config.json` 的 appid 是 Cocos 模板默认 `wx6ac3f5090a6b99c5`**（构建 profile 未填 AppID），而密钥属 `wxc4fad445b6d9c916`；将产物 appid 改对后 CI 腿又卡在 `app.json is not found`（CI 把小游戏产物当小程序编）⇒ **改走仓内一直用的微信开发者工具 CLI 腿**（`cli preview`，走登录态，不需密钥/白名单）：`✔ preview`，包 **3.5 MB / 3,666,745 B**，码落 `temp/wxg1179-preview-qr.png`（470×470）。两条腿的分流与命令已写进 `my-skills/wxgame-minigame-bridge/SKILL.md` 场景三步骤 0。

**真机批结果与新增缺陷登记（2026-12-06 11:00）**

- **① 角标 / 凤凰关装饰层碰撞**：用户报「凤凰关有点压住翅膀」。核验 = **非几何违规**：A04 P9 凤凰（`design/levels/singles/L00047.json`，tier 3 ⇒「超难」满宽 `bw = 2×14+12 = 40`）角标占槽右上角 40×24（槽 142×99 @(距顶 37)，槽顶 144 / 编号牌带 146..181 ⇒ 角标 y∈[120,144] 完全在槽内，⛔ 不压编号牌成立），压的是**珠面母题展翼伸到右上角的那一角**——层序按 T-1030 恒「角标在珠面之上」，属既定裁定的代价。**用户裁定 = 接受 + 立规**（四案之一）：零代码、零金样重抓；净空规已回写 `design/ux/arc-level-select-spec.md` §10（后续新 arc 出图的关键部位不得顶该角），并顺手把该节遗留的「底缘=槽底」错辞按 P2-1 正本对齐订正。
- **③ 哑色**：PASS（同上）。对比度 4.63:1 的算值与真机观感一致（不刺眼、仍读得清）。
- **新发现（真机独有，本批零回归 ⇒ 按 K-243 只报不修，另批处置）**：**告急通道在真机上感知不足** —— 用户报「≤10s 红字+脉冲不明显，心跳音被背景音乐盖住」。三条根因（均实测取证）：
  1. **视觉幅度偏软**：`view/play-page.ts:460-462` `dangerAlpha = reduce ? 1 : breathe(clock, DANGER_PULSE_MS = 1000, 0.6, 1)` ⇒ 整条胶囊只在 α **0.60↔1.00** 以 1s 周期呼吸，`#E8434A` 半透明压奶白底会冲成粉红，无位移/缩放/描边；⚠️ 若扫码时「减弱动效」开着，则 α 恒 1 = **脉冲整条关停**（D1 设计行为，见 `design/art/specs/accessibility.md` §D1 关停清单「告急脉冲」），此时只剩静态红。**→ 已排除（用户 11:20 答「没有开减弱动效」）**：脉冲通道真机实测在跑 ⇒ 「不明显」= **α 0.60↔1.00 幅度本身偏弱**，属真参数问题而非 D1 关停误判（新批需调的是幅度/频率/新增形变通道，不是重接 D1）
  2. **心跳频段落在手机喇叭重放下限之下**：`config/audio-voices.ts:270-282` lub-dub = **98 Hz / 82 Hz** + `lowpass 360` + `gain 0.5`，而 BGM 轨 `gain 0.28`（`:419`）⇒ **电平上音效本就比音乐响，不是被盖住**；手机小喇叭有效下限约 180–250 Hz，次低频几乎无声。另注 `:72` 原定「音乐音区下限守 ≥170 Hz 给心跳让位」在真机上等于**让了个空位**。
  3. **总线级混音从未做过**：`packages/framework/src/platform/audio-synth.ts:485-495` 注释自证「三总线结构照 §3.12 建，**增益 1.0**（`AUDIO_BUS_GAIN_*` = `[TODO]`）」⇒ 历次平衡全压在逐 clip `gain`（SFX 0.18–0.6）上，没有总线档与 duck。
- **用户已定新批范围（原 B 案升格，不再是一行 config）**：**A** 本批只登记（上文）＋ **B** 另批做「**有 BGM 时全部音效听清**」的整体混音平衡 **+ 告急新增动画通道（闹铃图标抖动）**。硬约束随单登记：⛔ 抖动频率不得 >3Hz（`bug-severity.md` S 光敏判据 D2 = P1）；承载状态信息的新动效**必须同时给非动画通道**并写进 D1 关停清单（`accessibility.md` 钉住的纪律）；B3「倒计时不仅靠颜色」三通道口径不得降档；微信 iOS `currentTime` 恒 0 ⇒ ⛔ 靠 AudioParam 时间自动化做 duck 不可行（`audio-synth.ts:517-520` BD-51 存活配方），只能走静态 gain 阶跃。

- **P2-4 状态**：⇒ ✅ **已关闭（2026-12-06 真机批）** —— 三项目检（① 角标不压编号牌 / ② 详情说明行 / ③ 前半哑色）全 PASS；附带产出一条真机新缺陷（告急通道感知不足）已升格为另批，不属本批返工。

## 收尾闭环

- [x] `production/TASKS.md`（领号头注 + 状态行）/ `TASKS-DETAIL.md`（§WXG-T-1179 状态改 ✅ + 施工记录段含各门读数）回填
- [x] `pnpm run kb:sync -- --task=WXG-T-1179`：**沉淀统计 = 新增 0 / 修改 0 / 激活 0 / 归档 0**（「写入：无（工作树与产物一致）」）；本批走既有通道（复评/重抓/台账均有判例），无新教训候选 0–3 条中的必要项；K-246 软链口径与 t1106c 复评先例为本批实际依赖，均已在册
- [x] commit + push；`git ls-remote origin develop` = `02ce8f5d`（= 本地 HEAD）+ `git reflog show origin/develop` 顶条「02ce8f5d update by push」（K-142 双取证过）
- [x] 回传工具调用清单（见会话结论）
