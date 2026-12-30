# knowledge/ — 工作室知识库（WXG-T-023）

> 本目录是跨任务、跨会话、跨 IDE 的**长期知识沉淀层**：教训、模式、平台坑。
> 与其他载体的分工：GDD/design = 产品设计；ADR = 架构决策（为什么）；`production/qa/` = 判据与缺陷；
> 本目录 = **怎么避开已踩过的坑、怎么复用已验证的做法**。

## 1. 读取协议（开发前期）

- **任务开工前**：成员与主对话先读本 INDEX 的**活跃表**（含「分片」列）定位同域条目，再只读
  `lessons/<片>.md` 里那几条（spawn 八要素的「权威来源清单」应包含相关知识条目）。
- 触发词：看到「实现/修复/接入/发布」类任务时，先查本库有无同域条目，有则列入任务单必读。
- **分片后的引用口径（WXG-T-111）**：条目正文在 `knowledge/lessons/<标签>.md`，
  `lessons.md` 只是**指针页**；文档 / 代码注释 / 台账里引用一律写 **K-0NN**（可附任务号），
  **不写文件路径**——路径由活跃表「分片」列机械解析，写死路径迟早跟布局漂移（判例 K-047）。
- **与 `memory/` 的分工**：本目录答「**该怎么做**」（可复用、跨任务的结论，开工前按域查）；`memory/` 答「**当初为什么这么做 / 到哪一步 / 谁拍的板**」（时间序过程账），只在**改旧政 / 接续未完 / 追溯用户裁定 / 排障找确诊法**四种触发下才查。判不准就问：**「下个月做别的功能还用得上吗？」** 用得上 → 本目录；只是这个仓的历史 → `memory/`。

## 2. 写入协议（任务收尾）

- **每个 WXG 任务收尾时**，执行者**自判**是否随交付回传沉淀候选（用户 2026-12-11 裁定：仅「对系统细节理解有持久帮助」的机制 / 工具反直觉 / 可复用做法级知识才提；一次性 / 易推导内容不提，无则不传）；主理人汇编去重后入账。
- 触发判定：踩坑修复、非显而易见的做法、平台/工具反直觉行为、复用价值 > 一次性的经验。
- 条目格式（必须带**行内 ID** 与任务号可追溯；ID 由 `pnpm run kb:sync` 分配，**递增不回收**，类比 `WXG-T-xxx`）：

```markdown
- **[类别][K-xxx] 一句话标题**（来源 WXG-T-xxx / commit abc1234，2026-09-12）
  现象：…
  根因：…
  规避/做法：…
```

- 类别（= 条目**行内标签**，与分片文件一一对应）：`工具链` / `跨IDE` / `平台微信` / `引擎Cocos`
  / `测试` / `流程` / `判据` / `判据渲染`（WXG-T-221 子切：`判据` 片越 B 门 ⇒ 标签内部再切）
  / `流程台账` / `测试守卫` / `引擎Cocos构建`（三者 = WXG-T-260 提交批子切：`流程` 8752 / `测试` 8722 /
  `引擎Cocos` 8618 同时越 B 门 ⇒ 同一口径再切三片）/ `判据实测` / `工具链图像`（二者 = 2026-10-15 提交批子切：
  `判据渲染` 9085 / `工具链` 8133 越 B 门 ⇒ 同法再切，⛔ 不走豁免）/ `环境` / `构建` / `接入`（WXG-T-208 新增：外部能力接入本仓的
  落位与验源口径）。**新标签 = 新建一片**（`knowledge/lessons/<标签>.md`，
  片内 `## <标签>` 小标题必留）：`ACTIVE_FILES` 动态枚举该目录，新片无需改码即被 `kb:*` 全套采集；
  未知标签在 `knowledge:split` 里是 **fail loud**，不会静默丢条目。
- **新增/修改条目后必跑三步**：① `pnpm run kb:sync --task=WXG-T-0xx`（分配 ID + 刷新活跃表 + **产出沉淀统计**）
  ② `pnpm run kb:audit` —— 若新条目与**归档**条目相似度 ≥ 0.34，按 §5.3 走「重新激活并合并」，避免同一坑沉淀两份
  ③ `pnpm run ctx:build`（`knowledge/*.md` 属被索引文件，改完须刷新索引面）。
- **本库自洽已机械拦**：`kb:check`（十重校验）已挂进 `pnpm run verify` 步骤表（WXG-T-1316 后续批）。
  动因：K-264 行内标签写成未登记的 `工具链Cocos构建`（落错片）却一路绿着入库——此前 §2 这三步只靠人工纪律，
  而 `kb:check` 既不在 `verify` 也不在 pre-commit ⇒ 漂移无人拦。故新标签忘登 `TAG_TO_SHARD` 、条目落错片、
  正文改了没重跑 sync，现在都会在全量门禁当场红（⛔ 不要为绕过它而手改 `ledger.json`）。
- **沉淀统计是强制产物**：`kb:sync` 输出「**新增 / 修改 / 激活 / 归档**」四类各多少条（逐条给 ID + 标题），
  主理人须把它**摘入会话结论与台账**（`production/TASKS.md` 该 Task 的产出列），并在 `knowledge/CHANGELOG.md`（生成物）留档。
  —— 统计口径：「新增/修改」由 `contentHash` 对比现算；「激活/归档」由 `kb:reactivate` / `kb:archive` 写入 `events` 后汇总。

## 3. 文件分工

| 文件 | 内容 |
|---|---|
| `lessons.md` | **指针页（不再放条目正文）**：标签 → 分片文件表 + 引用口径 |
| `lessons/` | 教训分片（WXG-T-111 按行内标签切）：`toolchain` / `process` / `criteria` / `criteria-render`（WXG-T-221 子切：判据片越 B 门，渲染/几何序类条目入新片）/ `testing` / `cross-ide` / `environment` / `onboarding`（WXG-T-208 新切）/ `engine-cocos`（WXG-T-169 新建，首个 `引擎Cocos` 条目入册）/ `process-ledger` / `testing-guard` / `engine-cocos-build`（WXG-T-260 提交批子切：三片同时越 B 门 ⇒ 各按子标签再切，条目正文逐字节搬运、仅行内标签换名） / `doc-reference`（WXG-T-343 新建，标签 `文档引用`） / `process-audit`（WXG-T-344 新建，标签 `流程对账`；⚠ 这两片建片时只建了文件、**漏登记下述两处硬映射**（`doc-reference` 自 WXG-T-343 起漏），WXG-T-344 已补齐） / `toolchain-context`（WXG-T-382 再切，标签 `工具链上下文`：上下文预算 / 索引产物 / 门禁装置类九条目 K-003/004/005/030/032/034/058/119/171） / `toolchain-gate`（WXG-T-1145 收尾批再切，标签 `工具链门禁`：本仓门禁装置 / 提交钩子 / 索引自指类七条目 K-001/031/048/093/136/180/181；父片 `toolchain-git` 留 git 命令语义类） / `process-ledger-sync`（WXG-T-382 再切，标签 `流程台账协作`：跨会话并发写盘 / 落地与归属类三条目 K-045/137/158；父片留单会话写台账的格式与门禁）；⚠ 本清单为人工维护、曾漏 `art-derivation`（WXG-T-384 已补登进映射表），**现读全片以 `knowledge/lessons/` 目录为准**；片内条目**按 ID 升序**（`kb:check ⑩` 机械守：`kb:sync` 只在尾部追加、`kb:reactivate` 按 ID 插入），`## <标签>` 小标题保留（`kb:reactivate` 靠它定位）。⚠️ 新标签只需登记**一处**：`lib/knowledge-ledger.mjs::TAG_TO_SHARD`（WXG-T-384 起为单一正本，片序 `LESSONS_SHARD_ORDER` 由其派生；`kb:check ⑨` 机械校验「映射 ↔ 磁盘片 ↔ 条目行内标签」，未登记新片与落错片都会红；`knowledge:split --force` 仍对未知标签 fail loud） |
| `patterns.md` | 模式库：本仓已验证可复用的实现/流程模式（未分片，1.4k tok） |
| `ledger.json` | **条目台账（产物，勿手改）**：ID / 状态 / 类别 / 来源 / `lastAccess` / `accessCount` / `seen` / 归档与激活留痕；由 `kb:*` 命令维护，键序固定 |
| `archive/` | **归档区**：`lessons-archived.md` / `patterns-archived.md` / `INDEX.md`（归档清单）；**已被 ctx 索引排除**（`SKIP_DIRS` 含 `archive`），开工查询看不到。lessons 各分片**共用单份** `lessons-archived.md` |

## 4. 维护

- 主理人负责汇编与去重；条目不删改只追加，废弃条目标 `[已过时：原因]`。
- **分片不越红线**：每片同受 ctx B 门（8000 tok）约束，**不得为分片新增豁免**；某片再越阈
  ⇒ 该标签内部按子标签再切（取向同 WXG-T-041 对 memory 豁免的「豁免不是长期方案」声明）。
  再切走脚本、**不手工拼**：条目块必须逐字节搬运（判例 K-030 / K-043），且只需登记一处映射（见 §3）——`knowledge:split` 是一次性迁移工具（片目录已存在即早退），再切参照
  `production/TASKS-DETAIL.md §WXG-T-260` 的做法。
- **K-0NN 命名空间全局单一**（真源 = `ledger.json::nextId`）：分片只改正文落位，不改编号语义、
  不回收旧号；补号顺序 = `ACTIVE_FILES` 列表序（lessons 各片按指针页表序 → `patterns.md`）。
- 新条目提交进 commit（带 Task ID，过 commit-msg 钩子）。
- **归档不等于删除**：条目原文完整搬入 `archive/`（标题行下留 `> 归档于 YYYY-MM-DD（原因：…）`），可随时重新激活。

