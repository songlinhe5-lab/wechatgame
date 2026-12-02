# WXG-T-1144 · S-4 施工单：开放数据域子域骨架（一期总榜）

> **已归档（2026-12-02）**：DoD 1–4 全达成（23 用例绿、typecheck 含独立 tsconfig、ADR/台账回填、交接清单见 §9）；卷移入 `production/archive/`。真机联调属 WXG-T-1143 / EP-10，不在本单范围。

- **上位**：`docs/architecture/adr/ADR-0035-minigame-open-data-domain-friend-leaderboard.md` §3.1 协议 / §3.2.1 ③ / §5.2 **S-4**；架构升级后 L0 契约冻结、平台层为 driver 分层
- **状态**：🔄 **已落码（`f395a8c6`，2026-12-01），待 S-5b 联调**；范围按用户同日拍板收口：**一期只上总榜**，分关榜入口（WXG-T-509 已删）不做
- **前序**：S-1 `43b9a85c`（core 协议 + Noop/Mock）、S-3 `f3726ef2`（面板七态）
- **并行**：S-5 = **WXG-T-1143**（weapp 真实现 + 构建打包；本单产物由它打包进 `game.json`）
- **目标**：在 `games/beads/opendata/` 建**独立子域工程**：收 `HostToOpenData`、读好友总榜 KV、排序/布局/绘制；纯逻辑可在 Node 单测。**不接真宿主**（S-5），不产出编辑器产物。

---

## 0. 关键事实（决定了本单形状）

