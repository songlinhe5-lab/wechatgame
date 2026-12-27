# Checklist: Beads 装扮馆道具页横向工坊卡重设计、双独立按钮与极简升阶弹窗

> 关联：`production/specs/beads-skins-powerup-row-redesign/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1451`

## 1. 契约与白名单
- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰 `skins-geometry.ts` 及并发脏件）
- [x] `spec.md` 文首含「上下文读取预算声明」（总 14.2k tok < 60k）
- [x] 横向 4 行双钮（`secondary-overlays.ts` ↔ `powerup-cards.ts`）与极简 2 钮升阶窗（`secondary-overlays.ts` ↔ `confirm-page.ts`）绘制/命中 100% 同源
- [x] 未触碰 `spec.md §5` Out of Scope（0 新 PNG / 不动其余三页签 / 不动局内道具栏）

## 2. 工程红线（L1–L5、渲染与体量）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，0 新增 PNG，0 新增 `src/**/*.ts`
- [x] L2/L3/L4/L5：视图层零持有状态、`drawPowerupRowCards` 使用模块级 scratch 零每帧分配、零裸 hex、全坐标经 `geo` 换算（K-186）
- [x] 图标画框：`drawPowerupIcon` 复全局内同款 `MENU_TEXTURES.powerupCard9s` 暖木铆钉画框（缺图暖木+亚麻兜底），无 `BlitLayerUI > Graphics` 吞底风险
- [x] 字号升级：道具名 `bold 28px`、等级胶囊 `bold 20px`、库存 `bold 22px`、效果 `22px`、双钮 `bold 22px`，彻底消除 14px 小字
- [x] 体量守卫：`skins-content.ts` ≤ 289L / ≤ 2979 tok、`secondary-overlays.ts` ≤ 500L、`powerup-cards.ts` ≤ 500L、`confirm-page.ts` ≤ 500L

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/skins-powerup-dual-shop.test.ts` ≤ 400L，覆盖直购免弹窗、极简 2 钮升阶窗、大字号、满阶/满仓/余额不足与兼容门关闭
- [x] `pnpm run typecheck`、`pnpm run check:es5spread` 通过
- [x] `node tools/scripts/check-architecture.mjs` 零本单新增违规（`skins-content.ts` 与 `secondary-overlays.ts` 均在棘轮/上限内）
- [x] 定向 `vitest` 与 `pnpm run verify` 已实跑并按实披露基线存量债（K-243）

## 4. 框架/游戏镜像与视觉兼容
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 未手改金样夹具；兼容门关闭与默认页签下静态金样零漂移

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已按 K-045/K-224 回填 `WXG-T-1451` 完成状态与实测摘要（零混入并发 `WXG-T-1452`）
- [x] `node tools/scripts/kb-sync.mjs --task=WXG-T-1451` 已执行并记录沉淀统计（活跃 269 / 新补 0 / 归档 0 / `nextId: 273`）
- [x] 已仅暂存本单白名单 18 文件执行 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
