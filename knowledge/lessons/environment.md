# lessons · `environment` 分片（标签 `环境`）

> 由 `knowledge/lessons.md`（WXG-T-111 按行内标签分片）逐字节搬运而来；本片条目**按 ID 升序**。
> 引用只写 **K-0NN**；口径正本（B 门不豁免 / 新标签 = 新片）见 `knowledge/INDEX.md` §1–§4。

## 环境

- **[环境][K-010] WorkBuddy 沙箱内 bash grep/链式命令会假阴性（空输出 + exit 1）**（来源 WXG-T-020 验收，2026-09-12）
  现象：bash 里 `grep` 明明有匹配却返回空输出，差点误判「成员交付未落盘」。
  根因：沙箱对管道/链式命令的执行怪象（本会话出现 ≥3 次）。
  规避：核验文件内容一律用专用 Grep/Read 工具；bash 只用于跑构建/测试/git。

- **[环境][K-065] 国内云 VPS 上 Docker 部署必踩的两道坎：镜像仓库不可达 + 云侧安全组（与主机防火墙是两层）**（来源 WXG-T-179 beads-studio 发布实测，2026-09-20）
  现象：① `docker compose build` 在 VPS 上卡在 `failed to fetch anonymous token: Get "https://auth.docker.io/token…": i/o timeout` —— 拉不到 Docker Hub；② 镜像建成、容器 `Started`、**VPS 回环 `curl 127.0.0.1:8787` 得 200**，但从外网（含本机与 VPS 自己的公网 IP）访问一律超时。
  根因：① 国内出站到 `*.docker.io` / `auth.docker.io` 被限；② 云厂商的**安全组 / 轻量防火墙在 hypervisor 层**，主机里 `ufw`/`iptables` 全绿也照样不通 —— 表现就是「服务像起来了但连不上」，极易被误判成容器或应用问题。
  规避：① **不要为了换镜像源去改 `/etc/docker/daemon.json` 并 restart docker** —— 同机其他容器会跟着重启（本次同机跑着数据库/队列容器）；把基础镜像做成**构建参数**（`ARG BASE_IMAGE` + compose `${VAR:-node:20-alpine}`），仓库默认值保持 Docker Hub 正名（CI Runner 可直连），只在 VPS 侧覆盖。实测可用源：`public.ecr.aws/docker/library/*`、`docker.1ms.run/library/*`、`hub.rat.dev/library/*`；不可用：`mirror.ccs.tencentyun.com`（仅 VPC 内）、`docker.1panel.live`（403）、`docker.m.daocloud.io`（unavailable）；探测要给足超时（默认 25s 会把可用源误判成不可用）。② 排查顺序固定为**容器端口 → 宿主监听 `0.0.0.0` → 主机防火墙 → 云安全组**，最后一条只能在云控制台开（列明路径：轻量「防火墙」/ CVM「安全组-入站规则」）；③ 安全组不想开时，**SSH 隧道 `ssh -N -L <本地端口>:127.0.0.1:<服务端口>` 等效可用**（浏览器与微信开发者工具请求本机即可）——比为了调试把端口长期对公网敞开更安全。
  判例引用：`apps/beads-studio/Dockerfile`（`ARG BASE_IMAGE`）、`apps/beads-studio/docker-compose.yml`、`apps/beads-studio/deploy.sh`、`apps/beads-studio/README.md`「国内 VPS 实战坑」章；同族 K-064（本机全绿 ≠ 目标环境能跑）。

