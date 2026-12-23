# <Feature Title> Spec

- **Feature**: `<feature-slug>`
- **Task ID**: `WXG-T-xxxx`
- **Target**: `beads | breakout | framework | tools`
- **Orchestration Mode**: `轻量单域 | 跨域编排子包`
- **Base Commit**: `<git rev-parse HEAD>`
- **Authoritative Sources**:
  - `games/<game>/design/gdd/systems-index.md §3`（冻结常量唯一真源）
  - `docs/architecture/...`（相关 ADR / 控制清单）
  - `knowledge/lessons/<tag>.md`（命中条目：`K-0NN`）
- **上下文读取预算声明**：`<文件>`（≈ Nk tok）+ … ≈ **总 Nk tok**（必读文件逐项估算；>60k 须标 `#region` / 行区间分段读）

## 1. Why

<一句话说明背景、问题与本次交付目标。>

## 2. What Changes

- `<file-or-module>`: <简述变更内容与职责>
- `games/<game>/tests/<test-file>.test.ts`: <新增/补充的测试覆盖>

## 3. 接口、数据与数值契约

> 所有导出类型、函数签名、枚举值与常量须在此锁定；数值一律引用 `systems-index.md §3` 或配置真源，禁止引入未登记魔法数字。

- **导出符号与签名**：
  - `<path>`: `export function foo(arg: Bar): Baz`
- **数值与色板真源**：
  - 常量引用：`<CONST_NAME>`（来源：`systems-index.md §3` / `config/tuning/...`）
  - 色板引用：`<PALETTE_KEY>`（来源：`view/palette.ts`，禁止新增裸 hex）
- **测试与切片契约**（`WXG-T-1400` 固化）：新增单测遵循「1 域模块 ↔ 1 聚焦测试文件（≤400L）」；`games/beads/src` 新增/迁出切片文件直连 `config/tuning/<subfile>.js`，⛔ 新增 `config/tuning.js` barrel 导入。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `<path/to/new-file.ts>`

### 允许修改
- `<path/to/existing-file.ts>`
- `production/specs/<feature>/tasks.md`
- `production/specs/<feature>/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ 未列入本节的其他游戏目录（如 `games/breakout/` 或 `games/beads/` 互不越界）
- ⛔ 未经用户明确批准修改 `systems-index.md §3` 冻结常量或 `packages/framework/src/core/**` 公共契约

## 5. Out of Scope（明确不做）

- ❌ <明确排除项 1>
- ❌ <明确排除项 2>

## 6. 验收场景（WHEN / THEN）

> 必须同时覆盖正常路径与边界/空状态/异常场景。

### Scenario: 正常主路径
- **WHEN** <触发条件与输入>
- **THEN** <可观测状态变化或返回值>

### Scenario: 边界 / 空状态 / 越界输入
- **WHEN** <空集合、越界索引、缺失服务或极端数值>
- **THEN** <安全降级或确定性断言结果，无抛错、无越界写入>

### Scenario: 异常 / 不兼容状态
- **WHEN** <错误码、版本不匹配或非法状态迁移>
- **THEN** <确定性拦截或错误态输出>
