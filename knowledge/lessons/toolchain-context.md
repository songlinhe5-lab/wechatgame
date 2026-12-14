# lessons · `toolchain-context` 分片（标签 `工具链上下文`）

> `工具链` 片越 ctx B 门（8000 tok，WXG-T-382 沉淀批）⇒ 按 `knowledge/INDEX.md` §4
> 「该标签内部再切」取向，把**上下文预算 / 索引产物 / 门禁装置**类条目（K-003/004/005/030/032/034/058/119/171）子切为
> `工具链上下文` 新标签新片；条目正文逐字节搬运，仅行内标签换名。
> ⛔ 本片**不新增任何豁免**（判例 WXG-T-041 + K-025「特殊豁免要早删」）。
> 引用只写 **K-0NN**；口径正本见 `knowledge/INDEX.md` §1–§4。

## 工具链上下文

- **[工具链上下文][K-003] 常驻上下文预算阈值必须与 token 估算公式同口径**（来源 WXG-T-024 / `ctx:check`，2026-09-12）
  现象：新加常驻预算守卫首跑即报 `AGENTS.md` 超限（3167 > 3000），但该文件此前被认为"很克制"。
  根因：阈值 3000 是按 `bytes/4` 口径拍的，而守卫用的是 CJK≈1 token/字公式——口径不一致产生**假性超限**。
  规避：阈值常量处必须注释「口径 + 裁定依据 + Task ID」；引入体积类守卫时先用真实样本校准阈值再上线。

- **[工具链上下文][K-004] 改过被索引的 `.md` 后必须重跑 `ctx:build`，否则 C 门必红**（来源 WXG-T-026 复验 D-01，2026-09-12）
  现象：交付报告称"已完成"，但交付态 `pnpm run ctx:check` **exit 1**（`C: 索引过期 — ctx/ROUTES.md（sha256 不符）`）→ 接入 CI 后该 PR 的 `ctx` job 必红。
  根因：`ctx/ROUTES.md` 末次编辑晚于最后一次 `ctx:build`（mtime 21:36 > 21:29）。
  规避：**任何对 `.md` 的编辑都算"改索引源"**，收尾顺序固定为 `ctx:build` → `ctx:check`；实现者自验清单里必须含这一条（本次由独立复验者捕获，非实现者自测发现）。
  **2026-09-13 更新（WXG-T-032 ⑤）**：该坑的「拦截式」治理被证实**结构性不可通过**——索引契约描述已提交内容（HEAD），任何改被索引 `.md` 的提交其暂存内容必然 ≠ 旧索引，pre-commit 拦截只能靠 `--no-verify` 绕过（本任务实测被迫使用）。现 pre-commit 已改为「**自动重建 + 重新暂存**」：暂存 `.md` 存在即以 `--staged-blobs` 模式（按暂存 blob 内容）重建 `ctx/index.json`/`ctx/BUDGET.md` 并重新暂存，`ctx:check --staged` 降为兜底终校验；「改 md 后必须先 ctx:build」不再是提交前置条件（教训保留作历史；手动复算 / 本地预览仍走 `ctx:build`）。

- **[工具链上下文][K-005] 含「活动会话」的采集型基线必须用比率口径，计数容忍带必然误报**（来源 WXG-T-026 复验 F-02，2026-09-12）
  现象：基线快照含仍在写入的根会话（WorkBuddy `d2983589`，占 64.3%），重采即漂移（457→460 行、P10 30.0%→30.9%）；计数容忍带 `max(2, 基线×20%)` 很快越界 → **假回归 FAIL**。
  规避：判定量改用「分子分母同步增长」的**比率**（抖动率 9/107=8.4%、大文件整文件读率 65/457=14.2%），原始计数只作展示；容忍带按比率百分点设（5pt）。