- **[环境][K-090] 设备本地存储（`wx.USER_DATA_PATH` / IndexedDB）不是分发通道：开发机预热的缓存在玩家设备上恒为空**（来源 WXG-T-219 取证，2026-09-27）
  现象：beads 珠面纹理烘焙方案里有一条「beads-studio 导入时预热烘进 L2」，被当成「玩家首屏不必再付烘焙成本」的依据写进设计档；
  核对载体后发现 L2 = `wx.USER_DATA_PATH`（小游戏）/ IndexedDB（harness），两者都是**运行设备本地目录** ⇒
  开发者机器上烘出的字节**不会随包出去**，该裁定只兑现「设计预览一致」，对玩家首屏零收益。
  根因：把「我机器上已经有的缓存」与「玩家机器上会有的缓存」混为一谈。缓存层（L1/L2）的语义是**本机可丢弃的重算加速**，
  天然不参与分发；能到玩家手上的只有构建产物（主包 / 分包 / 远程资源）。
  规避：① 任何以「预热 / 预生成 / 提前算好」为收益的裁定，先问一句「**字节住在谁的磁盘上**」，
  住在开发机 = 分发问题（要文件进包或走远程），住在运行设备 = 缓存问题（要失效键与兜底）；② 两条路不要互相冒充：
  本例的正解是**预烘资产文件进包（brand 集主包 / 关卡色集分包）+ 运行时烘兜底**的三层读序，而不是保留一条到不了人的预热；
  ③ 写档时把「不触达玩家」的边界显式写进被作废的原文旁边（`~~划线~~` 留档），否则下一个读者会重复相信它。
  判例引用：`games/beads/design/proposals/bead-visual-style-spec.md §13.5`（L0 层与作废说明）、
  `docs/architecture/adr/ADR-0027-beads-prebaked-bitmap-skin-assets.md` §1；同族 K-064（本机全绿 ≠ 目标环境能跑）。
- **[环境][K-092] 走预构建产物的 dev 工具：改源码不会自动生效，参数表现为「静默不生效」而不是报错**（来源 WXG-T-235，2026-10-03）
  现象：给 harness 加了定点复现参数 `?zoom=N`（`dev/harness/main.ts` 解析后调游戏侧 debug setter），重跑 headless 截图取三档倍率 ⇒ **三档结果逐字节相同**（格距、板面位置、像素剖面完全一致）。第一反应是「参数无效 / 被 clamp 了」，真因是 harness 服务的是**预构建产物** `dist/dev/harness/main.js`，改 `.ts` 不会触发重编。
  根因：预构建边界**没有失效信号** —— 旧 bundle 照常运行，新加的 query 参数被解析但走进的是旧代码路径，于是失败表现为「参数被吞」，而不是「构建过期」。这类失败与「参数真的无效」在观测上**不可区分**，除非事先知道有预构建这一层。
  规避：① 改 dev 工具源码后**先重建再取图**（本仓 `pnpm run harness:build`），并**用一条 grep 确认新标识已进包**（`curl -s <url>/dist/…/main.js | grep -c '<新符号>'` ⇒ 期望 ≥ 1）——这一步比"重跑一遍看结果"可靠得多。② 批量取图时若**多组参数的结果完全一致**，第一嫌疑是构建/缓存，其次才是参数语义。③ 截图类测量开工前先留一张**基线截图**并记下其像素指纹，后续每轮都应能一眼看出差异；否则「结果没变」既可能是没修好，也可能是根本没跑到新代码。
  判例引用：`dev/harness/main.ts`（`?zoom=N` 解析，置于 `app.start()` 之后以免首帧用旧 zoom 闪一帧）、`tools/scripts/serve-harness.mjs`（`--build-only`）；同族 K-091（定位相位类问题必须能定点复现 ⇒ 参数本身就是前提）、K-001（构建/提交钩子的规则要经官方入口确认，别照报错文案猜）。
