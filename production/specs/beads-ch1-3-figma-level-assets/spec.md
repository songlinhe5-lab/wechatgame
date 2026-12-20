# 独立 Figma 关卡轨 · A00 改名「初见集」与前 3 章 5 关重出图 / 4 关重量化 Spec

- **Feature**: `beads-ch1-3-figma-level-assets`
- **Task ID**: `WXG-T-1352`
- **Target**: `beads`
- **Orchestration Mode**: `独立美术/关卡资产轨（Figma 生图 + 量化，零业务代码改动，与 1349/1354/1355 并行）`
- **Base Commit**: `4b93577fa6f79da10c937e15992c029f75b9d8c8`
- **Authoritative Sources**:
  - `my-skills/wxgame-bead-level-gen/SKILL.md`（双管线：Figma 出图 → 精修 → 量化）
  - `production/plans/2026-12-20-beads-progression-hint-powerup-vfx-plan.md`（v4.5 §3.2 精确 5+4 关调整单）
  - `games/beads/design/levels/face-review.md`（精修与审阅流水线）
  - `games/beads/src/config/tuning/gameplay.ts`（`BOSS_STEPS_MIN = 68`）
  - `knowledge/lessons/` 命中条目：`K-045` / `K-222`

## 1. Why

本单是**完全独立的 Figma 关卡资产轨**（与纯工程轨 `WXG-T-1349/1350` 文件白名单 100% 零交集，可立即并行）。完成两件事：① A00 章名定名「**初见集**」并同步 5 份单测与官方金样；② 在**严禁跨章换位、严禁改主题、严禁改 `uid`** 的铁律下，通过 Figma 重出图（5 关减色）+ 原底图重定量化（4 关色不变）拉平前 3 章新手难度曲线，并清除 `L00009` 历史特例 `starTierK`。

## 2. What Changes

- **段 A · A00 章名改「初见集」**：
  - `games/beads/design/levels/chapters/mandala.json`：`title` 由 `"初始集"` 改为 `"初见集"`；
  - 跑 `pnpm run levels:sync` 生成 `src/config/levels-data.ts`、`src/config/arcs.ts`、`design/levels/manifest.json` 及 Cocos 镜像；
  - 同步 5 份已查实引用 `"初始集"` 的单测：`beads-shell.test.ts`、`play-page.test.ts`、`phase3-final-assembly.test.ts`、`meta-level-detail.test.ts`、`gallery.test.ts`；
  - 官方脚本重抓含章名的 `s3` / 金样夹具（先登 `docs/architecture/ui-architecture-beads.md §12`）。
- **段 B · 5 关减色 Figma 重出图 → 去碎点精修 → 量化（必走 `wxgame-bead-level-gen`）**：
  - `L00006`（A00 L06 · 蝴蝶）
  - `L00008`（A00 L08 · 小屋）
  - `L00009`（A00 L09 · 曼陀罗 Boss，**同步清历史 `starTierK [1,0.85,0.5305]` 回归标准 `[1,0.8,0.6]`**）
  - `L00017`（A01 L15 · 荷花）
  - `L00020`（A01 L18 · 花之王 Boss）
- **段 C · 4 关颜色不变原底图重定量化**：
  - `L00005`（A00 L05 · 苹果）
  - `L00007`（A00 L07 · 彩虹）
  - `L00019`（A01 L17 · 绣球花）
  - `L00029`（A02 L27 · 鹿王 Boss，推荐保 `C=12` 免重绘自然衔接 A03）
- **收口**：全 9 关跑 `pattern-legibility`（`soloPat=0/soloMis=0/nonFull=0`）、`beads-bot --patch` 重定价、门禁⑦/⑩/⑫、`levels:sync`、`levels:check`、更新 `face-review.json` 置 `refined` 并生成审阅页供用户目视复核。

## 3. 精确关卡调整契约（锁死门禁⑩ `TIER_N_MIN/MAX`）

