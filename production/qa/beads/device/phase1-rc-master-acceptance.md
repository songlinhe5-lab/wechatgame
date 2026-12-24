# 1 期 RC 统一真机验收总卡（beads · `WXG-T-1339`）

> 用途：按玩家动线把阶段 1–3 全量 `[R]` 真机项串成 **约 30 分钟一次扫码跑完**的验收总卡（`RC-01..RC-10`）＋ 6 步封版/上传/提审 Runbook。
> 承接：`production/qa/beads/device/2026-12-14/execution-card.md`（`D-96..D-105`）、`production/qa/beads/phase2-juice-device-acceptance.md`（`JV-2`）、`production/release/beads/wechat-device-acceptance-runbook.md`（云/好友榜/广告降级/性能）、`production/qa/beads/device-walkthrough.md`。
> ⛔ 真机扫码前全部结果格恒为 **`[待实测]`**，禁止预填 `PASS` 或模拟读数（`K-035` / `K-251`）；harness 全绿 ≠ 真机可感知。
> ⛔ 模拟器 / 开发者工具 / web-mobile 读数禁作真机判据（`K-044`），仅作开测前冒烟。
> 判定符号：`PASS`（判据已定义且达标）· `PASS*`（缺机/样本不足/判据未定义，必写残留）· `FAIL`（开缺陷）· `⛔ BLOCKED`（缺通道，写解除条件，不得写「预期内通过」）· `—`（未执行）。

---

## §0 发包前 5 门预检（任一不过不出 RC 包）

| # | 门 | 命令 / 操作 | 通过判据 | 结果 |
|---|---|---|---|---|
| 1 | 全量门禁 | `pnpm run verify` | `FAIL 0` 全绿（`SKIP` 须记原因） | ✅ PASS — `PASS 28｜WARN 0｜SKIP 0｜FAIL 0`（2026-12-24；沙箱内 `selftest:fast` 的 `check:secrets:selftest` 写临时文件被拒单次 FAIL，非沙箱补跑 28/28） |
| 2 | 云函数网关 | `node tools/scripts/build-cloud-gateway.mjs --check` | 打包自检通过，产物导出 `main` | ✅ PASS — 产物 29.4 KB，`exports.main` 就位（2026-12-24 复测） |
| 3 | 静态预检（方案 A） | `pnpm run preflight:wechat -- --strict --scheme-a --check-dist` | 退出码 `0` 全 `PASS`（方案 A 无广告首发显式放行全空广告位） | ✅ PASS — `PASS 7｜WARN 0｜BLOCKED 0｜FAIL 0`，退出码 0 |
| 4 | 构建真新鲜 | **非沙箱** `pnpm run build:cocos` | 默认即 release 档（排错才 `--debug`，`K-111`）；`framework:sync:check` 绿；构建前 `pgrep -fl 'CocosCreator --project'` 清残留；判真双指标 = `build/wechatgame/assets/main/index.js` mtime ≥ 本次启动时刻 **且** 当日 `games/beads/cocos/temp/logs/cli-build-wechatgame-release.log` ≥ 100 KB 且无启动层崩溃（`K-260`），⛔ 不信 `Done`/exit code | ✅ PASS — **2026-12-24 RC2 重出**：非沙箱 release·引擎分离（`COCOS_NO_SANDBOX=1`，41.6s，13:52:15 启动 → 13:52:58 完成）；`framework:sync:check` 绿；构建前 `pgrep` 无残留；build 号 `1.0.315`；`assets/main/index.js` mtime `2026-12-24 13:52:58` ≥ 启动 `13:52:15`；当日 `cli-build-wechatgame-release.log` `313,948 B`（≈306.6 KB / 3438 行，≥100 KB）且日志含 `build Task (wechatgame) Finished`、无启动层崩溃；产物 `version_label` = `v1.0.315`；`label-font-bucket.ts.meta` 由 CLI 自动签发（`ver 4.0.24` / `importer: typescript` / UUID 唯一），全量 419 个 `.ts` 缺失 `.meta` = 0。（历史：2026-12-19 `v1.0.297` 同口径 PASS；2026-12-24 11:05 `v1.0.313`；首次受限会话假绿事故见 `K-260`。） |
| 5 | 版本与包体 | 核对产物 `version_label` 无「演示版」；`pnpm run check:size`（并 `pnpm run check:assets`） | 版本 = 当前 build 号且无「演示版」；主包 ≤ `4096 KB` / 总包 ≤ `20480 KB`；`check:assets` 零孤儿/断链/死登记 | ✅ PASS — **2026-12-24 RC2 重出**：`version_label` = `v1.0.315` 且「演示版」0 次；主包 `3521.9 KB`（135 文件）｜分包 `textures 1576.3 KB`（190 文件）+ `audio 1407.7 KB`（4 文件）（分包合计 `2984.0 KB`）｜总包 `6505.9 KB`（≤20480）；`check:assets` 95 件 / 2060.8 KB、孤儿 0/断链 0/死登记 0；`check:cocos-mask` OK（`verify` 28/28）。真机 `cli preview` 已出码：`temp/wxg-t-1418-rc2-preview-qr.png`（TOTAL `6,595,986 B` / 6.3 MB；main `3,541,036 B`；textures `1,613,621 B`；audio `1,441,329 B`）。 |