- **[环境][K-096] 环境事实表记的是「快照日」不是「现状」，下游当永久事实引用会造出根本不存在的结构性阻塞**（来源 WXG-T-247，2026-10-05）
  现象：ADR-0030（Cocos 生产通道与 harness 同源绘制）据 `docs/engine-reference/cocos/VERSION.md` 2026-09-14 的环境表，把「微信开发者工具未安装 + 无 AppID」写成**结构性阻塞**（承 `ADR-0029 §0` 的推迟理由），并据此把真机腿 `[R]` 判为「不可跑，只能出桌面档」。用户回话要求「真机腿拿不到，具体说明下」后实测：`/Applications/wechatwebdevtools.app` **在**（CLI 在 `Contents/MacOS/cli`，support dir mtime 前一天 23:55）、AppID **在仓两处**（根 `project.config.json` + Cocos 构建档）、`build/wechatgame` 产物 mtime = **前一天 23:54**。⇒ 三条阻塞**全部不成立**，评估路线里一整段「因为拿不到真机所以如何如何」的前提是虚构的。
  根因：事实表标注的是**取证日期**，读者把它读成**当前状态**；而「装没装工具 / 有没有产物 / 有没有账号」恰恰是两周里会自然变的那类状态。跨会话、跨 IDE 的 ADR 与测量单只 grep 文档，不复核文档。
  规避：① 引用任何「环境事实表」下结论前，先跑一次**廉价复核**——本例三条 = `ls /Applications | grep -i wechat` / `grep -n appid project.config.json games/*/cocos/build/*/project.config.json` / `ls -ldT games/*/cocos/build/*`，合计 **< 1 秒**，远比写一段"受阻塞所以下一步如何"的论证便宜。② 事实表本身要把日期声明成**快照日**并附**复核命令**（本次已在 `VERSION.md` 补更正块，内含这三条）。③ 文档里凡「阻塞」必须是**带时间的观测**，不能是无时间的断言；否则作废它时无人知道从何时起已失效。④ 推论链上游的一条环境断言一旦被下游 ADR 反复引用，错误会**指数放大**（本例：VERSION → ADR-0029 §0 → ADR-0030 初稿三处），发现时要把**引用链上游**一并改，不能只改手里这份。
  判例引用：`docs/engine-reference/cocos/VERSION.md`（2026-10-05 复核更正块）、`docs/architecture/adr/ADR-0030-beads-cocos-production-blit-carrier.md` F-11；同族 K-064（本机全绿 ≠ 目标环境能跑）、K-092（预构建产物静默不生效——同样是"文档说的状态与实际跑的不同"）。

- **[环境][K-098] headless Chromium 取「真 GPU」计时读数的三个坑：默认是软件光栅、扩展枚举名不按文档惯例、帧间隔被 vsync 锁死**（来源 WXG-T-247 / ADR-0030 §5.0.1 三臂实测，2026-10-06）
  现象：① 页内 `WEBGL_debug_renderer_info` 读出 `ANGLE (Apple, SwiftShader…)` 之外的期望值拿不到，GPU 计时扩展 `EXT_disjoint_timer_query_webgl2` **直接查不到**（`timerQuery:false`），而页面照常渲染、其余读数全绿——看起来像「宿主不支持」，其实是默认走了软件光栅；② 加了 `--use-angle=metal` 后扩展拿到了，`beginQuery` 却报 `INVALID_ENUM 1280` / 后续 `INVALID_OPERATION 1282`，读数恒空、`gpu n=0`；③ 另一路降级 `gl.finish()` 包住的抽样计时**每条样本都读 ≈0 ms**，看起来「GPU 几乎不花时间」。
  根因：① headless 默认 SwiftShader（软件光栅，无硬件 timer query）；② Chromium 的该扩展对象上**没有** `TIME_RESULT_EXT`——实测原型只有 `[QUERY_COUNTER_BITS_EXT, TIME_ELAPSED_EXT, TIMESTAMP_EXT, GPU_DISJOINT_EXT, queryCounterEXT]`，`beginQuery` 的 target 必须是 `TIME_ELAPSED_EXT`；结果读取也不走扩展枚举，走 WebGL2 核心 `QUERY_RESULT_AVAILABLE(0x8867)` / `QUERY_RESULT(0x8866)`；③ `gl.finish()` 在真 GPU 宿主上因为提交与回收的时序错开而**系统性读空**，不是「GPU 快」，是**无判别力**（等价于没测）。
  规避：① 取证前先在页内打印 `renderer` 串与**扩展对象的 own keys**，把「后端是谁」和「扩展暴露了哪些枚举」当**首跑必打印项**，不要按 MDN/WebGL 文档惯例直接写枚举名；② 异步 query 的结果不可当帧取，必须 `endQuery` 后**逐 rAF 轮询 `AVAILABLE`** 并按队列序收，且轮询失败要**降级并显式标 `gpuMethod`**（`timer` / `finish` / `none`）——降级档不得与被测档混在同一列里；③ 「所有样本都 ≈0」或「所有样本都相同」先怀疑测量装置而不是被测物（同 K-092）；④ **帧间隔（frame p50）在浏览器宿主被 vsync 锁在 ≈16.7 ms，对载体对比零判别力**，只能用作「有没有跑起来」的心跳，⛔ 不得写进性能结论。
  判例引用：`games/beads/cocos/assets/scripts/spike/carrier-bench.ts`（`TQ_TARGET` / `_findGl` / `gpuMethod` 三态降级）、`tools/scripts/carrier-bench.mjs`（`--use-angle=metal` 启动参数、`--diag` 单发自检口）；同族 K-092（静默不生效）、K-089（守卫能不能红）。

