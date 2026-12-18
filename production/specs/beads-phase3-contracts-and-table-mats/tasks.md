# Tasks: Beads Phase 3 Contracts & Table Mats

> 关联 Spec：`production/specs/beads-phase3-contracts-and-table-mats/spec.md` ｜ Task ID：`WXG-T-1330`（收编 `WXG-T-1234` 逻辑与数据段）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase3-contracts-and-table-mats/`：
1. 完整阅读 `production/specs/beads-phase3-contracts-and-table-mats/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-035` / `K-060` / `K-064` / `K-174` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止在 `games/beads/src/` 下新建 `.ts` 文件、禁止改动 `ui-golden` 与 `systems-index.md §3`）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest（含 `table-mats`、`skin-system`、`meta-state`、`beads-shell`、`ui-golden`）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 冻结阶段 3 四组只读 ViewModel 契约接口
  - [x] SubTask 1.1: 在 `meta-types.ts` 追加阶段 3 只读类型定义
    - **目标文件**：`games/beads/src/view/meta-types.ts`
    - **具体改法**：按 `spec.md §3.1` 逐字导出 `SkinsTabKind`、`SigninModalTab`、`GalleryModalTab`、`ShopCatPose`、`ShopCatViewData`、`StampCategory`、`StampItemView`、`StampsViewData`、`DailyPrepTaskView`、`DailyPrepViewData`；严禁修改现有 `MetaViewData` 必填字段或现有 `MetaOverlay` / `MetaAction` 联合类型
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 落盘 5 款低饱和新台面垫数据包与买断价目表
  - [x] SubTask 2.1: 在皮肤注册表新增并冻结 5 款台面垫
    - **目标文件**：`games/beads/src/config/skins/registry.ts`
    - **具体改法**：导出 `SKIN_SURFACE_TOKEN_KEYS`、`TABLE_MAT_MAX_HSV_SATURATION = 0.12`、`TABLE_MAT_MIN_HSV_VALUE = 0.78`（用户 2026-12-18 拍板，spec §3.3 已同步）；保留 `REGISTRY[0] = WARM_PAPER_SKIN` 与 `REGISTRY[1] = COOL_VIOLET_SKIN` 顺序不变，按 `spec.md §3.2` 定义并冻结 `SAKURA_LINEN_SKIN`、`CELADON_CLOTH_SKIN`、`WALNUT_LIGHT_SKIN`、`WINTER_FLEECE_SKIN`、`GINGHAM_LINEN_SKIN`（基于 `DEFAULT_PALETTE` 仅覆写 9 枚静底台面键，且对象与 `tokens` 均 `Object.freeze`）并按单价升序接入 `REGISTRY`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skin-system.test.ts`
  - [x] SubTask 2.2: 扩展 `SKIN_PRICES_COINS` 台面垫定价表
    - **目标文件**：`games/beads/src/config/tuning/menu.ts`
    - **具体改法**：在 `SKIN_PRICES_COINS` 追加 `'sakura-linen': 250`、`'celadon-cloth': 350`、`'walnut-light': 450`、`'winter-fleece': 500`、`'gingham-linen': 600`（不触碰 `systems-index.md §3`）
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts`

- [x] Task 3: 新增门禁测试并完成全量自验
  - [x] SubTask 3.1: 编写 `table-mats.test.ts` 覆盖 `spec.md §6` 全部场景
    - **目标文件**：`games/beads/tests/table-mats.test.ts`
    - **具体改法**：断言：① 全池 7 款皮肤 `Object.freeze` 与 keys 结构一致、`REGISTRY[0/1]` 锚定不变；② HSV 饱和度（≤ 0.12）与明度（≥ 0.78，用户 2026-12-18 拍板）机械门禁（覆盖新 5 款 + `cool-violet` 的全部 9 枚静底键、7 款 `background`、以及 `#FF88AA` 负样本拦截 K-060）；③ `SKIN_PRICES_COINS` 与非默认注册表 1:1 双向覆盖；④ 5 款台垫逐款买断（含恰等于售价、差 1 豆失败、重复买断幂等、默认/未注册拒买）、`normalizeSettings` 留存、`mergeCloudMeta` 并集保留
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/table-mats.test.ts tests/skin-system.test.ts tests/meta-state.test.ts tests/beads-shell.test.ts tests/cloud-sync.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 3.2: 全仓门禁与检查（本单零框架改动、零金样本重抓）
    - **目标文件**：`production/specs/beads-phase3-contracts-and-table-mats/checklist.md`
    - **具体改法**：运行 `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`，确认 `ui-golden` 13/13 零漂移并勾选 `checklist.md`
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（先确保类型与基线编译无误）
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