## 5. 生命周期（访问记账 → 归档 → 重新激活）

### 5.1 命令表

| 命令 | 作用 |
|---|---|
| `pnpm run kb:sync` | 解析两个 md → 分配新条目 ID → 刷新 `ledger.json` 与下方活跃表（**只重写标记块内**） |
| `pnpm run kb:collect` | **自动**从 `ctx/reads-ledger.jsonl` 归属 `knowledge/*.md` 的读取（按 offset/limit 命中条目）；**幂等**：同一 `(会话, 条目)` 经 `seen` 持久去重，重复运行不改变计数 |
| `node tools/scripts/kb-touch.mjs K-001 K-003` | **显式** +1 次访问（可选 `--date=YYYY-MM-DD` / `--task=WXG-T-0xx`）——用于其他 IDE 或手工补录。⚠ 别写成 `pnpm run kb:touch -- K-001`：`parseArgs` 不认裸 `--`，会多报一条「未知条目 ID：--」并 **exit 1**（前面的 ID 仍已写盘成功）；脚本侧收口待领号（WXG-T-260 已登记） |
| `pnpm run kb:audit` | ① **归档候选**（闲置 ≥ 90 天且访问 ≤ 1 次）② **归档相似命中**（新条目 vs 归档条目相似度 ≥ 0.34）——**只出清单，不自动归档** |
| `pnpm run kb:archive -- --ids=K-004 --reason="…"` | **人工确认后**执行归档（`--reason` 必填） |
| `pnpm run kb:reactivate -- --ids=K-004 --reason="…"` | 从归档搬回原文件并激活（保留历史访问计数，+1 次激活留痕） |
| `pnpm run kb:check` | **十重**一致性校验（ID 唯一 / ledger↔md 双向 / archive 排除生效 / 活跃表一致 / 阈值存在 / `accessCount === seen.length` 严格成立 / `events` 合法 / `contentHash` 一致 / **分片映射 ↔ 磁盘片 ↔ 条目行内标签一致** / **片内条目按 ID 升序**） |

### 5.2 归档阈值（用户 2026-09-12 裁定，存于 `ledger.json.thresholds`）

闲置 **90 天** 且访问次数 **≤ 1** → 列入归档候选；**必须人工确认**后才移动。
脚本侧不自动归档的理由：`kb:collect` 只覆盖写转录的 IDE（Cursor / WorkBuddy），**未观测 ≠ 未访问**。

> ⚠️ **口径限制**：`lastAccess` 为**观察日粒度**（读入账本不含时间戳，采集时记运行日）；
> `lessons.md` 条目的 `addedDate` 来自其标题行日期，`patterns.md` 部分条目无日期 →
> 显示 `—` 且在 `kb:audit` 中单列「无法判定（缺日期）」，**不参与候选**，可用 `kb:touch --date` 回填。

### 5.3 重新激活与合并

1. 新增条目后跑 `pnpm run kb:audit`，若命中归档条目（相似度 ≥ 0.34）：
2. **优先合并**：把新现象/新规避补进归档条目正文，再 `pnpm run kb:reactivate -- --ids=K-xxx --reason="新踩坑 WXG-T-0yy 复现，补充 Z"`；
3. 二者确实不同 → 保留双条，并在新条目标注「与归档 K-xxx 的区别」防再次误判；
4. 激活后原条目回到活跃表，下次任务即可被索引到。

### 5.4 `accessSources` 截断（R4，WXG-T-038）

- 条目来源标签 `accessSources` **只保留最近 N=12 个**（保留尾部最新、弃头部最旧）；截断在
  lib 层 `normalizeLedgerEntry`（所有写盘路径的必经点）统一收口，写入方统一走 `appendAccessSource`。
- **语义不变**：`accessCount` 仍累计所有访问、`seen` 不截断（`accessCount === seen.length` 严格
  一致的前提）、`lastAccess` 不变；截断只影响展示性来源留痕。
- **存量回填**：由 `kb:sync` 幂等完成（超限条目收敛并打印「R4 accessSources 收敛」报告）；
  重跑无超限 → 不打印、不写盘。
- N=12 依据：标签已按 `kind:值` 去重，增长上限 ≈ 每条目每天 1 个 `ledger:<日>` + 显式动作；
  12 个最近来源足够覆盖两周级访问追溯（`kb:audit` 只用 `lastAccess` / `accessCount`）。

## 6. 活跃条目（自动生成）

