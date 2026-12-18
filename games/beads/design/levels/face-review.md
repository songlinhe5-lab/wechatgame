# 关卡豆面确认 → 单关反馈精修 SOP（WXG-T-1322）

> 背景裁定（2026-12-16，用户）：单豆（孤点）**不再全库一刀切清除**，改为逐关体验后单关反馈调整。
> 本 SOP 定义审阅页用法、反馈状态机与单关精修流程。**⛔ 任何情况下不做全池批修。**

## 1. 生成审阅页与反馈闭环

```bash
# 仓库根执行；输出 temp/level-face-review/index.html（单文件，file:// 直接打开）
node tools/scripts/level-face-review.mjs
```

- 每关卡片：目标豆面画布 + 展开「开局错位盘」+ T1–T7 指标徽标（仅提示，不阻断确认）。
- 逐关点「待确认 / 通过 / 有问题（+备注）」；草稿即时存浏览器 localStorage，刷新不丢。
- 「导出反馈 JSON」得到 `face-review.json` → 覆盖仓库 `games/beads/design/levels/review/face-review.json`。
- 重新生成审阅页时台账自动嵌入；页面也可「导入已有反馈」。

## 2. 状态机

```
pending ──用户确认──▶ confirmed
pending ──用户标注问题──▶ issue（含 note）
issue  ──工程师单关精修并验证──▶ refined（保留原 note，追加精修说明）
refined──用户复核通过──▶ confirmed
refined──用户复核不过──▶ issue（回到精修）
```

**只在用户把某关标为 `issue` 后，才对该关执行精修**；⛔ 不自动改任何未反馈关。

## 3. 单关精修九步

1. **判读**：`node tools/scripts/lib/pattern-legibility.mjs --report --json`，查该关 T1–T7 命中与分型（`structure` / `sizing`）。
2. **设计需要的单豆被 T-1317 吞掉**：
   `git show 5970cbb16^:games/beads/design/levels/singles/<uid>.json` 取原 `pattern`，
   **仅还原反馈指出的单豆格**（不撤销该关其它细丝/内孔修复，除非用户明确要求整关回滚）；
   配平 `misplaced` 保持每色珠数守恒 + 错位 ≥1（可借 `pattern-legibility.mjs::repairLevel` 的配平逻辑）；
   在 `pattern-legibility.md §7` 追加豁免登记（uid / 日期 / 说明）。
3. **`structure` 类碎块/细丝/孤点**（用户不要求保留）：只对该关调用 `repairLevel`；⛔ 不批跑全池。
4. **`sizing` 类（T5–T7）或需重画图案**：不调门限、不自动改；回报用户确认是否换盘或重生成（beads-studio）。
5. **主观图案问题**：手工改 `pattern`（行数=rows、行宽=cols、字符 ∈ `.x1-9A-Z`、色数 [4,16]，legacy 4 关白名单除外），并配平 `misplaced`。
6. **写回** `games/beads/design/levels/singles/<uid>.json`（`swaps: []` 保持占位）。
7. **重定价**：`node --import=./tools/scripts/lib/ts-js-resolve.mjs tools/scripts/beads-bot.ts games/beads/design/levels/singles/<uid>.json --patch`。
8. **产物与门禁**：`pnpm run levels:sync` → `pnpm run levels:check` → `pnpm run framework:sync` → `pnpm run verify`；重跑 legibility 报告核对本关。
9. **台账**：该关置 `refined`（保留原 note，追加精修说明），重新生成审阅页交用户复核。

## 4. 禁止项

- ⛔ 全池批量吞孤点 / 批量修复 / 自动精修（本单需求即由此反转）。
- ⛔ 修改未反馈关卡。
- ⛔ 调 T1–T7 门限凑绿（K-012，`pattern-legibility.md` 门限为设计冻结值）。
- ⛔ 手改 `levels-data.ts`（只由 `levels:sync` 生成）、手改金样 / `.scene` / `.prefab` / `.meta`（L1）。
- ⛔ 破坏 pattern ↔ misplaced 每色珠数守恒（K-222）——守恒破了关卡不可解。

## 5. 台账 schema

见 `production/specs/beads-level-face-review/spec.md §3.1`（`FaceReviewLedger`：`schemaVersion:1`，`levels[uid] = {status, note, updatedAt}`；缺文件 = 全部 `pending`）。
