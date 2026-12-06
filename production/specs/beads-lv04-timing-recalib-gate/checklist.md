# Checklist · beads-lv04-timing-recalib-gate（WXG-T-1180）

> 执行端逐项勾选须附实测读数；盲审端零信任复核（⛔ 勾了不算，diff/门禁/断言才算）。
> 执行端 = Qoder（本会话规划+执行同轨），2026-12-06。Base Commit `74e273fd`。

## 契约与白名单

- [ ] 变更文件全集 ⊆ spec §4 白名单（`git diff --name-only 74e273fd..HEAD` 逐一比对；⛔ 外部在途改动混入提交）
- [ ] 事件 payload 只增不改既有键（`levelId/remaining/ratio/stars` 逐字保留）；⛔ 无 filledRatio
- [ ] `TIMING_SAMPLE_RING_MAX` 注释标明「诊断层 ⛔ 不进 systems-index §3」；`systems-index.md` / changelog 零 diff
- [ ] `tuning/**` 零 diff；207 关 JSON `time/starTierK/pricing` 零 diff（`git status --short games/beads/design/levels/` 空）
- [ ] 零新增 src 文件 ⇒ 镜像零新 `.meta`（framework:sync 仅既有件改写）
- [ ] 其余 `level:cleared` 测试核对结论登记（emit 侧旧形状 ⇒ 映射兜底不受影响）：______

## L1–L5 红线

- [ ] L1：零 `.scene`/`.prefab`/`.meta` 手工改动（diff 文件集核验）
- [ ] L2/L3：`packages/framework/**` 零 diff；`games/beads/src` 零 `import 'cc'`（check:arch）
- [ ] L4：零 `Math.random()`（新代码无随机源）
- [ ] L5：`src/view/**` 零 diff
- [ ] 热路径零分配：样本环 push 仅事件驱动（过关/失败），64 槽预分配；⛔ 每帧 new

## 采集通道（spec §6.1–6.3）

- [ ] 过关/失败事件五字段（failed 四字段）与 getter 逐值一致；首通 true / 复刷 false —— timing-sample-probe.test.ts 读数：______
- [ ] 环满 64 覆盖最旧；rows() 逐行 JSON.parse；debugAllowed=false 零柄；dispose 删柄 —— 同上
- [ ] analytics track 新字段断言更新后绿 —— architecture-features.test.ts 读数：______

## 台账 / 规程 / 分析器 / 草案（spec §6.4–6.5）

- [ ] jsonl 逐行可解析、仅内部留档读数（A01 九关 + 四档 36 条）、零新造数据；`git check-ignore` exit 1
- [ ] 规程 BLOCKED 表 + 解除条件 + 空白回填表在、零预填数字（K-036/K-051）
- [ ] 分析器基线报告产出（显式「不定案·样本不足」）；阈值判定 / n 规则 / cap 越界 = 0/0 输出在
- [ ] 无 `--samples-confirmed` 跑 `--apply` exit≠0 且 singles/ 零写回；⛔ 本批未跑带旗标 `--apply`
- [ ] selftest 全绿并入根 test 脚本（自动进 verify）—— 读数：______
- [ ] 草案含候选值 600/1200 / 推导证据 / n 门槛 / 下游清单 / K-151 存档兼容

## 自动化门禁（退出码全 0，⛔ SKIP 当 PASS）

- [ ] `pnpm run typecheck`
- [ ] `pnpm run check:arch` / `check:es5spread` / `check:frozen-values`
- [ ] `pnpm run levels:check`
- [ ] `pnpm run framework:sync:check` / `cocos:check`
- [ ] 定向 vitest（timing-sample-probe + architecture-features + 受影响面）
- [ ] `pnpm run verify`：PASS ___ ｜ WARN ___ ｜ SKIP ___ ｜ FAIL ___
- [ ] `pnpm run check:links` / `check:tasks`

## 收尾闭环

- [ ] levels-spec §5.0.1 新小节（历史读数表零改动）；计划文件 LV-04 行进度注（不勾框）
- [ ] `production/TASKS.md`（领号头注 + 状态行）/ `TASKS-DETAIL.md`（§WXG-T-1180）回填
- [ ] `pnpm run kb:sync -- --task=WXG-T-1180`：沉淀统计 = 新增 ___ / 修改 ___ / 激活 ___ / 归档 ___
- [ ] commit + push；`git ls-remote origin develop` = 本地 HEAD + `git reflog show origin/develop` 顶条 update by push（K-142 双取证）
- [ ] 回传工具调用清单（见会话结论）