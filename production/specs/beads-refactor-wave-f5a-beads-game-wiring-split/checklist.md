# Checklist: Wave F5a · `game/beads-game.ts` 构造装配体迁出 `wiring/` 装配器

> 关联：`production/specs/beads-refactor-wave-f5a-beads-game-wiring-split/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1408`

## 1. 契约与白名单
- [x] 全部新增与修改严格落在 `spec.md §4` 硬白名单内（7 装配器 + 宿主 + 镜像 `.ts` + `tasks/checklist.md`）；未生成 / 暂存任何 `.meta`（`cocos/assets/.../wiring/*.meta` 为编辑器自动产生，未入库）
- [x] **上下文读取预算声明**已列明（≈ 28k tok，分段读构造区）
- [x] **零修改 `games/beads/tests/**`**；`BeadsGame` 公共成员与构造签名 100% 向后兼容
- [x] 宿主 **2,115L（`wc -l`）/ 2,116L（`check:split-candidates` 计法，含末尾空行）/ 32,911 tok**（两口径均 ≤2,120L / ≤35,000 tok）；构造函数 **83L**（L682–L764，≤120L）；未把 `<1,000L` 当作本单门禁
- [x] 7 装配器均 ≤ §3.1 上限（实测行 / tok）：`rank-snapshot-wiring.ts` 324L / 4,347（限 430 / 6,300）；`core-systems-wiring.ts` 407L / 5,714（限 430 / 6,300）；`input-powerup-crash-wiring.ts` 213L / 2,586（限 260 / 3,600）；`flow-panels-hosts.ts` 284L / 4,320（限 330 / 5,200）；`board-step-hosts.ts` 285L / 4,380（限 340 / 5,400）；`boot-state-hosts.ts` 249L / 5,668（限 300 / 6,800）；`lifecycle-progression-hosts.ts` 149L / 3,075（限 200 / 3,800）；**无超限细分**
- [x] 各装配器自声明窄接口；构造内唯一新增 `as unknown as`（宿主 L688 `const w = this as unknown as BeadsGameWiring;`）；既有 `_emit` 的 `as unknown as` 原样保留（宿主 L2039，未改）
- [x] 装配器只返回对象、零互引、零反引宿主、零新增 barrel、零 view runtime 边；tuning 全部直连 `../../../config/tuning/<子件>.js`
- [x] §3.3 静态门字符串仍只在宿主原位置（`levelIdentityKeys(` 2 处、`lastPlayedKey:` 2 处；wiring 内零命中）
- [x] **偏差登记（规划端已追认 · 2026-12-24）**：构造装配体迁出后，仅被 wiring 窄接口引用的私有成员类内读点归零，触发 `noUnusedLocals` 226 处 TS6133；执行端于 2026-12-23 Trae 会话 `AskUserQuestion` 提问「宿主 226 个 TS6133（私有成员仅被 wiring 窄接口引用）如何解？」，用户选择「编译期锚点方法（推荐）」（选项说明：新增仅编译期引用锚、永不调用、零运行时足迹、保 `private`、不碰 §5，需在 checklist §1 登记理由供盲审）。据此在宿主新增 `private static __f5aWiringAnchor(g: BeadsGame)`（`#region f5a-wiring-anchor`，238 个成员，永不调用；锚声明前置 `// @ts-ignore TS6133` 抑制本锚自身零调用告警）。构造函数仅保留规格允许的唯一 `as unknown as`，无其他新增语句。未改字段可见性（保 `private`）、未改 tsconfig。spec §3.2 正文已追记为第 5 条（2026-12-23 返工轮，见 §8）。**2026-12-24 规划端追认现状**：保留锚与 `@ts-ignore`，公共面不变，字段继续 `private`（spec §3.2 第 6 条）。

## 2. 工程红线（L1–L5 与热路径零分配）
- [x] L1：未手工编辑、伪造或暂存 `.scene` / `.prefab` / `.meta`
- [x] L3/L4：无 `import 'cc'`、无 `Math.random()`、无裸 hex
- [x] 构造期一次性分配；零每帧分配变化

