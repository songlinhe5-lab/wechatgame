# Checklist · beads-lv03-tier-badge-calm-timer（WXG-T-1179）

> 执行端逐项勾选须附实测读数；盲审端零信任复核（⛔ 勾了不算，diff/门禁/断言才算）。
> 执行端 = Trae（wxgame-handoff-exec），2026-12-05。施工三提交：`de1ce7b3`（T1–T5）/ `40d2842c`（T6 金样）/ `d83ff307`（T7 UX）+ 收尾批（复评登记 + 台账）。

## 契约与白名单

- [x] 变更文件全集 ⊆ spec §4 白名单 —— T1–T5 提交 15 文件逐一比对全在列；**两处白名单外改动均经用户批准**：① Cocos 镜像件 ×9（pre-commit 钩子强制 `framework:sync` 产物，非手改）；② `bead-style-seal.test.ts` + `__fixtures__/wxg-t-211-s3-seal.json`（AskUserQuestion 批准扩单，spec §4 已补「执行期自补」行，仿 WXG-T-1172 ① 判例）
- [x] 三新投影字段均 optional；旧测试字面量零改动仍编译（`wallTierBadges?` / `detailColorCount?` / `detailBeadCount?`；全仓 typecheck 绿 = 证据）
- [x] 档名只读 `DIFFICULTY_TIERS.LABELS`（shell import 自 config/tuning 桶）；视图零 import `difficultyOf` / 零自查关表（L5，check:arch 绿）
- [x] 几何全读 tuning 真源（`cellArt.tierBadge {h:24,r:8,padX:6}` / `GEO.caption {yDown:831}` / 字号读 `UI_FONT.badge`）；测试断言亦从真源取数（badgePx 解析自 UI_FONT.badge）
- [x] `TIMER_CALM_FRAC` 注释标明「表现层 ⛔ 不进 systems-index §3」；`systems-index.md` 零 diff（check:frozen-values 绿）
- [x] **契约裁定留档**：spec §3.1 字面「badge 底缘 = iy+imageH」会把角标顶到编号牌带（146..181），与 §6.6「角标不压名牌」矛盾 ⇒ 采**图案槽右上角**解读（顶缘 = 槽顶、底缘 = 槽顶 − tb.h），tuning 注释 + 本条同口径，请盲审确认该裁定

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
- [ ] 视觉目检（harness 或 SVG 出图）：**未做** —— 本会话无浏览器/harness 目检取证；几何断言已代证（角标 bh24≤99、超难 bw40≤142、顶缘=槽顶不压编号牌；说明行净空 15/16 断言在测），但 textDim 对 panel 的对比度读数未实测 ⇒ **留盲审/真机批补**（spec §6.6 目检项）

## 收尾闭环

- [x] `production/TASKS.md`（领号头注 + 状态行）/ `TASKS-DETAIL.md`（§WXG-T-1179 状态改 ✅ + 施工记录段含各门读数）回填
- [x] `pnpm run kb:sync -- --task=WXG-T-1179`：**沉淀统计 = 新增 0 / 修改 0 / 激活 0 / 归档 0**（「写入：无（工作树与产物一致）」）；本批走既有通道（复评/重抓/台账均有判例），无新教训候选 0–3 条中的必要项；K-246 软链口径与 t1106c 复评先例为本批实际依赖，均已在册
- [x] commit + push；`git ls-remote origin develop` = `02ce8f5d`（= 本地 HEAD）+ `git reflog show origin/develop` 顶条「02ce8f5d update by push」（K-142 双取证过）
- [x] 回传工具调用清单（见会话结论）