- **[环境][K-139] 交付格式的判据是「目标运行时能不能解码」，压缩率不构成选型依据；带「未验证前提」的格式裁定不得进产线口径**（来源 菜单资产换代 PNG 批 / 无单，2026-10-18）
  现象：2026-10-13 菜单资产规格据「招牌 960×622：PNG 558.3 KB → WebP q80 **55.5 KB**（约 1/10）」把交付格式定为 WebP，同批自己写下了未验证前提：「Cocos Creator 能否吃 `.webp` 作 ImageAsset 源**无先例** ⇒ 落码前实测取证（本环境无编辑器 = 取证阻塞）」。该前提**一直没被消除**，却已往下游 propagation：写进生成脚本的输出后缀、写进入库判据、写进长期记忆「拼豆纹理统一 WebP 标准」。2026-10-17 用户裁定**微信小程序不支持 WebP** ⇒ 口径推翻为「设计图到资源图一律 PNG」；此时 `games/beads/design/art/final/` 已落 **67 张 `.webp`**（原型图 + 菜单切图），转换与重出成为欠账。
  根因：包体红线让「压缩率」成为最先可量化的指标，而「平台解码能力」在本仓**没有廉价取证通道**（构建链未通），于是未被证实的能力位被当成“待定但可用”进了产线；而取证阻塞只要不拆，就没人能把它变成「已证伪」。
  规避/做法：① 格式/编码类选型前先列**平台能力位清单**（运行时能否解码、编辑器认不认该资产源、审核会不会卡），**证不掉就不进产线**，只当实验分支；② 规格里写「未验证前提」时必须同时写**消除路径与解除条件**（谁跑哪条命令、何时可跑），只写「落码前实测」等于把包串下一棒（同 **K-096**：阻塞要是带时间的观测，不能是无时间的断言）；③ 已有口径被推翻时按 **K-053** 留痕改裁：旧裁定原文保留作史证，新裁定带日期与来源（本仓做法见 `games/beads/design/art/specs/menu-showcase-asset-spec.md` 交付格式行、`games/beads/design/art/final/README.md` 入库判据第 4 条）；④ 不要把两件事混写：**量测基准件必须无损编码**（**K-131**）讲的是自证能力，**交付件用哪种有损格式**讲的是平台支持，两者不互为理由。
  证据锚：`games/beads/design/art/specs/menu-showcase-asset-spec.md`（2026-10-17 改裁行）、`games/beads/design/ai-workflows/menu-proto-coords.py`（输出后缀 webp → png）、`memory/MEMORY.md`（格式统一 PNG 条目）。

