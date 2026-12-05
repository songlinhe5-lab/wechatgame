# 金样本重抓批：7 帧漂移补登记 + 复取计划

## Context

`ui-golden.test.ts` 现 7 帧红（main-menu / level-select / level-select-mid / settings / signin / clear / fail）。
已用干净 worktree @夹具锚 `cbcdb5d9` 复现基线流（sha ≡ 夹具，复取可复现 ✔），逐帧差分定位漂移源：

| 帧 | 漂移 | 源 | 裁定状态 |
|---|---|---|---|
| main-menu / settings | 珠面色 hex 重映射（424 条，结构零变） | `5f03ee27` artkal-s 品牌色迁移（WXG-T-363） | 有裁定，§12 未登记 |
| level-select / -mid | 同上 + 九格缩略色（1496 条，结构零变） | 同上 + WXG-T-1136~1141 关卡批 | 同上 |
| signin | 色重映射 + 面板重排（+5 rect / +3 text） | `8016f4b3` 七日签到/好友榜 Figma 重排 | 有裁定，§12 未登记 |
| fail | 续时文案 `180秒→60秒`（5 条 text） | `8f2854ff` 激励续时体量缩放（GDD §3 v2.08 已裁） | GDD 有、§12 未登记 |
| clear | 发豆 `+90→+180`（1 条 text） | 测试关号 90 在章扩后成第 10 章章末 → `isBossLevelId(90)=true` 走 Boss 发豆表 | **非视觉裁定，夹具被顺带波及** |

用户已拍板：① clear 帧**钉非 Boss 关号**（91 = 非 9 的倍数，章末恒 9k ⇒ 永不为 Boss）；② §12 **按源批分 3 条补登**。

## 步骤

### 1. 钉 clear 场景关号（games/beads/tests/ui-golden-scenes.ts:268）

`simpleTestLevel()` → `simpleTestLevel({ id: 91 })`，加注释说明「91 非章末（章末恒 9k）⇒ 发豆表恒普通关档，章扩不再顺带翻牌」。
⛔ 不改 helpers.ts 默认 id（共享夹具，波及其他测试）。

### 2. §12 补登记 3 条（docs/architecture/ui-architecture-beads.md，接 L186 之后，沿用既有「视觉变更登记（日期 · 任务号 · …）」条目格式）

1. **2026-12-01 追认 · artkal-s 品牌色迁移（WXG-T-363，commit `5f03ee27` 等）**：99 关色板换 artkal-s 品牌色 ⇒ 菜单系五帧（main-menu / level-select / level-select-mid / settings / signin）珠面与缩略色 hex 重映射，命令数与结构逐帧不变、仅 fill 变。
2. **2026-12-01 追认 · 七日签到与好友榜按 Figma 稿重排（`8016f4b3`，WXG-T-479 关联）**：signin 帧 +5 rect / +3 text（面板重排 + 色板迁移叠加）。
3. **2026-12-01 追认 · 激励续时体量缩放（`8f2854ff`，GDD systems-index §3 v2.08）**：`reviveBonusFor(T₁)=clamp(round(T₁×0.35),60,300)`；金样 fail 场景 T₁=30 ⇒ 文案 `180秒→60秒`。

每条注明系本次重抓批**追认登记**（漂移源均先于本批入库），⛔ 未手改夹具。

### 3. commit A（登记 + 场景钉号）

header 含 `WXG-T-1143`（沿用本批在领任务号；若撞号改 `WXG-T-1145`，先查台账空号）。body 行 ≤100 字符。

### 4. 在干净 HEAD 复取夹具

```
WXG298_SOURCE_REV=$(git rev-parse --short HEAD) \
node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs \
     games/beads/tests/ui-golden-capture.ts
```

（PATH 前缀 `/tmp/node-v22.18.0-darwin-x64/bin`；复取器自带两遍确定性自证 + 锚守卫。）

### 5. 验证

- `ui-golden.test.ts` **13/13 绿**（clear 帧预期钉号后 sha ≡ 夹具原值；若 id 出现在命令流导致仍红，如实按新帧重抓并在登记条补一句）。
- beads 全量应剩 **2 红**（powerups-account S6 + A08/A09 BOSS 内容闸，均本批范围外）。
- `pnpm run check:links` 绿。

### 6. commit B（夹具）+ push + 回传总结

以 `git ls-remote` + `git reflog show origin/<branch>` 取证推送。

### 7. 清理

`git worktree remove /tmp/wt-golden-base`。

## 不做

- 不动 S6 读数与 BOSS 内容闸（C 类待用户内容裁定）。
- 不改 helpers.ts / 其余五个 play 系场景（当前绿态）。
- 不跑全量 `verify`（已知 2 红在案，跑 beads 定向 + 链接门即可）。