---

## §1 设备矩阵与取证通道

| 档位 | 设备 | 角色与结论上限 |
|---|---|---|
| **L-A 主测** | 华为鸿蒙 HarmonyOS NEXT `CHZ-AL00`（`7.0.0.109(SP6C00E109R2P4)`，屏 `1128×2444`） | 主判；无 ADB，仅 `hdc`（USB 或 `hdc tconn <ip>:<port>`）；本机 `hdc` 3.2.0f |
| 覆核位 | iOS / Android | 有则逐端回填；缺机 ⇒ 对应端结论上限 **`PASS*`**（残留写「缺 iOS/Android 档」） |
| SIM | 微信开发者工具模拟器 | 禁作真机判据（`K-044`） |

**鸿蒙 `hdc` 取证配方（主测唯一截图通道）**：

```bash
T=$(hdc list targets | head -1)
hdc -t "$T" shell "snapshot_display -f /data/local/tmp/s.jpeg"
hdc -t "$T" shell "base64 /data/local/tmp/s.jpeg" | tr -d '\r\n' | base64 -D > production/qa/beads/device/<YYYY-MM-DD>/RC-xx_LA_1.jpeg
```

- 必须带 `-t <序列号>`（否则报 `need connect-key`）；截图后缀**只能 `.jpeg`**（`.png` 被设备拒）。
- ⛔ **禁止 `hdc file recv`**（3.2.0f 实测截断到 64 KiB 致图打不开），必须走 `base64`。
- 授权 `Unauthorized` 时在手机确认「允许调试」弹窗（不出现则拔插数据线）；手机系统时间与 Mac 不同步，取证时间以 Mac 侧为准。
- `hdc shell hilog` 抓不到小游戏 console ⇒ 日志走 vConsole / 真机调试控制台，必要时 `wx.showModal` 弹屏取证；开测前确认系统媒体音量、非静音、设置页震动开启。

---

## §2 30 分钟按动线一次跑完真机清单（RC-01 ~ RC-10）

> 动线顺序即表序：冷启 → 主菜单 → 装扮馆 → 对局 → 外放听检 → 结算/长线 → 好友榜 → 云闭环 → 无广告/后门 → 性能样本。证据落 `production/qa/beads/device/<YYYY-MM-DD>/<RC-ID>_<机型档>_<序号>.jpeg`（日志 `.jsonl` 同名）。

