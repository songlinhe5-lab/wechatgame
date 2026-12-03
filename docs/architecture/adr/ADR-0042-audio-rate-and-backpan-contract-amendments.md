# ADR-0042 · L0 契约向后兼容扩展追认：`AudioPlayOptions.rate` 与 `RenderModel.backPan`（WXG-T-1154）

- **状态**：**Accepted**（2026-12-03，`WXG-T-1154` Track A 回溯盲审统一修复补立）
- **日期**：2026-12-03
- **负责域**：框架核心契约（`packages/framework/src/contracts`）· 音频合成后端（`platform/audio-synth.ts`）· 拼豆渲染管线（`games/beads`）
- **关联**：ADR-0040（六层能力解耦与冻结门禁）· ADR-0041（批 B 契约扩展与重锁判例）· ADR-0030（Blit 载体）· `production/specs/beads-flow-01-04-audit-fixes/spec.md §3.2`

---

## 1. 上下文与问题

ADR-0040 建立 L0 契约冻结门禁（`contracts.lock.json` + `check-core-contracts.mjs`）后，`check:contracts` 在 `WXG-T-1154` 回溯盲审中报出 **2 处已冻结契约被修改**违例：

1. `packages/framework/src/contracts/audio.ts`：`AudioPlayOptions` 新增可选 `readonly rate?: number`——由 `WXG-T-1147`（TODO-FLOW-02 批量落子五声音阶触底拍）引入，用于向 `AudioBackend` 透传 `playbackRate` 变调；
2. `packages/framework/src/contracts/render.ts`：`RenderModel` 新增可选 `readonly backPan?: { x; y; scale? }`——由 `WXG-T-1115`（底图通道平移）引入，配套 `core/render/render-model.ts::RenderModelBuilder.setBackPan` 写入；只在对局帧产出，菜单/静默帧零字段零分配。

两处均为**纯向后兼容的可选字段扩展**（缺省不落 JSON 键 ⇒ 未打标记者的字节级基准零漂移，K-116 同族口径），且都已有既有单测与双端消费方（`audio-synth.ts` / `canvas2d-renderer.ts` / `cocos-renderer.ts`），但当时未走 ADR 追认与重锁，属**流程欠账**而非实现错误（K-054 之反面：改动已成立且生效，缺的是登记）。

## 2. 决策内容

1. **追认**上述两处 L0 契约扩展为合法演进：
   - `audio.ts::AudioPlayOptions.rate?: number`（来源 `WXG-T-1147`）：可选；不支持变调的后端原速发声，同一 clip 只变调，不破 A05-24 clip 闭合集；
   - `render.ts::RenderModel.backPan?: { readonly x: number; readonly y: number; readonly scale?: number }` 与 `RenderModelBuilder.setBackPan(x, y, scale?)`（来源 `WXG-T-1115`）：可选字段 + 标量写入槽，缺省帧零产出。
2. **不改动** `contracts/audio.ts` 与 `contracts/render.ts` 正文（字段即现状，本 ADR 只补账）。
3. 执行 `node tools/scripts/check-core-contracts.mjs --freeze --approve-rfc=ADR-0042` 重新签发 `packages/framework/contracts.lock.json`，使 `check:contracts` 恢复退出码 `0`。
4. 同批加固 `platform/audio-synth.ts::_startOneShot`：`playbackRate.value` 赋值前校验有限正数并以 `try/catch` 兜底（部分小游戏运行时该属性只读抛错），与本 ADR 的 `rate` 契约语义（非法值 = 原速降级、零抛错）对齐。

## 3. 后果与门禁

- 正向：`check:contracts` 违例 2 → 0；后续任何 L0 契约再变更仍需新立 ADR 并重锁（ADR-0040 门禁语义不变）。
- 兼容：两处字段本就缺省可选，全部既有测试、封箱基线与金样零破坏；本 ADR 纯文档 + 锁文件刷新。