<!-- kb:active:start（由 pnpm run kb:sync 生成，勿手改）-->
| ID | 类别 | 分片 | 标题 | 来源 | 最后访问 | 次数 | 状态 |
|---|---|---|---|---|---|---|---|
| K-001 | 工具链门禁 | toolchain-gate | commitlint 自定义规则必须经 plugins 数组注册 | WXG-T-021 | 2026-09-12 | 0 | active |
| K-002 | 工具链 | toolchain | bash heredoc 定界符未加引号 + JSON 内写注释 = 双重坑 | WXG-T-021 | 2026-09-12 | 0 | active |
| K-003 | 工具链上下文 | toolchain-context | 常驻上下文预算阈值必须与 token 估算公式同口径 | WXG-T-024 | 2026-09-12 | 0 | active |
| K-004 | 工具链上下文 | toolchain-context | 改过被索引的 `.md` 后必须重跑 `ctx:build`，否则 C 门必红 | WXG-T-026 | 2026-09-12 | 0 | active |
| K-005 | 工具链上下文 | toolchain-context | 含「活动会话」的采集型基线必须用比率口径，计数容忍带必然误报 | WXG-T-026 | 2026-09-12 | 0 | active |
| K-006 | 工具链 | toolchain | 冻结样本做 schema 升级，用「侧车重算」而不是全量重采 | WXG-T-026 | 2026-09-12 | 0 | active |
| K-007 | 跨IDE | cross-ide | Qoder 把 `model: inherit` 当具体模型 ID 解析 | — | 2026-09-11 | 0 | active |
| K-008 | 跨IDE | cross-ide | 跨 IDE 并行会话会撞任务号与 §6 版本号 | WXG-T-016 | 2026-09-12 | 0 | active |
| K-009 | 跨IDE | cross-ide | 派单范围表述必须对照冻结真源复核 | WXG-T-013 | 2026-09-12 | 0 | active |
| K-010 | 环境 | environment | WorkBuddy 沙箱内 bash grep/链式命令会假阴性（空输出 + exit 1） | WXG-T-020 | 2026-09-12 | 0 | active |
| K-011 | 流程门禁 | process-gate | 质量门复验者 ≠ 实现者 | WXG-T-019 | 2026-09-12 | 0 | active |
| K-012 | 数值与真源 | patterns | 冻结常量 SSOT 模式 | — | — | 0 | active |
| K-013 | 数值与真源 | patterns | 关卡覆盖全局基线 | — | — | 0 | active |
| K-014 | 代码结构 | patterns | 决策表模式 | — | — | 0 | active |
| K-015 | 代码结构 | patterns | 事件总线 payload 约定 | — | — | 0 | active |
| K-016 | 代码结构 | patterns | 同帧冲突固定结算序 | — | — | 0 | active |
| K-017 | 上下文与工程基建 | patterns | 章节级上下文索引（`ctx/` 体系，WXG-T-024） | WXG-T-024 | — | 0 | active |
| K-018 | 上下文与工程基建 | patterns | 导航表锚点必须被守卫校验 | — | — | 0 | active |
| K-019 | 上下文与工程基建 | patterns | 新增 CI job 一律并入 `gate` 收口 | — | — | 0 | active |
| K-020 | 上下文与工程基建 | patterns | 指标分层治理：结构门硬、行为门软 | WXG-T-026 | — | 0 | active |
| K-021 | 上下文与工程基建 | patterns | 「纯查表门禁」模式 | — | — | 0 | active |
| K-022 | 流程 | patterns | 八要素 spawn 模板 | — | — | 0 | active |
| K-023 | 流程 | patterns | 双层验证 | — | — | 0 | active |
| K-024 | 流程 | patterns | 裁决留痕 | — | — | 0 | active |
| K-025 | 工具链 | toolchain | 门禁里的「特殊豁免」要早删——它会把真实数据不一致静默吞掉 | WXG-T-029 | 2026-09-12 | 0 | active |
| K-026 | 工具链 | toolchain | 留痕日志混装多来源主体时，去重键必须按「主体类型」分流 | WXG-T-029 | 2026-09-12 | 0 | active |
| K-027 | 流程 | patterns | 旁挂式生命周期层升级存量 md 沉淀层 | WXG-T-029 | — | 0 | active |
| K-028 | 流程 | patterns | 访问计数「自动 + 显式」双通道 | WXG-T-029 | — | 0 | active |
| K-029 | 工具链 | toolchain | 自增 ID 的下界必须取自既有数据，不能只看计数器 | WXG-T-029 | 2026-09-12 | 0 | active |
| K-030 | 工具链上下文 | toolchain-context | 产物进索引前先确认「新鲜度契约」——脚本自测会假绿 | WXG-T-029 | 2026-09-12 | 0 | active |
| K-031 | 工具链门禁 | toolchain-gate | 多产物生成器新增产物时，必须同任务登记 pre-commit 的 `git add` 清单 | WXG-T-036 | 2026-09-13 | 0 | active |
| K-032 | 工具链上下文 | toolchain-context | 「逃生阀」两侧都支持时，文档必须写成 | WXG-T-036 | 2026-09-13 | 0 | active |
| K-033 | 工具链 | toolchain | 能否用符号链接做「一处正本」，判据是 | WXG-T-043 | 2026-09-13 | 0 | active |
| K-034 | 工具链上下文 | toolchain-context | 协议第二跳的准入条件不能沿用「热度 + 体积」——引用面覆盖率必须独立成硬门（D2） | WXG-T-044 | 2026-09-13 | 0 | active |
| K-035 | 流程 | process | 文档状态列混淆「规格已写」与「代码已实现」= 可访问性假绿的温床 | WXG-T-084 | 2026-09-14 | 0 | active |
| K-036 | 流程门禁 | process-gate | 多项串联的门禁若「失败即短路」且「缺对象仍报绿」，它的 ✅ 不构成任何证据 | WXG-T-084 | 2026-09-15 | 0 | active |
| K-037 | 流程门禁 | process-gate | 「指令流层可证」≠「屏幕层可证」：Node 探针全绿不得抬升表现层结论 | WXG-T-092 | 2026-09-15 | 0 | active |
| K-038 | 测试守卫 | testing-guard | 自动化统一走「便捷旁路 API」，真输入链可以整段断链而全绿 | WXG-T-096 | 2026-09-15 | 0 | active |
| K-039 | 流程 | process | 报绿之后又动了源码：交付自述必须与最终状态同一时点 | WXG-T-096 | 2026-09-15 | 0 | active |
| K-040 | 判据 | criteria | 判据回写轮的三个读数陷阱：改严≠回归、作废≠平凡真、文档一致≠代码一致 | WXG-T-098 | 2026-09-15 | 0 | active |
| K-041 | 判据 | criteria | 容差写法：不得吞掉被测变更，帧量化只进时刻轴 | WXG-T-098 | 2026-09-15 | 0 | active |
| K-042 | 测试守卫 | testing-guard | 几何单一真源化后测试失去自证能力，须另配不依赖该真源的不变量守卫 | WXG-T-097 | 2026-09-15 | 0 | active |
| K-043 | 工具链 | toolchain | 取证脚本里「装载动作」必须写在模块 import 之前，否则拿到上一轮旧产物造出假 FAIL | WXG-T-097 | 2026-09-15 | 0 | active |
| K-044 | 判据 | criteria | 判定上限由「判据完备性」决定，不由实现进度决定；且不得把「缺通道」当预期写进 PASS 条件 | WXG-T-097 | 2026-09-15 | 0 | active |
| K-045 | 流程台账协作 | process-ledger-sync | 同一台账文件被并发会话同时写时，`git add <整文件>` 会把别人的 WIP 捎进本单提交 | WXG-T-097 | 2026-09-15 | 0 | active |
| K-046 | 流程台账 | process-ledger | 领号必须读「工作树全文」的全局最大号，只读已提交的头注必撞号 | WXG-T-106 | 2026-09-15 | 0 | active |
| K-047 | 判据 | criteria | 幂等判据必锁「自己写出的产物字形」，写方与读方不同源时假绿与自毁同时存在 | WXG-T-106 | 2026-09-15 | 0 | active |
| K-048 | 工具链门禁 | toolchain-gate | 装置自指文件必须让索引取工作树字节，否则重建-add-校单遍不收敛 | WXG-T-112 | 2026-09-15 | 0 | active |
| K-049 | 工具链 | toolchain | 自测夹具必须由被测生成器播种、依赖按整目录拷贝，否则门禁一扩就整片假红 | WXG-T-121 | 2026-09-16 | 0 | active |
| K-050 | 流程台账 | process-ledger | 缺陷号（`BD-NN`）与任务号同规：领号须读工作树全文，且「已登记 BD-xx」的声明必须回查台账是否真有正本行 | WXG-T-119 | 2026-09-16 | 0 | active |
| K-051 | 判据 | criteria | 规格里的「图元/包体增量」数值是立项时点的推论，落码后必须差分复算、不得沿用 | WXG-T-150 | 2026-09-17 | 0 | active |
| K-052 | 判据渲染 | criteria-render | 动效时长常量一旦决定「事件发生在哪一帧」，它就是玩法时序而非表现层参数，判据与守卫都得换档 | WXG-T-150 | 2026-09-17 | 0 | active |
| K-053 | 流程 | process | 冻结「语义/行为」反转（数值不变）走「反转批」固定顺序，防漏回写散落的旧裁定 | WXG-T-165 | 2026-09-18 | 0 | active |
| K-054 | 判据 | criteria | 「未登记」不等于「已证伪」：纸面缺账不能推翻真机实证，回滚前必须分清这两种缺失 | WXG-T-129 | 2026-09-18 | 0 | active |
| K-055 | 判据渲染 | criteria-render | 「连通块」API 的返回序是行主序、不是距锚序：「就近/最近」语义取前 N 前必须显式重排 | WXG-T-168 | 2026-09-18 | 0 | active |
| K-056 | 判据渲染 | criteria-render | 渲染里「未解锁/扩展」的视觉语言必须随容量语义常量派生：裸行号判定会把已开放行画成未开放，并反噬成「假容量」缺陷报告 | WXG-T-168 | 2026-09-18 | 0 | active |
| K-057 | 流程 | process | 「立项单」与「ADR 状态行」都不会被实施它们的另一张单自动收口，核销时要成对扫 | WXG-T-166 | 2026-09-19 | 0 | active |
| K-058 | 工具链上下文 | toolchain-context | 「已写进 .gitignore」不等于「已排除出索引产物」——枚举型走盘生成器只认自己的硬编码跳过集 | WXG-T-176 | 2026-09-19 | 0 | active |
| K-059 | 流程 | process | 用「甲/乙/丙」转述既有候选清单时必须带正文锚——字母会换义 | WXG-T-167 | 2026-09-19 | 0 | active |
| K-060 | 测试守卫 | testing-guard | 变异自检里断言「方向」选错会留下伪绿：被测标量在变异下「冻结在旧非零值」而非归零时，存在性断言无判别力 | WXG-T-128 | 2026-09-19 | 0 | active |
| K-061 | 测试 | testing | `noAssemble` 下手工铺盘 ≠ 装配：子系统内部索引未建，表现为「点名了但不动手」，极易误判为业务缺陷 | WXG-T-128 | 2026-09-19 | 0 | active |
| K-062 | 测试 | testing | 事件驱动宿主的输入位移必须进单测：prev 在帧首结算会把帧间到达的位移吞成 0 | WXG-T-178 | 2026-09-19 | 0 | active |
| K-063 | 判据渲染 | criteria-render | 会「静默转移」的锚不能当距离排序基准：消费序基准与展示坐标必须分离 | WXG-T-183 | 2026-09-20 | 0 | active |
| K-064 | 判据 | criteria | 跨工具链的「草案自报元数据」必须被消费端复核归一：手工合规草案的单测永远抓不到生产端的字段说谎 | WXG-T-179 | 2026-09-20 | 0 | active |
| K-065 | 环境 | environment | 国内云 VPS 上 Docker 部署必踩的两道坎：镜像仓库不可达 + 云侧安全组（与主机防火墙是两层） | WXG-T-179 | 2026-09-20 | 0 | active |
| K-066 | 工具链 | toolchain | 长期分支间用 squash 同步 ⇒ 下次同步「全域冲突」，且 3-way 会静默产出重复定义 | WXG-T-179 | 2026-09-20 | 0 | active |
| K-067 | 判据渲染 | criteria-render | 「就近」排序的度量必须与集合的连通定义同度量，且多消费口共用一份序 | WXG-T-186 | 2026-09-22 | 0 | active |
| K-068 | 关卡与生成链 | patterns | 关卡生成链四段连锁模式 | WXG-T-203 | 2026-09-22 | 0 | active |
| K-069 | 关卡与生成链 | patterns | 部分错位「整区域就位 + 子集置换」构造模式 | WXG-T-203 | 2026-09-22 | 0 | active |
| K-073 | 接入 | onboarding | 外部 skill 批次接入：上游正文零改写 + 本地差异集中登记到 INDEX 批次节 | WXG-T-208 | 2026-09-24 | 0 | active |
| K-074 | 接入 | onboarding | 接外部能力前先机械验源：「仓库存在」≠「有可转换的 SKILL.md」 | WXG-T-208 | 2026-09-24 | 0 | active |
| K-075 | 接入 | onboarding | 外部决策模型（Jev/System One 类）接入前先过四条件滤网；beads-studio 用例已证伪并拆除，候选场景留档待立项 | — | 2026-09-24 | 0 | active |
| K-076 | 测试 | testing | 脏工作树里「这条测试红是不是我引入的」必须用 stash 隔离实测判定，不得凭直觉归因 | WXG-T-169 | 2026-09-26 | 0 | active |
| K-077 | 引擎Cocos | engine-cocos | 给既有渲染路径加缩放/档位能力时，必须盘点该路径所有「绝对像素量」——凡与比例制几何同屏对照者要一起归一 | WXG-T-169 | 2026-09-26 | 0 | active |
| K-078 | 跨IDE | cross-ide | 跨域共用批次号（`v1.5-rN` 族）取号必须全仓扫占用，「本文件已见最大号」推不出空号 | WXG-T-169 | 2026-09-26 | 0 | active |
| K-079 | 引擎Cocos | engine-cocos | 「参数还在、通道已死」：换肤/转正会让表现层入参失去承载体，改值前先验消费者 | WXG-T-169 | 2026-09-26 | 0 | active |
| K-080 | 跨IDE | cross-ide | `kb:sync` 的「谁先跑谁归因」：无主条目会被恰好先运行的那次 sync 记进别人的 Task 号 | WXG-T-169 | 2026-09-26 | 0 | active |
| K-081 | 工具链 | toolchain | 台账详情节的节标题只认「整行形状」：`## WXG-T-0NN` 后带文字 = 节静默丢失 | WXG-T-0 | 2026-09-26 | 0 | active |
| K-082 | 测试 | testing | 珠体族视觉改动 ⇒ 封箱对照腿必然红是预期行为，唯一合法通道 = 复评归因（禁自更新基准） | WXG-T-214 | 2026-09-26 | 0 | active |
| K-083 | 测试 | testing | 「面积占比 ≥X%」是代理指标不是感知标准；感知判据 = 对比度（3:1）+ 样本视角（≥1°），且面积账必须含圆角修正 | WXG-T-214 | 2026-09-26 | 0 | active |
| K-084 | 判据 | criteria | 冻结标量的语义换源会翻转「由该标量派生的显示态分支」，整帧基线随之失效——换源批必须同批登记封箱复评 | WXG-T-217 | 2026-09-27 | 0 | active |
| K-085 | 测试 | testing | 缩放/焦点几何的实现与测试一律从布局真源取数，手推「屏幕位置式」必漂 | WXG-T-217 | 2026-09-27 | 0 | active |
| K-086 | 测试 | testing | α 有两个合法计数式（显式 alpha ∨ rgba 色串），不注明就得到同一盘面两套数 | WXG-T-218 | 2026-09-27 | 0 | active |
| K-087 | 跨IDE | cross-ide | 并发会话的「台账已落 / 代码不在工作树」不一致：下游把层集当配方真源前必须先做 patch↔现树对账 | WXG-T-218 | 2026-09-27 | 0 | active |
| K-088 | 测试 | testing | 渲染形态换轨（图元 → 位图）会让「以图元为统计域」的机检判据当场不可执行 ⇒ 换轨批必须先重设判据，⛔ 沿用旧式当已验 | WXG-T-219 | 2026-09-27 | 0 | active |
| K-089 | 测试守卫 | testing-guard | 守卫脚本硬编码的目标值与冻结真源脱钩 ⇒ 断言永不触发（假绿守卫）；投放重物前要先实测「守卫能不能红」 | WXG-T-219 | 2026-09-27 | 0 | active |
| K-090 | 环境 | environment | 设备本地存储（`wx.USER_DATA_PATH` / IndexedDB）不是分发通道：开发机预热的缓存在玩家设备上恒为空 | WXG-T-219 | 2026-09-27 | 0 | active |
| K-091 | 判据渲染 | criteria-render | 满铺底图的相邻 rect 会因 AA 边缘覆盖不足而漏出底层：外扩同色可根治，度量必须用「相对局部底色的亮度跳变」而不是纯白阈值 | WXG-T-235 | 2026-10-03 | 0 | active |
| K-092 | 环境 | environment | 走预构建产物的 dev 工具：改源码不会自动生效，参数表现为「静默不生效」而不是报错 | WXG-T-235 | 2026-10-03 | 0 | active |
| K-093 | 工具链门禁 | toolchain-gate | 提交信息 body 里的 markdown 表格会被 commit-msg 钩子拦下，且报错文案指向的规则清单是误导 | WXG-T-235 | 2026-10-03 | 0 | active |
| K-094 | 测试 | testing | dev 调试注入不得绕过玩法命令层直写权威状态（守恒类玩法会被造成死盘） | WXG-T-244 | 2026-10-04 | 0 | active |
| K-095 | 判据 | criteria | 「颜色画错了」类投诉先跑逐色计数守恒等式定性，再决定读渲染层还是数据层 | WXG-T-244 | 2026-10-04 | 0 | active |
| K-096 | 环境 | environment | 环境事实表记的是「快照日」不是「现状」，下游当永久事实引用会造出根本不存在的结构性阻塞 | WXG-T-247 | 2026-10-05 | 0 | active |
| K-097 | 引擎Cocos | engine-cocos | 「不为高 DPR 投放高分辨率资产」≠「高 DPR 设备上不会运行时放大」——投放决策与放大率是两个正交维度，裁一个必须成对登记另一个 | WXG-T-247 | 2026-10-05 | 0 | active |
| K-098 | 环境 | environment | headless Chromium 取「真 GPU」计时读数的三个坑：默认是软件光栅、扩展枚举名不按文档惯例、帧间隔被 vsync 锁死 | WXG-T-247 | 2026-10-06 | 0 | active |
| K-099 | 引擎Cocos | engine-cocos | Cocos 宿主里「拿玩法读数」要先分对象层：`app.game` 是 Shell、盘面真身在 `game.play`；取错一层静默返回 0 / setter 无效，而不是报错 | WXG-T-247 | 2026-10-06 | 0 | active |
| K-100 | 引擎Cocos | engine-cocos | 比「换渲染载体」便宜的第一收益往往在载体之外：先量脏帧再比载体；探针热切换载体时「载体状态位」必须最后改 | WXG-T-247 | 2026-10-06 | 0 | active |
| K-101 | 判据 | criteria | 节流/跳帧类优化会让「被优化量」的样本数骤降 ⇒ 该指标当场失去判别力；A/B 开工前先定一个不受门控影响的上游总成本列 | WXG-T-248 | 2026-10-06 | 0 | active |
| K-102 | 判据渲染 | criteria-render | 给渲染链加「跳帧」类优化时，落点选在回调时机而不是返回值形状；形状一变就击穿整帧封箱基线，而跳帧带来的宿主契约变化必须同批登记 | WXG-T-248 | 2026-10-06 | 0 | active |
| K-103 | 测试 | testing | 截图差分非零不直接计缺陷：先拿「与被测改动无关的两个历史运行」做控制对照，把运行间状态漂移与真缺陷分开 | WXG-T-248 | 2026-10-06 | 0 | active |
| K-104 | 引擎Cocos | engine-cocos | 测「去掉某层能省多少」的上界档：必须停用组件本身，不能只是不喂命令——`clear()` 在绘制入口内部，不喂 = 上一帧内容继续提交 ⇒ 读数是一份冻住的旧画面而不是该层的缺席成本 | WXG-T-249 | 2026-10-05 | 0 | active |
| K-105 | 流程 | process | 「改裁」不是把 DEC 正文那一行换个结论：同批必扫四节，并把旧推荐原样留作改道证据 | WXG-T-251 | 2026-10-05 | 0 | active |
| K-106 | 工具链 | toolchain | 「门禁跑过」≠「新文件被门禁看到」：守卫输出计数而非清单，覆盖要自证 | WXG-T-253 | 2026-10-05 | 0 | active |
| K-107 | 判据 | criteria | 像素 A/B 的「基线臂」必须逐层对齐现役绘制序，否则工具少画的一层会被读成候选方案的代价 | WXG-T-254 | 2026-10-05 | 0 | active |
| K-108 | 引擎Cocos构建 | engine-cocos-build | 运行时按 uuid 字符串加载的资产不会进 Cocos 构建产物 ⇒ 「静默降级」必须配一条产物级门禁，源码引用 grep 与 config.json 明文 grep 都不算取证 | WXG-T-255 | 2026-10-05 | 0 | active |
| K-109 | 引擎Cocos | engine-cocos | 层序死结优先「删掉引起冲突的对象」，而不是给数据模型加「层归属标记」——同一绘制体里两成员必须分别站在另一层上/下两侧时，加标记 = 扩协议，删对象 = 缩问题面 | WXG-T-256 | 2026-10-05 | 0 | active |
| K-110 | 引擎Cocos | engine-cocos | 改「渲染真源」字段前必须先 grep 两侧消费方：canvas2d 吃了 ≠ Cocos 吃了，harness 全绿掩盖的是「某个宿主根本没读这个字段」 | WXG-T-256 | 2026-10-05 | 0 | active |
| K-111 | 引擎Cocos构建 | engine-cocos-build | 「顺手重建产物」前先确认构建档：脚本默认档（debug）≠ 门禁基线档（release）⇒ 一次重建就能原地覆盖在册产物并把包体门禁打红 | WXG-T-256 | 2026-10-06 | 1 | active |
| K-112 | 引擎Cocos构建 | engine-cocos-build | 异步资源的「只取一次」memo 要记 Promise，不能记「试过」标志位 + 结果槽 | WXG-T-256 | 2026-10-05 | 0 | active |
| K-113 | 引擎Cocos构建 | engine-cocos-build | 跨 Bundle 按需加载用 `assetManager.loadAny({ bundle, path }, cb)`；`Bundle.load(path, Type, cb)` 三参在 3.8.8 把回调当 options | WXG-T-256 | 2026-10-05 | 0 | active |
| K-114 | 判据 | criteria | 封箱基准「只插键、不动几何」类修订：闭合自证 = 剥键后 sha 逐字节 ≡ 前态锁 + 带键条数 = 登记常量，强于逐行 diff | WXG-T-256 | 2026-10-05 | 0 | active |
| K-115 | 判据 | criteria | 判据「方向翻转」（不得命中 → 必须命中）必须与「断言数不变」同批登记，否则读者无法区分翻转与软化 | WXG-T-256 | 2026-10-05 | 0 | active |
| K-116 | 引擎Cocos | engine-cocos | 给渲染命令加「层归属」标记前，先枚举每个宿主的绘制模型：单趟按命令序绘制的宿主天然免疫，可能只有一个 adapter 需要改 | WXG-T-256 | 2026-10-05 | 0 | active |
| K-117 | 判据渲染 | criteria-render | tint mask 的透明度不在 A 通道：像素审计必须逐通道，「哪张是权威资产」用重跑生成器比 md5 判定 | WXG-T-257 | 2026-10-05 | 0 | active |
| K-118 | 测试 | testing | 修像素级缺陷前先看「门是什么类型的门」；目标文件未入库（无 HEAD 基线）时 A/B 对照臂 = 摘掉新增那一笔调用重建 | WXG-T-257 | 2026-10-05 | 0 | active |
| K-119 | 工具链上下文 | toolchain-context | pre-commit 尾部那句「索引与暂存不一致」会掩盖真因；ctx B 越限要先定责再分流，豁免资格由政策而非方便决定 | WXG-T-260 | 2026-10-06 | 0 | active |
| K-120 | 引擎Cocos构建 | engine-cocos-build | 镜像拷贝树删资产必须「正本 + 拷贝件 + `.meta`」三处成对；只删拷贝件会被 `sync:check` 拦下并拒绝构建（OUT 与 OVER 两个方向都红） | WXG-T-259 | 2026-10-06 | 0 | active |
| K-121 | 美术派生 | art-derivation | 迭代缩边前必须先做逐列亮度剖面诊断，搞清用户所见「宽带」的真实像素构成 | WXG-T-268 | 2026-10-12 | 0 | active |
| K-122 | 美术派生 | art-derivation | 全局平滑核会把局部裁切改动跨分支传播，须按分支钳制或收紧作用域 | WXG-T-268 | 2026-10-12 | 0 | active |
| K-123 | 流程门禁 | process-gate | 登记「违例」前先确认判据对象在现役代码里存在——提案图上的标定 ≠ 入库实现 | WXG-T-265 | 2026-10-13 | 0 | active |
| K-124 | 判据 | criteria | 静态兜底常量写进 `max(常量, 运行时接口值)` ⇒ 常量升格成下限，真机反被宏当家 | WXG-T-265 | 2026-10-13 | 0 | active |
| K-125 | 测试变更 | testing-change | 语义从「取大」换到「优先」时，`≥` 型不变式没有判别力，必须补一条相等式 | WXG-T-265 | 2026-10-13 | 0 | active |
| K-126 | 判据实测 | criteria-measure | 同一张美术在不同像素网格下量出的「设计 px」并不相同 ⇒ 跨批复用实测值前先对齐网格 | — | 2026-10-13 | 0 | active |
| K-127 | 工具链图像 | toolchain-image | PIL `ImageDraw.floodfill` 在 `L` 模式图上静默不灌（0 像素变化、不报错）⇒ 二值补洞别用它 | — | 2026-10-13 | 0 | active |
| K-128 | 判据实测 | criteria-measure | 在暖色浅底上抠「亮白但自带渐变」的实体：判据要用 | — | 2026-10-13 | 0 | active |
| K-129 | 测试变更 | testing-change | 往皮肤调色板加一枚字段在本仓是「三处联动」的改动，逐道修会逐道漏；台账那一道的修法只有一条 | — | 2026-10-13 | 0 | active |
| K-130 | 判据实测 | criteria-measure | 量「某件的底缘在第几行」必须把「本体描边」与「柔投影」分成两个读数，占比型判据会系统性把投影算进本体 | — | 2026-10-14 | 0 | active |
| K-131 | 判据实测 | criteria-measure | 当作「后续测量基准」交付的位图必须无损编码，有损重编码会让「未改动区域逐字节相同」这条自证直接失效 | — | 2026-10-14 | 0 | active |
| K-132 | 美术派生 | art-derivation | 要「把已有画面画矮 N px」时，块状上移会削掉带内实体件；唯一不切穿的术式是「匀色带内删带 + 下段上移 + 末行平铺回填」 | — | 2026-10-14 | 0 | active |
| K-133 | 美术派生 | art-derivation | 乘性编码资产的不变量必须写成断言；重采样的负瓣会把实体亮边甩进低 alpha 影区并被反除放大 | WXG-T-269 | 2026-10-14 | 0 | active |
| K-134 | 美术派生 | art-derivation | 含「悬在实体外的影」的 9-slice 元素：切片线必须把悬影整块关进端帽，⛔ 整图横拉会把影按倍率摊平 | WXG-T-269 | 2026-10-14 | 0 | active |
| K-135 | 美术派生 | art-derivation | 复用上一批的尺子：先对量纲，再把当初那份原始脚本重跑一遍取靶值 | WXG-T-269 | 2026-10-14 | 0 | active |
| K-136 | 工具链门禁 | toolchain-gate | 文档批「本地门全绿」可以是假绿：`ctx:check` 默认校验 HEAD，暂存态超限只有 pre-commit 看得到 | WXG-T-289 | 2026-10-17 | 0 | active |
| K-137 | 流程台账协作 | process-ledger-sync | 拆分件写好的「待主理人批准后粘贴」不会自动落地：五批代码已入库，主表与 Epic 宿主表仍搜不到该号 | WXG-T-284 | 2026-10-17 | 0 | active |
| K-138 | 工具链图像 | toolchain-image | i2i 的 denoise 是「风格 ↔ 结构」单调权衡，且不承载离散状态语义 ⇒ 状态位必须程序化重画 | — | 2026-10-18 | 0 | active |
| K-139 | 环境 | environment | 交付格式的判据是「目标运行时能不能解码」，压缩率不构成选型依据；带「未验证前提」的格式裁定不得进产线口径 | — | 2026-10-18 | 0 | active |
| K-140 | 判据实测 | criteria-measure | 逐对象输出的工具，取数必须按对象名锚定；`tail` 取末行会把最后一个对象的读数当成第一个 | — | 2026-10-18 | 0 | active |
| K-141 | 流程 | process | 常驻文件顶到 token 硬门时的处置顺序：先搬「已被机械守卫或强制注入层重复」的内容，⛔ 不是删决策指引、也不是调阈值 | WXG-T-292 | 2026-10-18 | 0 | active |
| K-142 | 跨IDE | cross-ide | 「不擅自 push」的纪律会被 IDE 自动同步静默绕过；推送状态只能靠 ls-remote / reflog 取证，`git status` 永远看不出来 | WXG-T-292 | 2026-10-18 | 0 | active |
| K-143 | 测试守卫 | testing-guard | 同一个「引用集」被生成器与门禁各写一份解析正则 ⇒ 一侧的「无条件保留」例外永不触发，规则形同虚设 | WXG-T-293 | 2026-10-18 | 0 | active |
| K-144 | 测试守卫 | testing-guard | 同一个「零响应」结论由两条不同机制各自达成时，只写一例 ⇒ 变异只能拆掉一条，另一条恒绿 | WXG-T-295 | 2026-10-19 | 0 | active |
| K-145 | 接入 | onboarding | 验源时 `curl raw.githubusercontent.com` 失败 ≠ 仓库/上游文件不存在：同一主机名下 endpoint 要分层探 | WXG-T-331 | 2026-10-20 | 0 | active |
| K-146 | 接入 | onboarding | 沉淀 skill 快照必登记 provenance；取「本机已装副本」者刷新要「先 diff 不自动盖」，且 `_repos/` 内嵌克隆一律不入库 | WXG-T-331 | 2026-10-20 | 0 | active |
| K-147 | 接入 | onboarding | 接本地代理/改道类工具前先查「宿主能否自定义模型端点」；闭源 GUI IDE 上这类能力直接不可用，只能退到显式调用档 | WXG-T-330 | 2026-10-21 | 0 | active |
| K-148 | 关卡与生成链 | patterns | 章节内容双轴模型：展示轴靠章文件 `levels[]`，id 轴靠 manifest `order` | WXG-T-341 | — | 0 | active |
| K-149 | 判据实测 | criteria-measure | 组合图（plate）满密度宫进不了「普通关」：规格要的「≤60% 整区域就位」档工具没实现（已补），补完实测又拓出两件事——规格那句「reg60 = 90–96 taps 达标」绑的是旧尺＋合成大色块盘（真实照片同构造现尺要 229–257 步），而门禁⑦ 对 boss 只设下限 ⇒ 出口在 boss 档不在普通关档 | WXG-T-341 | 2026-10-21 | 0 | active |
| K-150 | 判据实测 | criteria-measure | 带快照回滚的写事务，「本次改动叫什么名字」这类诊断信息必须赶在回滚之前采集——回滚一跑，落盘痕迹就不存在了 | WXG-T-341 | 2026-10-21 | 0 | active |
| K-151 | 测试变更 | testing-change | 关卡「扩池」是破坏性存档变更：关表长度即 `DEMO_LEVEL_COUNT`，降级矩阵按「长度不符 → 重置全 0」静默清历史星 | WXG-T-341 | 2026-10-21 | 0 | active |
| K-152 | 测试变更 | testing-change | 把「本版快照」当不变式硬写的测试，会在内容投放变更时批量假红并淹没真信号 | WXG-T-341 | 2026-10-21 | 0 | active |
| K-153 | 流程 | process | 双轨并行 spawn 会在同一工作树上制造「预设冲突」——汇编时必须逐条追问「这条结论在谁的形态选择下才成立」 | WXG-T-343 | 2026-10-22 | 0 | active |
| K-154 | 文档引用 | doc-reference | 文档内部编号裸用会构成跨角色上下文断链；转述层必须先给人话结论，编号只作括号附注 + 出处链接 | WXG-T-343 | 2026-10-22 | 0 | active |
| K-155 | 流程对账 | process-audit | 同一份决策文里「决策条文」与「施工清单」各写各的 ⇒ 执行者照清单交付无过、决策却未兑现；落码批验收必须逐字段对账，并复核既有断言是否真消费了被改的那条轴 | WXG-T-344 | 2026-10-22 | 0 | active |
| K-156 | 判据实测 | criteria-measure | 度量「已有构建产物」的读数（包体、快照、生成物校验）必须先核对产物时间戳，否则读到的是上一批的数 | WXG-T-345 | 2026-10-22 | 0 | active |
| K-157 | 测试变更 | testing-change | 夹具手工拼出的「最小形状」若与生产装配形状不同，对数据形状敏感的边界分支就永远走不到，变异也不会红 | WXG-T-345 | 2026-10-22 | 0 | active |
| K-158 | 流程台账协作 | process-ledger-sync | 跨会话「只披露不代填」是双向通道：对方会话会读头注并照做，判归属要用 mtime 而不是 git status | WXG-T-346 | 2026-10-22 | 0 | active |
| K-159 | 工具链Git | toolchain-git | `git commit` / `git push` 的输出接 `head`、`tail` 会被 SIGPIPE 中断，留下「索引已暂存、HEAD 未动」的半态 | WXG-T-349 | 2026-10-22 | 0 | active |
| K-160 | 跨IDE | cross-ide | 终端按列宽折行后的输出抄进编辑工具会夹入「词内假空格」；中文正文改完必做一次空格复核 | WXG-T-349 | 2026-10-22 | 0 | active |
| K-161 | 判据实测 | criteria-measure | 「文档值 ≠ 代码值」只是不等，不自动等于「文档落后」；判漂移方向前必须先列该标识的消费点并按被检域检索 | WXG-T-350 | 2026-10-22 | 0 | active |
| K-162 | 跨IDE | cross-ide | 向 Markdown 表格追加行时拿「半截行」当追加锚 ⇒ 把相邻整行吞掉且工具不报警 | WXG-T-354 | 2026-10-23 | 0 | active |
| K-163 | 环境 | environment | `dev/harness/.smoke/` 残留累积到 500+ 条目后，harness 冒烟会「假 FAIL」（`SAFE_DELETE_BULK_CONFIRM_REQUIRED`） | WXG-T-351 | 2026-10-23 | 0 | active |
| K-164 | 跨IDE | cross-ide | 两会话在同一工作区改同一个文件 = 后写者整文件覆写，前者的改动会静默消失、`git status` 看不出来 | WXG-T-351 | 2026-10-23 | 0 | active |
| K-165 | 判据实测 | criteria-measure | 改判一条冻结规则前，先取证它到底有没有落码：从未实现的纸面规则改了是零返工，已落码的改了成本全在迁移与回归 | WXG-T-359 | 2026-10-23 | 0 | active |
| K-166 | 关卡与生成链 | patterns | 章内「末位 = boss」的落位必须 append，boss 标记收尾统一设 | WXG-T-364 | 2026-10-24 | 0 | active |
| K-167 | 测试 | testing | 金样本漂移归因必须做「单变量回退实验」：`total`/`kinds` 腿与 `sha` 腿可以来自两个不同批次，只按 sha 拐点推测会把两腿并成一腿 | WXG-T-375 | 2026-10-24 | 0 | active |
| K-168 | 工具链Git | toolchain-git | 查「某个字段的值被谁改过」⛔ 拿 `git log -S` 搜键名（pickaxe 数的是出现次数 ⇒ 同行换值不命中，会得到假的「从未改过」），须改 `-G` 正则或搜旧值 | WXG-T-375 | 2026-10-24 | 0 | active |
| K-169 | 流程台账 | process-ledger | `check:tasks` 按裸竖线切主表行：行内写管道或命令即被判「列数 N ≠ 5」 | WXG-T-378 | 2026-10-25 | 0 | active |
| K-170 | 流程台账 | process-ledger | 单文件上限是硬顶：往详情节追加前先估 tok，撞顶后再挤会白跑一轮 pre-commit | WXG-T-378 | 2026-10-25 | 0 | active |
| K-171 | 工具链上下文 | toolchain-context | 预算型生成物「恒贴上限」是填充线造成的，不是素材过多：余量小先查填充逻辑，别先砍池 | WXG-T-380 | 2026-10-25 | 0 | active |
| K-172 | 流程台账 | process-ledger | `TASKS-DETAIL` 节标题必须裸写 `## WXG-T-NNN`：带副标题会被 `parseDetail` 漏认，门却报「没有此小节」 | WXG-T-381 | 2026-10-25 | 0 | active |
| K-173 | 工具链 | toolchain | `String.replace` 的替换串含 `$` 会被当成替换模式（`$&` = 整匹配、反引号 = 匹配前、`$'` = 匹配后）：机械改文档必须用函数替换 | WXG-T-382 | 2026-10-25 | 0 | active |
| K-174 | 工具链 | toolchain | 同一份映射登记在两处且无机械校验，必然漂移：能派生就派生，不能派生就上「三向」门 | WXG-T-384 | 2026-10-25 | 0 | active |
| K-175 | 流程门禁 | process-gate | 给某个状态加门之前，先让生产该状态的工具满足它：否则第一个合法操作就会把门打红 | WXG-T-385 | 2026-10-25 | 0 | active |
| K-176 | 工具链 | toolchain | 工具回显会把「斜杠分隔的数字日期」渲染成连字符形态，符号形态的取证只能读字节 | WXG-T-393 | 2026-10-25 | 0 | active |
| K-177 | 工具链 | toolchain | 日期存在性判据不能只看 `Date.parse` 是否 NaN：日越位会静默滚到次日，必须按 UTC 解析后回比原串 | WXG-T-395 | 2026-10-25 | 0 | active |
| K-178 | 工具链Git | toolchain-git | `.gitignore` 的目录型规则（带尾斜杠）不匹配同名软链 ⇒ 隔离工作树里软链的 `node_modules` 漏成未跟踪 | WXG-T-412 | 2026-10-26 | 0 | active |
| K-179 | 工具链Git | toolchain-git | 解完 merge ≠ 解对：冲突标记能整块提交入库，本仓五道门无一拦 | WXG-T-412 | 2026-10-26 | 0 | active |
| K-180 | 工具链门禁 | toolchain-gate | `git rebase --continue` 不跑 pre-commit ⇒ 钩子里「自动重建并 re-add」的产物（ctx 三件 + `memory/INDEX.md`）不会进结果提交 | WXG-T-412 | 2026-10-26 | 0 | active |
| K-181 | 工具链门禁 | toolchain-gate | 裸 `--selftest` 模式没有 package.json 入口时，就落在自测完整性守卫的枚举面之外 ⇒ 装置自测可以长期零执行而无人知 | WXG-T-415 | 2026-10-26 | 0 | active |
| K-182 | 工具链Git | toolchain-git | 合并时按「保留一侧」整块解台账 ⇒ 已入库的主表行与详情节一起消失，头注却留着；门禁只在「提交窗口署号」事后报警 | WXG-T-416 | 2026-10-26 | 0 | active |
| K-183 | 跨IDE | cross-ide | 抽取型重构 = 复制：并发批改到同一函数时先集成基线再按最新原件重抽，抽后 grep 指向被搬区域的静态守卫随迁 | WXG-T-420 | 2026-10-26 | 0 | active |
| K-184 | 代码结构 | patterns | 宽扇入无状态协作从上帝类抽出的两型取向：无状态模块函数 vs「模块纯函数 + 构造期一次性 getter 宿主」 | WXG-T-420 | 2026-10-26 | 0 | active |
| K-185 | 判据渲染 | criteria-render | 触摸「按下→抬起同点」必须带抬起容差，且只许扩在已登记的那颗钮上 | WXG-T-443 | 2026-10-27 | 0 | active |
| K-186 | 判据渲染 | criteria-render | 「整体缩放」动画必须连内容一起缩：统一换算器 + `scale === 1` 返原引用 | WXG-T-443 | 2026-10-27 | 0 | active |
| K-187 | 工具链 | toolchain | 新守卫门上线第一件事是跑「裸读数」定档：存量只有「当场核销」或「SKIP 列出」两种归宿，⛔ 建豁免台账 | WXG-T-456 | 2026-10-27 | 0 | active |
| K-188 | 流程 | process | 跨轮续接先复核「世界是否已变」：并发会话若已交付同职责件，只补机械半边 + 单向指针，重复节整段删除 | WXG-T-456 | 2026-10-27 | 0 | active |
| K-189 | 测试守卫 | testing-guard | 自带 `--selftest` 的新脚本必须同批入 `selftests.mjs::TIERS`，否则 `selftest:fast` 会「子项全绿却整档红」 | WXG-T-456 | 2026-10-27 | 0 | active |
| K-190 | 流程 | process | 冻结表改值必须「§3 行 + changelog + 落码」同批三件套：只落码不回写 §3，机械门看不见，要等下轮 review 才暴露 | WXG-T-457 | 2026-10-27 | 0 | active |
| K-191 | 流程 | process | §4 事件表对齐前先判「通道归属」：开放数据子域消息不是游戏事件总线 | WXG-T-457 | 2026-10-27 | 0 | active |
| K-192 | 流程门禁 | process-gate | 门禁全绿 ≠ 值域全对：SKIP 清单本身就是审计输入，且 review 报告里的反引号等式会反向污染门的 SKIP 面 | WXG-T-457 | 2026-10-27 | 0 | active |
| K-193 | 判据实测取证 | criteria-measure-evidence | 截图工具回显「Saved」不等于我读过它；凭上一轮印象描述本轮画面 = 臆述 | — | 2026-10-27 | 0 | active |
| K-194 | 判据实测取证 | criteria-measure-evidence | 换宿主复验前先确认读回口装在哪；探针缺失时改用「逐格行为判别」而不是猜 | — | 2026-10-27 | 0 | active |
| K-195 | 判据实测取证 | criteria-measure-evidence | 「UI 点了一下没反应」不能当规则判据；出口存在性要走引擎公开命令，道具类还须确认二次提交 | WXG-T-434 | 2026-10-27 | 0 | active |
| K-196 | 判据实测取证 | criteria-measure-evidence | 想加「可解性/容量」类门禁前，先查 `levels:check` 已有的硬拦闸与已被撤回的错论，否则会造出把合法内容判红的弱门 | WXG-T-434 | 2026-10-27 | 0 | active |
| K-197 | 判据实测取证 | criteria-measure-evidence | 宿主替身全绿 ≠ 真宿主能落盘：框架与 DOM 同名类型互相遮蔽，再加吞异常，一条存档链可以在浏览器里静默哑掉而 1928 例照绿 | WXG-T-434 | 2026-10-27 | 0 | active |
| K-198 | 判据实测取证 | criteria-measure-evidence | 「三浏览器全干净」不等于真机干净：降级臂开关由资产齐不齐决定，浏览器可能从未走过真机路径 | WXG-T-461 | 2026-10-28 | 0 | active |
| K-199 | 判据实测取证 | criteria-measure-evidence | 真机循环贵的缺陷：单文件多臂探针 + 启动参数选臂，一轮会话钉死环节 | WXG-T-461 | 2026-10-28 | 0 | active |
| K-200 | 工具链 | toolchain | 改中文文档的批量补丁必带「三段自证」：`assert count(old)==1` → 落盘 → `git diff` 必须是纯插入 | WXG-T-434 | 2026-10-28 | 0 | active |
| K-201 | 判据实测 | criteria-measure | 自造核算机前先读谓词的取值域：`isFillable` 只对 `empty` 格为真，⛔ 当「可落位」总称 | WXG-T-434 | 2026-10-28 | 0 | active |
| K-202 | 测试 | testing | 反证臂两条纪律：夹具走规则可达的走子链、红签名由实测量推而非手算预设 | WXG-T-434 | 2026-10-28 | 0 | active |
| K-203 | 流程门禁 | process-gate | 别人回填进文档的表格读数，收尾要用实测 JSON 生成期望串逐格对账；对账器的 MISS 必须先定性再动文档 | WXG-T-434 | 2026-10-28 | 0 | active |
| K-204 | 判据实测取证 | criteria-measure-evidence | 换盘面 ≠ 换样本：同一随机流 + 相同抽取值域的两次「复验」，统计量必然逐箱相同 | WXG-T-434 | 2026-10-28 | 0 | active |
| K-205 | 工具链图像 | toolchain-image | inpainting 的成败由 mask 是否「刚好覆盖」决定，膨胀没有统一安全值 | WXG-T-535 | 2026-11-01 | 0 | active |
| K-206 | 工具链图像 | toolchain-image | SAM 类分割模型只切「物体」不切文字，纯文字目标必须换语义型模型 | WXG-T-535 | 2026-11-01 | 0 | active |
| K-207 | 工具链图像 | toolchain-image | 参考 UI 件的立体感可能来自方向光而非描边 ⇒ 加深色描边前先比「环均值 vs 面均值」 | WXG-T-537 | 2026-11-02 | 0 | active |
| K-208 | 工具链图像 | toolchain-image | 硬边 alpha 经 LANCZOS 缩放会振铃出光晕，覆盖率高于理论圆面积 ⇒ 交付透明 PNG 前按低 α 归零 | WXG-T-537 | 2026-11-02 | 0 | active |
| K-209 | 测试变更 | testing-change | "逐字节复刻"类文件（mask-field.ts 等）不能一步拆分 835 行——必须逐模块 `mask:diff` 对拍绿后再拆下一模块，否则 1-bit 差异会导致四档漂移 | WXG-T-567 | 2026-11-03 | 0 | active |
| K-210 | 接入 | onboarding | 装外来 skill 前先读完 SKILL.md 正文：只写「Call the Skill tool for X,Y」的是薄壳，能力全在依赖件里 | WXG-T-569 | 2026-11-03 | 0 | active |
| K-211 | 接入 | onboarding | 外来 skill 先过「配置面 / SSOT 面 / 门禁面」三问，再谈装不装 | WXG-T-569 | 2026-11-03 | 0 | active |
| K-212 | 接入 | onboarding | 「一键装整套 skill」类安装器一律不进本仓：它写宿主目录，绕过四 IDE 链接与 `check:links` | WXG-T-569 | 2026-11-03 | 0 | active |
| K-213 | 工具链图像 | toolchain-image | 量化脚本 docstring 里的「⛔ 不再作为产出」有批次射程：跨批沿用前先查它防的是什么 | WXG-T-614 | 2026-11-11 | 0 | active |
| K-214 | 判据实测取证 | criteria-measure-evidence | 位图上量文字对比度必须按「字形矩形」取样：整条横带会混入容器高光与铆钉，min 被单个亮像素拉到近 1 | WXG-T-614 | 2026-11-11 | 0 | active |
| K-215 | 环境 | environment | IDE 内置浏览器视图处于 hidden 时，位图腿永远加载不完、截图接口直接报无可用视口 ⇒ 先判环境阻塞，别去修不存在的渲染 bug | WXG-T-614 | 2026-11-11 | 0 | active |
| K-216 | 测试守卫 | testing-guard | 宿主腿静默回退回归只能靠宿主腿控制台守卫抓：harness 腿自预烘对引擎腿死分支结构性盲 | WXG-T-617 | 2026-11-12 | 0 | active |
| K-217 | 环境 | environment | Chrome 启发式缓存会跨跑供旧 bundle：静态取证服务只发 Last-Modified、profile 复用 ⇒ 「修了复拍仍不画」；每跑独立 profile | WXG-T-617 | 2026-11-12 | 0 | active |
| K-218 | 工具链上下文 | toolchain-context | 门禁脚本用 `execFileSync` / `spawnSync` 捕获 stdout 时必须显式 `maxBuffer`：越过 1 MB 默认上限会 ENOBUFS，而 catch 兜底会把「读失败」伪装成「文件是空的」 | WXG-T-960 | 2026-11-16 | 0 | active |
| K-219 | 工具链图像 | toolchain-image | NEAREST 统缩会悄悄破掉上一步做好的强制镜像；收尾镜次的轴必须取画布中心，⛔ 用 bbox 中心 | WXG-T-1064 | 2026-11-25 | 0 | active |
| K-220 | 工具链上下文 | toolchain-context | 预算门已顶满的档案里加跨章新令：正解是落「已豁免的同页正本」，⛔ 塞进余量只有几十 token 的分册反复压缩 | WXG-T-1064 | 2026-11-25 | 0 | active |
| K-221 | 判据实测取证 | criteria-measure-evidence | 图像对称性读数两条必错路：按画布中线比对（图不居中造出假不对称）与拿无 alpha 的渲染件跑 alpha 判据（得恒真值） | WXG-T-1064 | 2026-11-25 | 0 | active |
| K-222 | 测试守卫 | testing-guard | 关卡 pattern 与 misplaced 不能各自做镜像收尾：游戏侧「珠色守恒」校验会当场拒装，证明两半是同一个多重集 | WXG-T-1068 | 2026-11-25 | 0 | active |
| K-223 | 流程门禁 | process-gate | 人工实测时长回流定价要锚 | WXG-T-1069 | 2026-11-25 | 0 | active |
| K-224 | 流程台账协作 | process-ledger-sync | 共享工作树里对台账文件做整文件 `git add`，会把并发会话刚写好的行与详情节一起替它提交 | WXG-T-1068 | 2026-11-25 | 0 | active |
| K-225 | 判据实测取证 | criteria-measure-evidence | 性能面板「帧耗时稳定」不能证伪卡顿——耗时量的是每帧成本，卡顿感来自位移在时间轴上的分布 | WXG-T-1076 | 2026-11-25 | 0 | active |
| K-226 | 测试守卫 | testing-guard | 在嵌入式/后台浏览器里跑帧节奏类取样，拿不到读数不是「仪表坏了」——hidden 页面的 RAF 被节流到近 0fps | WXG-T-1077 | 2026-11-25 | 0 | active |
| K-227 | 工具链拼豆 | toolchain-bead | 档位卡边关（D 距档界 < 0.2）只准拆色，靠补珠凑色数必跨档 | WXG-T-1060 | 2026-11-26 | 0 | active |
| K-228 | 工具链拼豆 | toolchain-bead | studio 量化器的 tier/time 是旧判档口径，⛔ 不能直接当游戏侧档位与定价真源 | WXG-T-1060 | 2026-11-26 | 0 | active |
| K-229 | 工具链拼豆 | toolchain-bead | 在 pattern 上 `paint_rect` 补格 = 悬空矩形色块；装饰必须先存在于母版 | WXG-T-1060 | 2026-11-26 | 0 | active |
| K-230 | 引擎Cocos | engine-cocos | 修 Cocos 层序不要逐帧钉全量兄弟位：建独立父节点把层级一次固定 | WXG-T-1122 | 2026-11-28 | 0 | active |
| K-231 | 工具链拼豆 | toolchain-bead | 紧裁的 bbox ⛔ 不能按「非零 alpha」取：边缘 AA 光晕散点会把框撑满整图 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-232 | 工具链拼豆 | toolchain-bead | studio 逐格众数采样会吞掉 <1 格厚的最小件；色数缺口在像素层补，⛔ 靠提示词 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-233 | 工具链拼豆 | toolchain-bead | 浅色/近黑部件在 kmeans 限色时会被并到近色 ⇒ 像素层先精确重映射到色板 hex 再上送 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-234 | 工具链拼豆 | toolchain-bead | N/C 档位错配的终盘：优先补一个盘内不存在的远族色升档，⛔ 裁 N 降档 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-235 | 工具链拼豆 | toolchain-bead | 大盘拆色按物理分区整片双色，⛔ 细条纹/棋盘 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-236 | 工具链拼豆 | toolchain-bead | F=0 的前提是主色 <50%：固定点下界 = 2·maxFreq − N | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-237 | 工具链拼豆 | toolchain-bead | 档位 N 越界先反推 `base`（N≈fill×base²），⛔ 重生成/裁图 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-238 | 工具链拼豆 | toolchain-bead | 生图返回的「纯黑 mask 底」并非 #000000（实测 [1,1,0] 附近杂值）⇒ 抠图背景判据用亮度阈值 + scipy 连通域，⛔ floodfill 严格等于黑 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-239 | 工具链拼豆 | toolchain-bead | 碎簇收敛用「贪心碎点求解器」迭代，⛔ 手改 FIX 字典逐轮对拆 | WXG-T-1136 | 2026-11-30 | 0 | active |
| K-240 | 工具链上下文 | toolchain-context | 走盘生成器从 `readdirSync` 升级 `git ls-files` 时必须叠加磁盘软链过滤并保留 `ENOENT` 语义 | WXG-T-1160 | 2026-12-03 | 0 | active |
| K-241 | 流程 | process | 规划极端边界测试场景前须先用闭式不等式验可达性，避免把数学不可达分支写进 spec | WXG-T-1159 | 2026-12-03 | 0 | active |
| K-242 | 流程对账 | process-audit | 纯测试补强单遇「另开单修的已知 bug」：盲审须跑「未来修法变异」并核对前置断言字段值域 | WXG-T-1157 | 2026-12-03 | 0 | active |
| K-243 | 跨IDE | cross-ide | 交接单须明示「存量/环境红只报不修」，防执行端越界改源码或删资产 | WXG-T-1157 | 2026-12-03 | 0 | active |
| K-244 | 流程对账 | process-audit | 盲审合取门先推状态机互斥性：`A && B` 中两态若互斥（进入其一必清另一）则分支永不生效 = 死代码，且旧测试可能正靠它侥幸绿（假绿方向相反） | WXG-T-1173 | 2026-12-05 | 0 | active |
| K-245 | 测试 | testing | 对复用快照对象做多帧对比，浅拷只隔离标量：投影原地复写的嵌套稳定缓冲（cells/slots 数组及其元素）仍别名到末态 ⇒ 中间帧失真可致假绿 | WXG-T-1173 | 2026-12-05 | 0 | active |
| K-246 | 流程对账 | process-audit | 隔离工作树里把主仓 `node_modules` 整目录软链进来 ⇒ bare specifier（`@wxgame/framework`）经链目标解析到主仓工作树代码，锚点复现失真且不会报红 | WXG-T-1145 | 2026-12-05 | 0 | active |
| K-247 | 工具链上下文 | toolchain-context | 知识条目把标题写在粗体闭合之后 ⇒ INDEX 活跃表标题列静默变「—」，而 kb:check / ctx:check / verify 全绿不报 | WXG-T-1145 | 2026-12-05 | 0 | active |
| K-248 | 流程对账 | process-audit | 回溯盲审「金样本重抓批」时，比较基线必须取「批首提交的父提交里那份夹具」，⛔ 拿锚点 commit 自带 blob 当在册态 —— 否则把批前另一批的重抓读成本批的未登记漂移 | WXG-T-1145 | 2026-12-05 | 0 | active |
| K-249 | 动效运行时 | motion-runtime | 固定槽位动效池的「完成后的装饰性占用段」会把占用窗撑到远大于可视窗；池满兜底必须优先回收已触底槽，⛔ 不得一律「立即落位/跳过动画」 | WXG-T-1149 | 2026-12-05 | 0 | active |
| K-250 | 判据实测取证 | criteria-measure-evidence | 真机小喇叭辐射下限 ~180–250Hz ⇒「音乐让位 ≥170Hz 给心跳」让了个空位 | WXG-T-1179 | 2026-12-12 | 1 | active |
| K-251 | 判据实测取证 | criteria-measure-evidence | harness 绿灯 ≠ 真机可感知——本批唯一发现全靠扫码 | WXG-T-1179 | 2026-12-12 | 1 | active |
| K-252 | 工具链 | toolchain | npx 半截安装面修完必须重启常驻进程——`_pathCache` 缓存负解析结果 | WXG-T-1179 | 2026-12-06 | 0 | active |
| K-253 | 测试 | testing | 官采金样 rig 不注位图 resolver ⇒ 纹理腿恒不入命令流；「投放资产 = 金样全量漂移」的预期须先核 rig 可达性 | WXG-T-1210 | 2026-12-08 | 0 | active |
| K-254 | 环境 | environment | 微信小游戏 Cocos 运行时中文字体 = 仅 OS 系统字；官方「系统字体」GetWXFont 只给 Unity 转换插件 | WXG-T-1210 | 2026-12-08 | 0 | active |
| K-255 | 引擎Cocos | engine-cocos | CLI 为新投放图签发 `.meta` 默认 `type=texture`，不产 spriteFrame 子资源 ⇒ blit 装载解不出 | WXG-T-1210 | 2026-12-08 | 0 | active |
| K-256 | 引擎Cocos | engine-cocos | 「帧尾只收本帧活跃集」的池回收 × 条件兜底门 × 脏帧门 = 弃用层永久残留（弹窗关闭残字） | WXG-T-1216 | 2026-12-09 | 0 | active |
| K-257 | 流程对账 | process-audit | 金样对拍出现「帧内命令数大跌」时，先做同帧结构对齐定性「缺陷 or 漂移」，⛔ 直接重抓入库 | WXG-T-1220 | 2026-12-10 | 0 | active |
| K-258 | 动效运行时 | motion-runtime | 热路径改「模块级预分配写槽」时，槽位类型必须与源类型同形；⛔ 只写部分字段再 `as` 强转回源类型交给消费者 | WXG-T-1220 | 2026-12-10 | 0 | active |
| K-259 | 环境 | environment | 微信小游戏 WebAudioContext「首响冷启动」：BGM 走 InnerAudio 文件路线时，首个 SFX start() 才是 WebAudio 侧第一次起流 ⇒ 解锁须静音预热 | WXG-T-1259 | 2026-12-12 | 0 | active |
| K-260 | 引擎Cocos构建 | engine-cocos-build | Agent 沙箱内跑 `build:cocos`：编辑器写自身用户数据目录 EACCES 崩在启动层，外层脚本照常打 Done 假绿；判真 = 产物 mtime + 当日构建日志体量 | WXG-T-1264 | 2026-12-14 | 0 | active |
| K-261 | 工具链图像 | toolchain-image | RGBA UI 件量化 ⛔ 用 PIL FASTOCTREE 直出（调色板 alpha 混染）⇒ 软阴影件走 pngquant、大面积二值 alpha 件走「octree + 调色板 alpha 吸附」 | WXG-T-1271 | 2026-12-14 | 0 | active |
| K-262 | 工具链Git | toolchain-git | `git rebase --continue` 误报「您必须编辑所有的合并冲突」而 `git ls-files -u` 已空 ⇒ 手动 `git commit -C <pick 哈希>` 补上提交再 continue 收尾 | WXG-T-1272 | 2026-12-14 | 0 | active |
| K-263 | 工具链上下文 | toolchain-context | rebase 撞 `ctx/` 生成件冲突（BUDGET/index.json UU）⇒ ⛔ 手工合或选边，跑 `ctx:build` 重建即解 | WXG-T-1272 | 2026-12-14 | 0 | active |
| K-264 | 引擎Cocos构建 | engine-cocos-build | 新增主包 Bundle 目录有三处隐性耦合点（载体装载表 / check-cocos-mask SHIPPED / check-assets bundles 数组），漏一处首跑门禁必红 | WXG-T-1272 | 2026-12-14 | 0 | active |
| K-265 | 工具链Git | toolchain-git | 远端 develop 被并行会话快进后直接 push 退化全量包（~3.5GB / 36min 仅 19%）：先 `git fetch` 再 push = 增量 9s；被杀 push 留 `tmp_pack_*` 直接 rm | WXG-T-1270 | 2026-12-14 | 0 | active |
| K-266 | 工具链上下文 | toolchain-context | `ctx/index.json` 每提交重建 ⇒ 全历史体积大头（单文件 1980 版 / 6.18GB 原始累计）：用户 2026-12-14 裁定保持现状，纪律 = push 前先 fetch | WXG-T-1270 | 2026-12-14 | 0 | active |
| K-267 | 测试变更 | testing-change | 重抓金样夹具只治"当前那条判据"，钉死旧读数的兄弟判据会滞后到下一次全量才集中暴红 | WXG-T-1302 | 2026-12-15 | 0 | active |
| K-268 | 引擎Cocos | engine-cocos | 长驻离屏画布复用格未清像素 ⇒ source-over 透出旧图（图集溢出自愈后串色） | WXG-T-1316 | 2026-12-15 | 0 | active |
| K-269 | 引擎Cocos构建 | engine-cocos-build | `check:cocos-mask` 长期红项多半只是「产物陈旧」，一条非沙箱 CLI 重构建即清——⛔ 别按「本机无编辑器」登记成不可修 | WXG-T-1363 | 2026-12-22 | 0 | active |
| K-270 | 测试变更 | testing-change | 云端多文档回灌下的派生投影，每条回调腿必须各自重算；只有「单腿夹具」能把这种漏刷钉成会红的判据 | WXG-T-1364 | 2026-12-22 | 0 | active |
| K-271 | 工具链门禁 | toolchain-gate | R-1 同级切片隔离的新边合规通道只有三条改引路，⛔ 动 `legacySiblingEdges` 是本末倒置 | WXG-T-1413 | 2026-12-24 | 0 | active |
| K-272 | 流程 | process | 编译期引用锚重算用「整删→TS6133 报错回升法」机械取最小集，⛔ 逐名人工判读点 | WXG-T-1413 | 2026-12-24 | 0 | active |
| K-273 | 动效运行时 | motion-runtime | Cocos 动态合图（`packable=true` 默认）与显式 `uniform sampler2D mainTexture` 冲突 ⇒ 全量 VFX 精灵隐身 | WXG-T-1483 | 2026-12-30 | 0 | active |
<!-- kb:active:end -->
