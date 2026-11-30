# ADR-0040 · 六层能力解耦架构升级与核心契约冻结门禁

- **状态**：**Accepted**（用户 2026-11-30 拍板：业务逻辑、底层架构、渲染、手势、工具集、平台层能力独立抽象分层实现，核心接口能力保持稳定；设门禁，生成后禁止修改）
- **日期**：2026-11-30
- **负责域**：框架架构与工程治理（`packages/framework` · `tools/scripts`）
- **关联**：ADR-0002（core 引擎无关）· ADR-0036（Cocos 镜像）· ADR-0039（多平台云与数据同步）· `control-manifest.md`

---

## 1. 上下文与目标

随着项目已具备多平台适配层（`WeChat` / `Douyin` / `Web` / `Node`）、可插拔诊断插件（E1–E4）与统一云端同步底座（C1–C3），需要将框架内部各横切能力按依赖方向显式收口为**六层独立抽象**：

1. **L0 核心契约层（Contracts，冻结只读）**
2. **L1 确定性基础工具集（Toolkit）**
3. **L2 独立引擎无关子系统（Gesture / Render / UI / Audio / Ads / Cloud / Diagnostics / Bake / Ports）**
4. **L3 平台与渲染引擎适配层（Platform / Adapters）**
5. **L4 运行时组装层（Runtime / Compose）**
6. **L5 游戏业务层（`games/<game>/src/**`）**

同时满足两条硬约束：
- **向后零破坏 + 单一真源**：不移动已有 `core/**` 物理文件（守住 L1 Cocos `.meta` UUID），由 `contracts/**` 承载规范接口，`core/**` 以 `export type` 重新导出；
- **机械门禁防漂移**：一旦冻结生成 `contracts.lock.json`，未经正式 RFC（ADR）授权禁止修改任何 L0 核心接口。

---

## 2. 六层架构与依赖矩阵

| 层级 | 目录与子包导出 | 职责范围 | 允许依赖 | 严禁行为 |
|---|---|---|---|---|
| **L0 · Contracts** | `packages/framework/src/contracts/**`<br>`@wxgame/framework/contracts` | 纯 TS 接口/类型与只读冻结常量（`RenderModel`、`Renderer`、`GestureRecognizerPort`、`Storage`、`CloudPort`、`AdService`、`DiagnosticsHub` 契约等） | 仅 `./` 同层契约类型 | 禁止 `class`、`function`、`new`、运行时逻辑、任何 L1–L5 导入 |
| **L1 · Toolkit** | `packages/framework/src/toolkit/**` + `core/{math,pool,events,fsm,save,config,loop}/**`<br>`@wxgame/framework/toolkit` | 确定性纯工具（RNG、对象池、数组池、事件总线、状态机、存档、配置、固定步长、`EventDisposer`、`CooldownTimer`） | L0 + L1 | 禁止引入 L2–L5 与 `Math.random` / DOM / `wx` / `cc` |
| **L2 · Subsystems** | `packages/framework/src/gesture/**`<br>`packages/framework/src/render/**`<br>`packages/framework/src/core/**`<br>`@wxgame/framework/gesture`, `@wxgame/framework/render` | 独立手势识别引擎（Tap/Double-Tap/Long-Press/Drag/Pinch/Swipe）、渲染管线（`RenderPipeline` + `RenderPass` + `RenderModelBuilder`）、UI/音频/广告/云同步/诊断/烘焙子系统 | L0 + L1 + L2 | 禁止引入 `platform/**`、`adapters/**`、`compose/**`、`runtime/**` |
| **L3a · Engine Adapters** | `packages/framework/src/adapters/{canvas2d,cocos}/**` | 并列渲染/输入/循环适配器（`Canvas2DRenderer implements Renderer`、`CocosRenderer implements Renderer`） | L0 + L1 + L2 + 同家族 `adapters/` | 禁止反向引用 `platform/**`、`compose/**`、`runtime/**`；除 `bindings.ts` 外禁止 `cc`，且全禁止 `wx.`/`tt.` |
| **L3b · Platform Providers** | `packages/framework/src/platform/**` | 宿主通道实现（微信/抖音/浏览器/Node、`WechatCloudBaseProvider`、`DouyinCloudProvider`、`PrivateHttpBackendProvider`、平台扩展） | L0 + L1 + L2 + 同家族 `platform/` | 禁止反向引用 `adapters/**`、`compose/**`、`runtime/**` |
| **L4 · Runtime / Compose** | `packages/framework/src/runtime/**`<br>`packages/framework/src/compose/app.ts`<br>`@wxgame/framework/runtime` | 组合根 `App`、宿主插件装配与运行期编排 | L0–L3 + `core/diagnostics` | 禁止引用 `games/**` |
| **L5 · Business / Games** | `games/<game>/src/**` | 纯玩法逻辑、关卡配置、特性插件、只读快照与视图绑定 | 框架公开层导出 | 禁止 `cc`/`wx`/`tt`/DOM/`Math.random`；内部受 L6 方向与特征隔离守卫 |

---

## 3. 核心契约冻结门禁（Contract Freeze Gate）

1. **锁文件**：[contracts.lock.json](file:///Users/stephenhe/Development/workspace/wechatgame/packages/framework/contracts.lock.json) 记录 `packages/framework/src/contracts/*.ts` 的文件名、标准化 UTF-8 内容 SHA-256 与所有导出符号清单。
2. **门禁脚本**：[check-core-contracts.mjs](file:///Users/stephenhe/Development/workspace/wechatgame/tools/scripts/check-core-contracts.mjs)（接入 `pnpm run verify` 与 `selftest:fast`）：
   - 校验纯契约约束（无类、无函数声明、无 `new`、无越层导入、无平台/引擎全局访问）；
   - 校验哈希与符号集与 `contracts.lock.json` **逐字节一致**；任何增删改立即红灯拦截；
   - 合法变更唯一流程：提交新 ADR 后显式执行 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-XXXX` 重建锁文件。
3. **跨层架构门禁**：[check-architecture.mjs](file:///Users/stephenhe/Development/workspace/wechatgame/tools/scripts/check-architecture.mjs) 同步守卫 `L0-contracts`、`L1-toolkit`、`L2-subsystems`、`L3-adapter-isolation`、`L3-platform-isolation`，并内置自测负样本。

---

## 4. 关键独立能力增强

1. **独立手势子系统（`@wxgame/framework/gesture`）**：基于冻结 `GestureRecognizerPort` 提供纯设计坐标手势引擎 `GestureRecognizer`，统一支持 `tap`、`double-tap`、`long-press`、`drag-start/move/end`（含 WXG-T-1107 首帧死区补偿）、`pinch-start/move/end`（ADR-0015 双指不误判拖动）、`swipe` 与 `cancel`，热路径零分配，可在 Node 无头环境下独立单测。
2. **独立渲染接口与管线（`@wxgame/framework/render`）**：基于冻结 `Renderer` 与 `RenderPass` 提供可插拔 `RenderPipeline`（支持前置变换与后置叠加 pass）；`Canvas2DRenderer` 与 `CocosRenderer` 显式 `implements Renderer`，保证业务侧只面对统一渲染协议。
3. **独立工具集（`@wxgame/framework/toolkit`）**：统一汇聚纯工具与生命周期助手（`EventDisposer`、`CooldownTimer`），确保 L1 零回连上层。