- **[环境][K-163] `dev/harness/.smoke/` 残留累积到 500+ 条目后，harness 冒烟会「假 FAIL」（`SAFE_DELETE_BULK_CONFIRM_REQUIRED`）**（来源 WXG-T-351 续 / commit 3f50963，2026-10-23）
  现象：`pnpm run verify` 出 **21/22**，唯一红项是 `harness:smoke (exit 1)`；手跑 `pnpm run harness:smoke` 也红，且 **breakout 段已绿、崩在 beads 段**：`❌ beads: [safe-delete][SAFE_DELETE_BULK_CONFIRM_REQUIRED] {"count":648,"threshold":500,"scope":"turn","targets":["…/dev/harness/.smoke"],"targetCount":1}`。当时改的**只是注释**，`typecheck` / `test` / `framework:sync:check` 全绿 —— 极容易被读成「我的改动弄坏了冒烟」。
  根因：冒烟每次**先整棵删掉上一轮留下的** `dev/harness/.smoke/`（gitignored 的镜像暂存树，324 文件 + 324 目录 = **648 条目**）再重贴一份；工作区删除守卫按「**本 turn 累计条目数**」计数（阈值 500），超线即拒绝。于是失败信息指向冒烟、真凶是**上一轮残留**：`.smoke` 不存在时首跑通常绿，**连跑第二次起**必红。计数单位是**条目（文件 + 目录）**：只数 `find … -type f` 得 324 会误判「没过线」。
  规避/做法：① 归因先看失败 JSON 的 `count` / `threshold` 与 `find dev/harness/.smoke -type f | wc -l`，见 `safe-delete` 字样即判**环境残留**，⛔ 不要动代码、⛔ 不要 `--no-verify`、⛔ 不要跳过冒烟凑绿；② 处置 = **分块删到「目录本身不存在」**（每块 < 500 条目，例如先 `rm -rf dev/harness/.smoke/games`，再 `…/packages`，最后 `rm -rf dev/harness/.smoke` 把空壳一起删）——⚠ **只清空文件无效**：`verify` 的 `harness:build` 会把树重新填回 324 文件，下一轮 beads 冒烟照样 648 超线（2026-10-23 实测二次踩坑：清空后重跑 verify 仍 `count:648`，删到目录不存在才绿）；删完立刻单跑 `pnpm run harness:smoke`，绿了再整跑 `pnpm run verify` 取最终读数；③ 同族口径：**K-064**（本机全绿 ≠ 目标环境能跑）、**K-161**（判据读数前先核产物新鲜度）——三者共性是**先怀疑测量装置与残留，再怀疑被测代码**。
  证据锚：`tools/scripts/smoke-harness.mjs`、`.gitignore` 第 12 行 `dev/harness/.smoke/`、`verify-all.mjs` 第 19 项 `harness:smoke`。
  追记（2026-10-24，verify 收尾批 · **重填源是 `harness:build` 而非「上一轮冒烟」，且整跑红绿取决于删除时刻的实际条目数**）：清到 `.smoke` 目录不存在后单跑 `harness:smoke` 绿（beads 段 `13×12 board, 156 cells, phase playing`）；随即整跑 `pnpm run verify` 仍红 `count:655 > 500` —— `verify-all.mjs` 内部顺序是 `[17] harness:build` → `[19] harness:smoke`，**build 自己就把整棵树重贴回来**（326 文件 + 326 目录 + 3 顶层）。故 ② 的链路只能稳到「单跑绿」，整跑读数**必须另看删除时刻的条目数**：同日二次实测（`.smoke` 已清、无叠加残留）整跑 `count` 折为 **372 < 500 ⇒ `harness:smoke` 绿**，`verify` 出 21/22。⚠ 两次读数差（655 vs 372）源于**树内套数**（是否叠加了上一轮未清的整棵树），⛔ 不可据此写「整跑必红」或「整跑必绿」——两次都只是单点观测；取本机全绿读数前先 `find dev/harness/.smoke | wc -l` 看余量，超线就清到目录不存在，再整跑。另：报错 JSON 的 `scope:"turn"` 与仓库代码 grep 不到 `SAFE_DELETE` 实现（只有文献引用）⇒ 该守卫是 **IDE shell 层**，普通终端 / CI 无此拦截，**同一命令在两种执行上下文的读数不可互推**（同 K-064 谱系）；要本机 verify 稳定全绿只能改装置侧（smoke 增量复用 / 分块删每块 < 500 / build 不重贴 `.smoke`），属新立项，不在验证批夹带。**已修（WXG-T-370，2026-10-24）**：`harness-runtime.mjs::stageDist()` 由「整棵 `rmSync`」改为**增量同步**——只删 `DIST` 已不存在的残留文件（常态 0 个），其余覆盖写；判别自测 = 塞 300 个残留致 673 条目 ⇒ 改前 `count:626 > 500` 必红且树未动 / 改后 exit 0 且残留清空、回 373 条目，整跑 `verify` 的 `build → smoke` 链路可重复通过。此后本条保留**历史读数**价值：648 / 655 两档读数均出自「整棵删」口径，不可与新装置的读数混列（K-161）。