- **[工具链上下文][K-030] 产物进索引前先确认「新鲜度契约」——脚本自测会假绿**（来源 WXG-T-029，2026-09-12）
  现象：锚定**已提交内容**的索引（`ctx:build`，WXG-T-026）**不收录未提交的新产物**；但无 git 的假仓库自测会回退纯工作树语义 → 断言"已入索引"假绿，真库却查不到。
  根因：契约的两条分支在自测环境里只跑到了宽松那条。
  规避：此类断言必须在**真库 + 默认模式**下复核一次，不能只看自测结果；并在文档写明"提交后自动收录"。

- **[工具链上下文][K-032]「逃生阀」两侧都支持时，文档必须写成**成对命令**，否则用户困在错误恢复路径**（来源 WXG-T-036 复验 / 修 `check-context-budget.mjs` 提示与 `ctx/ROUTES.md ⑨`，2026-09-13）
  现象：`--working-tree` 在 ROUTES ⑨ 被写成「生成器与门禁**均支持**」，读者理解为「任选其一」；实际只切校验侧时 C 项对**全部 10 个 dirty 文件**报「索引过期」，且同一段 FAILED 提示让人去跑**默认** `ctx:build` —— 跑多少次都不消除（默认索引描述 HEAD，与工作树校验语义必然不符）。
  根因：`--working-tree` 是**模式开关**而非独立功能，索引端与校验端**必须同模式**才有意义；「均支持」这类并列措辞丢掉了「成对」这一必要条件。索引里也未记录构建模式（无 `mode` 字段），事后无法自证。
  规避：① 模式类开关的文档一律写成**成对命令**（`ctx:build --working-tree && ctx:check --working-tree`），不写「均可」；② 门禁检测到「dirty 文件全量 stale」这一特征时**主动改判**为「索引模式不匹配」并给成对命令（本轮已实现 C 项 💡 诊断），不要只报「索引过期」把用户推回错误路径；③ 顺带说明附带收益——成对模式暴露**工作树真实体积**（默认模式 A/B 项显示 HEAD 值，本地已超标时会**假绿**）。

- **[工具链上下文][K-034] 协议第二跳的准入条件不能沿用「热度 + 体积」——引用面覆盖率必须独立成硬门（D2）**（来源 WXG-T-044 / 修 `tools/scripts/lib/context-index.mjs` 选池 + `check-context-budget.mjs` 新增 D2，2026-09-13）
  现象：三层阅读协议名义上已落地，但第二跳 `ctx/hot-files.md` 的实测覆盖率只有 **94.1%**——`ctx/ROUTES.md` 引用到的 10 个中/小文件（`docs/agent/repo-layout.md`、`docs/agent/commands.md`、`docs/agent/routing.md`、`my-agents/INDEX.md` 等）**全部落选**，读者按第一跳命中锚点后，第二跳查不到 `offset`/`limit`，协议恰在最需要它的地方断链。
  根因：选池准入条件被写死为「实测读过 ∨ ≥3000 tok」，即**热度 + 体积**两个维度——而被引用文件恰恰多是低频中/小文件（仓库布局、命令速查），两条都沾不上；门禁侧也只有 A（常驻预算）/B（单文件上限）/C（新鲜度）/D（ROUTES 锚点存在性）四项，**「D 指向的锚点是否真的可达」无人断言** → 结构性缺陷可长期静默存在。
  规避：① 引用面覆盖率与热度/体积**正交**：它衡量的是「产物之间能否衔接」，不依赖任何历史会话分布，故不进 E1/E4 那类行为类指标（受 T-026 行为类裁定约束），直接设**硬门 D2**；② D2 分母 = ROUTES 引用过的路径 − 常驻层（`ALWAYS_FILES`）− `ctx/` 自身产物 − **尚未入索引的新文件**（否则工作树新增文件会制造本地假 FAIL），阈值 `LIMITS.hotFilesCoverageMin = 0.9`；③ 选池排序改**引用优先**（ROUTES 引用 > 实测读过 > tokens 升序），小文件先入选才能在既定预算内覆盖更多引用面；④ 修完实测覆盖率 **94.1% → 100%**（入索引文件 12 → 22），`hot-files.md` 体积几乎不变（约 **3943 tok**）——腾出的预算来自同步瘦身的「未收录」清单，该节现已**完全清空**（原 ~1190 tok 用于支付新收录的 10 条路由）。
  判据推广：**只要某产物「承诺可达」某个集合，就必须有一条门禁去数它的覆盖比例**，不能只验证「被引用的锚点是否存在」——存在性门（D）与可达性门（D2）缺一不可。

