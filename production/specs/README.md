# 跨 IDE 交接规范（production/specs/）

本目录存放「**规划端（Antigravity / Neon）→ 执行端（Trae / Qoder / Cursor / CodeBuddy / WorkBuddy）→ 盲审端（Antigravity / Neon）**」三阶段闭环的交接包。

> 历史沿革：`.trae/specs/` 下既有历史交接目录保留不动作为归档；所有新建交接包统一落位 `production/specs/<feature>/`。

## 三阶段闭环

| 阶段 | 角色与模型 | 对应 Skill | 核心产出与动作 |
|---|---|---|---|
| **1. Plan（规划）** | 主理人 / Antigravity（Neon） | `wxgame-handoff-plan` | 侦察基线、澄清歧义、领 `WXG-T-xxxx`、落盘 `spec.md` / `tasks.md` / `checklist.md`（记录 `Base Commit` 与文件白名单） |
| **2. Execute（施工）** | 执行端 IDE | `wxgame-handoff-exec` | 严守 `spec.md §4` 文件白名单与 `§5 Out of Scope`，按 `tasks.md` 逐项写码、跑定向单测与门禁并回填 `[x]` |
| **3. Review（盲审）** | 主理人 / Antigravity（Neon） | `wxgame-handoff-review` | 对 `Base Commit..HEAD` + 未提交改动做零信任审查，跑 `pnpm run verify` + 定向单测，输出《独立代码审查报告》 |

### 返工与收尾分支

- **需返工（FAIL / 存在 P0 或 P1）**：盲审端直接向 `production/specs/<feature>/tasks.md` 的 `## Review Fix Queue` 追加 `T-Fix-01`、`T-Fix-02`…，切回执行端按 `wxgame-handoff-exec` 续跑后再次送审。
- **通过（PASS / 仅含可追踪 P2 的 CONCERNS）**：完成 `production/TASKS.md` & `TASKS-DETAIL.md` 更新、`pnpm run kb:sync -- --task=WXG-T-xxxx`、提交推送及 `git ls-remote` / `git reflog` 取证。

## 分级联动规则（`wxgame-orchestration` + `TASKS.md`）

1. **轻量单域 / 中小型功能**：直接触发 `wxgame-handoff-plan`，从 `production/TASKS.md` 预占一个 `WXG-T-xxxx` 号后生成单个交接包。
2. **跨域大需求（跨 ≥2 职责域 / 新游戏 / 新系统 / 发布决策）**：先触发 `wxgame-orchestration` 完成阶段 0 诊断与域拆分，再将子任务拆分为 `1..N` 个独立 `production/specs/<feature>/` 交接包按拓扑序推进。

## 目录结构

```text
production/specs/
  README.md               # 本说明
  _template/              # 标准三件套模板（spec.md / tasks.md / checklist.md）
  <feature>/              # 具体功能交接包（建议 kebab-case，如 focus-dim-polish）
    spec.md               # 需求、契约、文件白名单、Out of Scope、WHEN-THEN 验收
    tasks.md              # 执行端启动指令、原子任务、依赖、Review Fix Queue
    checklist.md          # 零信任验收清单与门禁核对表
```
