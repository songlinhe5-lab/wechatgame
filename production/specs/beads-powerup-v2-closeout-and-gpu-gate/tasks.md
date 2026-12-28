# Tasks: 道具心智重构 2D 收口、棘轮清零与 GPU 退让门

> 关联 Spec：`production/specs/beads-powerup-v2-closeout-and-gpu-gate/spec.md` ｜ Task ID：`WXG-T-1454`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-powerup-v2-closeout-and-gpu-gate/`：
1. 完整阅读 `production/specs/beads-powerup-v2-closeout-and-gpu-gate/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 清零 `feedback-fx.ts` 与 `powerup-coordinator.ts` 两处 R-7 token 棘轮
  - [x] SubTask 1.1: 收口 `feedback-fx.ts`（目标 `≤ 848L / ≤ 12,550 tok`）
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/beads-game/feedback-fx/powerup-vfx-state.ts`
    - **具体改法**：将 `feedback-fx.ts` 内非快照过渡计时辅助逻辑（如 `powerupVfx` / `_resetTransitionPolish` 配套辅助或 `deselectDrop` 标量推进）下沉至 `powerup-vfx-state.ts` 或精简冗余局部表达；**保持** `writeSnapshot` 中所有 `FX_SHARD_FIELDS` 的 `s.<field> =` 直接写（守 `snapshot-shards.test.ts`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts && node tools/scripts/check-architecture.mjs 2>&1 | grep -E "feedback-fx\.ts" || true`
  - [x] SubTask 1.2: 收口 `powerup-coordinator.ts`（目标 `≤ 693L / ≤ 10,452 tok`）
    - **目标文件**：`games/beads/src/game/beads-game/powerup-coordinator.ts`、`games/beads/src/game/beads-game/powerup/smart-exec.ts`、`games/beads/src/game/beads-game/powerup/aiming-controller.ts`
    - **具体改法**：将 `applyPowerupUse` 中的扫豆刷起终点质心计算等纯辅助函数下沉到 `powerup/smart-exec.ts`（不引入同级 runtime 互引），确保零行为变化且 token 降至 `≤ 10,452`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-buy-confirm.test.ts && node tools/scripts/check-architecture.mjs 2>&1 | grep -E "powerup-coordinator\.ts" || true`

- [x] Task 2: 清除 barrel 导入并落地「方案 1 语义+主题混合」与 GPU 退让门
  - [x] SubTask 2.1: 去除 `config/tuning.js` barrel 导入并接入主题分色 / 沙漏锁色
    - **目标文件**：`games/beads/src/view/play-page/powerup/vfx-burst.ts`、`games/beads/src/view/play-page/powerup/aim-overlay.ts`
    - **具体改法**：将全部 `config/tuning.js` 导入替换为 `config/tuning/<subfile>.js` 直连；为 `drawIronBurstAccent`、`drawSieveBurstAccent`、`drawPowerupPlaque` 增加可选 `theme: VfxTheme = DEFAULT_VFX_THEME` 参数（非 `classic` 主题下三道具取 `theme.vfxAccent/vfxGlow/vfxSecondary`，`hourglass` 恒锁 `PLAY_PLAN_D_TOKENS.celadonRim`）；对 `drawSwapArcs` 加越界防御。
    - **验证命令**：`pnpm run typecheck && grep -rn "config/tuning\.js" games/beads/src/view/play-page/powerup/ || echo "0 barrel imports"`
  - [x] SubTask 2.2: 接入 `gpuPowerupVfxActive` 退让门
    - **目标文件**：`games/beads/src/view/play-page.ts`、`games/beads/src/view/play-page/draw-powerup-band.ts`
    - **具体改法**：`PlayPageRenderOptions` 新增 `readonly gpuPowerupVfxActive?: boolean`（默认 `false`），经 `drawSweep` 可选参数透传；为 `true` 时跳过 2D 爆发图元（`drawIronBurstAccent`、`drawSieveBurstAccent`、`drawSwapArcs`、`drawHourglassBurstFx`），恒保留 `drawAimOverlay`、`drawPowerupPlaque`、`drawHourglassFreezeBar`、`drawPowerupCardCrisisGlow`、`drawCeladonScreenRim`；`false`/缺省时与现行渲染逐字节等价。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: 定向测试补齐与镜像同步
  - [x] SubTask 3.1: 补齐 `spec.md §6` 验收断言（文件总长 ≤ 400L）
    - **目标文件**：`games/beads/tests/powerup-v2-aiming-and-smart-vfx.test.ts`
    - **具体改法**：新增 `classic` vs `window-sakura` 分色与 `hourglass` 锁色、`gpuPowerupVfxActive: true` 爆发退让且 UI 信息层在场、以及越界/空串安全降级断言；不削弱既有断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-v2-aiming-and-smart-vfx.test.ts tests/snapshot-shards.test.ts tests/powerup-buy-confirm.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像并跑核心门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（脚本生成）
    - **具体改法**：执行 `pnpm run framework:sync` 后跑全套静态门禁；工作树既有存量红只披露不夹带修复（K-243）。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run cocos:check && pnpm run check:es5spread`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