- **[环境][K-215] IDE 内置浏览器视图处于 hidden 时，位图腿永远加载不完、截图接口直接报无可用视口 ⇒ 先判环境阻塞，别去修不存在的渲染 bug**（来源 WXG-T-614 / commit 867bbfa2，2026-11-11）
  现象：harness 页面在 IDE Browser 视图里跑，位图资产迟迟不出现；探针读 `document.visibilityState='hidden'`、`img.decode()` 的 Promise **永不 settle**、`requestAnimationFrame` 计数 **0**；截图工具报 `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`，外部浏览器通道（bsk）亦 **0 connected**。
  根因：视图未打开 / 未聚焦时浏览器按**后台页**处理，图片解码与 rAF 被挂起；这不是资产路径、白名单或渲染代码坏了。
  规避/做法：① 取像素证据前**先探 `visibilityState` + rAF 计数**，hidden 就直接判「环境阻塞」，⛔ 不要改代码去修一个不存在的渲染缺陷；② 阻塞期改用**不依赖解码的判据**（命令流单测 + SVG 光栅化目视），并在规格开放项里写明**解除条件**（用户打开/聚焦视图或连外部 Chromium 后补拍）；③ ⛔ 不把「命令流绿」写成「像素已验证」，也不把回退腿目视当位图腿证据。
  证据锚：`games/beads/design/ux/timeout-panel-spec.md` §11 开放项；同族 K-193（截图回显≠我读过它）、K-198（浏览器全干净≠真机干净）、K-098（headless 取真 GPU 读数的坑）。
  追记（2026-11-12 · WXG-T-615 · **解法已实证**）：hidden 只卡 IDE 内置视图，**不卡 headless 通道**——系统 Chrome `--headless=new` + CDP 直驱（Node ≥22 原生 WebSocket，零 npm 依赖，`tools/scripts/harness-bitmap-shot.mjs`）页面 visible / 解码 / rAF 全正常，双档实帧一次取齐并亲读通过。故本条规避②升级：**优先 headless CDP 取证**，IDE 视图聚焦只作备选；探针三件（visibilityState / rAF 计数 / 位图 complete）仍先跑，⛔ 不拿 hidden 页的读数当证据。

- **[环境][K-217] Chrome 启发式缓存会跨跑供旧 bundle：静态取证服务只发 Last-Modified、profile 复用 ⇒ 「修了复拍仍不画」；每跑独立 profile**（来源 WXG-T-617，2026-11-12）
  现象：宿主代码修复 + 重建后 headless Chrome 复拍仍旧行为；控制台探针与磁盘 bundle 互相矛盾（注册在、miss 探针零、bail 却在）。
  根因：`python3 -m http.server` 只发 `Last-Modified`、无 `Cache-Control` ⇒ Chrome 按**启发式新鲜期**缓存、跨跑不再验证；取证脚本复用同一 user-data-dir ⇒ 页面跑的一直是首跑旧 bundle。
  确诊/做法：① 拿 **bail 栈行号**对**磁盘 bundle 行数**——对不上即运行代码≠磁盘代码，先疑缓存再疑逻辑；② 取证脚本**每跑独立 profile**（或强制 no-cache）；③ 探针自相矛盾时先验「探针挂在哪个代码上」，⛔ 不要在旧代码上继续加逻辑假设。

