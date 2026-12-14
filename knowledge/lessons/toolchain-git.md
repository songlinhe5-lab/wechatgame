# lessons · `toolchain-git` 分片（标签 `工具链Git`）

> `工具链` 片越 ctx B 门（8000 tok，WXG-T-235 沉淀批 8411）⇒ 按 `knowledge/INDEX.md` §4
> 「该标签内部再切」取向，把**版本控制 / 钩子 / 提交信息**类条目（K-001/031/048/093）子切为
> `工具链Git` 新标签新片；条目正文逐字节搬运，仅行内标签换名。
> WXG-T-1145 收尾批二次再切：本片再余 270 tok ⇒ **门禁装置 / 提交钩子 / 索引自指**类
> （K-001 / K-031 / K-048 / K-093 / K-136 / K-180 / K-181）另入 `toolchain-gate.md`（标签 `工具链门禁`）；**git 命令语义与仓库状态**类留本片。
> ⛔ 本片**不新增任何豁免**（判例 WXG-T-041 + K-025「特殊豁免要早删」）。
> 引用只写 **K-0NN**；口径正本见 `knowledge/INDEX.md` §1–§4。

## 工具链Git

- **[工具链Git][K-159] `git commit` / `git push` 的输出接 `head`、`tail` 会被 SIGPIPE 中断，留下「索引已暂存、HEAD 未动」的半态**（来源 WXG-T-349 / commit f4923f1，2026-10-22）
  现象：只想看提交输出的前几行，跑 `git commit -F msg.txt | head -6` ⇒ **提交根本没发生**：`git show HEAD` 仍是上一笔，`git status --short` 却显示 4 件已暂存。长得像「钩子拦了」或「静默失败」，实际是 `head` 读够 6 行就退出，git 往已关闭的管道写下一行时收到 SIGPIPE 被杀。
  根因：SIGPIPE 默认终止进程；`git commit` 在打钩子输出与摘要的中途被杀 ⇒ 对象可能已建、ref 未移动，比「提前失败」更难判读（同一条命令里只有写副作用的那一步会被杀，`git log | head` 无损）。
  规避：① 要截断就**先重定向到文件**（`git commit -F msg.txt > out.txt 2>&1`），再对那个文件 `grep`/`tail`；② 硬规则：**有副作用的 git 命令（commit / push / tag）一律不接管道截断器**，只读命令才可；③ 事后判「到底提上没有」只认 `git log -1 --format=%h` + `git status --short`（索引是否空），⛔ 靠管道里的输出行数推定。
  判例引用：K-045（提交 = 索引全集，半态的另一面）、K-142（推送取证认 `ls-remote` + `reflog`，同属「不靠界面残留推定终态」）、K-010（沙箱管道怪象——机制不同：那条是假阴性输出，本条是进程被信号终止）。
  追记（2026-10-23，WXG-T-359 · **同族反向：副作用已经发生，脚本却在之后抛错，看着像「被拦下」**）：原子提交脚本把 `execFileSync('git', ['commit', '-F', msg], { stdio: 'inherit' })` 套进一个统一包装（内部顺手做 `.replace(/\r/g, '')` 归一化）⇒ Node 在 `stdio: 'inherit'` 下**返回 null**，包装随即抛 `TypeError: Cannot read properties of null`，脚本退出码 **1**。而 `git commit` 早已跑完全部钩子并落出提交：`git log -1` 有新 hash、`git status` 索引已空。本批连踩两次（两次都真提交成功），若当成「门禁拦下」再重跑一次，就会在同一台账上叠出两笔只改自己读数的噪声提交。规避：① **有副作用的调用不套返回值加工**（另写一个不做加工的 `raw()` 专供 commit/push，或调用后立刻 `git log -1 --format=%h` 复测再决定是否重跑）；② 脚本断言段与提交段之间加「HEAD 是否已前进」的门 ⇒ 重跑幂等；③ 判「到底提上没有」的口径不变（本条 ③：`git log -1` + `git status --short`），⛔ 以脚本退出码推定。同型坑：包装函数会**摧毁被检属性** —— 本批同一脚本里用「统一去 CR」的取回函数去断言 HEAD 的 CR 计数，结果永远得 0（假绿），须留 `raw` 与归一化两条通道。

