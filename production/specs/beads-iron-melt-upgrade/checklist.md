# Checklist: Beads 烫豆演出「熔融感知」升级（方案 A）

> 关联：`production/specs/beads-iron-melt-upgrade/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1177`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带并发未提交改动）
- [ ] 7 个新常量名/值与 `spec.md §3.1` 逐字一致；既有 `IRON_*` 与 `ironFinaleEnvelope`/`ironCellFuseProgress` 签名零改动
- [ ] `melt` 语义与 `spec.md §3.2` 一致：undefined/≤0/≥1 逐字节 = 改前；仅 hideHole 上下文生效；⛔ 原地写风格 layer
- [ ] 未触碰 `spec.md §5` Out of Scope（含方案 C 档位系统不施工）；快照字段零新增；时序/音震/快进/相机/面板零改动

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/**` 零改动；`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：蒸汽/光泽/星屑全确定性（无 `Math.random()`）；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与数据驱动：演出循环纯标量零堆分配（scratch 复用）；色只走 `palette.panel`/`woodSheen` 既有档；魔法数字进 `motion.ts`；无遗留无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [ ] 先红后绿：Task 1 新断言对旧实现红（记录红输出），实现后转绿；既有断言零削弱
- [ ] S1 五要素断言真实覆盖：孔渐缩（双臂）、双 blit α 和=1、鼓胀过冲、蒸汽确定性、光泽/揭纸、定型帧负断言
- [ ] S3 D1 / S4 边界（1×1、48×48、melt 判别力自证、跨关复位）/ S5 守卫波及面全绿
- [ ] `pnpm run typecheck`、`check:arch`、`check:es5spread`、`check:frozen-values`、`check:links`、`check:tasks` 通过
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] **零漂移硬不变式**：`ui-golden.json` 11 帧零重抓零漂移（`git diff` 为空）；`wxg-t-211-s3-seal.json` 零改动；若漂移 ⇒ 停下回报（K-167），⛔ 擅自重抓
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过（⛔ 手改镜像）
- [ ] ux-spec v1.61 头注 + §5 过关庆祝行注记 + CHANGELOG 追加完成（时序/音震列零改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1177` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1177` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 执行端 / 盲审证据记录（回填区）
-（待回填：红绿证据、门禁实测数字、变异自证、kb:sync 统计）