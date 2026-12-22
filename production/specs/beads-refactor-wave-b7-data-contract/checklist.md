# 自检清单：Wave B7 · 纯类型契约 `data-contract.ts` 清零 `typeOnly` 载荷直引（`WXG-T-1379`）

- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅新增 `config/data-contract.ts`（+ 镜像）及修改精确 11 份 import 文件（+ 镜像）与本包 `tasks.md` / `checklist.md`。
- [x] 未修改 `levels-data.ts` / `palettes-data.ts` / `audioAssets.ts` / `data-facade.ts`。
- [x] 未触碰、还原或暂存 `games/beads/package.json`（`K-045` / `K-224`）。
- [x] 未手工创建/编辑任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）。

## 契约与指标
- [x] `games/beads/src/config/data-contract.ts` 行数 `<= 150`，零 runtime 导出，零 import `levels-data.js` / `palettes-data.js` / `audioAssets.js`。
- [x] `BeadsLevelRaw` 与 `LevelsData` 与 `levels-data.ts:14-111` 100% 结构等价（`typecheck` 通过）。
- [x] `analyze-beads-arch.mjs --json`：`generatedPayloadDirectImports.filter(e => e.typeOnly).length === 0`。
- [x] `analyze-beads-arch.mjs --json`：`generatedPayloadDirectImports.filter(e => !e.typeOnly).length === 3`（全在 `config/data-facade.ts`）。
- [x] `analyze-beads-arch.mjs --json`：`cycles.length === 0`。

## 验证与证据
- [x] `pnpm run typecheck` / `levels:check` / `palettes:check` / `check:arch` / `framework:sync:check` PASS
- [x] `vitest run tests/levels.test.ts tests/snapshot-shards.test.ts tests/meta-menu-wall.test.ts tests/ui-golden.test.ts` 全绿
- [ ] `pnpm run verify` 27/27 PASS —— 26/27 PASS；唯一 FAIL = `selftest:fast` → `check:secrets:selftest`（写系统 temp 目录 `dropped.key` 被沙箱 `CODEBUDDY_BROKER_DENY` 拦截，非代码问题，待在非沙箱终端复跑）
- [x] 回传完整工具调用报告表与 `git diff --stat`

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/config/data-contract.ts.meta`（`K-255`）