- **[工具链Git][K-168] 查「某个字段的值被谁改过」⛔ 拿 `git log -S` 搜键名（pickaxe 数的是出现次数 ⇒ 同行换值不命中，会得到假的「从未改过」），须改 `-G` 正则或搜旧值**（来源 WXG-T-375 / commit 2b03de4，2026-10-24）
  现象：金样本夹具里记录「这批从哪个提交复取」的锚字段被从旧值改成了另一个旧 hash，想查是谁改的。先跑 `git log -S"capturedFrom" -- <夹具>` ⇒ **只列 1 笔**（该键首次引入的那一笔），真凶完全不出现，看上去像「锚字段自入库以来从未被动」；本批据此误判过一次，换 `git show <可疑 rev> -- <夹具>` 直读 diff 才看到同一行 `-…"df2eeee…"` / `+…"dc60d54…"`。
  根因：`-S` 的判据是**目标串在该文件版本两侧的「出现次数差」**（pickaxe），不是「该行内容变过」⇒ 同行只换值时键名计数不变，天然不命中；`-G` 则是对 diff 文本做正则匹配，行有增删即命中，两者不可互替。
  规避/做法：按问题分三档选口径（本批在同一文件上实跑对照）——① 问「这个键何时引入/删除」→ `-S"<键名>"`；② 问「这一行的值被谁改过」→ `-G'<键名正则>'`（实测命中 11 笔，含真凶与本批收口笔）或 `-S"<旧值>"`（搜值而非搜键 ⇒ 删除侧计数下降即命中，实测命中 2 笔且含真凶）；③ **空结果 / 少结果不得直接当结论**，必须换一条不同判据复核（两条口径给同一个答案才叫证据）；生成物里的 provenance / 时间戳 / 来源锚这类「同行换值」字段一律走 ②。
  判例引用：`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 的 `capturedFrom`（356 批 `3611904` 起失真、WXG-T-375 批 `2b03de4` 改回真实基）、登记正本 `docs/architecture/ui-architecture-beads.md §12`；同族 K-096（把当日推测当永久事实）、K-051（推论须差分复算）、K-159（同页：git 命令的半态与取证口径）。

- **[工具链Git][K-178] `.gitignore` 的目录型规则（带尾斜杠）不匹配同名软链 ⇒ 隔离工作树里软链的 `node_modules` 漏成未跟踪**（来源 WXG-T-412，2026-10-26）
  现象：按 `using-git-worktrees` 建隔离工作树后把主仓依赖软链进来，树内 `git status --porcelain` 立刻露出 4 条 `?? node_modules` / `?? packages/framework/node_modules` / `?? games/{beads,breakout}/node_modules`；同一 `.gitignore` 在主仓跑却干净 ⇒ 看上去像「worktree 不继承忽略规则」（其实继承了）。
  根因：`node_modules/` 是**目录型规则**，git 匹配时要求该路径自身是目录；软链在 git 眼里是 symlink 而非 dir ⇒ 规则不命中。主仓里 `node_modules` 恰是真目录，所以这条自建仓就在的规则一直没被软链场景考验过。
  规避/做法：① 给「可能是软链」的路径写忽略一律用**无尾斜杠**形式（`node_modules` 同覆盖目录与软链，代价仅「也匹配同名普通文件」）；② 定性靠最小 repo 差分而⛔不在 worktree 现场猜：`git init` 空仓 + `mkdir real` + `ln -s real node_modules`，把两种写法各跑一次 `git status --porcelain` ⇒ 带斜杠那条列出 `?? node_modules`、无斜杠那条不列，一次坐实；③ 反向坑同批出现：目录型规则用 `git check-ignore -v <路径>` 能看到**命中哪一行**，⛔ 只凭 `-q` 的退出码下结论——本会话据此误判 `.worktrees/`「未被忽略」并加了重复规则，实测 `check-ignore -v .worktrees/x` = 命中 `.gitignore:129:.worktrees/`（WXG-T-160 `76392174`，2026-09-18 已入库），重复块已撤。
  让位注（2026-10-26 同日）：本仓那条**无斜杠写法的入库者是对方 WXG-T-411 批**（`467aa574`，注释亦标「WXG-T-411 用最小 repo 复现」）⇒ 本会话（WXG-T-412）rebase 时撤下自己那版，不占第二次 diff，判据面只留本条。同批教训：并发会话会与你独立找到同一个根因，**先 grep 再写**（K-046 的精神同样适用于修法）。
  判例引用：K-058（同族另一向：走盘生成器不读 `.gitignore`，排除面要看生成器枚举）、K-168（同一问题必须换第二条口径复核才叫证据）、K-179（同一批 rebase 撞出的标记残留）；正本 `memory/MEMORY.md` §项目约定「会话隔离工作树」。


- **[工具链Git][K-179] 解完 merge ≠ 解对：冲突标记能整块提交入库，本仓五道门无一拦**（来源 WXG-T-412，2026-10-26）
  现象：`origin/develop` 的 `467aa574`（提交信息 `wip: merge resolution done`）里 `production/TASKS.md` 第 5–9 行仍是 `<<<<<<< HEAD` / `=======` / `>>>>>>> f871ad88` 三段标记，中间夹着**两条各 49,203 字符的重复头注行**；`SequenceMatcher` 实测两条只差「411/412」与「410/411」两个数字 ⇒ 删一条不丢内容。该笔已推送成功，下一会话直到 rebase 才撞见。
  根因：pre-commit 五道门（`check:secrets` / `check:links` / `check:plugins` / `check:mcp` / `check-tasks --staged`）判的都是结构面（列数、配对、头注号、锚点），**没有任何一腿 grep 冲突标记**；而 `check-tasks` 头注判据按 `当前已分配至` 取命中值，重复行与标记活在「一条合法头注的两侧」，F 项照样绿。
  规避/做法：① 解完冲突、提交前跑一次 `git grep -nE '^(<<<<<<< |>>>>>>> )' -- .`（一条命令、零判据漂移）；② 接手他人留下的冲突面时先做**字符差分**再决定删哪条，⛔ 凭「看起来一样」删行；③ 机械门已落地（WXG-T-415，2026-10-26）：`check-secrets.mjs` 的 `CONTENT_RULES` 加 `CONFLICT-MARKER` 一腿，判据 = **行首** 7 个 `<` 或 `>`（`=` 那一段刻意不查——markdown setext 标题的下划线正是行首一串 `=`，查它就是把门禁变成噪声源；而未解冲突必然成对带 `<<<<<<<` 与 `>>>>>>>`，任一条命中即可拦下）⇒ 复用该脚本既有扫描面与 pre-commit ⓪ / `verify` / CI 三处接线，零新脚本、零改钩子；负样本复取 = 拿事故原文 `467aa574:production/TASKS.md` 喂 `--root` 桩，实测 FAIL 命中 L5。
  判例引用：K-045（共享工作树协作损伤谱系，本条属「他人解冲突解不净」那一面）、K-168（同一问题换第二条口径）、K-181（补这条腿时发现它自己的自测也没挂档）；正本 `production/TASKS-DETAIL.md` `## WXG-T-412` §4/§6/§7、`## WXG-T-415`。