- **[工具链上下文][K-058] 「已写进 .gitignore」不等于「已排除出索引产物」——枚举型走盘生成器只认自己的硬编码跳过集**（来源 WXG-T-176，改 `tools/scripts/lib/context-index.mjs`，2026-09-19）
  现象：`my-skills/_repos/**`（外来 skill 上游 git 克隆）**早已在 `.gitignore` 里**，但 `pnpm run ctx:build` 仍把它的几百个 `.md` 写进受跟踪的产物 `ctx/index.json`；一次重建 **+4.6 万行 / +1.17 MB**，并随一次无关提交被固化。更糟的是**门禁全绿**（`ctx:check` A/B/C/D/E3 全过）⇒ 体积漂移在无任何告警的情况下发生。
  根因：`listMarkdown()` 用 `readdirSync` 递归走**磁盘**，跳过条件只有「点目录」与硬编码 `SKIP_DIRS`（逐段 `entry.name` 匹配），**既不读 `.gitignore` 也不问 git**。`.gitignore` 与「索引面」是两套互不相知的口径：前者管 git 看不看，后者管装置读不读。凡是「产物由走盘生成器写出且被跟踪」的装置，都会有这个缝。
  规避：① 排除一个目录要改**生成器的跳过集**（本仓 = `SKIP_DIRS`，与 `archive`/`temp`/`library` 同处），别只改 `.gitignore`；② 判定口径先看代码再看直觉：`grep -n "readdirSync\|SKIP_DIRS" <生成器>` 两行就能确认它读不读 git；③ 提交受跟踪的**生成物**前比一次**体积/行数差**（`wc -l`、`du -h`、`git show HEAD:<产物> | wc -l`）——门禁不报的量级跳变，就是靠这一步抓出来的；④ 若生成器与校验器**共用同一常量**（本仓 `check-context-budget.mjs` 复用 `SKIP_DIRS`），改一处两边同口径；若各写一份，就必须两处同改（同族 K-047 路径写死会漂移）。
  判例引用：同族 K-048（装置自指须取工作树字节，别信报告值）、K-036（门禁全绿不构成证据）、K-051（纸面推论须实测复算）。

