# Tasks: Focus Dim 改乘暗、不透格底

> 关联 Spec：`production/specs/beads-focus-dim-multiply/spec.md` ｜ Task ID：`WXG-T-1172`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-focus-dim-multiply/`：
1. 完整阅读 `production/specs/beads-focus-dim-multiply/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 K-110、K-117。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 框架侧乘暗公式与 fx 键
  - [x] SubTask 1.1: 按 spec §3 增加 `tintFxDim`、两个读函数和 `scaleStraightRgb`；不改 `tintFx` / `tintFxBase`
    - **目标文件**：`packages/framework/src/core/bake/tint-composite.ts`
    - **具体改法**：`dim` 缺省、非有限或 `≤ 0` 时读函数返回 `undefined`。`scaleStraightRgb` 只乘 R/G/B。单测覆盖：先合成再乘，与「基色先乘 k 再合成」不相等；`k = 1` 时缓冲区不变；形状 0 的纹素保持 0。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/canvas2d-renderer-tint.test.ts`

- [x] Task 2: 浏览器满档一烘
  - [x] SubTask 2.1: resolver 在 `dim > 0` 时走满档缓存
    - **目标文件**：`packages/framework/src/adapters/canvas2d/tint-blit-resolver.ts`、`packages/framework/tests/adapters/canvas2d-renderer-tint.test.ts`
    - **具体改法**：缓存键含量化 `dimStop`，不含斜坡 `dim`。未带 `dim` 的命令不得进这张缓存。断言两次不同 `dim`、相同 `dimStop` 只合成一次；绘制 `globalAlpha` 为 1；RGB 已乘 `1 − dimStop`，A 不动。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/canvas2d-renderer-tint.test.ts`

- [x] Task 3: 珠与底图命令改走 fx.dim
  - [x] SubTask 3.1: 两条 tint 臂停止把退让写成 `alpha`
    - **目标文件**：`games/beads/src/view/bead-render.ts`、`games/beads/src/view/play-page.ts`、`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：`dimMix > 0` 时 `fx = tintFxDim(原色, dimMix, FOCUS_DIM_MIX)`，复用槽的 `alpha` 复位为 `undefined`。`play-page.ts` 与 `motion.ts` 只改过时注释。飞行珠与矢量臂不写 `dim`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts tests/ux03-render-baseline.test.ts`
  - [x] SubTask 3.2: 把 S1 断言从 `alpha = 1 − FOCUS_DIM_MIX` 改成 spec §6 的 `dim` / `dimStop` / 无 `alpha` / 键数不涨
    - **目标文件**：`games/beads/tests/flow-audit-regressions.test.ts`、`games/beads/tests/ux03-render-baseline.test.ts`
    - **具体改法**：S5 默认帧同时断言无 `alpha`、无 `dim`。不改夹具、不削弱其余用例。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts tests/ux03-render-baseline.test.ts`

- [x] Task 4: 真机池位用 Sprite.color 乘暗
  - [x] SubTask 4.1: `accept` 按 spec §3 写颜色与透明度，图集键不变
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：池位自带一枚复用的 `Color`。有 `dim` 时 RGB 同字节、A=255、`UIOpacity`=255，等值不写。无 `dim` 时颜色恢复白，再走原来的 `cmd.alpha`。禁止 `new Color` 出现在每条 blit 上。若模拟器上珠缘发黑（预乘被再乘），停下回报，不要改回 `UIOpacity`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-audit-regressions.test.ts`

- [x] Task 5: 同步镜像与全量门禁
  - [x] SubTask 5.1: 同步后跑门禁；未选中金样变红则停
    - **目标文件**：`pnpm run framework:sync` 的镜像产物（见 spec §4）
    - **具体改法**：不手改镜像，不重抓金样。提交时排除 spec §4 列出的 `package.json` 与 5 个 `.meta`。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1
- Task 4 depends on Task 1
- Task 5 depends on Task 2, Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`

- [ ] `T-Fix-01` **[P1]** `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts:705-724` — spec §6 场景 4「真机池位不串味」零机械覆盖：载体 dim 腿（白回位 / 等值短路 / UIOpacity 钉 255）既无行为测试也无静态门；本仓对该 host 文件的既定守卫手段是 `blit-carrier-reuse.test.ts` 静态门（WXG-T-1112/1122 先例），但该文件未列入 spec §4 白名单 ⇒ 规划端缺口（同 K-242 / 白名单断言波及面教训族）。逻辑本身逐行核验正确，本单只补守卫，不改业务代码。
  - **目标文件**：`games/beads/tests/blit-carrier-reuse.test.ts`（仅追加静态门 describe，⛔ 改既有断言）；`production/specs/beads-focus-dim-multiply/spec.md`（§4 补列一行：`games/beads/tests/blit-carrier-reuse.test.ts`（T-Fix-01 授权，仅追加 WXG-T-1172 静态门），仿「执行期补列」先例注明日期与授权来源）
  - **修改要求**：追加 `describe('WXG-T-1172 Focus Dim 乘暗腿（静态门）')`，按既有 readFileSync 风格钉死：① 池位档案 `_poolColor: Color[]` / `_poolTint: number[]` 存在，且 `new Color(255, 255, 255, 255)` 只出现在池位创建段（push 处），`accept` 段内 ⛔ `new Color(`；② `const dim = tintFxDimRead(cmd.fx);` 与等值短路 `if (this._poolTint[slot] !== want)`，变更分支内 `col.set(want, want, want, 255)` + `sp.color = col`；③ 无 dim ⇒ `want` 回 255（白回位，跨帧不串味）；④ opacity 三元 `dim !== undefined ? 255 : …cmd.alpha…`（⛔ dim 系数写入 UIOpacity）。断言须对「未来修法变异」必红：临时删白回位或把 dim 写进 opacity 分支，静态门至少 1 例红（变异自证后还原，⛔ 变异入提交）。⛔ 触碰工作树中 WXG-T-1174 并发脏文件（`games/beads/package.json`、`tests/{idle-hint,onboarding,flow-audit-regressions}.test.ts`、`production/specs/beads-idle-hint/spec.md` 等），不暂存、不回滚、不混入提交。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/blit-carrier-reuse.test.ts tests/flow-audit-regressions.test.ts tests/ux03-render-baseline.test.ts && pnpm run typecheck && pnpm run verify`