## 3. 测试覆盖与全仓门禁
- [x] 定向 10 套件全绿（**10 files / 211 passed / 1 存量 skipped**），`ui-golden` 15/15 零漂移
- [x] `pnpm run typecheck`（0 error）、`pnpm run check:arch`（OK，2 WARN）、`pnpm run check:es5spread`（OK）、`pnpm run framework:sync:check`（一致）通过；`cocos:check` 通过
- [x] `pnpm run verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；`BeadsGame.constructor` 退出 `R-7-long-function` 观察汇总（R-7 计数 50 → 51，因 `buildSnapshotSource` 按原区间原样迁出为 155L；观察项不阻断）
- [x] 白名单外存量/环境红只报不修（`K-243`）

## 4. 提交纪律
- [x] 未提前修改 `production/TASKS.md` 或 `production/TASKS-DETAIL.md`
- [x] 提交前核对 `git diff --cached --stat`，仅含白名单文件 + 镜像 `.ts`（`K-045`，零他单文件）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行，执行端请留空勿勾）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1408` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1408` 已执行并记录沉淀统计（一轮与二轮均为：活跃 267 / 新补号 0 / 归档 0 / nextId 271；写入：无）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证

## 6. 盲审结论（2026-12-23 · 一轮）
- **总体结论**：CONCERNS（零 P0/P1，2 条非阻断 P2）
- 宿主实测 **2,115L / 32,889 tok**（`check:split-candidates` 计 2,116L，仍 ≤2,120）；构造 **84L**；7 装配器均在上限内；构造内唯一新增 `as unknown as`；定向 10 套件 **211 passed / 1 skipped**，`ui-golden` 15/15；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**；`beads-game.ts` 仍留拆分候选属本单预期。
- P2-1：宿主新增永不调用的 `private static __f5aWiringAnchor` 与构造内 `void BeadsGame.__f5aWiringAnchor`。规格正文未列该编译期引用锚；checklist 自称用户拍板，本轮 Cursor 转录未见对应原话。字段仍为 `private`，公共面未改。
- P2-2：checklist 写宿主 2,116L，`wc -l` 实测 2,115L；两口径均未越门。

## 7. 盲审结论（2026-12-23 · 二轮）
- **总体结论**：CONCERNS（零 P0/P1，1 条非阻断 P2）
- 收敛提交 `3a1fd0607`：构造已去掉 `void BeadsGame.__f5aWiringAnchor`，现仅保留规格允许的唯一 `as unknown as`（L688）；构造复测 **83L**（L682–L764）；宿主 **2,115L（`wc -l`）/ 2,116L（`check:split-candidates`）/ 32,911 tok**。定向 10 套件 **211 passed / 1 skipped**，`ui-golden` 15/15；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**。
- 一轮 P2-2（行数口径）已闭合：checklist 现记双口径，与本轮实测一致。
- P2-1（维持并扩记）：`private static __f5aWiringAnchor` 仍在宿主，规格 §3.2 正文未追记；锚声明前新增 `// @ts-ignore TS6133`。checklist 改记 Trae `AskUserQuestion` 原话并自标「待规划端追认」；本轮 Cursor 转录与 `memory/` 仍无法独立核对该原话。字段仍为 `private`，公共面未改。

## 8. P2-1 执行端返工记录（2026-12-23 · Qoder）

- **spec §3.2 正文已追记第 5 条**：编译期引用锚的缘起（226 处 TS6133）、形态（`private static`、永不调用、零运行时足迹、无 `void` 引用）、`// @ts-ignore TS6133` 前置的抑制范围（仅本锚自身零调用告警），并写明与 §3.2-2 擦除禁令、§5 可见性约束的不冲突关系。
- **代码零改动**：锚本体、`@ts-ignore`、字段可见性、构造函数均维持二轮收敛提交 `3a1fd0607` 现状（P2 描述属实且非阻断，用户裁定方案不变）。
- **原话核对口径不变**（`K-051`）：裁定出处仍只有执行端 Trae 会话登记，Cursor 转录与 `memory/`（当日无日记文件）本轮仍无法独立核对；追认权维持归盲审端，本记录不自行销项。

## 9. 规划端追认（2026-12-24）

- 用户拍板选项：追认现状，保留编译期引用锚与 `@ts-ignore TS6133`。
- spec §3.2 已补第 6 条；§1 偏差登记改为「规划端已追认」。
- 代码零改动。`<1,000L` 非纯搬迁推迟出 Batch 4。


## 10. 盲审结论（2026-12-24 · 三轮）
- **总体结论**：CONCERNS（零 P0/P1）。P2-1 **销项**。另记 2 条新 P2，均不阻断。
- **审阅范围**：`033a1fb7a..c2e98bc6f`，含返工 `1b639596c`、`.meta` 入库 `c50b1e54c`、规划端追认 `c2e98bc6f`。`games/` `packages/` `tools/` 下非 `.meta` 源码 diff 为空，相对二轮收敛提交 `3a1fd0607` 零代码改动。
- **复测**：宿主 2,115L。构造仍只有 L688 一处新增 `as unknown as`，`_emit` L2039 原样。锚 `private static __f5aWiringAnchor` 在 L2073–2107，引用 238 个成员，零调用点。构造内没有 `void` 引用。`@ts-ignore TS6133` 在 L2072。定向 17 套件（F5a 10 + F5b 10 + `positive-iaa`，去重）**389 passed / 1 skipped**，`ui-golden` 15/15。`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**，WARN 是 `check:split-candidates` 的 `beads-game.ts` 2116L，属预期。
- **P2-1 销项**：spec §3.2-5 与锚的实际形态逐项相符。规划端已在 `c2e98bc6f` 写入 §3.2-6，记录 2026-12-24 用户拍板追认现状。盲审端确认锚零运行时足迹、字段仍为 `private`、没有新增擦除，**同意追认**。
- **新 P2-A**：spec §3.2-5 写锚只收「仅被 wiring 引用的私有成员」。抽检发现锚里还有 30 多个公共成员，例如 `palette`、`requestRevive`、`openLevelRank`、`hitBoardCellAt`。公共成员不会触发 TS6133，这些条目没有作用。238 个条目也多于 226 处告警。不影响运行时，建议后续改宿主时精简到私有成员。
- **新 P2-B**：本单 checklist/spec 用 `K-051` 指代「原话无法独立核对」。`K-051` 的原意是「规格数值落码后必须差分复算」，引用不对口。后续登记时应改用正确条目或不引用。
- **`.meta`（`c50b1e54c`）**：`wiring/` 下 7 件 + 目录 1 件，属编辑器签发后单独入库，先例见 `f1be243bd`、`6d3bb7f28`。不算手造 `.meta`，L1 不破。
