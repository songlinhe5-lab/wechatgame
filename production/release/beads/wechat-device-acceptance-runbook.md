# 微信真机验收总控单（beads · `WXG-T-1264`）

> **1 期 RC 统一真机验收总卡（`WXG-T-1339`）**：按玩家动线一次扫码跑完的 `RC-01..RC-10` 与 6 步封版/上传/提审 Runbook 见 [`phase1-rc-master-acceptance.md`](../../qa/beads/device/phase1-rc-master-acceptance.md)；本单保留为云/好友榜/广告降级/性能总控与历史实测回填表（历史行与旧判据表不删不改）。

> 统一收口 `production/plans/2026-12-01-minigame-platform-capabilities-plan.md` 中散落的
> `TODO-CLD-02/05/06`、`TODO-SOC-06`、`TODO-AD-06`、`TODO-DEV-01..03` 真机验收项。
> **前置 = Track 0 正式账号与资质**（见 [launch-prerequisites.md](launch-prerequisites.md)）。
> ⛔ 本单所有实测读数在真机扫码执行前一律保持 `[待实测]`，**禁止预填 PASS / 模拟数据**（判例 `K-035`/`K-251`：harness 绿灯 ≠ 真机可证）。

## §0 使用前提与一键命令

前提：正式 AppID、云开发 `envId`、流量主 `adUnitId` 已回填本机 `.env.local`（⛔ 不入仓），并完成云控制台建集合与云函数上传。

配置初始化（`WXG-T-1264` / T-Fix-01）：

```bash
# 从仓内零敏感模板复制本机私有配置，再逐项填真实值
cp cloud/gateway/wechat/env.local.example .env.local
```

⛔ 测试号 AppID（Track 0 规划单所列 `wx8cf9f756e5390749`）严禁用于发布与本单真机验收；模板与本文档之外的入库文件严禁出现真实凭证。**2026-12-13 USER 裁定**：正式 AppID（脱敏 `wxc4****c916`）与上传私钥已就位本机 `.env.local`，「Cocos 引擎」插件授权 ✅ 已添加；本单执行前仍需处理两件——出口 IP 白名单（上传用）、好友互动真机验证（无需后台开关，见 `K-251` 引导）。**上传通道裁定（2026-12-13，方案 A）**：家宽出口 IP 漂移不可用，白名单改绑**国内轻量 VPS 固定公网 IP**——首选 VPS 起 HTTP 代理 + 实测 `miniprogram-ci` 代理支持，回退 `ssh -L` 隧道 + hosts 定向（私钥始终只住本机）；VPS 就绪后在 `memory/MEMORY.md` §已知限制登记实测结论。

```bash
# 1) 上线前静态预检（发布硬门：FAIL/BLOCKED/WARN 皆拦停；方案 A 无广告首发追加 --scheme-a 显式放行全空广告位）
pnpm run preflight:wechat -- --strict --scheme-a

# 2) 云函数网关打包自检（产物导出 main）
node tools/scripts/build-cloud-gateway.mjs --check

# 3) Cocos release 基线档构建（判例 K-111：默认档即 release，排错才 --debug）
pnpm run build:cocos
```

预检 7 项口径见 `tools/scripts/check-wechat-launch-preflight.mjs` 头注；广告位白名单动态派生自 `games/beads/src/config/ad-placements.ts`（现 **10 激励 + 1 插屏**，`bot-assist` 随 `WXG-T-1248` 入列；原「9 激励 + 1 插屏」为滞后计数）。方案 A 无广告首发用 `--scheme-a` 显式放行全空广告位（可加 `--check-dist` 校验产物）；流量主 1.1 仍按不带该旗标的 `--strict` 严判。

## §1 Pass 1 · 云开发与热更（TODO-CLD-02 / 05 / 06）