- **[工具链Git][K-182] 合并时按「保留一侧」整块解台账 ⇒ 已入库的主表行与详情节一起消失，头注却留着；门禁只在「提交窗口署号」事后报警**（来源 WXG-T-416，2026-10-26）
  现象：`3bae99b1`（对方）与 `2c0a31df`（我）合并成 `e8a386ea` 后，`production/TASKS.md` 里的 `WXG-T-415` **主表行消失**、`TASKS-DETAIL.md` 里的 `## WXG-T-415` **整节消失**，但同一文件第 5 行头注「已分配至 415 / 下一 416」还在 ⇒ 同一文件两半各取一侧；下一会话建树跑 `check:tasks` 才被 I 项（最近 40 笔提交署号须在册）报出，此时已推送。
  根因：台账是**追加型长行文档**，冲突解决没有「两边都保」的机械判据，一次 `--ours / --theirs` 就整块丢；而 `check:tasks` 的 C 项只判「主表行 → 详情节」方向，B 项判行连续、F 项判头注数字，**「行消失了」不在任何一项的判据面**。
  规避/做法：① 台账冲突一律「两边行都保、按号排序」，⛔ 不用整块 `--ours / --theirs`（WXG-T-412 的机械解冲突脚本是现成样板）；② 合并后立刻对近期号逐号核 `git show <merge>:production/TASKS.md | grep -c '^| WXG-T-<号>'` 并跑 `check:tasks`（本轮它是唯一报警器）；③ 确实丢了就用 `git show <原提交>:<文件>` **逐字节回灌**，⛔ 凭记忆重写。
  判例引用：K-045（共享工作树协作损伤谱系）、K-137（他人半成品只披露不代填）、K-046（领号认工作树）；正本 `production/TASKS-DETAIL.md` `## WXG-T-416` §1/§4/§7。

