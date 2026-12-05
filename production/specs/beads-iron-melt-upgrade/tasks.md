# Tasks: Beads 烫豆演出「熔融感知」升级（方案 A）

> 关联 Spec：`production/specs/beads-iron-melt-upgrade/spec.md` ｜ Task ID：`WXG-T-1177`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-iron-melt-upgrade/`：
1. 完整阅读 `production/specs/beads-iron-melt-upgrade/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（K-042/046/110/117/167/243）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 本单硬不变式：静态帧与定型帧命令流逐字节 = 改前 ⇒ ui-golden 11 帧零重抓零漂移、seal 零改动；若实测漂移 ⇒ 停下回报，⛔ 擅自重抓夹具。
5. 按依赖顺序逐项完成 `## Tasks`（先红后绿），每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。存量/环境红只报不修（K-243）。
```

## Tasks

- [ ] Task 1: 先红——扩展退役门式断言（⛔ 不削弱既有断言）
  - [ ] SubTask 1.1: 在命令层 describe 内新增 spec §6 S1/S3/S4 断言
    - **目标文件**：`games/beads/tests/iron-finale.test.ts`
    - **具体改法**：按 spec §6 逐条落断言——① t=700ms 取 0<fuseP<1 格：forceVector 臂 hole-role circle 半径 ∈(0, 基线 r) 且两帧单调递减；tint 臂该格恰 2 blit（holed+holeless mask id）且 alpha∈(0,1)、和=1±1e-9；② fuseP=0.5 格 size > 定型 size（鼓胀）；③ 段2 蒸汽 circle 枚数 ∈(0, IRON_STEAM_COUNT]、同快照两次 build 逐字节相同；④ p3=0.5 光泽 polygon（woodSheen）+ 揭纸 rect（位移≠0、α<0.22）；⑤ 定型帧负断言（无双 blit/蒸汽/光泽/揭纸）；⑥ D1 无鼓胀/蒸汽/光泽/揭纸、孔渐缩保留；⑦ melt:undefined 与不传 drawFilledBead 输出逐字节相同（判别力自证）。多帧对比夹具逐步浅拷 `{ ...snapshot }`（快照复用对象判例）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts`（**预期新断言红**，记录红输出；既有断言必须仍绿）

- [ ] Task 2: 常量 + melt 连续熔度通道
  - [ ] SubTask 2.1: 新增 7 个表现层常量
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：按 spec §3.1 逐字新增 `IRON_BULGE_PX/IRON_SHEEN_ALPHA/IRON_STEAM_COUNT/IRON_STEAM_CYCLES/IRON_STEAM_RISE_PX/IRON_STEAM_R_PX/IRON_PEEL_DRIFT_PX`（含注释）；既有 IRON_* 逐字不动；`tuning.ts` 已有 `export *` ⇒ 不改。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 2.2: `FilledBeadOptions.melt` + 双臂实现
    - **目标文件**：`games/beads/src/view/bead-render.ts`
    - **具体改法**：按 spec §3.2——选项声明 + 矢量臂 hole-role 条件跳过改连续缩径（circle 分支局部算 r，⛔ 原地写 layer）+ tint 臂 0<melt<1 双 blit α 交叉淡变（holed 先、holeless 后，fx 同值，alpha 用毕复位 undefined；holed mask 缺失降级单 blit）；melt undefined/≤0/≥1 逐字节 = 今日。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts tests/bead-size-tier.test.ts tests/bead-tint-arm.test.ts tests/bead-style-settings.test.ts tests/bead-style-seal.test.ts`

- [ ] Task 3: play-page 五要素接线
  - [ ] SubTask 3.1: melt 接线 + 鼓胀 + 蒸汽 + 光泽 + 揭纸
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **具体改法**：按 spec §3.3 逐条——draft 复位段加 `draft.melt = undefined`、fuseP>0 分支加 `draft.melt = fuseP`；size 式加过冲项（fuseP<1 且非 D1）；段2 锋线后蒸汽循环（投影锚点公式、life/α/r 全确定性、纯标量零分配）；段3 揭纸 rect（α 衰减 + 右上位移）→ 光泽带（ironBandQuad 复用、woodSheen）→ 星屑（既有不动）；α≤0.005 跳过；D1 全关。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/iron-finale.test.ts tests/ux03-render-baseline.test.ts tests/flow-audit-regressions.test.ts tests/scene-vfx.test.ts tests/confetti.test.ts tests/snapshot-shards.test.ts`（Task 1 新断言转绿，守卫零改动全绿）

- [ ] Task 4: 文档对齐
  - [ ] SubTask 4.1: ux-spec v1.61 + CHANGELOG
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/ux/CHANGELOG-ux-spec.md`
    - **具体改法**：头注版本 v1.60→v1.61（任务号 WXG-T-1177，旧版链下移一格）；§5「过关庆祝」行段2 追加「孔渐缩（melt 连续熔度）+ 鼓胀过冲 IRON_BULGE_PX + 蒸汽 IRON_STEAM_COUNT 枚」、段3 追加「光泽扫带 IRON_SHEEN_ALPHA + 揭纸右上滑出 IRON_PEEL_DRIFT_PX」注记（⛔ 不改时序/音震/快进列）；CHANGELOG 追加 v1.61 条（含用户原话与行业案例出处、方案 C 远期预留指针 spec §7）。
    - **验证命令**：`pnpm run check:links`

- [ ] Task 5: 镜像 + 全量门禁 + 零漂移核验
  - [ ] SubTask 5.1: 同步镜像
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（仅经脚本）
    - **具体改法**：`pnpm run framework:sync`（⛔ 手改镜像）
    - **验证命令**：`pnpm run framework:sync:check`
  - [ ] SubTask 5.2: 全量门禁 + 金样零重抓核验
    - **目标文件**：不适用（只跑门禁）
    - **具体改法**：确认 `ui-golden.json` 与 seal 夹具 `git diff` 为空；全部守卫零改动全绿。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify && pnpm run check:links && pnpm run check:tasks`

## Task Dependencies

- Task 1 先行（先红后绿）；Task 2 depends on Task 1；Task 3 depends on Task 2；Task 4 可与 Task 2/3 并行；Task 5 depends on Task 2, 3, 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`