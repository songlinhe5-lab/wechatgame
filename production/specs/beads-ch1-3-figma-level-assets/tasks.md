# Tasks: 独立 Figma 关卡轨 · A00「初见集」与前 3 章 5+4 关重做

> 关联 Spec：`production/specs/beads-ch1-3-figma-level-assets/spec.md` ｜ Task ID：`WXG-T-1352` ｜ **独立并行轨**

## 执行端启动指令（复制到支持 Figma MCP 的 IDE）

```text
请先读取 `my-skills/wxgame-bead-level-gen/SKILL.md` 与 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-ch1-3-figma-level-assets/` 执行：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及 `games/beads/design/levels/face-review.md`、`K-222`。
2. 严禁跨章换位、严禁改主题物品、严禁改 `uid`；5 关减色必走 Figma 出图 → 精修 → 量化；4 关色不变直接原图重定量化；`L00009` 必清 `starTierK [1,0.85,0.5305]` 回 `[1,0.8,0.6]`。
3. 严守 `spec.md §4` 硬白名单，禁止触碰任何游戏玩法/UI 逻辑源码、`games/beads/package.json` 与 `detail-tips.ts.meta`。
4. 每段完成运行 `levels:sync`、`levels:check` 与对应测试；收尾跑 `framework:sync`、`pnpm run verify` 并更新 `face-review.json` 与审阅页。
```

## Tasks

- [x] Task 1: 段 A · A00 改名「初见集」
  - [x] SubTask 1.1: 修改 `mandala.json` `title` 为 `"初见集"` 并跑 `pnpm run levels:sync`
    - **目标文件**：`games/beads/design/levels/chapters/mandala.json`（及 sync 生成件）
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check`
  - [x] SubTask 1.2: 同步 5 份单测断言并在 `§12` 登记后用官方脚本重抓 `s3` / 金样夹具（`bead-style-seal` 12/12 + `seal-fixture-consistency` 1/1 + `ui-golden` 15/15 全绿）
    - **目标文件**：`games/beads/tests/{beads-shell,play-page,phase3-final-assembly,meta-level-detail,gallery}.test.ts`、`docs/architecture/ui-architecture-beads.md` 及官采夹具
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/play-page.test.ts tests/phase3-final-assembly.test.ts tests/meta-level-detail.test.ts tests/gallery.test.ts tests/ui-golden.test.ts`

- [x] Task 2: 段 B · 5 关减色 Figma 重出图 → 精修 → 量化
  - [x] SubTask 2.1: 按 `spec.md §3` 目标使用 Figma MCP 重绘 `L00006` 蝴蝶 / `L00008` 小屋 / `L00017` 荷花（`C=6, N∈[300,450]`），留档提案图
    - **目标文件**：`games/beads/design/art/proposals/ch1-3-rebalance-20261220/**`、`games/beads/design/levels/singles/L000{06,08,17}.json`
    - **验证命令**：`pnpm run levels:check`
  - [x] SubTask 2.2: 重绘 `L00009` 曼陀罗 Boss（同步清 `starTierK` 回 `[1,0.8,0.6]`）与 `L00020` 花之王 Boss（`C=9–10, N∈[450,660]`）
    - **目标文件**：`games/beads/design/art/proposals/ch1-3-rebalance-20261220/**`、`games/beads/design/levels/singles/L000{09,20}.json`
    - **验证命令**：`pnpm run levels:check`

- [x] Task 3: 段 C · 4 关原底图重定量化 + 全量校验与审阅页
  - [x] SubTask 3.1: 原图重定量化 `L00005` 苹果、`L00007` 彩虹、`L00019` 绣球花、`L00029` 鹿王 Boss（保 `C=12, N≈660–700`）
    - **目标文件**：`games/beads/design/levels/singles/L000{05,07,19,29}.json`
    - **验证命令**：`pnpm run levels:check`
  - [x] SubTask 3.2: 全 9 关跑 `derangeCell('full')` + `pattern-legibility` + `beads-bot --patch` 重定价 + 更新 `face-review.json` 置 `refined` + 重生成审阅页 + `levels:sync` / `framework:sync` / `verify`
    - **目标文件**：`games/beads/design/levels/review/face-review.json`、sync 生成产物、受影响夹具测试
    - **验证命令**：`pnpm run levels:sync && pnpm run levels:check && pnpm run framework:sync && pnpm run verify`

## Task Dependencies

- Task 1、Task 2、Task 3.1 可按段推进；Task 3.2 depends on Task 2, Task 3.1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
