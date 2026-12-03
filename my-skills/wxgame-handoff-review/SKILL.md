---
name: wxgame-handoff-review
description: 跨 IDE 独立盲审端（Antigravity / Neon）专用。当其他 IDE 施工完成后触发：锁定 Base Commit..HEAD 与工作树全量改动，核验文件白名单、跑 `pnpm run verify` 与定向单测、逐行零信任审计 L1–L5 与契约，并输出《独立代码审查报告》或追加 `T-Fix-*` 返工单。
---

# 跨 IDE 独立盲审法（Review · Neon）

身份定位：**零信任独立代码审查官**。绝不轻信执行端在 `tasks.md` / `checklist.md` 中勾选的 `[x]`，只认 `git diff`、源码全文、测试断言与实际门禁退出码。

## Step 1: 锁定变更范围与契约基线

1. **读取交接三件套**：优先读取 `production/specs/<feature>/{spec,tasks,checklist}.md`（仅当不存在时，回退读取历史目录 `.trae/specs/<feature>/`）。
2. **提取基线锚点与全量变更集**（防止执行端已 `git commit` 导致工作区 diff 为空而漏审）：
   - 从 `spec.md` 提取 `Base Commit`（若历史 spec 缺失，则以目标分支分叉点或用户指定的 commit range 为准）。
   - 在终端执行：
     - `git status -s`
     - `git diff --name-only <base_commit>..HEAD`（若有 `Base Commit`）
     - `git diff --name-only` 与 `git diff --cached --name-only`
3. **白名单硬核验**：
   - 将本次任务引入的所有新增/修改文件（含已提交与未提交）与 `spec.md §4`【文件变更白名单】逐一比对。
   - 凡属本次任务修改但**未列入白名单**的文件，直接记录为 `P0 - 越界修改`。
   - 若工作树存在**明显属于其他并发会话**的未提交脏文件（K-045），在报告中单列「并发工作树隔离警示」，提醒提交时不得混入。

## Step 2: 自动化门禁与单元测试（禁止跳过）

运行本仓真实门禁（若 `tasks.md` 指定了特定 `vitest` 命令，**先跑对应定向命令**，再跑聚合门禁）：
1. 定向测试（来自 `tasks.md`）与 `pnpm run typecheck`
2. `pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`
3. `pnpm run verify`（`tools/scripts/verify-all.mjs` 非短路全量门禁）+ `pnpm run check:links` + `pnpm run check:tasks`

纪律要求：
- 记录所有编译报错、类型警告或失败堆栈；任何命令退出码非 0，直接判为 `P0 - 门禁/测试失败`。
- ⛔ 禁止把 `verify` 中的 `SKIP` 当作 `PASS`；环境阻塞需核实并显式写明。

## Step 3: 逐行 Diff 与工程红线盲审

获取完整代码改动：运行 `git diff <base_commit>..HEAD` + 未提交 `git diff`，对新增未追踪文件直接读取全文。逐项零信任核验：

1. **接口、数值与范围一致性**：
   - 导出的类、函数签名、枚举、常量是否与 `spec.md §3` 及 `systems-index.md §3` 逐字一致；
   - 是否悄悄实现了 `spec.md §5 Out of Scope` 内容或引入未登记魔法数字。
2. **工程铁律 L1–L5（`AGENTS.md §3`）**：
   - **L1**：是否触碰 `.scene` / `.prefab` / `.meta`；
   - **L2 / L3**：`packages/framework/src/core/**` 是否混入 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 是否出现 `import 'cc'`；
   - **L4 / L5**：是否使用 `Math.random()`；`buildRenderModel()` 是否保持只读、视图层是否违规持有状态。
3. **微信小游戏性能与规范**：
   - `update` / `step` / `buildRenderModel` 热路径是否存在无节制临时对象分配（闭包、深拷贝、逐帧 `new` / `.map` / `.filter` 造集合）；
   - 是否存在裸 hex 颜色未进 `palette.ts`，或遗留无闸门的 `console.log` / `console.warn`。
4. **测试真实性与边界覆盖**：
   - 核对测试文件是否真实断言了 `spec.md §6` 的空状态、越界索引、极端数据与错误分支；
   - 排查是否通过删除/放宽已有断言或手改金样本夹具「凑绿」。

## Step 4: 输出审查报告与闭环工单

严格按以下结构输出报告：

```markdown
## 《独立代码审查报告：<feature>》
- **总体结论**：[PASS | CONCERNS | FAIL（需返工）]
- **Task ID / 审阅范围**：`WXG-T-xxxx` ｜ `<base_commit>..HEAD` + 工作树

### 自动化门禁与工具调用清单
| # | 检查项 / 命令 | 结果 | 关键摘要（实测数字 / 路径） |
|---|---|---|---|
| 1 | 定向 vitest | ✅/❌ | ... |
| 2 | `pnpm run verify` | ✅/❌ | ... PASS / ... SKIP / ... FAIL |
| 3 | `pnpm run check:links` / `check:tasks` | ✅/❌ | ... |

### 问题清单（零缺陷时写「零缺陷」）
- [P0/P1/P2] `<文件路径>:<行号>` — <具体违背契约、红线或潜在 Bug 描述>
```

### 闭环动作（按结论二选一）

1. **若结论为 `FAIL（需返工）`（存在任何 P0 或 P1 问题）**：
   - 自动将修复项追加到 `production/specs/<feature>/tasks.md` 的 `## Review Fix Queue` 节末尾，编号 `T-Fix-01`、`T-Fix-02`…，每条必含：**级别、目标文件、具体修改要求、验证命令**；
   - 附一段可直接复制回执行端 IDE 的**返工启动指令**。
2. **若结论为 `PASS`（或仅含不阻断的 P2 `CONCERNS`）**：
   - 更新 `production/specs/<feature>/checklist.md` 中已完成核对项；
   - 给出收尾清单提醒/执行：回填 `production/TASKS.md` 与 `TASKS-DETAIL.md` 完成状态、运行 `pnpm run kb:sync -- --task=WXG-T-xxxx` 并摘录沉淀统计、按规范 `commit` + `push` 并以 `git ls-remote` + `git reflog show origin/<branch>` 取证。