- **[工具链Git][K-262] `git rebase --continue` 误报「您必须编辑所有的合并冲突」而 `git ls-files -u` 已空 ⇒ 手动 `git commit -C <pick 哈希>` 补上提交再 continue 收尾**（来源 WXG-T-1272 / commit `97af881b`，2026-12-14）
  现象：解完 `ctx/` 冲突并 `git add` 后，`git status` 明示「所有冲突已解决：运行 git rebase --continue」，但 `--continue` 反复报「您必须编辑所有的合并冲突」；`git ls-files -u` 与 `git diff --diff-filter=U` 均为空，`git update-index --refresh` 亦无效。
  根因：未完全确诊；表征是 sequencer 的冲突判定与索引实际状态脱钩（本仓 rebase 提交会触发 pre-commit 钩子重建 ctx 产物并重新暂存，疑与此改写索引时序有关）。
  规避/做法：① 先自证索引干净：`git ls-files -u` 空 + `git diff --cached --stat` 有预期改动 ⇒ 冲突确已解完；② 绕过法 = **直接 `git commit -C <原 pick 哈希>`**（复用原信息、钩子照跑），随后 `git rebase --continue` 即识别 pick 完成并收尾；③ ⛔ 别 `rebase --abort` 重来——工作树里已解决的合成就没了；④ 收尾后照例 `git status -sb` + 推送双取证（K-142）。同域 K-182（台账合并判据）。

- **[工具链Git][K-265] 远端 develop 被并行会话快进后直接 push 退化全量包（~3.5GB / 36min 仅 19%）：先 `git fetch` 再 push = 增量 9s；被杀 push 留 `tmp_pack_*` 直接 rm**（来源 WXG-T-1270，2026-12-14）
  现象：worktree 返工分支（远端 tip 后仅 1 提交）push 时上传 20367 对象（36 分钟 Writing objects 19% 未完成，远端始终无该分支）；`git ls-remote origin develop` 实测远端 develop 已被并行会话快进 4 提交（`a192a5d0`），而本地 `refs/remotes/origin/develop` 仍停在旧 tip（`a375cea6`）。
  根因：push 协商需要本地**持有**远端 advertisement 各 ref 的 tip 对象才能发有效 have 建 thin-pack 基线；本地认知落后（未 fetch）⇒ have 全部落空 ⇒ git 退化为重传全部可达对象（2 万+），叠加本仓全历史体积大头（同批 `工具链上下文` 片条目：`ctx/index.json` 1980 版），全量包 ≈3.5GB。被杀的 push 进程会在 `.git/objects/pack/` 留半成品 `tmp_pack_*`（无主，`git count-objects -v` 的 `garbage` 字段可见）。
  规避/做法：① push 前对账：`git ls-remote origin develop` 与本地 `refs/remotes/origin/develop` 不一致 ⇒ 先 `git fetch` 再 push（实测同分支重推 9s 完成）；② 被杀 push 残留直接 `rm .git/objects/pack/tmp_pack_*`，⛔ 不用 `git gc` 全量 repack（仅为清垃圾不值）；③ git 2.44 会把空的 `.git/worktrees/<id>/refs/` 目录误标 garbage（2.45+ per-worktree ref 特性才合法），空目录 `rmdir` 消警即可，⛔ 误当成对象库损坏。同域 K-142（推送取证双口径）、K-262（rebase 绕过法）。