- **[工具链上下文][K-119] pre-commit 尾部那句「索引与暂存不一致」会掩盖真因；ctx B 越限要先定责再分流，豁免资格由政策而非方便决定**（来源 WXG-T-260 / `production/TASKS-DETAIL.md §WXG-T-260`，2026-10-06）
  现象：`git commit -F` 被拦，钩子**最后一行**打的是「暂存内容与刚重建的索引仍不一致」⇒ 很容易误读成 C 门（索引过期）而去反复跑
  `ctx:build`。真因是同一批输出**上面**的 B 项 7 件超 8000 tok；且 `--staged` 只改 C 项数据源，A/B/D/E 一律不变 ⇒ 「重新暂存」不可能治好 B。
  根因：token 按**内容实算**、不能看字节数（CJK ≈ 3.2 B/token，一行长条目可含 500~1100 tok）；而被索引的是**暂存 blob** ⇒
  同一会话在多个「只增不减」的登记面（ADR / 控清单 / 知识库 CHANGELOG）连续沉淀，每片距门槛只差几百就一批顶门。
  规避：① **先定责再动手**：`git show HEAD:<file>` + `estimateTokens` 实算 HEAD 侧——HEAD 门下 ⇒ 越限归本会话，不是存量欠债，处理方式完全不同；
  ② **分流按政策**：`knowledge/INDEX.md §4` 明令 lessons 分片**不得新增豁免**，越阈只能「标签内部再切」（取向同 K-025；先例 WXG-T-221 / 235）；
  只有非分片的真源正本（ADR / 控清单 / 知识库入口件）才具备豁免资格，且必须同时写 `reason` + `taskId` + **撤销条件**（缺字段视为配置错误）；
  ③ **别信直觉上的「归档瘦身」**：先跑 `kb:audit` 看归档候选（阈值 = 闲置 ≥90 天且访问 ≤1）；活跃库往往是 0 条，实跑排除比假设便宜；
  ④ **再切 ⛔ 手工拼**，自带脚本并三重自证（回拼≡原文逐字节 / 块数≡lib 解析条目数 / 写后重解析行内标签≡新片）；
  `knowledge:split` 是一次性迁移工具（片目录已存在即早退）**不能**拿来再切；新片须同步两处硬映射
  （`split-knowledge-lessons.mjs::TAG_TO_SHARD` + `lib/knowledge-ledger.mjs::LESSONS_SHARD_ORDER`，**无机械校验**，只改一侧即静默漂移）；
  ⑤ 换行内标签会改标题行 ⇒ `contentHash` 变 ⇒ `kb:sync` 报「修改 N / 新增 0」，这是预期副作用不是条目被改。
  WXG-T-1145 收尾批追记（2026-12-05，实做 `工具链Git` 7730 → 再切为 3635 / `toolchain-gate` 4378）：
  a. 上方 ④ 的「两处硬映射 / 无机械校验」已过期——WXG-T-384 起 `lib/knowledge-ledger.mjs::TAG_TO_SHARD` 为单一正本
  （`LESSONS_SHARD_ORDER` 由其派生），`kb:check ⑨` 机械守「映射 ↔ 磁盘片 ↔ 行内标签」⇒ 只登记一处，漏登会红；
  b. `knowledge:split` 不能用于再切，除「片目录已存在即早退」外还有两条硬伤：收尾会把**指针页文本写回 `--source`
  路径**（指向片 = 直接毁片），且 `shardHeader()` 会把人工片头注（建片动因 / 再切史）压成通用模板；
  c. 再切脚本的逐字节自证要先把块尾空行归一（`parseKnowledgeFile` 不保留块间空行），否则「非逐字节搬运」假红；
  d. 片容量余量要按**下一条候选条目的实长**算而非看百分比：本例余 270，一条 507 tok 的沉淀即顶到 8237 被 pre-commit 拦下。
  判例引用：K-004（改 md 必重跑 ctx:build——治 C 门≠治 B 门）、K-025（豁免会静默吞掉不一致）、K-030/K-043（手工拼长文件与取证脚本口径）；
  代码锚：`tools/scripts/check-context-budget.mjs::checkFileMax`、`ctx/budget-exempt.json`。

- **[工具链上下文][K-171] 预算型生成物「恒贴上限」是填充线造成的，不是素材过多：余量小先查填充逻辑，别先砍池**（来源 WXG-T-380 / commit 7c238a6，2026-10-25）
  现象：贴上限屡被读成「素材太满」⇒ 连续抬阈值，腾出的额度又被候选填回（池内尚有 236 件落选）。
  根因：扫描按「能塞多少」⇒ 填充线 ≡ 上限，体积由预算而非池决定。做法：先读填充逻辑；留**预留额度**（填充线 = 上限 − 预留）；自测带「置 0 必回填」反例（K-089）。

