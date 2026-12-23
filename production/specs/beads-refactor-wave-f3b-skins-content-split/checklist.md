# Checklist: Wave F3b · `view/skins-content.ts` 按装扮馆卡片与确认弹窗切片

> 关联：`production/specs/beads-refactor-wave-f3b-skins-content-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1403`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（4 个新子片 + `skins-content.ts` + `tasks/checklist.md`）
- [x] **上下文读取预算声明**已列明（`skins-content.ts` ≈ 14.7k tok）
- [x] **零修改 `games/beads/tests/**`**，全部 11 项既有导出与已有 re-export 100% 向后兼容
- [x] `skins-content.ts` ≤320L / ≤4,000 tok，4 个新子片均 ≤450L 且 ≤6,000 tok
  - 实测（K-051 差分复算，`estimateTokens` 同门口径）：宿主 **289L / 2,978 tok**；
    `powerup-cards.ts` **181L / 1,968 tok**；`theme-cards.ts` **328L / 4,103 tok**；
    `confirm-page.ts` **359L / 5,357 tok**；`stamina-page.ts` **200L / 2,963 tok**。
    注：spec §3.1 的 theme-cards「逐字迁出 ≤420L」经实测不可同时成立（纯迁出段即 438L），
    已按零行为变化的排版压缩落位（多行签名/长调用并线），无逻辑差异。
- [x] 4 个新子片零同级 runtime 互引、零反引宿主、直连 `../../config/tuning/<subfile>.js`（零新增 barrel 导入）
  - 施工偏差登记（K-051，行为保真优先）：`ConfirmPageDeps` 注入的是 `drawTableMatTrayRaw` /
    `drawVfxThemeTrayRaw`（Raw 腿）而非 spec 表所列 `drawTableMatTray` / `drawVfxThemeTray` 包装腿——
    确认页内容腿的 `content` 已随 `geo` 换算，包装腿会二次换算（K-186 漂移）；`titleKeys` /
    `StaminaPageDeps.titleKey` + `countFont` 经宿主注入表保留 `skinConfirmBuy` / `skinConfirmEquip` /
    `staminaEmpty` / `UI_FONT.detailTitle` 字面量在册宿主（`menu-plate-title` 静态门零改测试通过）。

## 2. 工程红线（L1–L5）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`（新镜像目录 `.meta` 留待编辑器签发，未入暂存区）
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex 色值

## 3. 测试覆盖与全仓门禁
- [x] 定向 6 套件全绿且 `ui-golden` 15/15 零漂移（132/132 passed，2026-12-23）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run framework:sync:check` 通过
      （末次 `verify` 中 4 项皆 PASS；`cocos:check` 亦 PASS）
- [ ] `pnpm run verify` 全绿（**27 PASS / 1 WARN / 0 SKIP / 0 FAIL**）且 `skins-content.ts` 退出 `check:split-candidates`
  - 执行端实测：**25 PASS / 1 WARN / 0 SKIP / 2 FAIL**；`skins-content.ts` 已退出候选列表 ✓。
    2 红均系并发单 WXG-T-1404 未提交 WIP 的重锚债，与本单文件零交集：
    ① `test` = `save-schema.test.ts §8-22` 静态臂白名单仍列 `game/cloud-sync.ts`，而 F4a 已把
       `starsByUid` 迁至未跟踪的 `game/cloud-sync/crdt-merge.ts`；
    ② `check:board-seam` C2 = F4b 把 `drawTargetTile` 的 `size + TILE_BLEED*2` 字面量迁至
       `bead-render/primitives.ts`，门仍扫旧宿主路径。
    解除条件：WXG-T-1404 施工端重锚两门后复跑 `pnpm run verify`（本单白名单禁改测试，不代修）。

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`）
  - 共享工作树含并发会话 WIP（`cloud-sync*`、`bead-render*`、`play-page/draw-grid*.meta`），
    逐件 add 本单 8+2 件，暂存清单见提交总结。

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1403` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1403` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
