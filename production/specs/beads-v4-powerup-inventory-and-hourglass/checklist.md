# Checklist — beads-v4-powerup-inventory-and-hourglass (`WXG-T-1356`)

## 1. 范围与工程铁律
- [x] 仅改动 `spec.md §3` 硬白名单文件；零触碰视图文件、`powerup-layout.ts`、`beads-shell.ts`、`BeadsBootstrap.ts`、`dev/harness/main.ts`、`cocos/assets/textures/**`、golden/seal 夹具与存量单测。
- [x] 零触碰 / 零暂存并发脏件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`。
- [x] 零视图 / 零 PNG / 零新音效；`L1` 零手改 `.scene/.prefab/.meta`；`L2/L3` 无 `cc`/DOM/`wx`；`L4` 零 `Math.random()`；`L5` 快照只读、热路径零分配。

## 2. 真源与兼容防线（A1/A2/A3=A）
- [x] `systems-index.md §3.6` 升至 v2.37，锁定 `POWERUP_BUY_PRICE_HOURGLASS=100`（老三件 `150/80/60` 不变）、比例时长 `clamp(round(level.time × 0.12), 12, 24)s`、I-5 `0.8s`、库存 `3/8`/周预算 `210`/折豆 `20`。
- [x] `POWERUP_TYPES` 保持 3 键不动；`BeadsGame.hourglassSlotEnabled` 默认 `false`。
- [x] `BeadsMeta` 新增 4 扁平可选字段且不升 `META_SAVE_VERSION`；`cloud-sync.ts` CRDT 单调合并。
- [x] `powerups.ts` 老三件提质参数可选，未传时与旧版逐位一致。

## 3. 验收场景（spec §5）
- [x] 场景 1：`check:frozen-values` 三方对账 PASS。
- [x] 场景 2：单型 `≤3`/总 `≤8`、溢出折 `20 豆/件`、7 日滚动周预算 `≤210 豆/周` 验证通过。
- [x] 场景 3：Soft Cap、老档免费额度幂等迁移、CRDT 合并验证通过。
- [x] 场景 4：定格沙漏触发、同关限 1 次、禅意禁用、余 `≤2s` 提醒验证通过。
- [x] 场景 5：I-3 真实流逝判星与速度奖双补偿误差 `=== 0`。
- [x] 场景 6：I-5 `0.8s` 演出短冻结不计入 `freezeSec`、手动即止、限 2 次、零 streak 验证通过。
- [x] 场景 7：老三件提质、匠人订单读 `usedCount`、双音效订阅、`powerup_inventory_used` 埋点转发验证通过。
- [x] 场景 8：`sim-powerup-2a.mjs` 全库 207 关 0 违例；`powerups.test.ts`、`ui-golden` **15/15**、`bead-style-seal` **12/12** 零改动全绿。

## 4. 门禁与收尾
- [x] 定向 Vitest 全绿（贴出套件数与用例数）。
- [x] `node tools/scripts/sim-powerup-2a.mjs` 退出码 `0`（贴出 `SIM_2A_JSON`）。
- [x] `pnpm run framework:sync:check` 与 `pnpm run check:frozen-values` PASS。
- [x] `pnpm run verify` 结果如实披露（若仅 `check:cocos-mask` 因既有旧构建产物 FAIL 按 K-243 如实记为 `26/27 PASS`）。_一轮盲审实测 **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为既有陈旧构建产物 `check:cocos-mask` 缺 `ui_btn_side_wood_normal` / `ui_btn_dialog_close`），返工时按 K-243 如实口径更新。_返工二轮（2026-12-22）实测 **27/27 全 PASS / 0 WARN / 0 SKIP / 0 FAIL**（`check:cocos-mask` 本轮经 `framework:sync` 刷新镜像后命中现存产物，未触发 K-243 情形；beads 3305 passed / 7 skipped）。_二轮盲审（主仓 2026-12-22）实测 **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为主仓陈旧 `build/wechatgame` 的 `check:cocos-mask`，按 K-243 披露；执行端无本地构建产物工作树测得 27/27）。_T-Fix-05 三轮执行（2026-12-22）实测 **27/27 全 PASS / 0 WARN / 0 SKIP / 0 FAIL**（本轮工作树经 `framework:sync` 刷新镜像后 `check:cocos-mask` 命中现存产物，未触发 K-243 情形；定向 4 套件 99/99，专项 40 例）。_三轮盲审结案（主仓 2026-12-22 · PASS）：实测 **26/27 PASS / 0 WARN / 0 SKIP / 1 FAIL**（唯一 FAIL 为主仓陈旧 `build/wechatgame` 的 `check:cocos-mask`，按 K-243 披露）。
- [x] `node tools/scripts/check-tasks.mjs` 与 `node tools/scripts/check-ide-links.mjs` PASS。
