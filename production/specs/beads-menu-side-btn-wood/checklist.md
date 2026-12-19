# Checklist — WXG-T-1337 beads-menu-side-btn-wood

## 0. 基线与归属
- [x] Base Commit = `1d6a18111`；`git diff 1d6a18111..HEAD --stat` 全部落在 spec §4 白名单内
- [x] 工作树并发脏件（`games/beads/package.json`、金样夹具）未被本单裹挟提交（K-045）

## 1. 契约白名单（spec §4）
- [x] 新增文件仅：2 张母版（投放件按 `pauseBoard` 先例 `[R]` 待编辑器导入）、1 个测试文件、本交接包 2 件
- [x] 修改文件仅：`tuning/menu.ts` / `ui-widgets.ts` / `meta-menu.ts` / `dev/harness/main.ts` / 4 个镜像件 / 台账 2 件
- [x] `drawButton` 签名变更向后兼容：缺省 `tex=undefined` 时既有调用命令流逐字节不变

## 2. L1–L5 红线
- [x] L1：无手工 `.scene/.prefab/.meta`；`.meta` 均为编辑器导入产物（无编辑器 `[R]` 留档）
- [x] L2/L3：`ui-widgets.ts` / `meta-menu.ts` 无 `cc`/DOM/`wx` 新依赖；玩法层不 import 'cc'
- [x] L4：无 `Math.random()`
- [x] L5：渲染不改游戏状态；tex 键为常量表引用
- [x] 热路径零分配：`SIDE_WOOD_BTN_TEX` 模块级 `Object.freeze` 常量，绘制帧零新建对象字面量

## 3. 自动化门禁
- [x] `pnpm --filter beads exec vitest run tests/menu-side-btn-bitmap.test.ts` 绿（S1/S2/S3/S5，5/5）
- [x] `pnpm --filter beads exec vitest run tests/ui-golden.test.ts` **11 态零漂移**（13/13）
- [x] `tests/dialog-btn-variant.test.ts`（20/20）/ `tests/meta-menu-wall.test.ts`（32/32）绿
- [x] `pnpm run framework:sync` 镜像一致；`pnpm run check:assets` 0 孤儿/0 断链/0 死登记（92/92）
- [ ] `pnpm run verify`（24/27 PASS；`typecheck` / `check:cocos-mask` 已修转绿；余 `selftest:fast` 仅 `ctx:check` 既有无关项 `memory/INDEX.md` 不同源）

## 4. 视觉与资产
- [x] 母版：RGBA PNG、320×216 偶数边长、阴影留白 20px@2x 不被裁切、无字、无位移烘焙（K-131 无损）
- [ ] 投放件：pal-256 量化预验 8,339B / 6,524B（合计 14.5KB ≤ 25KB）；`[R]` 待 Cocos 编辑器导入 `.meta` 后入 `textures/` 分包
- [ ] harness 浏览器目检 `[R]`（待本机起 dev server 目检截图留 `temp/`）
- [ ] 真机目检 `[R]`（物理机另单，写明阻塞与解除条件）

## 5. 收尾闭环
- [x] 每阶段独立 commit（chore/feat/fix 分笔），全部署 `WXG-T-1337`，登记面同笔，钩子零绕过
- [ ] `git push` 后以 `git ls-remote` + `git reflog show origin/develop` 取证（K-142）
- [x] 台账：TASKS.md 1337 行 ✅ + TASKS-DETAIL.md 取证摘要
- [x] 回传执行端报告：工具调用清单 + 各阶段验证输出 + 沉淀候选（仅系统细节级）
