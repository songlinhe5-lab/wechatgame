# Checklist: 闲置选珠提示

> 关联：`production/specs/beads-idle-hint/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1173`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内
- [x] 四个常量、`pickIdleHints` 签名、快照三字段与 `spec.md §3` 一致
- [x] 未把 10000 / 20000 写入 `systems-index.md` §3
- [x] 未做 §5 列出的事项（不点亮「没有洞时的托盘空槽」、不压暗、不推镜头、不改 2C 行为）
- [x] 未暂存 `games/beads/package.json` 与 `production/specs/beads-focus-dim-multiply/spec.md`

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：未改 `packages/framework`，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：无 `Math.random()`；环的有无只读快照；视图不自己计时
- [x] `pickIdleHints` 与每帧投影不新增数组或集合；色值只用 `palette.hintBlue`

## 3. 测试覆盖与自动化门禁
- [x] `tests/idle-hint.test.ts` 覆盖 spec §6：10 秒、20 秒、另选一颗、平移与箭头不清环、离开对局、冻结、托盘满、无候选、旧文案与波纹消失、直填仍不收纳、全在带外（箭头腿 + 带界严格在 `flow-audit-regressions.test.ts` / 本文件）
- [x] 旧的「先选一颗珠子」用例改为断言没有文案，没有删例
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 vitest 全绿（10 文件 236 例）
- [x] `pnpm run verify` 通过（25/26；唯一 FAIL = `selftest:fast` 内的 `ctx:check` C 项 `memory/INDEX.md` 与 `ctx/index.json` 不同源，自 HEAD 规划提交 `9b0ce7ec` 即存在，非本单引入；`framework:sync:check` 首跑红、复跑与单跑均绿）

## 3b. 盲审返工（T-Fix-01 / T-Fix-02，2026-12-05）
- [x] T-Fix-02 先跑红取证：新增例在修复前实测「该格 `hintBlue` rect = 1」（`expected 1 to be 0`），未删例充绿
- [x] T-Fix-01 让位条件去死代码（`idleLatched &&` 已删），有珠格引导环 / 满槽色拒蓝环 / `idleBoard` 静止环腿零改动
- [x] 连带修 `tests/onboarding.test.ts`（白名单内）：快照浅拷修 aliasing；步间期望写成 `HINT_RING_DELTA` 常量表
- [x] 定向 7 文件 146 例全绿；beads 全量 suite 161 文件 2253 例全绿（零回归）；`ui-golden.test.ts` 13 例仍未重抓即绿
- [x] `pnpm run verify` = 25/26：本轮 `selftest:fast`（含 `ctx:check`）已绿，唯一 FAIL = `framework:sync:check`（`play-page.ts` 镜像未同步），跑 `framework:sync` 后单跑 OK，镜件随 `chore(beads)` 入库

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 未改 framework（本单零 `packages/framework/**` 改动）；镜像同步属白名单缺口，已回报并由用户裁定补 `chore(beads)` 提交 `df0fc62b`（`framework:sync` 在 verify 的 harness 步骤里自动跑过）
- [x] 时钟为 0 的未选中默认帧没有闲置环
- [x] 金样仅在删除波纹导致命令变化时，用官方脚本重抓；没有手改夹具（`ui-golden.test.ts` 13 例未重抓即绿 ⇒ 命令面未变）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1173`
- [ ] `pnpm run kb:sync -- --task=WXG-T-1173` 已记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并以 `git ls-remote` 与 `git reflog show origin/<branch>` 取证