| RC | 动作与观察点（承接编号） | 通过判据 | 判定 · 证据 |
|---|---|---|---|
| **RC-01** | 冷启首屏停主菜单无白屏；`textures` 分包菜单/选关位图正常（晚到由程序化腿先行）；`audio` 分包主菜单 BGM 出声（`createWebAudioContext` 存在）+ 对局 SFX；飞行模式/弱网首启分包失败不崩溃，回退程序化 UI + 静音，恢复后可用（承接 `D-103..D-105`、`D-78`） | 首屏主菜单；双分包加载成功；弱网回退腿生效且可恢复 | `[待实测]` |
| **RC-02** | 主菜单厚木侧钮（看演示/展厅/每日/公告）与关闭叉视觉；镇店猫「咪豆」首摸洒 5 豆互动（音振同步、无遮挡误触）；「开始游戏」扣 1 心进第 1 关，返回后心数正确（承接 `WXG-T-1334..1337`、`WXG-T-1336/1337` 侧钮切图） | 侧钮/关闭叉样式一致无白边；咪豆首摸 5 豆互动可触发；心数扣减正确 | `[待实测]` |
| **RC-03** | 装扮馆「珠面 \| 台面垫」双页签分页；5 款低饱和台垫逐一切换；4 款匠艺珠面有孔/无孔双档切换；切换后主界面/选关/对局渲染生效（阶段 3） | 双页签分页无错位；5 款台垫与 4 款珠面双档均可用；音色/短震差异可辨且与材质同源 | `[待实测]` |
| **RC-04** | 对局核心循环：选同色整组 → 归位 → 过关 → 结算；2.8 打击（挤压回弹/冲击环/阶梯短震）、飞行透视尾迹、四阶心流连击、飞钟 `+Xs` 与胶囊弹跳、300ms 亚麻卷帘（承接 `JV-2` A1–D2-5）；无屏震、闪烁 <3Hz；`reduceMotion` 开启逐项关停退化；12 槽托盘逐槽点选（无广告位含扩容提示） | 核心循环贯通；各动效与判据一致；`reduceMotion` 退化正常；12 槽无错选 | `[待实测]` |
| **RC-05** | 小喇叭外放听检：7 条新真采样 `sfx_tray_land` / `sfx_powerup_iron` / `sfx_powerup_sieve` / `sfx_powerup_brush` / `sfx_combo_fever` / `sfx_time_bonus` / `sfx_new_best` 逐条 ≥2 次；`sfx_timeup` 中性下行三音（`WXG-T-1185`）；组内换锚静默（`WXG-T-1188`）；首次点击 SFX 无冷启动可感延迟（WebAudio 静音预热，`K-259`）；感知关键音能量需在真机小喇叭辐射下限（~180–250Hz，`K-250`）之上 | 可辨、不破音/不啸叫、不压落子主拍；换锚静默；首响无异常延迟；关键音可听 | `[待实测]` |
| **RC-06** | 结算总分/豆数滚动、逐星落定、新纪录印章与 `sfx_new_best` 同拍；工坊日历 / 每日备料单双页签分页与奖励；展厅 / 16 枚手艺印章双页签分页与详情；海报分享生成/保存/返回；杀进程重启续进、后台切回不丢状态（承接 阶段 3 + `JV-2` D1/D2） | 结算与双页签功能正确；海报分享成功；杀进程续进一致 | `[待实测]` |
| **RC-07** | 开放数据域好友榜 `TODO-SOC-06`：真实同玩好友结算榜实帧（头像/昵称/分数、`pixelRatio` 不模糊）；拒绝 `scope.WxFriendInteraction` 后 `wx.openSetting` 引导兜底不崩溃；`setUserCloudStorage` 单 KV ≤ 1KB（承接 runbook §2） | 好友实帧渲染正常；拒授权不死锁且有引导；KV ≤ 1KB | `[待实测]` |
| **RC-08** | 微信云开发闭环：冷启 `boot.sync` 日志 `Response 200 ok:true`（`D-96`）；`doc.batchSave` 写回 `player_meta/beads_meta` revision 递增（`D-97`）；公告热更不发版见新公告、删除回退本地不崩（`D-99` + runbook §1.2）；远端开关生效、断网回退默认（§1.3）；昵称 `msgSecCheck` 正常放行 `pass:true` / risky 拦截 `pass:false` 且 fail-closed 不崩（§1.4–1.5）；飞行模式冷启不崩可玩、本地存档、恢复网络补同步（`D-98`） | 全腿行为符合判据；无崩溃与丢档 | `[待实测]` |
| **RC-09** | 方案 A 无广告空位降级与调试后门清零：vConsole 全程 grep **0 条** `[wxapplib] Wehot AdCommon … no ad unit id`（`D-100`）；无复活钮 / 结算 2× 钮 / 换任务广告钮，道具/扩容/托管入口点击出提示非死钮（`D-101` + runbook §3-A）；设置页无「导入」钮、无 debugInfo 覆层入口（`D-102`）；`version_label` 无「演示版」 | `D-100` 零噪音；空位降级符合预期；后门零泄漏 | `[待实测]` |
| **RC-10** | 性能与校准样本：32×32~48×48 大盘缩放帧率、`ShellPerfProbe` 帧间隔读数（`TODO-DEV-01/02`）；首通 `t_act` 样本入池倒计时二次校准（`TODO-DEV-03`，含 `LEVEL_TIME_MAX` 2500s 暂放宽回收，承接 runbook §4）；`__ux04` 满载复采（`jv1-c4-harmony`） | 低端 p10 ≥50fps 降优 / <30fps 触发评估；`ShellPerfProbe` 稳态 `smooth`；`t_act` 样本读数落盘 | `[待实测]` |

