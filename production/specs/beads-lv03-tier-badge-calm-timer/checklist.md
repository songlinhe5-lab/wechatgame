# Checklist · beads-lv03-tier-badge-calm-timer（WXG-T-1179）

> 执行端逐项勾选须附实测读数；盲审端零信任复核（⛔ 勾了不算，diff/门禁/断言才算）。

## 契约与白名单

- [ ] 变更文件全集 ⊆ spec §4 白名单（`git diff --name-only 0c874256..HEAD` + 工作树逐比对）
- [ ] 三新投影字段均 optional；旧测试字面量零改动仍编译
- [ ] 档名只读 `DIFFICULTY_TIERS.LABELS`；视图零 import `difficultyOf` / 零自查关表（L5）
- [ ] 几何全读 tuning 真源（`cellArt.tierBadge` / `GEO.caption`）；视图零裸几何数字（K-085）
- [ ] `TIMER_CALM_FRAC` 注释标明不进 §3；`systems-index.md` 零 diff

## L1–L5 红线

- [ ] L1：零 `.scene`/`.prefab`/`.meta` 改动
- [ ] L2/L3：`packages/framework/**` 零 diff；`games/beads/src` 零 `import 'cc'`
- [ ] L4：零 `Math.random()`
- [ ] L5：`buildRenderModel` 只读；VM 九格预分配复用（⛔ 每帧 new / map / filter 造集合）
- [ ] 热路径零每帧 `difficultyOf`（墙序缓存重建腿除外）

## 自动化门禁（退出码全 0，⛔ SKIP 当 PASS）

- [ ] 定向：T2–T5 各 vitest 命令（tasks.md 逐条）全绿
- [ ] `pnpm run typecheck`
- [ ] `pnpm run check:arch` / `check:es5spread` / `check:frozen-values`
- [ ] `pnpm run verify`（全量非短路；摘录 PASS/SKIP/FAIL 计数）
- [ ] `pnpm run check:links` / `check:tasks`
- [ ] `pnpm run check:golden-reg`（§12 登记行在）

## 金样本与视觉

- [ ] 重抓在干净 worktree 锚点（K-167/K-248）；连跑两遍 sha 一致
- [ ] 夹具仅复取器整份产出；⛔ 手改 sha/total/kinds；覆盖集 11 态零增删
- [ ] §12 登记行含两因归因 + 实测漂移态清单
- [ ] 视觉目检（harness 或 SVG 出图）：角标不压名牌/星带；说明行净空 ≥15；哑色档数字仍可读（textDim 对 panel 对比度读数记录）

## 收尾闭环

- [ ] `production/TASKS.md` / `TASKS-DETAIL.md` 回填完成 + 验证读数
- [ ] `pnpm run kb:sync -- --task=WXG-T-1179` 沉淀统计摘入结论
- [ ] commit + push；`git ls-remote` + `git reflog show origin/develop` 双取证（K-142）
- [ ] 回传工具调用清单（命令 + 退出码 + 关键读数）