# WXG-T-1143 · S-5 施工单：weapp 开放数据域真实现（通道 / 总榜上报 / 纹理 / 授权）

> **已归档（2026-12-07）**：DoD 1–4 全达成（[N] 代码 + 单测全绿、证据 `production/qa/beads/evidence/wxg-t-1143-opendata-s5.md`；[B] 构建产物级达成 = v1.0.152 实包含 `opendata/index.js` + `game.json.openDataContext`；ADR-0035 / 台账已回填；真机 R1–R4 已逐条列清单并标「未验」）。真机验收属 **EP-10**，不在本单范围（D5 拍板）。卷移入 `production/archive/`。

- **上位**：`docs/architecture/adr/ADR-0035-minigame-open-data-domain-friend-leaderboard.md` §3.1 协议 / §3.4 授权 / §5.2 **S-5**；架构升级后以 ADR-0039/0040/0041 的 driver 分层与 L0 冻结契约为准
- **状态**：🔄 **S-5a `363d3486` / S-5b `e3a80dcf`+`59c81513` 代码已落（2026-12-01），真机未验**；范围已按用户同日拍板收口：**一期只上总榜**（分关榜入口已被 WXG-T-509 删除）、**好友行定时重贴 5 次**
- **前序**：S-1 `43b9a85c`（core 协议 + Noop/Mock）、S-2 `ce5363ad`（`Platform.createOpenDataProvider?()` + `GameServices.openData?`）、S-3 `f3726ef2`（榜单面板七态）
- **并行**：S-4 = **WXG-T-1144**（`games/beads/opendata/` 子域骨架，一期只读总榜 KV）
- **目标**：把 S-3 的面板从「Mock/空态」接到真宿主：weapp `postMessage` 通道、总榜成绩上报、`sharedCanvas` 纹理、授权降级。**无真机只能交付代码 + 标「未真机验证」**（ADR §5.3）。

---

## 0. 开工前状态与已核实事实