- **[工具链上下文][K-218] 门禁脚本用 `execFileSync` / `spawnSync` 捕获 stdout 时必须显式 `maxBuffer`：越过 1 MB 默认上限会 ENOBUFS，而 catch 兜底会把「读失败」伪装成「文件是空的」**（来源 WXG-T-960 / commit 9cbf6bfe，2026-11-16）
  现象：`production/TASKS-DETAIL.md` 长到 1,053,714 B 后，每一次 `git commit` 都被 `check-tasks` 的 C 项成批拦下（「主表有 WXG-T-5xx，但 TASKS-DETAIL.md 里没有 `## WXG-T-5xx` 小节」）；同一条命令**不带** `--staged` 跑却是 ✅，本地 `pnpm run check:tasks` 也全绿，指向「内容坏了」的错误方向。
  根因：`check-tasks.mjs::readIndex` 用 `execFileSync('git', ['show', ':…'])` 读**索引面**，Node 默认 `maxBuffer` 恰为 1,048,576 B ⇒ 超限抛 `ENOBUFS`，被函数内 `try/catch` 兜成空串（该 catch 本意是兜「路径不在索引」）⇒ staged / commit-msg 模式读到空文件，判定主表**每一行**都缺详情节。工作树模式走 `readFileSync`（无上限），两套读取路径的差异正是「工作树绿 + staged 红」的成因。
  规避/做法：① 凡 `execFileSync` / `spawnSync` 且 `encoding` 捕获 stdout、读的是**台账 / 索引 / 编译输出 / git blame** 这类无界内容，一律显式写 `maxBuffer`（本仓范式 64 MB；`git blame --porcelain` 用 256 MB）；② 排障口诀：**staged 专属的全量误报先怀疑缓冲，不要怀疑内容**；③ 同族本轮已补三处：`check-tasks`（`git show`）、`archive-tasks::blameCommitterTimes`（对 1 MB 台账 blame 输出数十 MB，ENOBUFS 后静默降级成「全部行无日期证据」，按天归档即失效）、`check-cocos-scripts`（tsc 批量报错时 `status` 变 null 会被误判成类型检查失败、真错误清单丢失）；④ 加缓冲只放大读侧，⛔ 不改任何判定逻辑。
  判例引用：K-036（SKIP / 失败姿态不等于测过）、K-030（索引产物口径）、K-045（共享工作树里未提交 ≠ 我的）、K-137（他人半成品只披露不代填）；正本 `production/TASKS-DETAIL.md` `## WXG-T-960`。

- **[工具链上下文][K-220] 预算门已顶满的档案里加跨章新令：正解是落「已豁免的同页正本」，⛔ 塞进余量只有几十 token 的分册反复压缩**（来源 WXG-T-1064 / commit `de6626e3`，2026-11-25）
  现象：要给 20 章通用的「对称性口径」新令落档。写进分册 `series-spec-catalog.md` 后 `pre-commit` 连红 4 次，报的却是「暂存内容与 ctx/index.json 不一致」；按读数逐轮压缩 8742 → 8419 → 8144 → 8073 → 8008 → 8003，仍差 3 token，前后耗掉整轮施工。
  根因：① 该分册 HEAD 版已 7977 / 上限 8000，**余量只有 23 token**，任何成句的宪法级新令都必然越 B 门；而 pre-commit 把 B 门超限与索引不一致合并成同一句红，指错了方向。② 同页的宪法表（G1–G12）在正本 `series-spec.md`，那件**已登记 B 项豁免**，分册开头本就写着「所有套同时受 §2 通用宪法约束」⇒ 新令进分册是重复落档。
  规避/做法：① 落档前先 `node tools/scripts/check-context-budget.mjs --staged` 看**目标件现值与余量**，再决定写哪里；跨章级新令优先落「同页真源 + 已豁免正本」的判据表，分册只留一句就地注；② pre-commit 报「索引不一致」时先跑 `--staged` 预算门定位真因（多为 B 项超限，不是索引没重建）；③ 挤 token 时 ⛔ 改写或删除既有裁定句 —— 本批就因此把「盘面档令（用户 2026-11-24）」整段误替换（K-053 违规），同轮逐字节恢复并在提交说明里公开；压缩对象只能是**本批自己新写的句子**；④ 换位置后 TASKS / TASKS-DETAIL 里的「落档在 X §N」描述必须同批改指，否则下会话按错路找不到条文。
  证据锚：`production/TASKS-DETAIL.md` `## WXG-T-1064`、`games/beads/design/art/proposals/levels-20arcs-selection-20261117/series-spec.md` §2 G13 行 + `ctx/budget-exempt.json`；关联 K-030（索引产物口径）、K-053 精神（历史裁定只划线不静默删）、K-045（共享工作树未提交 ≠ 我的）。

