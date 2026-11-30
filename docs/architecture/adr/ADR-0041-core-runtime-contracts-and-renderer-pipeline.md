# ADR-0041 · L0 运行期核心契约扩展与 App Renderer 管线接入（批 B）

- **状态**：**Accepted**（2026-11-30，批 B 架构演进）
- **日期**：2026-11-30
- **负责域**：框架核心契约与组合根（`packages/framework`）· 浏览器验证器（`dev/harness`）· 拼豆可读投影（`games/beads`）
- **关联**：ADR-0040（六层能力解耦与冻结门禁）· ADR-0036（Cocos 镜像）· `control-manifest.md`

---

## 1. 上下文与问题

ADR-0040 冻结了第一批 L0 核心契约（`primitives`、`render`、`gesture`、`platform`、`runtime` 共 88 项符号），但在批 A 后的架构复审中发现两类待收敛缺口：

1. **运行期核心契约未全部进 L0**：
   - `AudioBackend` / `AudioVoices` / `AudioSchedulerLike` 仍留在 `core/audio/audio.ts`；
   - `Platform`、`RewardedAdProvider`、`PerformanceSnapshot`、`DrawCostReading` 等运行期端口仍分散在 `platform/platform.ts`、`core/ads/rewarded-ad.ts` 与 `core/performance/performance.ts`；
   - `GameContract` / `GameServicesContract` 与 `AppPluginContract` / `AppPluginHostView` / `DiagnosticsHubLike` 尚未以纯契约形态进入 L0 `contracts/`。
2. **`App` 与验证器仍停留在裸回调与私有字段穿透**：
   - `App`（`compose/app.ts`）虽已有 `Renderer` / `RenderPipeline` 抽象，但构造参数与渲染派发仅支持 `onRender` 回调，未原生接管 `Renderer.draw` / `resize` / `dispose`；
   - `dev/harness/main.ts` 未通过 `RenderPipeline` 驱动 `Canvas2DRenderer`，且通过强转私有字段 `_board` 读取棋盘相机偏移。

---

## 2. 决策内容

### 2.1 授权扩展 L0 冻结契约并重新签发 `contracts.lock.json`

1. 新增 `packages/framework/src/contracts/audio.ts`（`@frozen-contract ADR-0041`）：承载纯类型 `AudioPlayOptions`、`AudioBus`、`AudioNote`、`AudioVoice`、`AudioVoices`、`AudioBackendOptions`、`AudioBackend`、`AudioSchedulerLike`；
2. 扩展 `packages/framework/src/contracts/platform.ts`：纳入 `RewardedAdPlacement`、`RewardedAdCloseReason`、`RewardedAdCloseEvent`、`RewardedAdProvider`、`PerformanceSnapshot`、`DrawCostBreakdown`、`DrawCostReading`、`ScreenSize`、`FrameHandle`、`LogLevel`、`AdServiceHooks`、`Platform`；
3. 扩展 `packages/framework/src/contracts/runtime.ts`：纳入 `EventBusLike`、`InputManagerLike`、`AppPluginHostView`、`DiagnosticsHubLike`、`GameServicesContract`、`GameContract`、`AppPluginContextContract`、`AppPluginContract`；
4. 更新 `packages/framework/src/contracts/index.ts` 导出 `audio.js`；
5. 原 `core/**` 与 `platform/platform.ts` 文件保留物理位置（守住 L1 Cocos `.meta`），改为导入并再导出 L0 规范类型、`class` 实现对应 L0 `*Like` 接口，消除 `TS2308` 重复定义冲突并保持 100% 向后兼容；
6. 使用 `check-core-contracts.mjs --freeze --approve-rfc=ADR-0041` 重新生成并验证 `packages/framework/contracts.lock.json`。

### 2.2 `App` 原生接入 `Renderer` / `RenderPipeline`

- `AppOptions` 新增可选 `readonly renderer?: Renderer`，`App` 新增 `get renderer()` 与 `setRenderer(renderer: Renderer | null)`；
- `App._render(alpha)` 在保留 `onRender` 向后兼容的同时原生调用 `renderer.draw(model, alpha)` 并纳入统一脏帧门与 `DrawCostTracker` 采样；
- `App.resize(w, h)` 透传 `renderer.resize?.(w, h)`，`App.dispose()` 透传 `renderer.dispose?.()`。

### 2.3 消除私有字段穿透

- `BeadsGame` 新增公开只读 getter `boardCameraOffsetX`；
- `dev/harness/main.ts` 改为读取 `beads.boardCameraOffsetX`，并用 `RenderPipeline` 包装 `Canvas2DRenderer` 后通过 `app.setRenderer(renderPipeline)` 接入。

---

## 3. 后果与门禁

- 正向：`packages/framework/src/contracts/` 完整覆盖游戏启动、模拟、音频、性能、插件、渲染与宿主平台全部核心边界；后续若再变更需新建 ADR。
- 兼容：`onRender`、`core/**` 既有导入路径与所有既有测试零破坏；仅 `AppOptions` 与 `BeadsGame` 增量扩展。
