# Checklist: 微信小游戏平台能力总收口（云网关 + 宿主配置 + 广告护栏）

> 关联：`production/specs/beads-wechat-platform-capabilities/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1202`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未夹带工作树无关改动如 `themes.meta` / `package.json`，`K-045`）
- [x] `packages/framework/src/contracts/**` 与 `contracts.lock.json` 零改动（`check:contracts` 绿）
- [x] 未在 `games/beads/src/` 或 `packages/framework/src/` 新增 `.ts` 文件（零新增 `.ts.meta` 需求）
- [x] 导出类、函数签名与常量与 `spec.md §3` 完全一致，未触碰 `spec.md §5 Out of Scope`（含 `TODO-AD-03` Banner/原生模板广告）

## 2. 工程红线（L1–L5 与安全）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`；`games/beads/src` 无裸 `wx.` / `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、零 UI 金样漂移
- [x] 安全红线：无任何真实 AppID / AppSecret / `envId` / `adUnitId` 明文入仓（`pnpm run check:secrets` 绿）
- [x] 热路径零分配与 ES5 规范：`pnpm run check:es5spread` 与 `pnpm run check:arch` 全绿

## 3. 测试覆盖与自动化门禁
- [x] `node tools/scripts/build-cloud-gateway.mjs --check` 通过（确认生成 `index.js` 导出 `main` + `package.json`，且 `dist/` 未入仓）
- [x] 定向 `vitest` 全绿：`cloud-gateway-wechat.test.ts`（8/8）、`ad-service.test.ts`（11/11）、`cloud-sync.test.ts` + `positive-iaa.test.ts`（38/38）（含正常/边界/异常路径，未削弱既有断言）
- [x] `pnpm run framework:sync` 已执行且 `pnpm run framework:sync:check` 通过（`beads` + `breakout` 镜像同步一致）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:contracts` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run check:secrets` 通过
- [x] `pnpm run verify` 全量门禁 **25/26 PASS**；唯一 FAIL = `selftest:fast → ctx:check` C 项（本单已改计划 .md 未提交致 HEAD 索引过期，属门禁既定程序；`ctx:build -- --working-tree && ctx:check -- --working-tree` 成对已绿，提交后重跑 `pnpm run ctx:build` 即复位）。零 SKIP。

## 4. 计划文档同步与真机诚实声明
- [x] `production/plans/2026-12-01-minigame-platform-capabilities-plan.md` 已按源码实证全量对账刷新（Track 1/2/3 状态、纠偏、`TODO-AD-03` 二期化与 §4 变更行）
- [x] `[R]` 真机门显式标注「**未真机验证**（待正式 AppID / 云环境 `envId` / 流量主 `adUnitId` 就绪后在真机验收：`TODO-CLD-02/05`、`TODO-SOC-06` R1–R4、`TODO-AD-06`）」，绝不以 Node 单测绿冒充真机通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1202` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1202` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
