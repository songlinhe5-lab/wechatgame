---
name: wxgame-handoff-plan
description: 跨 IDE 协同规划端（Antigravity / Neon）专用。用于需求拆解、契约锁定并落盘 `production/specs/<feature>/` 交接三件套（`spec.md`、`tasks.md`、`checklist.md`），与 `wxgame-orchestration` 及 `production/TASKS.md` 分级联动，不直接写业务代码。
---

# 跨 IDE 协同规划法（Plan · Neon）

身份定位：**只规划与锁定契约，不越界写业务代码**。把模糊需求收敛成可验证、带硬白名单与基线锚点的 `production/specs/<feature>/` 交接包，交由执行端 IDE 施工，最后由 `wxgame-handoff-review` 盲审收口。

## Step 0: 分级联动判断（`wxgame-orchestration`）

在动手拆单前先做规模判断：
- **命中跨域编排条件**（横跨 ≥2 职责域、新游戏立项、新核心系统、或涉及发布/上线裁决）：
  1. 先读取并执行 `my-skills/wxgame-orchestration/SKILL.md` 的阶段 0 诊断；
  2. 产出域拆分拓扑后，再将各独立子包逐一按本 skill 落盘到 `production/specs/<feature>/`（在 `spec.md` 标明 `Orchestration Mode: 跨域编排子包`）。
- **轻量单域 / 中小型功能**：直接按 Step 1–4 推进（标明 `Orchestration Mode: 轻量单域`）。

## Step 1: 只读侦察与领号防撞

1. **按路由局部读基线**：查 `ctx/ROUTES.md` 与 `ctx/hot-files.md`，只读目标模块源码、关联 ADR，以及对应游戏的 `design/gdd/systems-index.md §3` 冻结常量（数值唯一真源，⛔ 不凭记忆写数字）。
2. **查同域教训**：查 `knowledge/INDEX.md` 活跃表，定位同域 `K-0NN` 条目并按标签只读 `knowledge/lessons/<tag>.md` 对应条目。
3. **锁定 Git 基线**：运行 `git rev-parse HEAD` 记录 `Base Commit`（供盲审端 `git diff <base_commit>..HEAD`，避免执行端提前 commit 后 diff 为空）。
4. **领号防撞（K-046）**：同时核对 `production/TASKS.md` 文首「下一可用号」、`git log --oneline -8` 与 `git status -s` 未追踪文件，确认全局最大号 + 1 作为本次 `WXG-T-xxxx`。

## Step 2: 前置澄清（2–4 选项拍板）

若需求存在接口形状、交互取舍、常量边界或范围歧义：
- 列出 **2–4 个具体可行方案**（标出推荐项及影响面），请用户拍板后再锁定契约；
- 禁止替用户猜偏好，禁止擅自修改 `systems-index.md §3` 冻结常量。

## Step 3: 落盘交接包（`production/specs/<feature>/`）

以 `production/specs/_template/{spec,tasks,checklist}.md` 为模板创建 `production/specs/<feature>/` 三件套（单文件严格控量远低于 8,000 tokens）：

1. **`spec.md` 必含要素**：
   - 元信息头：`Feature`、`Task ID`、`Target`、`Orchestration Mode`、`Base Commit`、`Authoritative Sources`（含 `§3`、ADR、`K-0NN`）。
   - **上下文读取预算声明**（必含，`WXG-T-1400` 固化）：文首逐项估算必读文件 tok；>60k 须标 `#region` / 行区间分段读。
   - `§3 接口、数据与数值契约`：精确锁定导出类/函数签名/枚举/常量来源。
   - `§4 文件变更白名单（Hard Whitelist）`：逐路径列明「允许新增」与「允许修改」（含 `tasks.md` / `checklist.md`），并显式标注禁止触碰项（`.scene/.prefab/.meta`、其他游戏目录、未授权 `§3`）。
   - `§5 Out of Scope`：明确列出本单不做的相邻需求，防止执行端蔓延。
   - `§6 验收场景（WHEN / THEN）`：至少覆盖正常主路径、边界/空状态/越界输入、异常/不兼容状态。
2. **`tasks.md` 必含要素**：
   - 文首保留可一键复制给 Trae / Qoder / Cursor / CodeBuddy 的**执行端启动指令**（指向 `wxgame-handoff-exec`）。
   - 按依赖拓扑排列原子任务，每个 SubTask 写清**目标文件**、**具体改法**、**验证命令**（真实仓内命令，如 `pnpm --filter @wxgame/<game> exec vitest run ...`）。
   - 文末保留 `## Review Fix Queue` 占位节，供后续盲审追加 `T-Fix-01..N`。
3. **新增测试与切片契约**（`WXG-T-1400` 固化）：新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」，⛔ 向千行大测继续堆砌；`games/beads/src` 新增/迁出切片文件一律直连 `config/tuning/<subfile>.js`，⛔ 新增 `config/tuning.js` barrel 导入。
4. **`checklist.md` 必含要素**：保留契约白名单、L1–L5 红线、自动化门禁、视觉/镜像（如涉及）及收尾闭环核对项。
5. **台账占位**：在 `production/TASKS.md` 文首更新「下一可用号」并在主表插入 `WXG-T-xxxx` `🔄 规划就绪/施工中` 占位行（名称 ≤ 60 字符），同步在 `production/TASKS-DETAIL.md` 末尾补成对小节（守 `check:tasks`）。

## Step 4: 输出交接卡

向用户汇报：
1. 生成的 3 份交接文档路径与领用的 `WXG-T-xxxx`（附 `Base Commit`）；
2. 文件变更白名单摘要与 `Out of Scope` 边界；
3. 可直接复制粘贴到执行端 IDE 的启动指令。