- **[工具链上下文][K-240] 走盘生成器从 `readdirSync` 升级 `git ls-files` 时必须叠加磁盘软链过滤并保留 `ENOENT` 语义**（来源 WXG-T-1160 / commit `8cae5282`，2026-12-03）
  现象：把 `listMarkdown` 从 `readdirSync`（`entry.isFile()` 天然跳过符号链接）升级为 `git ls-files --cached --others --exclude-standard -z -- '*.md'` 以消除 `.gitignore` 目录（28 篇 `cocos/extensions` README）泄漏后，意外发现 `git ls-files --cached` 会把受跟踪的符号链接（仓库内 14 条非点目录 `my-skills/*/references/*.md` 软链）一并吐出，造成索引条目数无意扩张。
  根因：`readdirSync` 的 `Dirent.isFile()` 只对普通文件返回 `true`（软链为 `false`），而 `git ls-files` 按索引条目枚举，不区分普通文件与 symlink（mode `120000`）；若简单改用 `existsSync` 或 `statSync` 会把指向普通文件的软链误判为普通文件，同时若对 `ENOENT` 直接跳过又会破坏「已跟踪但工作树临时删除文件仍走 HEAD 契约（WXG-T-026）」行为。
  规避/做法：① 升级 `git ls-files` 权威源时固定叠四层过滤：显式 `maxBuffer`（≥64 MB，防 K-218）+ 点目录与 `SKIP_DIRS` 段过滤 + `lstatSync(full).isSymbolicLink()` 跳过软链 + `catch` 里仅对 `ENOENT` 放行；② 落码前后对新旧集合做差集比对（`Set` symmetric diff），确认差集**严格等于**目标排除集（本例 612 → 584，精确减少 28 篇忽略件、零误增软链）；③ 同时保留非 git 目录的 `readdirSync` 回退腿并补隔离临时仓库自测（如 `ctx:ignore:selftest` 进 fast 档）。承接 K-058（排除目录口径）与 K-218（`execFileSync` 显式 `maxBuffer`）。

- **[工具链上下文][K-247] 知识条目把标题写在粗体闭合之后 ⇒ INDEX 活跃表标题列静默变「—」，而 kb:check / ctx:check / verify 全绿不报**（来源 WXG-T-1145 / commit `684390a2`，2026-12-05）
  现象：回溯盲审收尾前按惯例核活跃表，发现 `K-244` / `K-245` 两行的「标题」列为 `—`，而同行的来源 / 日期 / 状态列正常 ⇒ 开工前按标题同域检索根本命中不了这两条。该两行入册时 `pnpm run verify`（26 PASS）与 `kb:check` 全绿，无任何一道门提醒格式失配。
  根因：`tools/scripts/lib/knowledge-ledger.mjs::TITLE_RE` 的标题组是懒惰 `([\s\S]*?)\*\*`，即正本格式 `- **[类别][K-xxx] 标题**（来源 …）` 要求**标题在粗体内**；写成 `- **[类别][K-xxx]** 标题` 时标题落在闭合 `**` 之后的 `after` 段 → `title=''` → `escCell('')` 输出 `—`。而 `sourceTask` / `addedDate` 是对整行二次 `match`，所以只有标题列静默降级（其余字段看着都对，最具误导性）。
  规避/做法：① 手写条目**不预填 ID**（ID 由 `kb:sync` 在 `[类别]` 后插入），标题紧跟其后且与 `[类别]` 同在一个粗体块内；② 标题行内 ⛔ 再套加粗（懒惰组会在内层第一个 `**` 截断标题），强调只能放正文；③ 跑完 `kb:sync` 补一行自检：`grep -nE '^\| K-[0-9]+ \|[^|]*\|[^|]*\| — \|' knowledge/INDEX.md`（命中 = 格式失配，⛔ 当成「条目本来无标题」）；④ 存量已中招行属条目正文以外的格式修正，另开小单做，⛔ 混进无关批。同族 K-181（守卫未枚举的静默）、K-036（绿不等于测到）、K-030（索引产物口径）。

