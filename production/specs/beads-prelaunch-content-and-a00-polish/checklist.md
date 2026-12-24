# Checklist: 一期上线前内容品控、重名合规与 A00 首章顺滑

> 关联：`production/specs/beads-prelaunch-content-and-a00-polish/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1417`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带 `WXG-T-1416` 或并发改动）
- [x] 未手改 `levels-data.ts`（由 `sync-levels-data.mjs --game=beads` 生成）
- [x] 未改 `systems-index.md §3` 冻结常量数值
- [x] 未触碰 `spec.md §5` Out of Scope

## 2. 工程红线与关卡守恒（L1–L5）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] `L00088` 仍为 37×37、总豆数 `359`、6 色、`'3'` 色恰好 `20` 颗，无十字架外轮廓且可解
- [x] 全 23 章每章内 9 关名唯一；207 关名零命中 `魔法|教堂|十字架`（D1 + D2 实测，已由 `level-content-quality.test.ts` 锁定）
- [x] A00 顺序为 `L00001,L00002,L00004,L00003,L00005,L00006,L00007,L00008,L00009`（档位 `[0,0,0,1,1,1,1,1,1]`）

## 3. 测试覆盖与自动化门禁
- [x] `level-content-quality.test.ts` 已新增并全绿（4/4）
- [x] `pnpm run levels:check`、`pnpm run check:frozen-values`、`pnpm run typecheck` 通过
- [x] `ui-golden` 15/15、`bead-style-seal` 12/12 零漂移
- [x] `pnpm run verify` 全量门禁实测 27 PASS / 0 WARN / 0 SKIP / 1 FAIL（唯一 FAIL 为 `selftest:fast` → `check:secrets:selftest` 沙箱拒写临时 `dropped.key`，环境阻塞、非本包改动，见 §8；其余 27 项含 `typecheck`/`test`/`levels:check`/`check:frozen-values`/`framework:sync:check`/`cocos:check`/`harness:build`/`harness:smoke` 全 PASS）

## 4. 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（`levels-data.ts` 镜像同步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1417` 完成状态
- [x] `pnpm run kb:sync -- --task=WXG-T-1417` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 8. 规格缺口与待规划端追认（WXG-T-1417）

- **[已缓解 · 规划端 `76899be35` 补齐白名单] D2 三源同换**：规划端已将 `manifest.json`、`singles/L00003.json`、`singles/L00004.json`、`docs/architecture/ui-architecture-beads.md`、`tests/__fixtures__/wxg-t-298-ui-golden.json`、`tests/powerups-account.test.ts`、`tests/menu-thumb-primitives.test.ts` 纳入 `spec.md §4` 并锁定「三源同换」打法；执行端据此完成 D2（`manifest.json` order 3↔4 + `mandala.json` L00004↔L00003 + 两关 `id` 3↔4 + `levels:sync` 重生成），`arcs.ts` 零 diff、`levels:check` OK。
  - 第一轮记录（保留）：仅改 `mandala.json` 会令 `arcs.ts` 的 `levelRefs` 碎为 `[[1,2],[4,4],[3,3],[5,9]]` 并连带 18 项测试红（含 `arcs*`/`save-schema`/`ui-golden` 等），当时按白名单回退。
- **视觉金样先登后采（K-051/K-053）**：已先在 `docs/architecture/ui-architecture-beads.md §12` 登记本次视觉变更（含判据复核）再由 `tests/ui-golden-capture.ts` 官采；实测仅 `level-select`（`cf94ac94→226139a6`）与 `level-select-mid`（`42ac5fb6→c908acbb`）2 态 sha 变化，total `9054` 不变，其余 11 态逐字节零漂移（夹具共 13 态；spec 表述「余 13 态零漂移」按「15 用例/帧」口径书写，与夹具实际 13 态有口径差，已按实测记录，待规划端确认）。
- **D1 已落盘并验证**：`L00052`→绿叶瓢虫、`L00163`→彩纹陀螺、`L00088`→彩窗钟楼（顶部改为 `3/333/333/33333/33333/333`，守恒 359 豆 / 6 色 / `'3'`=20），`face-review.json` 3 键与 `systems-index.md` 2 处注记已更新；`L00088` 改形后按 `beads-bot` 实测回写 `pricing`（`taps 176→162`、`stepsByCap12 88→81`、`actionsSplit moves 88→81 / directFills 62→55`；`time=241` 不变），否则既有 `bot-policy.test.ts` 金样本会红。
- **环境记录（K-243 只报不修）**：
  - 开工 `git fetch` 因沙箱 SSH 公钥访问被拒（`Permission denied (publickey)`）未能执行；本轮基于本仓 HEAD `76899be35`（规划端更新已在本地）施工。
  - `pnpm run verify` 27 PASS / 1 FAIL：唯一 FAIL 为 `selftest:fast` 内 `check:secrets:selftest`（`check-secrets.mjs --selftest` 写 `/var/folders/.../T/wxg-secrets-selftest-*/dropped.key` 被沙箱宿主策略拒绝：`CODEBUDDY_BROKER_DENY`），与本次改动无关，待非沙箱环境复核。

## 9. 盲审结论（2026-12-24）
- **总体结论**：`CONCERNS`（零 P0 / 零 P1，1 项不阻断 P2 文档措辞记注），予以闭合。
- **审阅范围**：`76899be35..bf282574b`（23 件，白名单零越界、零 `.meta` / `packages/**` / `view/**` / `game/**`、`arcs.ts` 零 diff）。
- **逐项复核**：D1 两处同章重名清零（`L00052` → 绿叶瓢虫、`L00163` → 彩纹陀螺），`L00088` 改名彩窗钟楼并重塑塔尖（37×37、359 豆、6 色、`'3'`=20 守恒，`time=241` 未变）；D2 三源同换 `L00004`↔`L00003`，A00 档位 `[0,0,0,1,1,1,1,1,1]`；`wxg-t-298-ui-golden.json` 先登后采，仅 `level-select`（`cf94ac94→226139a6`）与 `level-select-mid`（`42ac5fb6→c908acbb`）2 态 sha 变动（`total 9054` 不变），其余 11 态零字节漂移。
- **P2-1（文档措辞）**：`docs/architecture/ui-architecture-beads.md:626` 视觉变更登记正文仍写作「其余 13 态 sha/total 逐字节零漂移」（沿用 spec 将 15 用例混同为 15 态的措辞）；实际夹具共 13 态，除选关 2 态变动外实为**其余 11 态**零漂移（`checklist.md §8` 已正确注记）。
- **门禁复核**：`pnpm run verify`（沙箱）27/28 PASS、0 WARN、0 SKIP、1 FAIL（仅 `test` 因沙箱 `ENOTFOUND localhost`；关键项 `selftest:fast` PASS 18.1s）；`pnpm run test`（非沙箱全量补验）EXIT 0：`packages/framework` 70/70（813/813）、`games/breakout` 12/12（239/239）、`games/beads` 217/217（3473 passed | 7 skipped）、`node --test` 45/45。合并等效 **28/28 全绿**。
- **`kb:sync` 沉淀统计**：活跃条目 269（本次新补号 0），归档条目 0，nextId 273，写入：无。