1. **官方通信单向**：主域 `postMessage` → 子域 `wx.onMessage`，主域无法接收子域消息（[官方文档](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/opendata/basic.html)）。⇒ 子域**不发** `OpenDataToHost`；`ready/rank:ready/rank:error` 只服务 Mock/harness。
2. **托管数据限制**：每人最多 128 个 KV、单项 key+value ≤1024B（[API 文档](https://developers.weixin.qq.com/minigame/dev/api/open-api/data/wx.setUserCloudStorage.html)）。⇒ 一期只读 `beads_settle_total`（1 个数字 KV），不做逐关 KV。
3. **子域不能 import 主域**：不能引用 `@wxgame/framework` / `games/beads/src` / `packages/**`；协议常量由构建期生成（S-1 §6 风险 1）。
4. **扫描边界**：`check-architecture.mjs` 只扫 `games/<game>/src/**`；`games/beads/opendata/` 是**隐式豁免区**，本单必须补一条显式检查防止退化。
5. **③ 文案现状**：主域 `games/beads/src/config/tuning/rank-panel.ts::RANK_RULE_LINES` 已有三行（品质分公式 + 满分 + Σ 各关历史最佳），即 ADR §3.2.1 ③ 的总榜说明；**一期不需要改文案**。分关副行「本关历史最佳」随分关榜暂缓，⛔ 不加。

---

## 1. 范围（In / Out）

**In**

| # | 交付 |
|---|---|
| 1 | `games/beads/opendata/src/index.ts`：子域入口（`wx.onMessage` / `getFriendCloudStorage` / `sharedCanvas` 绘制 / `render:visible` 停帧） |
| 2 | `games/beads/opendata/src/protocol.generated.ts`：由 `tools/scripts/gen-opendata-protocol.mjs` 生成 + `--check` 漂移门 |
| 3 | `games/beads/opendata/src/rank-data.ts`：好友 KV 解析、总分排序、自己标记、topN（纯函数） |
| 4 | `games/beads/opendata/src/layout.ts`：行布局（avatar/rowH/fontPx 来自 `theme`） |
| 5 | `games/beads/opendata/src/render.ts`：最小 2D ctx 接口绘制（背景/好友行/空态/版本不匹配） |
| 6 | `games/beads/opendata/tsconfig.json`：独立编译面；beads `typecheck` 串行执行 |
| 7 | 测试 `games/beads/tests/opendata/*.test.ts`（纯 Node，零 `await`） |
| 8 | `check-architecture.mjs` 增 `opendata` 禁区检查 + selftest |
| 9 | 根脚本 `opendata:protocol` / `opendata:protocol:check`，接入验证链 |
| 10 | ADR-0035 §5.2 S-4 状态回填 |

**Out**

- ❌ weapp 真实现（`getOpenDataContext` / `setUserCloudStorage` / 纹理 / 授权）→ S-5
- ❌ esbuild 打包、`game.json` patch → S-5
- ❌ 分关榜数据/入口、逐关 KV、分块编码 → 入口恢复时另开单
- ❌ 任何 `contracts/**`、`games/beads/src/**` 改动（③ 已满足）
- ❌ 手编 `.scene` / `.prefab` / `.meta`

---

## 2. 目录与签名

```text
games/beads/opendata/
  tsconfig.json
  src/
    index.ts              # wx 入口（唯一允许出现 wx 的文件）
    protocol.generated.ts # 生成物，⛔ 手改
    rank-data.ts          # 纯函数
    layout.ts             # 纯函数
    render.ts             # 纯函数（吃最小 ctx 接口）
```

### 2.1 数据（`rank-data.ts`）

```ts
export interface FriendRow {
  readonly id: string;          // 子域内稳定排序键（openid 等），⛔ 不出子域
  readonly nickname: string;
  readonly avatarUrl: string;
  readonly score: number;       // beads_settle_total
}

/** 只认 KV key = 'beads_settle_total'；缺失/非整数/负数/NaN ⇒ 跳过（不抛）。 */
export function parseFriendRows(result: FriendCloudStorageResult): FriendRow[];

/** 分降序；同分按 id 升序（确定性，⛔ 依赖 localeCompare 默认行为）。 */
export function sortRows(rows: readonly FriendRow[]): FriendRow[];

/** 按昵称+头像匹配自己（子域 `wx.getUserInfo`），只改 isSelf 标记。 */
export function markSelf(rows: readonly FriendRow[], self: SelfInfo | null): FriendRow[];
```

- ⛔ 不合并/不发明缺失关卡；一期总榜就是一个数字。
- ⛔ 不用 `Math.random()`；排序必须确定性（测试金样本）。

### 2.2 布局与绘制（`layout.ts` / `render.ts`）

```ts
export interface RowMetrics {
  readonly avatarSize: number;  // theme.avatarSize
  readonly rowH: number;        // theme.rowH
  readonly fontPx: number;      // theme.fontPx
}
export function rowY(index: number, metrics: RowMetrics, padding: number): number;

export interface Ctx2D {
  fillStyle: string; font: string; textAlign: 'left' | 'center' | 'right';
  textBaseline: 'top' | 'middle' | 'bottom';
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  drawImage(image: unknown, x: number, y: number, w: number, h: number): void;
}
export interface RankRenderInput {
  readonly width: number; readonly height: number; readonly dpr: number;
  readonly theme: OpenDataTheme;
  readonly rows: readonly FriendRow[];
  readonly self: SelfInfo | null;
  readonly loading: boolean;
  readonly incompatible: boolean;
}
export function renderRank(ctx: Ctx2D, input: RankRenderInput): void;
```

- 背景 `theme.bg`；自己行 `theme.rowBgSelf`，其余 `theme.rowBg`；文字 `theme.text`，强调 `theme.accent`。
- `loading` 画「正在加载…」；`incompatible` 画「好友榜版本不匹配」；`rows` 为空画「还没有好友上榜，去邀请一位」。
- 头像 `drawImage`（由 `index.ts` 预载）；加载失败画 `theme.accent` 圆点 + 昵称首字。
- ⛔ 不画面板框/按钮/规则说明（主域已有），只画列表区。

### 2.3 入口（`index.ts`）

```ts
// 本文件是唯一允许出现 wx 的文件；⛔ 不 import 主域 / framework
declare const wx: WxOpenDataApi;

wx.onMessage((raw: unknown) => {
  if (!isHostToOpenData(raw)) return;
  switch (raw.type) {
    case 'init':          // 存 theme/version；版本不符 ⇒ incompatible=true + render
    case 'rank:query':    // 一期只认 board==='settle-total'；keyList=['beads_settle_total']
    case 'rank:refresh':  // 重新拉取并重绘
    case 'render:resize': // sharedCanvas.width/height = round(w*dpr)；重绘
    case 'render:visible': // visible=false ⇒ 取消挂起的重绘；true ⇒ 按需重绘
  }
});
```

- 拉取：`wx.getFriendCloudStorage({ keyList: ['beads_settle_total'], success, fail })`；失败按「暂无数据」画空态（不抛）。
- 自己：`wx.getUserInfo`（子域内可用）；失败则不标记自己。
- 绘制目标是 `wx.getSharedCanvas()`（或 `sharedCanvas` 全局）；**只在数据/尺寸/可见性变化时重绘**，不空转 RAF。
- 头像：`wx.createImage()` 预载，`onload` 后若仍可见则重绘。
- ⛔ 不发送任何消息给主域（官方无反向通道）。

### 2.4 协议生成（`gen-opendata-protocol.mjs`）

- 输入：`packages/framework/src/core/opendata/protocol.ts`；输出：`games/beads/opendata/src/protocol.generated.ts`。
- 生成内容：`OPEN_DATA_VERSION`、`RANK_ERROR_CODES`、`RankBoard` 字面量、`HostToOpenData` 形状、`isHostToOpenData` 校验；文件头标注 `AUTO-GENERATED`。
- `--check`：重新生成到内存并与磁盘比对，不一致 exit 1（S-1 §6 风险 1 的机械门）。
- ⛔ 子域手抄版本号/枚举。

---

## 3. 修改点（逐文件）

| 文件 | 改动 |
|---|---|
| `games/beads/opendata/**` | 新增（§2） |
| `games/beads/package.json` | `typecheck` 改为 `tsc --noEmit && tsc -p opendata/tsconfig.json --noEmit` |
| `package.json` | 加 `opendata:protocol` / `opendata:protocol:check`；`verify-all` 视情况接入 `--check` |
| `tools/scripts/gen-opendata-protocol.mjs`（新） | 生成 + `--check` |
| `tools/scripts/check-architecture.mjs` | `games/beads/opendata/**` 禁 import `@wxgame/framework` / `../../src/` / `packages/`；禁 `Math.random()`、裸 `cc`；selftest 加正反例 |
| `production/TASKS.md` / `TASKS-DETAIL.md` | 本单行与详情节（与代码同笔） |

---

## 4. 测试（先红后绿，纯 Node）

| # | 文件 | 断言 |
|---|---|---|
| A | `tests/opendata/rank-data.test.ts` | 合法 KV 解析；缺 key / 非整数 / 负数 / NaN ⇒ 跳过；排序降序 + 同分 id 升序；topN |
| B | `tests/opendata/layout.test.ts` | 行 y 单调、首行 padding、行数受高度限制；metrics 只来自 theme |
| C | `tests/opendata/render.test.ts` | 假 ctx 记录调用：空态/加载/版本不匹配文案；自己行用 `rowBgSelf`；头像失败回退；⛔ 无定时器/随机 |
| D | `opendata:protocol:check` | 生成物与源一致；改源未重生成 ⇒ 红 |
| E | `check:arch` | opendata import 主域/framework ⇒ 红；selftest 覆盖 |

门禁：`pnpm --filter @wxgame/beads test`、`pnpm run typecheck`、`pnpm run opendata:protocol:check`、`pnpm run check:arch`、`pnpm run check:links`、`pnpm run ctx:build && pnpm run ctx:check`。
预期**无金样本变化**（不改主域视图）；若擅自改了主域文案 ⇒ 必须走 capture 重抓（K-051/K-053）。

---

## 5. 提交

- 代码 + 台账同一笔：`feat(beads): 开放数据域子域骨架（一期总榜，WXG-T-1144）`。
- 文档（ADR 回填）单独：scope `architecture`。
- 构建脚本/生成器：scope `tools`。

---

## 6. 已拍板

| # | 事项 | 结论 |
|---|---|---|
| D1 | 一期榜范围 | ✅ **只上总榜**；分关榜不做 |
| D2 | 好友数据编码 | ✅ 只读 `beads_settle_total`（1 个数字 KV） |
| D3 | ③ 文案 | ✅ 主域 `RANK_RULE_LINES` 已满足；子域不画说明、不加 theme 文案字段 |
| D4 | 子域落位 | ✅ `games/beads/opendata/`（独立 tsconfig，扫描区外 + 显式 arch 检查） |

---

## 7. 红线自证

- [ ] L0：未改 `contracts/**`
- [ ] L2：`core/opendata` 未动；子域不 import framework/主域
- [ ] L3：`games/beads/src` 未改；`games/beads/opendata` 的 wx 只在 `index.ts`
- [ ] L1：未手编编辑器产物
- [ ] L4：零 `Math.random()`
- [ ] 未把子域回执伪造成真机能力

## 8. DoD

1. 子域纯逻辑单测全绿（≥10 例），`opendata:protocol:check` / `check:arch` 绿。
2. `pnpm run typecheck` 覆盖 opendata 独立 tsconfig。
3. ADR-0035 §5.2 S-4 回填 commit；台账 `WXG-T-1144` 更新。
4. 交接 S-5：产物入口 `games/beads/opendata/src/index.ts`、KV `beads_settle_total`、绘制区域 = 主域 `layout.list`。

## 9. 落地记录（2026-12-01）

- **已落 `f395a8c6`**：`games/beads/opendata/`（入口 / 生成协议 / rank-data / layout / render / 独立 tsconfig）、`gen-opendata-protocol.mjs` + `opendata:protocol:check`、`check:arch` opendata 规则 + 4 条 selftest、23 个单测。
- **验证**：`pnpm --filter @wxgame/beads typecheck` 绿（含独立 tsconfig）；`vitest tests/opendata` 4 文件 23 用例绿；`opendata:protocol:check` 绿；`check-architecture --selftest` 51/51。
- **基线噪声（非本单引入）**：beads 全量 vitest 存量失败（UI-02 金样本 / 色数落档 / S6 核算等）；`check:arch` 存量 1 条 §3 违规（`meta-menu.ts:220`，WXG-T-363）。本单新增代码零违规。
- **待 S-5b**：`sharedCanvas` 纹理与授权联调。