| 处置类别 | `uid` / 关序 / 主题 | 现网基准 | 目标约束（严禁改 `uid` / 主题） |
|---|---|---|---|
| Figma 重出图 | `L00006` · A00 L06 · 蝴蝶 | `36×36` · `N=564` · `C=9` · `T=418s` | `C=6`（tier1）· `N∈[300, 450]` |
| Figma 重出图 | `L00008` · A00 L08 · 小屋 | `35×35` · `N=500` · `C=9` · `T=370s` | `C=6`（tier1）· `N∈[300, 450]` |
| Figma 重出图 | `L00009` · A00 L09 · 曼陀罗 Boss | `39×39` · `N=757` · `C=13` · `starK=[1,0.85,0.5305]` | `C=7–8`（tier1, `N∈[300,450]`）或 `C=9`（tier2, `N∈[450,660]`）+ **清 `starTierK` 回标准 `[1,0.8,0.6]`** |
| Figma 重出图 | `L00017` · A01 L15 · 荷花 | `35×35` · `N=539` · `C=9` · `T=414s` | `C=6`（tier1）· `N∈[300, 450]` |
| Figma 重出图 | `L00020` · A01 L18 · 花之王 Boss | `43×43` · `N=731` · `C=13` · `T=746s` | `C=9–10`（tier2）· `N∈[450, 660]` |
| 原图重定量化 | `L00029` · A02 L27 · 鹿王 Boss | `51×51` · `N=720` · `C=13` · `T=735s` | 推荐保 `C=12`（tier3 入门超难）· `N≈660–700` |
| 原图重定量化 | `L00005` · A00 L05 · 苹果 | `32×32` · `N=402` · `C=6` · `T=270s` | `C=6`（tier1）· `N→~320`（按需复核） |
| 原图重定量化 | `L00007` · A00 L07 · 彩虹 | `37×37` · `N=376` · `C=6` · `T=252s` | `C=6`（tier1）· `N→~320`（按需复核） |
| 原图重定量化 | `L00019` · A01 L17 · 绣球花 | `33×33` · `N=532` · `C=9` · `T=394s` | `C=9`（tier2）· `N→~460–480`（按需复核） |

- **拓扑与错位硬约束**：`derangeCell('full')` 全错位（`F=0`）、`K-222` 颜色守恒、主色占比 `≤ 45%`、零孤珠（`soloPat=0 / soloMis=0 / nonFull=0`）、Boss 关过门禁⑦（`>= 68` 步）。
- **Figma 提案留档**：原图、精修过程图与对比图统一落盘 `games/beads/design/art/proposals/ch1-3-rebalance-20261220/`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/design/art/proposals/ch1-3-rebalance-20261220/**`

### 允许修改
- `games/beads/design/levels/chapters/mandala.json`
- `games/beads/design/levels/singles/L00005.json`、`L00006.json`、`L00007.json`、`L00008.json`、`L00009.json`
- `games/beads/design/levels/singles/L00017.json`、`L00019.json`、`L00020.json`、`L00029.json`
- `games/beads/design/levels/review/face-review.json`
- 由 `pnpm run levels:sync` 与 `pnpm run framework:sync` 自动生成的产物（`games/beads/src/config/levels-data.ts`、`games/beads/src/config/arcs.ts`、`games/beads/design/levels/manifest.json`、对应 Cocos 镜像）
- 5 份章名断言单测：`games/beads/tests/{beads-shell,play-page,phase3-final-assembly,meta-level-detail,gallery}.test.ts`
- 受重定价影响的难度/道具账号夹具测试（若 `beads-bot --patch` 触发）与官方重抓 `s3` / 金样夹具
- `docs/architecture/ui-architecture-beads.md`（仅 `§12` 变更归因）
- `production/specs/beads-ch1-3-figma-level-assets/tasks.md`
- `production/specs/beads-ch1-3-figma-level-assets/checklist.md`

### 明确禁止触碰
- ⛔ 任何业务玩法/视图逻辑源码（`games/beads/src/game/**`、`systems/**`、`view/**`、`features/**`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ 除上述 9 关外的任何其他关卡 JSON 或 `uid`
- ⛔ `games/beads/design/art/final/**`、`games/beads/design/audio/**`（归 `1354/1355`）
- ⛔ `games/beads/package.json`、`detail-tips.ts.meta`

## 5. Out of Scope（明确不做）

- ❌ 跨章换位、更改任何关卡的主题物品或 `uid`
- ❌ 「定格沙漏」道具图标（归 `WXG-T-1354`）与音效生成（归 `WXG-T-1355`）
- ❌ 任何心流修饰器、学徒阶、梯次首通豆代码（归 `1349/1350/1351`）

## 6. 验收场景（WHEN / THEN）

### Scenario: A00 改名「初见集」闭环
- **WHEN** `mandala.json` 改名后执行 `pnpm run levels:sync` 并运行 5 份单测
- **THEN** `arcs.ts` / `levels-data.ts` 同步出现 `"初见集"`，全仓零残留 `"初始集"` 断言失败，金样/S3 官方复取一致。

### Scenario: 5+4 关降难合规与零孤珠
- **WHEN** 对 9 关运行 `pattern-legibility`、`beads-bot --patch` 与 `pnpm run levels:check`
- **THEN** 全 9 关主题与 `uid` 零变化、`L00009` `starTierK` 回归 `[1,0.8,0.6]`、全库 `soloPat=0 / soloMis=0 / nonFull=0`、全 9 关 `cleared=true / blockers=[]`、门禁⑦/⑩/⑫ 全绿。

### Scenario: 审阅页与用户复核交接
- **WHEN** 更新 `face-review.json` 将 9 关置 `refined` 并运行 `level-face-review.mjs`
- **THEN** 生成可打开审阅页供用户目视拍板，无未记录的跨关修改。
