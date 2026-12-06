# Checklist: WXG-T-1181 遗留三条修复批（WXG-T-1182）

> 关联：`production/specs/beads-seal-leftover-batch/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1182`
> Base `4346d2fd` ｜ 用户拍板：Q1=A 现池四臂＋同构护栏 · Q2=A flow 搭复评批刷新

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带并发未提交改动）
- [x] `drawFlights` 签名 / 早退口径 / toGrid 路与 spec §3.1 一致；活跃判定与循环体过滤逐字同口径
- [x] framediff `ARMS = registeredStyleIds()` / `BASELINE = ARMS[0]` / 护栏语义与 spec §3.2 一致
- [x] 夹具 JSON 改动仅 `s3.frame78.flow` 整段替换 + `provenance.s3_frame_recheck_t1182`；`recheckLedger.entries` 零新入账
- [x] 未触碰 §5 Out of Scope（ui-golden 零重抓 / 1181 三件零改动 / 出池风格不回池 / 冻结常量零改动）
- [x] ⚠ 并发隔离：提交前逐文件核对 hunk 归属，他方在途件（规划时 = ctx×3 已暂存 + minigame-bridge SKILL.md）未被本单提交；若台账混入他方 hunk 按 T5.2 隔离（K-045/K-137）

## 2. 工程红线（L1–L5）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（镜像 .ts 由 `framework:sync` 生成）
- [x] L2/L3：`packages/framework/**` 零改动；`games/beads/src` 无新增 `cc` / DOM / `wx`
- [x] L4/L5：无 `Math.random()`；预扫只读 snapshot；视图不持游戏状态
- [x] 热路径零分配：预扫 = 标量循环 + break，无 new / map / filter；无新增魔法数字 / 裸 hex / 无闸门 console

## 3. 测试覆盖与自动化门禁
- [x] 新回归例（纯 tray→board ⇒ 零容器）+ ux03 前哨翻转 + flow 自一致守卫均真实断言（未削弱既有判据；flight-fx M3 / S7 存在性腿一字未改仍绿）
- [x] 变异自证（跑完还原 `restored: identical`，红例数 + 报错原文记下表）：
  | 变异 | 期望 | 实测 |
  |---|---|---|
  | M1 还原无条件开容器 | ≥2 红（新回归 + ux03 前哨） | ✅ **2 红**：`expected [ { kind: 'container', …(1) } ] to have a length of +0 but got 1`（S7 新例）+ `expected true to be false`（ux03 前哨）；还原复绿 |
  | M2 预扫去 `progress<1` | ux03 前哨红 | ⚠ **原设想无载体**：前哨 C2b 通道无 board→tray kind ⇒ 首轮不红；已在 ux03 前哨例内补 C2a 满池全落座断言段（白名单件内），复跑 **1 红**：`board→tray 全落座 ⇒ 本路零活跃 ⇒ 零容器对: expected true to be false`；还原复绿 `restored: identical` |
  | M3 framediff 护栏改回「必互异」 | 工具跑红 | ✅ 红：`AssertionError [ERR_ASSERTION]: MUT-M3 臂间必互异`；还原复跑四臂全等 + 闭合 holds |
  | M4 夹具 flow 手改一行 | 自一致守卫红（刷新前先跑 = 红基线实证 P3） | ✅ 红基线（刷新前）：`expected '1fe79b3c…' to be 'febe50e7…'` 实证 P3；刷新后手改 L3514 一位 ⇒ 守卫红 `expected '196d7354…' to be 'febe50e7…'`；还原 `restored: identical` 复绿 |
- [x] `pnpm run typecheck` / `check:arch` / `check:es5spread` / `check:frozen-values` 通过
- [x] 定向 vitest 全绿：ux03 / flow-audit / flight-fx / bead-style-seal 12 / ui-golden 13 / bead-style-pool 22 / bead-size-tier 25 / seal-fixture-consistency 1
- [x] framediff 实跑：四臂 total/sha 全等 + frame0 全等 + 闭合 holds + 逐臂 `game.beadStyle` 断言过
- [x] `pnpm run verify` 全量 PASS（SKIP 须核实原因；瞬态红单跑复核归属）

## 4. 视觉 / 金样本 / 框架镜像 / 封箱复评
- [x] `pnpm run framework:sync` 已跑且 `framework:sync:check` 通过（镜像仅 play-page 一件本单 hunk）
- [x] ui-golden 13/13 零重抓（静态帧 flightCount=0 ⇒ 零漂移实证）
- [x] 第二十九次复评：干净 detached 锚（T1–T3 提交）复取两遍 sha 逐字相同；frame78=1836（container 1/1）/ frame0=1290 / cases=96/45 逐字不变
- [x] flow 替换后 `sha256(flow.join('\n')) === s3.frame78.sha`（febe50e7…）成立
- [x] `provenance.s3_frame_recheck_t1182` + §K.5.1-补20 + §11.2-e + 1181 checklist §6 交叉引用四处登记落盘（`check:links` 绿）

## 5. 收尾闭环
- [x] `production/TASKS.md` 头注「已分配至 1182 / 下一可用 1183」+ 主表行实测摘要；`TASKS-DETAIL.md` `## WXG-T-1182` 成对小节（`check:tasks` 绿）
- [x] `pnpm run kb:sync -- --task=WXG-T-1182` 沉淀统计摘入会话结论（候选 0–3 条）
- [x] `commit`（隔离提交，台账按 T5.2 构造暂存）+ `push` + `git ls-remote` / `git reflog show origin/develop` 取证（K-142）
- [x] 临时 worktree / 变异脚本已清理；工具调用清单已回传

## 6. 独立盲审（wxgame-handoff-review，2026-12-06，Qoder）
- [x] 审阅范围 `83805536..4b5362f6`（2 提交：`b3d17685` 施工 + `4b5362f6` 收尾）；17 件 = §4 白名单 + ctx×3 钩子自动件，无越界
- [x] 盲审端亲跑：定向 vitest 146/146 绿；`verify` 26 PASS / 0 SKIP / 0 FAIL（exit=0）；`check:links` / `check:tasks` 绿
- [x] 独立实证：夹具 flow 重算 sha ≡ febe50e7…（1836 行 / kinds 逐字 / frame0=1290 / ledger 14→14 零新入账 / provenance t1182 在）；framediff 亲跑四臂 total/sha 全等 + frame0 全等 + 闭合 holds；干净锚 `b3d17685` worktree 复取两遍产物 sha256 逐字相同，复取 flow sha ≡ 夹具登记 sha
- [x] 变异 M1–M4 盲审端亲跑全红（M1 2 红：S7 新例 + ux03 前哨；M2 1 红：C2a 全落座段；M3 红：total 不全等断言；M4 红：sha 漂移 57e3a635… ≠ febe50e7…），全部 `restored: identical` 复绿
- [x] 并发披露：盲审时 HEAD `96530ed1` = 并发会话 WXG-T-1179 P2-4 批（范围外，不触本单白名单件）；工作树干净，无他方未提交件
- **结论：PASS（零缺陷）**；M2 施工偏差（ux03 前哨补 C2a 段）经变异亲跑证实有牙，非阻断