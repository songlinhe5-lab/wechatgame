# lessons · 沉淀正本（已按标签分片）

> **本文件不再存放条目正文**（WXG-T-111）。原单体已**逐字节**拆入 `knowledge/lessons/`；
> 分片同受 ctx B 门（8000 tok）约束，**不设豁免**。

| 行内标签 | 分片文件 |
|---|---|
| `工具链` | `knowledge/lessons/toolchain.md` |
| `工具链Git` | `knowledge/lessons/toolchain-git.md`（WXG-T-235 沉淀批新切：`工具链` 片越 B 门 8411 > 8000，按 `knowledge/INDEX.md` §4「该标签内部再切」把版本控制/钩子/提交信息类四条目 K-001/031/048/093 子切入新片；⛔ 未新增豁免） |
| `工具链门禁` | `knowledge/lessons/toolchain-gate.md`（WXG-T-1145 收尾批再切：`工具链Git` 片 7730 tok、余量 270 撞不住一条 507 tok 的沉淀（实算顶到 8237 被 pre-commit B 门拦下）⇒ 把**本仓门禁装置 / 提交钩子 / 索引自指**类七条目 K-001/031/048/093/136/180/181 子切入新片，正文逐字节搬运、仅行内标签换名；⛔ 未新增豁免。父片留 **git 命令语义与仓库状态**类（K-159/168/178/179/182）） |
| `工具链上下文` | `knowledge/lessons/toolchain-context.md`（WXG-T-382 沉淀批再切：`工具链` 片 7924 tok、余量 76 ⇒ 把上下文预算/索引产物/门禁装置类九条目 K-003/004/005/030/032/034/058/119/171 子切入新片；正文逐字节搬运、仅行内标签换名；⛔ 未新增豁免） |
| `流程` | `knowledge/lessons/process.md` |
| `流程台账` | `knowledge/lessons/process-ledger.md`（WXG-T-260 提交批新切：`流程` 片越 B 门 8752 > 8000，按 `knowledge/INDEX.md` §4「该标签内部再切」把台账/领号/并发写盘类三条目 K-045/046/050 子切入新片；⛔ 未新增豁免） |
| `流程台账协作` | `knowledge/lessons/process-ledger-sync.md`（WXG-T-382 沉淀批再切：`流程台账` 片 7941 tok、余量 59 ⇒ 把跨会话并发写盘/落地与归属类三条目 K-045/137/158 子切入新片，父片留单会话写台账的格式与门禁；正文逐字节搬运；⛔ 未新增豁免） |
| `判据` | `knowledge/lessons/criteria.md` |
| `判据渲染` | `knowledge/lessons/criteria-render.md`（WXG-T-221 八裁批新切：`判据` 片越 B 门 8317 tok，渲染/几何序类五条目子切） |
| `测试` | `knowledge/lessons/testing.md` |
| `测试守卫` | `knowledge/lessons/testing-guard.md`（WXG-T-260 提交批新切：`测试` 片越 B 门 8722 > 8000，守卫与变异有效性（假绿防线）类四条目 K-038/042/060/089 子切） |
| `跨IDE` | `knowledge/lessons/cross-ide.md` |
| `环境` | `knowledge/lessons/environment.md` |
| `接入` | `knowledge/lessons/onboarding.md` |
| `引擎Cocos` | `knowledge/lessons/engine-cocos.md`（WXG-T-169 新建：类别早列于 §2 但此前无条目） |
| `引擎Cocos构建` | `knowledge/lessons/engine-cocos-build.md`（WXG-T-260 提交批新切：`引擎Cocos` 片越 B 门 8618 > 8000，构建产物/资产装载类四条目 K-108/111/112/113 子切） |
| `美术派生` | `knowledge/lessons/art-derivation.md`（btn-arrow pressed 态批新建：程序化派生像素资产的调试法与算法坑，WXG-T-268） |
| `动效运行时` | `knowledge/lessons/motion-runtime.md`（WXG-T-1149 返工批新建：`判据渲染` 片常驻 98–99% B 门装不下新沉淀 ⇒ 按 INDEX §2「新标签=新建一片」开片，收固定槽位动效池 / 飞行降级口径族；⛔ 未新增豁免） |

- **引用口径**：一律写 **K-0NN**（可附任务号），**不写文件路径**；ID → 分片由
  `knowledge/INDEX.md` 活跃表的「分片」列机械解析。
- **编号**：K-0NN 命名空间**全局单一**（真源 = `ledger.json::nextId`）；分片只改正文落位，
  不改编号语义、不回收旧号。补号顺序 = 上表行序（`ACTIVE_FILES` 列表序）→ `patterns.md`。
- **归档**：各分片**共用单份**归档面 `knowledge/archive/lessons-archived.md`。
- **再膨胀处置**：某分片越阈 ⇒ 该标签内部按子标签再切，**不得**新增豁免（判例 WXG-T-041）。
