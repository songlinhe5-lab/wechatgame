# Stage D 25 关重绘生珠面 · Tasks

> **执行端启动指令（复制给 Cursor）**：
> 你是执行端 IDE，加载并严格遵循 `wxgame-handoff-exec` 技能。
> 交接包 = `production/specs/beads-stage-d-regen/`（先读 `spec.md` 全文，再按本文件顺序施工）。
> Base Commit = `2cc324bcf6361f2576c232db5d554314af1160d8`（`git diff 2cc324bcf..HEAD` 为盲审范围）。
> 硬约束：⛔ 只碰 spec §4 白名单；⛔ 未经用户逐批拍板禁止覆盖 `games/beads/design/levels/singles/*.json`；⛔ L1–L5 红线；每批完成跑「验证命令」并回报工具调用清单。

## T0 环境与真源自检

- [x] **完成（2026-12-18 · Cursor 执行端）**：HEAD=`5ddcdbc8`≥Base、`git status -s` 净（已还原 Cocos `information.json` 脏件）；`FIGMA /v1/me` 200 + `figma.mjs tree PBIK3Rbf…`；基线 `level-face-review`=`{"total":207,"warnLegibility":33}`；已读 `figma-bead-pipeline.md`、`prompt-tier-spec` §1/§4、K-227/229/232–236/238/239。

- 目标文件：无（只读）
- 改法：核对 `git rev-parse HEAD` ≥ Base Commit 且工作树干净；`FIGMA_API_KEY` 可用（REST 列一次文件树）；读 `figma-use` + `figma-generate-design` 技能与 `games/beads/design/ai-workflows/figma-bead-pipeline.md`；读 `prompt-tier-spec.md` §1/§4 与 `knowledge/lessons/toolchain-bead.md` 的 K-227/229/232–236/238/239。
- 验证命令：`git status -s` 干净；`node tools/scripts/level-face-review.mjs` 输出基线 `{"total":207,...,"warnLegibility":33}`；任一不满足 ⇒ 停下回报，不开工。

## T1 D1 批生图（非全错·小盘 5 关：L00001/L00002/L00004/L00022/L00024）

- [x] **完成（2026-12-18）**：定稿候选见 `candidates/D1-lock.json`（`L00022`/`L00024` 各重出 1 次 v2）；五关 A1–A4 全 PASS、`pattern-legibility` 全 OK、`fgComponents=1`；归档于 `levels-struct-regen-20261218/candidates/`。

- 目标文件：`games/beads/design/art/proposals/levels-struct-regen-20261218/candidates/<uid>.*`（PNG/stats/断言 JSON）
- 改法：逐关按 spec §3.2 写 Prompt（主题/盘径/档位不变；**主色 ≤45% 必须显式写死色区占比**；D1 全批 C=4 主体过大 ⇒ 按 K-234/235 补远族色 + 物理分区整片双色）→ `generate_vector_illustration` → `get_screenshot` → `figma-to-bead.py --target-n <N>` → 四断言 A1–A4（§3.4）→ 不过重出（每关 ≤2 次，再不过记 `blocked`）。
- 验证命令：`python3 games/beads/design/ai-workflows/level-art-preflight.py`（cellmode=mode + notrim=1）读数入 stats；断言脚本逐关输出 `A1..A4 PASS`；`fgComponents==1`、`islandRatio`/`colorAdjacency` 落 §4 档。

## T2 D2 批生图（非全错·中大盘 5 关：L00035/L00042/L00051/L00058/L00064）

- [x] **完成（2026-12-18）**：定稿 `candidates/D2-lock.json`（`L00035`/`L00058` v2，`L00064` v3 各多 1 轮）；五关 A1–A4 全 PASS、`legibility` 全 OK；`L00064` v1/v2 已归档未采用。