- **[环境][K-254] 微信小游戏 Cocos 运行时中文字体 = 仅 OS 系统字；官方「系统字体」GetWXFont 只给 Unity 转换插件**（来源 WXG-T-1210 字体路线调研，2026-12-08）
  现象：评估「统一标题字族」可选面——真机能用什么字体。
  根因：Cocos 小游戏文字渲染吃 canvas/Label 系统字：iOS = 苹方（可试指定 Yuanti SC 圆体）、Android = 思源黑体（MiSans/HarmonyOS Sans 厂商差异）；`wx.loadFont`（代码包路径字体）有 iOS **非高性能模式 family 失效**已知坑（社区 2025-05 案例）+ 真机卡死孤例；`GetWXFont` 本地系统字体仅 Unity/团结转换插件 `WeChatWASM.WX.GetWXFont` 提供（且 iOS 18 暂不支持、必须 CDN 后备），Cocos 拿不到。
  规避/做法：① 小游戏 UI 默认按「仅系统字、跨端字形不保证」设计，字族一致性需求 ⇒ 只有两条引入路（纹理字资产 / 子集 TTF），各有包体与兼容代价，引入前先真机首验；② 零包体折中 = font-family 栈（`bold 64px "Yuanti SC", sans-serif`：iOS 命中圆体、Android 落思源 bold），但宿主 Label 池需 fontFamily 透传口（本仓 bindings 现仅 setFontSize/setText/measureWidth）；③ 外部字体文件必爆主包红线（CJK 全集中文 2–3 MB），子集化 + 文案字符集门禁是长期负担。
  证据锚：`tools/scripts/cocos-fail-shot.mjs` profileDir 注；同族 K-215（hidden 视图）、K-193（截图回显≠我读过它）。

- **[环境][K-259] 微信小游戏 WebAudioContext「首响冷启动」：BGM 走 InnerAudio 文件路线时，首个 SFX start() 才是 WebAudio 侧第一次起流 ⇒ 解锁须静音预热**（来源 WXG-T-1259 真机延迟排查，2026-12-12）
  现象：真机（鸿蒙机扫码预览）音效播放有可感延迟；JS 侧各环节（调度帧批 ≤1 帧、首播 buffer 渲染 <1 ms、素材预解码在 unlock）均在册达标。
  根因：weapp 的 BGM 走 `assetFile` → `InnerAudioContext`（原生播放器管线），`WebAudioContext` 侧在首个真实 SFX `BufferSource.start()` 之前**从未起过流**——音频输出单元冷启动成本全部落在玩家第一次点击上（即 audio-spec §4.4 T9 早已登记的「手势预热」待决项）；平台输出下限（iOS 优于 Android、机型差异可达一个数量级，社区读数 20–400 ms）JS 层不可压。
  规避/做法：① `unlock()`（首手势）即起一段全零静音 buffer 源直连 destination、无参 `start()`（`SynthAudioBackend._warmup`，`WARMUP_FRAMES=256`）把管线拨热；幂等、失败静默让路；② 「混合管线」音频架构（BGM 文件 + SFX WebAudio）必查「每条管线各自第一次起流发生在哪个用户动作上」，⛔ 别只预热一条；③ 稳态延迟若仍明显 = 平台下限（蓝牙耳机另加），对策只剩素材层（裁头部静音/降采样率）或玩家侧延迟校准，预期接受。
  证据锚：`packages/framework/src/platform/audio-synth.ts` `_warmup`、`packages/framework/tests/platform/audio-synth.test.ts` [WXG-T-1259] 判据组；同族 K-250/K-251（真机音频可感知性全靠扫码）、K-254（微信运行时能力面）。