| # | 验收项 | 操作 | 通过判据 |
|---|---|---|---|
| 1.1 | CLD-02 集合与权限 | 按 `cloud/gateway/wechat/collections-schema.json` 在云控制台建 `saves`/`meta`/`config`/`announcements`/`ledger` 并套权限规则 | 客户端直连读写 `saves`/`meta`/`ledger` 被拒；云函数管理端读写正常 |
| 1.2 | CLD-05 公告热更 | 云控制台改 `announcements` 集合文档，真机冷启动拉取 | 不发版即见新公告；删除后回退本地表不崩溃 |
| 1.3 | CLD-05 远端开关 | 改 `config` 集合 `global` 文档 | `fetchRemoteConfig` 生效；断网回退本地默认 |
| 1.4 | CLD-06 msgSecCheck 放行 | 真机在可触发内容安全的入口（如昵称/备注）输入正常文本 | `wechat.msgSecCheck` 返回 `pass: true`，操作放行 |
| 1.5 | CLD-06 msgSecCheck 拦截 | 输入微信侧判定 `risky` 的样本文本 | 返回 `pass: false`，UI 拒绝且不崩溃（fail-closed） |
| 1.6 | CLD-06 云存储临时链接 | 触发 `uploadFile` + `getTempFileURL` 链路 | 返回有效 `fileID` 与可访问 `tempFileURL` |

> **玩法侧接线缺口（2026-12-13 查实，三处同型）**：能力层（网关路由/云拉取/客户端扩展）均已就绪并冒烟通过，
> 但 beads 玩法侧无消费入口——① `checkContentSecurity` 无输入框调用点（1.4/1.5 无法真机触发）；
> ② 公告面板渲染未接（1.2 UI 腿）；③ 远端开关无功能消费（1.3 消费腿）。
> 统一收口交接包：`production/specs/beads-cloud-capabilities-wiring/`。
> 云函数本体可用性已经 §5 行 0.2 控制台冒烟证实（fail-closed 拒绝路径）。

## §2 Pass 2 · 开放数据域好友榜（TODO-SOC-06）

| # | 验收项 | 操作 | 通过判据 |
|---|---|---|---|
| 2.1 | 同玩好友榜实帧 | 正式账号 + 有同玩好友的微信账号真机打开结算榜 | 榜单实帧渲染好友头像/昵称/分数，`pixelRatio` 缩放无模糊 |
| 2.2 | 授权拒绝兜底 | 拒绝 `scope.WxFriendInteraction` 后查看榜单 | 不崩溃不阻塞，`wx.openSetting` 引导可见 |
| 2.3 | 分数上报 | 通关后 `submitRankScore` | `setUserCloudStorage` 单 KV ≤1KB，好友侧次日可见 |

## §3 Pass 3 · 广告全位验收（TODO-AD-06 · 9 激励 + 1 插屏）

逐位验证：音频暂停/恢复成对、仅 `isEnded === true` 发奖、日上限/频控生效、`adUnitId` 注入正确。

| # | 逻辑位 | 触发入口 | 结果 |
|---|---|---|---|
| 3.1 | `fail-continue` | 失败续时弹窗 | [待实测] |
| 3.2 | `tray-expand` | 托盘扩展 | [待实测] |
| 3.3 | `stamina-refill` | 体力补充 | [待实测] |
| 3.4 | `powerup-window` | 道具窗口 | [待实测] |
| 3.5 | `powerup-random` | 随机道具 | [待实测] |
| 3.6 | `powerup-tray` | 托盘道具 | [待实测] |
| 3.7 | `clear-double-coins` | 过关结算 2× 领豆 | [待实测] |
| 3.8 | `material-trial` | 高阶珠面单局试用 | [待实测] |
| 3.9 | `bot-assist` | 暂停页托管启动 | [待实测] |
| 3.10 | `natural-break`（插屏） | 自然断点频控三闸 | [待实测] |

### §3-A 方案 A 空位降级预期（WXG-T-1268 真机裁定 A，2026-12-14 代码审计收口）

真机空位形态（`adUnitId` 全空）逐位预期。单源守卫 = `games/beads/src/config/ad-placements.ts::isPlacementAdUsable`
（位级查 `capabilities.ads.isPlacementEnabled`；API 存在 ≠ 位可用）。预期 ≠ 实测，实测读数仍按 §5 回填：