- 基线：`develop` HEAD `6f62da61`，工作区仅两个未跟踪目录（`.trae/documents/`、`BACKUP_STUDIO_OLD_BASE/`），与本单零重叠。
- **L0 冻结契约**：`packages/framework/src/contracts/platform.ts` 已有 `OpenDataProvider` / `SocialPort.openData` / `submitRankScore(board,key,score:number)` / `PlatformCapability` 含 `'open-data-rank'`；⛔ 本单不改 `contracts/**` 与 `contracts.lock.json`。
- **driver 现状**：`platform/minigame/driver.ts` 有 `submitRankScore?`、**无** `createOpenDataProvider?`；`drivers/wechat.ts` 两者都无；`MiniGamePlatform.createSocialPort()` 已把 `openData` 接到 `this.createOpenDataProvider()`，基类默认 `NoopOpenDataProvider`（`platform/platform.ts` L107-110）。
- **官方 API 两条硬事实**（2026-12-01 查文档）：
  1. 开放数据域通信**单向**：主域 `wx.getOpenDataContext().postMessage` → 子域 `wx.onMessage`；**主域无法接收子域消息**（[基础能力](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/opendata/basic.html)、[Unity 开放数据域说明](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/OpenData.md)）。
  2. 托管数据**每人最多 128 个 KV 对，单项 key+value ≤ 1024B**（[wx.setUserCloudStorage](https://developers.weixin.qq.com/minigame/dev/api/open-api/data/wx.setUserCloudStorage.html)）。
- **后果**：`OpenDataToHost`（`ready` / `rank:ready` / `rank:error`）在 weapp **不可达**，只能作为 Mock/harness 缝保留；S-3 面板在真机不能依赖握手回执（见 §2.2）。一期总榜只需 1 个数字 KV，规避 128 键/1KB 限制。

---

## 1. 范围（In / Out 一刀切）

**In**

| # | 交付 | 可分片 |
|---|---|---|
| 1 | `driver.ts` 加可选 `createOpenDataProvider?(): OpenDataProvider` | S-5a |
| 2 | `wechat.ts` 实现 provider：`wx.getOpenDataContext().postMessage` + 暴露 `openDataContext.canvas`（`sharedCanvas`） | S-5a |
| 3 | `wechat.ts` 实现 `submitRankScore`：`settle-total` → `wx.setUserCloudStorage({KVDataList:[{key:'beads_settle_total', value:String(score)}]})`，失败静默 | S-5a |
| 4 | `wechat.ts` 能力集补 `'open-data-rank'`（检测 `getOpenDataContext`） | S-5a |
| 5 | `MiniGamePlatform` override `createOpenDataProvider()` → `driver.createOpenDataProvider?.() ?? super.createOpenDataProvider()` | S-5a |
| 6 | 结算帧上报总榜：`sum(settleBestByUid)` 变化时调一次 `capabilities.social.submitRankScore('settle-total','',total)` | S-5b |
| 7 | 授权：provider 扩展 `hasAuth?/requestAuth?/openSettings?`；shell 在点开榜时走 `wx.getSetting/authorize`，拒绝落 `no-auth` + 「去设置开启」 | S-5b |
| 8 | 纹理：`sharedCanvas` 作为纹理接入 Cocos，面板可见期**定时重贴 5 次**（0/300/800/1500/2500ms），关闭后停 | S-5b |
| 9 | 构建：`tools/scripts/build-opendata.mjs`（esbuild 打包）+ `build-cocos.mjs` 产物 patch `game.json.openDataContext='opendata'` | S-5b |
| 10 | 单测 + 真机清单 + ADR 回填 | 全部 |

**Out（明确不做）**

- ❌ 分关榜的数据编码与入口恢复（WXG-T-509 已删「好友这关榜」chip；分关数据留待入口恢复时另开单）
- ❌ 分块 KV / 单 KV 紧凑编码 / 扩冻结契约（一期不需要）
- ❌ `opendata/` 子域源码（S-4 / WXG-T-1144）；本单只消费其产物
- ❌ 每帧贴纹理（R1）；定时重贴之外的刷新策略
- ❌ 手编 `.scene` / `.prefab` / `.meta`；AppID / 上传密钥
- ❌ 把 `OpenDataToHost` 硬塞进 weapp（官方无反向通道，⛔ 不伪造回执）

---

## 2. 关键设计

### 2.1 通道（S-5a）

```ts
// platform/minigame/driver.ts
createOpenDataProvider?(): OpenDataProvider;
```

```ts
// platform/minigame/weapp-open-data.ts（新，平台层）
export interface WeappOpenDataProvider extends OpenDataProvider {
  /** `wx.getOpenDataContext().canvas`；宿主建纹理用，主域不得读像素。 */
  readonly sharedCanvas: unknown | null;
}
export class WeappOpenDataProviderImpl implements WeappOpenDataProvider { /* postMessage / onMessage(noop) / destroy */ }
```

- `send()` → `wx.getOpenDataContext().postMessage(message)`；异常吞掉。
- `onMessage()` 在 weapp **返回 noop 退订函数**（官方单向；⚠ 不伪造 `ready`）。
- `destroy()` 幂等；之后 `send` 静默丢弃。
- `buildWechatCaps`：`typeof wx.getOpenDataContext === 'function'` ⇒ `caps.add('open-data-rank')`。

### 2.2 面板在真机的降级（S-5b，改 beads 侧）

- 新增结构判据（`core/opendata/provider.ts` 导出，**非契约**）：
  ```ts
  export interface OpenDataCanvasProvider { readonly sharedCanvas?: unknown; }
  export function isCanvasBackedOpenData(p: OpenDataProvider | undefined): boolean;
  export interface OpenDataAuthProvider {
    hasAuth?(): Promise<boolean>;
    requestAuth?(): Promise<boolean>;
    openSettings?(): Promise<boolean>;
  }
  ```
- `RankPanel` 增加 `canvasBacked` 模式（构造/attach 时判一次）：
  - `open()`：`render:visible(true)` + `init` + **立即** `rank:query`（不等 `ready`）；`state='ready'`，`count=0`；
  - 视图新增 `readonly canvas: boolean`；`rank-view` 在 `canvas` 时**不画空态卡/状态行**，副标题只留「总榜」，列表区交给纹理；
  - Mock/harness（无 `sharedCanvas`）走原状态机，金样本零变化。
- 授权在**主域**完成（子域无 UI）：点开榜 → `hasAuth()`；false ⇒ `requestAuth()`；仍 false ⇒ 面板 `no-auth`，`openSettings` 接「去设置开启」。`rank:error:no-auth` 不再依赖子域回传。

### 2.3 总榜上报（S-5b）

- 数据源：`sum(settleBestByUid 各值)`，在通关帧 `_settleBestByUid` 更新后计算。
- 去重：内存 `_lastReportedTotal`（⛔ 不入存档）；`total > 0 && total !== _lastReportedTotal` 才调。
- 调用：`services.capabilities?.social.submitRankScore?.('settle-total', '', total)`；`weapp` driver 只认 `board==='settle-total'`，其它返回 `false`。
- KV：`key='beads_settle_total'`（18B）、`value=String(total)`（≤4B）；单键单值，远低于 128 键 / 1KB 限制。失败静默，不阻断结算。
- 分关榜（`settle`）保留为预留：入口恢复时再定分块编码，⛔ 本单不上报逐关 KV。

### 2.4 纹理（S-5b，定时重贴）

- `rank-view` 在 `view.canvas && visible` 时按 `layout.list` 发一次 `builder.blit(OPEN_DATA_TEXTURE_ID, x, y, w, h)`；不逐帧上传。
- Cocos 宿主（`adapters/cocos/bindings.ts` 既有 blit 载体缝）新增可选钩子解析该 id：
  - 首次出现记 `t0`，在 `0/300/800/1500/2500ms` 五个时间点把 `sharedCanvas` 上传为纹理；
  - 5 次后只复用纹理；连续 `~500ms` 无该 id ⇒ 视为面板关闭，重置 `t0` 与计数。
- 上传尺寸取 `render:resize` 下发的列表区 `w/h/dpr`；关闭后不再上传。⚠ 真机前无法验证纹理方向/清晰度，标「未真机验证」。

### 2.5 构建（S-5b）

- 新增根 devDependency `esbuild`（`pnpm add -D -w esbuild`，锁文件一并提交）。
- `tools/scripts/build-opendata.mjs`：把 `games/beads/opendata/src/index.ts` 打成单文件 IIFE → `<产物>/opendata/index.js`；`--check` 只校验输入存在与产物可复现（构建期）。
- `build-cocos.mjs`：产物目录确定后调用打包，并**幂等** patch `<产物>/game.json` 的 `openDataContext='opendata'`（与现有 `subpackages` 合并同一处后处理）。
- ⛔ 不改 Cocos 工程模板、不手编 `game.json` 源文件；只在构建产物上后处理。

---

## 3. 修改点（逐文件）

| 文件 | 改动 |
|---|---|
| `packages/framework/src/platform/minigame/driver.ts` | 加 `createOpenDataProvider?(): OpenDataProvider`（import 自 contracts） |
| `packages/framework/src/platform/minigame/weapp-open-data.ts`（新） | `WeappOpenDataProviderImpl`：postMessage / canvas / noop onMessage / destroy |
| `packages/framework/src/platform/minigame/drivers/wechat.ts` | `WxApi` 补 `getOpenDataContext?`、`setUserCloudStorage?`、`getSetting?`、`authorize?`、`openSetting?`；实现 `createOpenDataProvider` / `submitRankScore` / `hasAuth` / `requestAuth` / `openSettings`；`buildWechatCaps` 补能力 |
| `packages/framework/src/platform/minigame/minigame-platform.ts` | `override createOpenDataProvider()` 委派 driver |
| `packages/framework/src/core/opendata/provider.ts` | 加 `OpenDataCanvasProvider` / `OpenDataAuthProvider` 结构接口 + 判据（无 wx、非契约） |
| `games/beads/src/systems/rank-panel.ts` | `canvasBacked` 模式：open 立即 query、视图加 `canvas`、`open` 支持 `authDenied` |
| `games/beads/src/view/rank-view.ts` | `view.canvas` 时不画空态卡；`builder.blit(OPEN_DATA_TEXTURE_ID, layout.list)` |
| `games/beads/src/game/beads-game.ts` | 结算帧上报总榜（去重）；构造 panel 时按 provider 判据传 `canvasBacked`；`openSettings` 接 provider 扩展 |
| `tools/scripts/build-opendata.mjs`（新） | esbuild 单文件打包 |
| `tools/scripts/build-cocos.mjs` | 产物后处理：打包 + `game.json.openDataContext` 幂等 patch |
| `packages/framework/tests/platform/minigame-drivers.test.ts` | 假 `wx` 覆盖 provider / caps / submitRankScore |
| `games/beads/tests/rank-panel.test.ts` | canvasBacked 模式、authDenied、无回执不卡 loading |
| `production/qa/beads/evidence/wxg-t-1143-opendata-s5.md`（新） | [N]/[B] 证据 + 真机清单（未执行） |

---

## 4. 测试与验证矩阵

| 交付 | 验证 | 标记 |
|---|---|---|
| S-5a provider / caps / override | framework vitest（假 `wx`） | [N] |
| S-5a submitRankScore KV | 假 `wx.setUserCloudStorage` 断言 key/value；非总榜返回 false | [N] |
| S-5b canvasBacked 面板 | beads vitest：无反向消息仍进 `ready`、不发空态卡、`authDenied` 落 `no-auth` | [N] |
| S-5b 上报 | 结算帧总分变化调一次、重复不变不调、失败不影响结算 | [N] |
| S-5b 构建 | `build:cocos` 产物含 `opendata/index.js` 且 `game.json.openDataContext='opendata'` | [B] |
| 真机（授权 / 空榜 / 好友行 / 纹理方向 / 定时重贴） | 开发者工具 + 真机 | **[R] 未验** |

门禁：`typecheck` / `check:arch` / `check:contracts` / `test` / `framework:sync + sync:check` / `check:links` / `check:tasks` / `check:size`。
环境：本机默认 node 18 不可用；按既有办法用 node 22 + pnpm shim。

---

## 5. 提交与回填

1. 代码按片提交：`feat(framework): S-5a 开放数据域 driver 通道与总榜上报（WXG-T-1143）`；`feat(beads): S-5b 好友榜纹理与授权接线（WXG-T-1143）`；构建脚本提交 scope `build` 或 `tools`。
2. 文档单独提交：ADR-0035 §5.2 S-5 状态、§3.1 单向通信修正、§5.2 上报点改总榜 KV；scope `architecture`。
3. ⛔ 不写「榜单可用」；无真机一律「未真机验证」（ADR §5.3）。

---

## 6. 已拍板与仍待确认

| # | 事项 | 结论 |
|---|---|---|
| D1 | 一期榜范围 | ✅ **只上总榜**（2026-12-01 用户拍板；分关榜入口已删，暂不做） |
| D2 | 上报编码 | ✅ **1 个 KV 总分数字**（`beads_settle_total`），用现成 `submitRankScore`，零契约扩展 |
| D3 | 好友行展示 | ✅ **要好友行 + 定时重贴 5 次**（0/300/800/1500/2500ms） |
| D4 | 子域产物 | ✅ **esbuild 单文件 + 构建后 patch game.json** |
| D5 | 本轮真机 | ⏳ 仍待确认：默认**不真机**，交付代码 + 「未真机验证」；真机另开单（需 AppID/密钥/编辑器） |

---

## 7. 红线自证（交付时逐条打勾）

- [x] L0：未改 `contracts/**` / `contracts.lock.json`（`check:contracts` 绿）
- [x] L1：未手编 `.scene/.prefab/.meta`
- [x] L2：`core/opendata` 仍零 `wx`/DOM；wx 只在 `platform/**`
- [x] L3：`games/beads/src` 无裸 `wx.`（`check:arch` 绿）
- [x] L4：零 `Math.random()`
- [x] 未把 `OpenDataToHost` 伪造成真机回执
- [x] 未宣称「榜单可用」；真机项标「未真机验证」

## 8. DoD

1. S-5a / S-5b 代码与单测全绿；[N] 证据入 `production/qa/beads/evidence/wxg-t-1143-opendata-s5.md`。
2. 构建产物含 `opendata/index.js` + `game.json.openDataContext`（[B]）。
3. ADR-0035 回填 S-5 状态与 commit；台账 `WXG-T-1143` 行状态更新。
4. 真机项列出**逐条操作清单**并标「未验」。

## 9. 落地记录（2026-12-01）

- **S-5a 已落 `363d3486`**：`driver.createOpenDataProvider?`、`WeappOpenDataProviderImpl`（postMessage / sharedCanvas / noop onMessage）、weapp `submitRankScore('settle-total')` → `beads_settle_total`、`'open-data-rank'` 能力、`MiniGamePlatform` 委派。
- **S-5b 已落 `e3a80dcf`（framework）+ `59c81513`（beads）**：
  - framework：`OpenDataCanvasProvider` / `OpenDataAuthProvider` 守卫；provider `hasAuth` / `requestAuth` / `openSettings`；`WxApi` 授权字段；`bindings.createBlitCarrier` 透出 `openData`。
  - beads：`RankPanel` canvas 宿主发送序列 `render:visible → render:resize → init → rank:query`；`rank-view` canvas 模式只露榜名 + blit；结算总分变化上报总榜 KV；`openRank` 走授权流（拒授权 → `no-auth` + 去设置）；`blit-carrier` 动态纹理注册 + `DYNAMIC_UPLOAD_MS=[0,300,800,1500,2500]` 定时重贴。
  - 构建：`tools/scripts/build-opendata.mjs`（esbuild IIFE 单文件 + patch `game.json.openDataContext`）；`build-cocos.mjs` 产物后置打包。
- **验证**：framework vitest **690 全绿**（含新增 provider 用例）；beads `opendata` + `rank-panel` **35 用例全绿**；framework/beads typecheck（含 opendata tsconfig）通过；`check:contracts`、`framework:sync:check`、`opendata:protocol:check` 绿；`build-opendata` 脚本级产物验（5.3K IIFE、无框架引用、`game.json.openDataContext='opendata'`）。
- **基线噪声（非本单引入）**：~~`check:arch` 存量 1 条 §3 违规（`meta-menu.ts:220` 的 `#FFE880`，源自 WXG-T-363）~~ **已清理 2026-12-01**（改引现成 `BTN_YELLOW_HIGHLIGHT_STROKE`，零新 hex，`check:arch` 全绿）；beads 全量 vitest 存在存量失败（UI-02 金样本 / 色数落档 / S6 核算），与本单无关。
- **未做（真机 / 完整构建）**：R1 授权流、R2 纹理方向与定时重贴、R3 空榜/版本不匹配文案、R4 自己行高亮 —— **均未真机验证**；完整 `build:cocos` 产物需 Cocos 编辑器，未跑。
- **追记（2026-12-02）**：Cocos 编辑器已装（3.8.8），`build:cocos` release 基线档实跑通过并上传 **v1.0.152**——产物级确认 `opendata/index.js` 在包 + `game.json.openDataContext='opendata'` ⇒ **DoD 2 [B] 达成**；R1–R4 仍待 EP-10 真机读数。
