# Checklist — WXG-T-1337 beads-menu-side-btn-wood

## 0. 基线与归属
- [ ] Base Commit = `1d6a18111`；`git diff 1d6a18111..HEAD --stat` 全部落在 spec §4 白名单内
- [ ] 工作树并发脏件（`games/beads/package.json`、金样夹具）未被本单裹挟提交（K-045）

## 1. 契约白名单（spec §4）
- [ ] 新增文件仅：2 张母版（+ 投放件 + 编辑器生成 `.meta`）、1 个测试文件、本交接包 2 件
- [ ] 修改文件仅：`tuning/menu.ts` / `ui-widgets.ts` / `meta-menu.ts` / `dev/harness/main.ts` / 4 个镜像件 / 台账 2 件
- [ ] `drawButton` 签名变更向后兼容：缺省 `tex=undefined` 时既有调用命令流逐字节不变

## 2. L1–L5 红线
- [ ] L1：无手工 `.scene/.prefab/.meta`；`.meta` 均为编辑器导入产物（无编辑器则 `[R]` 留档）
- [ ] L2/L3：`ui-widgets.ts` / `meta-menu.ts` 无 `cc`/DOM/`wx` 新依赖；玩法层不 import 'cc'
- [ ] L4：无 `Math.random()`
- [ ] L5：渲染不改游戏状态；tex 键为常量表引用
- [ ] 热路径零分配：`tex` 对象在调用点常量位构造或模块级冻结，不在绘制帧内新建对象字面量（⚠ 每帧 4 次小对象，按 K 族口径评估后在 PR 说明结论）

## 3. 自动化门禁
- [ ] `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts` 绿（S2/S3/S5）
- [ ] `pnpm --filter beads exec vitest run tests/ui-golden.test.ts` **11 态零漂移**（若红 ⇒ 停单回查，⛔ 未登记先重抓）
- [ ] `tests/dialog-btn-variant.test.ts` / `tests/meta-menu-wall.test.ts` 绿（§8-⑧ 与色越界门不受侧钮切图影响）
- [ ] `pnpm run framework:sync` 镜像一致；`pnpm run check:assets` 0 孤儿/0 断链/0 死登记
- [ ] `pnpm run verify` 全绿（27 项）；`pnpm run check:links` 过

## 4. 视觉与资产
- [ ] 母版：RGBA PNG、偶数边长、阴影不被裁切、无字、无位移烘焙（K-131 无损）
- [ ] 投放件：pal-256 量化、单张 ≤12KB、合计 ≤25KB；落 `textures` 分包，主包增量 = 0（K-108 产物级取证）
- [ ] harness 浏览器目检：侧钮厚木切图 + 系统字清晰、pressed 态换图、与 CTA/暂停钮画风同族（截图留 `temp/`）
- [ ] 真机目检 `[R]`（物理机另单，写明阻塞与解除条件）

## 5. 收尾闭环
- [ ] 每阶段独立 commit（feat/chore/test 分笔），全部署 `WXG-T-1337`，登记面同笔，钩子零绕过
- [ ] `git push` 后以 `git ls-remote` + `git reflog show origin/develop` 取证（K-142）
- [ ] 台账：TASKS.md 1337 行 ✅ + TASKS-DETAIL.md 取证摘要；`kb:sync` 统计摘入回传
- [ ] 回传执行端报告：工具调用清单 + 各阶段验证输出 + 沉淀候选（仅系统细节级）