| 逻辑位 | 未配位预期（实现口径） | 死入口验收 |
|---|---|---|
| `fail-continue` | 复活钮**不渲染**、只出「重试」（WXG-T-470 X-07 真机生效版）；「即将开放」提示仅在已配位但拉取失败时可达 | 屏上无复活钮 |
| `clear-double-coins` | 结算 2× 钮**不渲染**（自有位守卫收拢） | 结算页无 2× 钮 |
| `stamina-refill` | 0 心点「开始」⇒ 弹体力不足弹窗（加心钮禁用档 + 等恢复），无假广告请求零漏斗噪音 | 点开始有弹窗反馈 |
| `tray-expand` / `powerup-*` | 入口保留，点击 = 「广告暂不可用」轻提示（提示型降级，有反馈非死钮） | 点击出提示 |
| `material-trial` | 试用曝光与确认钮**不渲染**（既有守卫，WXG-T-1191 T-Fix-04） | 装扮馆无试用入口 |
| `bot-assist` | 托管钮保留，点击 = 错误腿统一轻提示 | 点击出提示 |
| `natural-break`（插屏） | 自动触发 no-op（方案 A 裁定实测口径不变） | 断点无弹插屏 |

## §4 Pass 4 · 真机性能与倒计时校准（TODO-DEV-01..03）

| # | 验收项 | 判据来源 | 结果 |
|---|---|---|---|
| 4.1 | DEV-01 帧率实测 + tint V-8 三读数（T2' wx composite / T3' 命令带宽 / T4' 低端机帧时间） | ADR-0028 §5 通过线；菜单静止帧短路随本项复评 | [待实测] |
| 4.2 | DEV-02 大倍率触控采样率 + `ShellPerfProbe` 帧间隔压测 | 惯性/飞行池验证 | [待实测] |
| 4.3 | DEV-03 首通 `t_act` 样本全池倒计时二次校准（含 `LEVEL_TIME_MAX` 2500s 开发暂放宽值回收） | `production/specs/beads-lv04-timing-recalib-gate/` | [待实测] |

## §5 真机实测回填表

> 执行时逐行回填：日期 / 机型 / 微信版本 / 读数 / 截图或日志证据路径。⛔ 空表状态不得对外宣称任何真机项通过。

| 项 | 日期 | 机型 | 微信版本 | 实测读数 | 证据 | 结论 |
|---|---|---|---|---|---|---|
| 0 基础冒烟（冷启动/主界面/完整一局，非 §1 云项） | 2026-12-13 | USER 真机（型号未报） | 未报 | v1（12-10 产物）链路通；v2（12-13 17:40 含 WXG-T-1264 产物）三项均正常；主包 2.2 MB / 总包 6.8 MB | `temp/wxg-t-1264-preview-qr-v2.png` + `temp/wxg-t-1264-preview-info-v2.json` | **PASS**（云链路未触：`envId` 未配，fail-closed 静默降级符合预期） |
| 0.2 云函数部署冒烟（`game-gateway` @ `cloud1-…5817`） | 2026-12-13 | 控制台云端测试 | — | 事件 `wechat.msgSecCheck` 秒回 `{"ok":false,"code":"UNAUTHORIZED","error":"authentication required"}`——依赖装载 ✅、路由 ✅、无登录态 fail-closed ✅ | 控制台日志（RequestId 19:2x 时段） | **PASS**（正向 `pass:true/false` 判定待真机登录态 + 玩法侧接线，见缺口注记） |
| 1.1 | 2026-12-13 | USER 真机（v4 码） | 未报 | 冷启动+通关全程无云报错；控制台 `saves` 出现 `wx:…::…` 文档（云函数管理端写入，客户端无直连） | USER 会话确认 2026-12-13 | **PASS** |
| 1.2 | 2026-12-13 | USER 真机（v4 码） | 未报 | 数据腿：拉取 `announcements` 无报错；**UI 腿受阻**：主界面公告面板未接线（渲染归独立批，见 §1 注记） | 同上 | **CONCERNS**（数据 PASS / 面板待接线单） |
| 1.3 | 2026-12-13 | USER 真机（v4 码） | 未报 | 数据腿：`config::global` 拉取写入快照无报错；**消费腿受阻**：无功能消费开关（同注记） | 同上 | **CONCERNS**（数据 PASS / 消费待接线单） |
| 1.4 | | | | [待实测] | | [待实测] |
| 1.5 | | | | [待实测] | | [待实测] |
| 1.6 | | | | [待实测] | | [待实测] |
| 2.1 | | | | [待实测] | | [待实测] |
| 2.2 | | | | [待实测] | | [待实测] |
| 2.3 | | | | [待实测] | | [待实测] |
| 3.1–3.10 | | | | [待实测] | | [待实测] |
| 4.1 | | | | [待实测] | | [待实测] |
| 4.2 | | | | [待实测] | | [待实测] |
| 4.3 | | | | [待实测] | | [待实测] |
