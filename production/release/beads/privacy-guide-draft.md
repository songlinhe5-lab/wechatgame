# 《用户隐私保护指引》填写底稿 · 千面拼豆（beads）

> 用途：微信小游戏后台《用户隐私保护指引》填报底稿（WXG-T-1338 / P4-B，2026-12-19）。**状态 = 底稿，未填报、未提审**。
> 口径：只写代码可对账的事实（`games/beads/src` + `cloud/gateway/src`）；**官方审核规则、字段与流程一律以微信公众平台「设置 → 服务内容声明 → 用户隐私保护指引」及[官方隐私指引文档](https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/)为准**，本底稿不编造审核细节。

## 1. 收集与使用的信息（逐项）

| 信息项 | 是否采集 | 用途 | 何时采集 | 代码 / 通道依据 |
|---|---|---|---|---|
| **微信用户标识（OpenID）** | 是（使用云同步时） | 区分玩家云存档与拉取云端配置/公告 | 使用云开发云函数时由平台通过 `getWXContext().OPENID` 注入（玩家无感） | `cloud/gateway/src/wechat-entry.ts`、`cloud/gateway/src/router.ts`（`boot.sync` / `doc.batchSave`） |
| **游戏进度与存档数据** | 是 | 本地存档 + 云端存档同步（微信环境 `services.capabilities.cloud` 可用即默认启用；可经 `remoteConfig.cloudSync` 降级） | 游玩过程与自动同步时 | `games/beads/src/game/meta-save-schema.ts`（`wxgame.beads.meta.v1`，`META_SAVE_VERSION = 3`）、`cloud-sync.ts`（`player_meta/beads_meta` 等） |
| **玩家昵称（可选）** | 仅玩家主动设置时 | 游戏内设置页昵称显示 + 随云同步保存 | 玩家在设置页点击设置昵称并提交时 | `beads-shell.ts`（`msgSecCheck` 校验）、`meta-save-schema.ts::nickname`、云函数动作 `wechat.msgSecCheck` |
| **好友排行关系链（可选）** | 仅玩家打开好友排行并授权时 | 展示好友通关排行（微信开放数据域） | 玩家主动打开排行面板并同意授权时 | `beads-game.ts`（`scope.WxFriendInteraction` 按需触发，拒绝授权不影响单机玩法） |

**明确不采集**：手机号、位置信息、相册 / 摄像头、麦克风、通讯录、剪贴板、设备识别码与广告标识符（OAID/IDFA 等）。**首发方案 A 不启用任何广告位**（`preflight:wechat --strict --scheme-a` 显式放行），未接入第三方统计 / 广告 SDK；1.1 接入流量主后如引入广告 SDK，须同步复核并更新本指引（以官方为准）。

## 2. 调用的系统权限（scope）

| scope | 用途 | 是否必需 | 拒绝后的表现 |
|---|---|---|---|
| `scope.WxFriendInteraction` | 好友排行榜 | 否（按需申请） | 仅排行不可用，单机玩法与存档不受影响 |

> 除上表外本作不申请任何其他隐私 scope；云开发通道由微信内部完成，无需额外授权弹窗。

## 3. 数据存储、留存与删除

- **本地**：存档键 `wxgame.beads.meta.v1` / run 存档键（`wxgame.beads.*`）保存在玩家设备；卸载或清理小游戏缓存即删除本地数据。
- **云端**：微信云开发环境（`clou****5817`，脱敏；原值只住本机 `.env.local`，⛔ 不入仓），建表与权限模板见 `cloud/gateway/wechat/collections-schema.json`。**实际云集合名 = `saves` / `meta` / `config` / `announcements` / `ledger`**（`player_meta`、`player_progress` 是写入 `meta` / `saves` 集合的业务文档逻辑名，非集合名）。
- **留存期**：云存档在玩家继续使用期间留存；删除请求渠道见 §5。⛔ 后台字段名、留存期限措辞以后台当期表单与官方要求为准。
- **玩家可关停云同步**：远端配置 `remoteConfig.cloudSync.mode` 可降级为 `readonly` / `disabled`（不删本地档，见 `rollback-plan.md §3`）。

## 4. 第三方共享与委托处理

- **不向第三方出售、共享或转让**玩家信息。
- 基础设施为微信云开发（腾讯云）受托处理存储与云函数，属官方通道。
- 首发未接入广告、统计或分析 SDK；未做自定义性能上报（`release-checklist.md §6.1` P-4 首发不做）。

## 5. 后台填报要点（照此填）

1. 登录微信公众平台 → 设置 → **服务内容声明 → 用户隐私保护指引** → 更新。
2. 按后台表单逐项勾选并填写上表 §1 的「收集的信息」与 §2 的「权限」，说明用途与必要性；未收集项**勿勾**。
3. 开发者联系方式 / 邮箱 / 客服渠道：以主体认证信息为准（**待 USER 填写**，本底稿不代填）。
4. 提交后等待官方审核；**提审顺序与是否前置以官方入口为准**。`release-checklist.md §7` 已将「《用户隐私保护指引》未填报未提审」列为 `NO-GO` 阻塞项之一，未过不清。

## 6. 对外措辞红线（供后台说明栏参考）

- 只写实际行为：「用于云存档同步」「用于展示设置页昵称」「用于好友排行」，⛔ 不写「提升体验」「优化服务」这类空泛表述。
- ⛔ 不承诺「绝不收集任何信息」（实际使用云同步需 OpenID），也不写未实现的能力（如人脸、定位、实名）。
- 与 `changelog.md` / `self-audit-report-draft.md` / `release-checklist.md` 的「无额外隐私采集」口径一致；如后续新增采集项，先改本底稿再改代码。

## 7. 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v1.0 | 2026-12-19 | 初版底稿（P4-B / WXG-T-1338）：按代码对账列明 OpenID / 云存档 / 可选昵称（`msgSecCheck`）/ 可选好友榜（`scope.WxFriendInteraction`），明确不采手机号/位置/相册/麦克风/广告 ID；首发方案 A 无广告位 |
| v1.1 | 2026-12-19 | P2-1 微调：云端存储处注明实际云集合名 `saves`/`meta`/`config`/`announcements`/`ledger`（`player_meta` 为写入 `meta` 集合的业务文档逻辑名） |