- 同 T1。重点：`L00035` 海龟 share=0.50 恰卡线——龟壳主色必须副色甲片带切分（K-235 整片双色）；`L00042` 孔雀 0.68 为最重灾区，尾屏按羽支多色分区；`L00064` 曲奇 0.52 巧克力豆母体拆双色区。
- 验证命令：同 T1；另跑 A3 前用 `python3` 复算 `m ≤ floor(N/2)`（K-236 固定点下界 = 2m−N 必须 = 0）。

## T3 D3 批生图（正位独豆·第一章组 5 关：L00003/L00017/L00028/L00030/L00033）

- 同 T1。重点：**点缀全部改 ≥3 珠簇/2×2 块**（星星 L00003 三颗独豆色2、小狼 L00028 三处色7 点缀——Prompt 写死簇数与厚度，K-229 先存在于母版）；`L00003` share=0.46 顺带压回 ≤0.45。
- 验证命令：同 T1 + A1 逐颗核对旧独豆坐标位（`(14,19)(16,8)(21,17)` 等）在新盘无对应孤点。

## T4 D4 批生图（正位独豆·中期组 5 关：L00044/L00062/L00111/L00126/L00168）

- 同 T1。重点：`L00044` 企鹅 share=0.49 与 `L00168` 时钟 0.44 贴线，主色分区双约束；`L00062` 马卡龙×2、`L00111` 小汽车×2 独豆改簇。
- 验证命令：同 T1。

## T5 D5 批生图（正位独豆·恐龙/后期组 5 关：L00133/L00135/L00144/L00188/L00208）

- 同 T1。重点：**`L00133/L00135/L00144` 为 demo 色板关**——不写 `palette` 字段、pattern 用实际 demo 索引字符（`L00121` 先例）；字母码（G/C）候选须映射回 demo 索引再入 stats；`L00188` 琥珀×3、`L00133` 翼龙×2 点缀改簇。
- 验证命令：同 T1 + demo 索引映射核对（候选字符集 ⊆ 该关原字符集）。

## T6 contact-sheet 预审与用户拍板（硬门）

- 目标文件：`.../levels-struct-regen-20261218/contact-sheet.html` + `README.md`
- 改法：汇总 25 关候选（逐关 N/C/share/A1–A4/新旧并排图）出离线预审页；同步审阅页供用户整体拍板；**等待用户导出拍板 JSON 并确认**，未拍板关保持候选态。
- 验证命令：`node tools/scripts/level-face-review.mjs` 可刷新；contact-sheet 离线打开可筛选；blocked 关单列申报。

## T7 拍板后写盘与收口（逐批执行）

- 目标文件：25 关 `singles/*.json`、`levels-data.ts`×2、`face-review.json`、夹具两件套
- 改法：采用关按候选 `stats.pattern` 写盘 → `derangeCell(flat,'full')` 生成 `misplaced`（M=N/F=0/K-222）→ A4 兜底（Stage C 换色管线清 misplaced 独豆）→ `beads-bot --patch` 重定价 → 门禁⑥ DI 全池唯一核对 → 门禁⑫ 跃迁核对（贴 2.0× 边界的关挑候选）→ sync → 夹具重录 → 台账 25 关置 `refined` + Stage D 备注。
- 验证命令：`node --experimental-transform-types --import=./games/beads/design/forensics/g3/g3-hooks.mjs tools/scripts/beads-bot.ts <single.json> --patch`（`cleared=true/blockers=[]`）；`pnpm run levels:sync && pnpm run framework:sync`；`pnpm run levels:check` OK；`pnpm --filter @wxgame/beads exec vitest run tests/misplaced-assembler.test.ts tests/difficulty.test.ts tests/powerups-account.test.ts`。

## T8 终验与交付

- 改法：全库扫描三类清零（①正位独豆=0、①错豆独豆=0、③非全错豆=0）；`pnpm run verify` 27/27；`check:tasks`/`check:links`；台账回填 WXG-T-1327；commit + push 并以 `git ls-remote` + `git reflog show origin/develop` 取证回传。
- 验证命令：`pnpm run verify`；审计脚本逐类输出计数 = 0。

## Review Fix Queue

（占位：盲审端 `wxgame-handoff-review` 追加 `T-Fix-01..N`）