---

## §3 P0 阻断线 vs P1 观察线与缺陷登记表

| 级别 | 判定 | 典型情形 |
|---|---|---|
| **P0 阻断（任一 `FAIL` ⇒ `NO-GO`）** | 不得出 RC 包 / 不得提审 | 崩溃、白屏、分包失败不可恢复；存档丢失/串档/杀进程续进失败；`D-100` 噪音 >0 条；调试后门泄漏（导入钮/debugInfo/标定线/「演示版」字样）；`msgSecCheck` 故障（fail-open/崩溃/拦截失效）；好友榜崩溃或拒授权死锁；核心循环不可完成或全局静音；包体超红线 |
| **P1 观察（`CONCERNS` 开单可放行）** | 记录 + 缺陷单 + 用户/编排者裁定 | 观感/文案小瑕疵、非阻断体验差异、单端缺机或样本不足（对应侧上限 `PASS*`）、偶发但不复现且不丢档 |

**标准 Bug 登记模板**：`[P0|P1|P2] 一句话现象（不写猜测）` + 复现步骤 / 期望 vs 实际 / 环境（日期 · 机型 · 系统 · 微信版本 · 网络）/ 证据路径 / 关联 RC 与旧 ID / 判定。

| # | 级别 | 标题 | 关联 RC | 证据 | 结论 |
|---|---|---|---|---|---|
| | | | | | |

---

## §4 最终封版、VPS 上传与提审 6 步 Runbook

1. **出 RC 包**：非沙箱 `pnpm run build:cocos`（先 `framework:sync:check`、清残留编辑器），核对 `pnpm run check:size` 达标与 `assets/main/index.js` mtime / 当日日志体量双指标真新鲜（`K-111` / `K-260`）。
2. **自审报告定版**：按最新 `games/beads/package.json` 版本号覆写 `production/release/beads/self-audit-report-draft.md` 后打印手签。
3. **云开发确认（`WCA-01`）**：核对云函数 `128 MB / 5s` 配额、`60% / 80%` 配额告警与 15 天到期策略。
4. **上传开发版**：经已通国内轻量 VPS 固定公网 IP 代理执行 `cli upload`（上传私钥只住本机 `.env.local`，⛔ 禁入仓）。
5. **体验版实测**：微信后台设为体验版，按 `RC-01..RC-10` 扫码实测并回填 §2 判定/证据与 §3 缺陷表（未测恒 `[待实测]`）。
6. **提审发布**：人工登录微信公众平台挂载软著 / 备案 / 自审报告 / 隐私指引，提交审核并发布。

> 收口门控：§0 五门全绿 + §2 P0 项真机实测 `PASS` 留证 + `WCA-01` 确认 + 外部资质与人工审批（软著 `千面拼豆游戏软件 V1.0`、备案、主体认证、自审手签）就绪 ⇒ 方可 Go。
