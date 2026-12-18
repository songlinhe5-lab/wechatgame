# Checklist: Beads Phase 3 Contracts & Table Mats

> 关联：`production/specs/beads-phase3-contracts-and-table-mats/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1330`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零改动 `views` 渲染、`beads-shell.ts`、`meta-state.ts` 与其他目录）
- [x] 未在 `games/beads/src/` 下新建任何 `.ts` 文件（避免 `.ts.meta` 债）
- [x] `meta-types.ts` 新增类型与 `spec.md §3.1` 逐字一致，未改 `MetaViewData` 必填字段
- [x] 5 款新台面垫 ID、标签、色值、注册顺序（索引 2..6）与 `SKIN_PRICES_COINS` 定价同 `spec.md §3.2` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项
- [x] 白名单补记（用户 2026-12-18 授权；已同步入 `spec.md §4`）：3 个 Cocos 自动镜像 `.ts`（`games/beads/cocos/assets/scripts/game/config/skins/registry.ts`、`.../config/tuning/menu.ts`、`.../view/meta-types.ts`）由 `pnpm run framework:sync` 机械派生写入，无 `.meta` 改动

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；5 款新台面垫实例、其 `tokens` 与 `cool-violet` tokens 均为模块级 `Object.freeze`（默认肤 tokens 直引 `DEFAULT_PALETTE` 身份不变）
- [x] 饱和度门禁：5 款新台面垫与 `cool-violet` 的全部 9 枚静底键满足 `S_hsv <= 0.12` 且 `V >= 0.78`（用户 2026-12-18 拍板放宽 V 下限：`spec.md §3.2` 三枚 `slotDashed` 的 V 为 0.7882–0.7961，与 §3.3 原 0.80 冲突；hex 与饱和度红线均未改，`spec.md` 已同步回写）

## 3. 测试覆盖与自动化门禁
- [x] `tests/table-mats.test.ts` 真实断言正常路径、HSV 机械门禁（含负样本）、越界/余额不足/重复买断与云合并（未削弱既有断言）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`table-mats` / `skin-system` / `meta-state` / `beads-shell` / `cloud-sync` / `ui-golden`）全绿（6 套件 119 passed / 1 skipped，skip 为既有 `skin-system` K-035 未落码登记）
- [ ] `pnpm run verify` 全量门禁通过（施工方自验 26/27 PASS / 唯一 FAIL = `check:assets` 6 枚 `cat/style2|style5`；Neon 盲审复测：全仓 `pnpm run test` exit 0 全绿（3 包 vitest + 45 项脚本测试），`verify` 25/27 PASS、仅 `test` 因沙箱禁用 localhost 监听报错且 `BypassSandbox` 复跑已全绿、`check:assets` 14 项孤儿贴图为并行轨 A `P3-A2` `77198ce5e` 6 张 `cat/style2|style5` 与 `P3-A3` `d0437f1d9` 8 张 `bead-*` 待轨 B/C 接线预存资产，实质 26/27 通过、非 `WXG-T-1330` 引入）

## 4. 视觉 / 金样本 / 框架镜像
- [x] `ui-golden` 13/13 零漂移（本单零视觉修改，未重抓金样本）
- [x] `pnpm run framework:sync:check` 通过（未改动 `packages/framework/src/**`；已执行 `pnpm run framework:sync` 同步上述 3 个派生镜像）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1330` 完成状态与实测摘要（并解锁 `P3-C2` / `P3-B1`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1330` 已执行并记录沉淀统计（活跃 265 / 归档 0 / 新补号 0 / nextId 269）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