- **[工具链上下文][K-263] rebase 撞 `ctx/` 生成件冲突（BUDGET/index.json UU）⇒ ⛔ 手工合或选边，跑 `ctx:build` 重建即解**（来源 WXG-T-1272 / commit `97af881b`，2026-12-14）
  现象：本会话拆包批 rebase 到远端（对方含 `chore(ctx)` 重建索引提交）时 `ctx/BUDGET.md`、`ctx/index.json` 双双 UU，diff 面大且逐行无语义。
  根因：这批文件是 `ctx:build` 的**派生产物**（描述 HEAD 内容的行号/预算表），两侧各自重建 ⇒ 冲突是「两次生成的先后」不是「两个意图的矛盾」，任何选边都错。
  规避/做法：① 标准解 = 冲突态下直接 `pnpm run ctx:build`（按当前工作树重建）→ `git add ctx/BUDGET.md ctx/index.json ctx/hot-files.md memory/INDEX.md` → 继续 rebase；② 判据：`grep -c '<<<<<<<' ctx/index.json` 归零即净；③ pre-commit 钩子对 .md 提交本就会「重建索引并重新暂存」，手工解冲突与钩子产物二选一会互相覆盖，重建一次对齐即可。承接 K-247（ctx 产物口径）、K-030（索引描述 HEAD 非工作树）。

- **[工具链上下文][K-266] `ctx/index.json` 每提交重建 ⇒ 全历史体积大头（单文件 1980 版 / 6.18GB 原始累计）：用户 2026-12-14 裁定保持现状，纪律 = push 前先 fetch**（来源 WXG-T-1270，2026-12-14）
  现象：`git count-objects` 实测 pack 1.63GiB / 64k 对象；按扩展名聚合可达 blob 历史版本：`.json` 6.26GB（5939 版）——其中 **`ctx/index.json` 单文件 6.18GB / 1980 版**（每版 ~4MB 全量快照）> `.md` 1.66GB（10173 版）> `.png` 1.53GB（2717 版）> `.ts` 0.3GB（8299 版）；代码反而不是体积主体。
  根因：pre-commit 钩子每提交自动重建该索引（WXG-T-032 `--staged-blobs` 设计），**每笔提交产生一个 ~4MB 全量 blob**；该文件每版大面积变化 ⇒ git delta 压缩收效差 ⇒ 对象库以索引历史版本为主。push 协商失败退化为全量传输时（见 `工具链Git` 片同批条目），它就是那 3.5GB 的主体。
  规避/做法：① 2026-12-14 用户拍板**保持现状**（「索引随提交入库、各 IDE 共享」协议不动），配套纪律 = push 前先 fetch（增量秒传，不触发全量）；② 排障口径：仓「为什么这么大」先跑 `git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)'` 按扩展名/路径聚合，再定位单文件版本数，⛔ 凭感觉猜是美术图；③ 生成产物冲突标准解 = `ctx:build` 重建（K-263），⛔ 手工合或选边。同族 K-030（索引描述 HEAD）、K-247（ctx 产物口径）。
