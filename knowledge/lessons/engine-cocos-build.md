# lessons · `engine-cocos-build` 分片（标签 `引擎Cocos构建`）

> `引擎Cocos` 片越 ctx B 门（8000 tok，WXG-T-260 沉淀批 8618）⇒ 按 `knowledge/INDEX.md` §4
> 「该标签内部再切」取向，把**构建产物 / 资产装载**类条目（K-108/111/112/113）子切为
> `引擎Cocos构建` 新标签新片；条目正文逐字节搬运，仅行内标签换名。
> ⛔ 本片**不新增任何豁免**（判例 WXG-T-041 + K-025「特殊豁免要早删」）。
> 引用只写 **K-0NN**；口径正本见 `knowledge/INDEX.md` §1–§4。

## 引擎Cocos构建

- **[引擎Cocos构建][K-108] 运行时按 uuid 字符串加载的资产不会进 Cocos 构建产物 ⇒ 「静默降级」必须配一条产物级门禁，源码引用 grep 与 config.json 明文 grep 都不算取证**（来源 WXG-T-255 / ADR-0030 §5.5，2026-10-05）
  现象：tint mask 四张定稿 PNG 齐备、`.meta` 在册、宿主 `MASK_UUID` 表四条都在，但构建产物里只有两张 ⇒ `warmup()` 恒凑不齐 ⇒
  注入前提永不满足 ⇒ 渲染臂静默落回回退路径，屏幕上看不出任何异常，而 `?carrier=on` 的收益在任何构建档都拿不到（编辑器 Preview 是唯一跑得通的环境）。
  根因：Cocos **构建期依赖分析**只打包被 `.prefab` / `.scene` / `.material(.mtl)` 静态引用的资产；代码里的 uuid **字符串**不构成引用。
  那两张"进了包"的图只是被某个材质/探针场景顺带带进去的假象——不是宿主引用生效。
  规避：① 凡"运行时按 uuid / 路径动态加载"的资产，一律配**产物级门禁**（在 `build/<平台>/assets/main/native/<uuid 前 2 位>/<uuid>.png` 逐张核在不在），
  ⛔ 不要靠"源码里 import 了 / assets 目录里有"推断已打包；② 取证面选择：`wechatgame` 档 `config.json` 的 `uuids` 存**压缩 base64** 形式
  ⇒ 明文 grep uuid 是**假阴性**（会误判成"一张都没进"）；`native/` 目录文件名就是明文 uuid，是无解索引的最短取证面；③ 注入前提写成「需求集齐张」而非「目录全量齐张」
  ⇒ 需求集由**单一纯函数**派生（两宿主共同消费），这样"缺张"能被临时接线绕过而验证闸门不被关闭；④ 门禁必须测**负腿**（放开宏 ⇒ 报缺张 FAIL），只会绿的门不算门；
  无产物时结论写 `SKIP` 并给解除条件，⛔ 静默报绿；⑤ **出路有两层，别把它们混成一层**：引擎侧 = 把资源所在**目录配成 Asset Bundle**（Creator 3.8：属性检查器「配置为 Bundle」，
  默认收录整个目录不看引用）或逐张补一条静态引用（后者每新增一张都要再挂一次材质，不自然）；
  「合并进主包」与「微信分包」不是一回事 —— 压缩类型默认「合并依赖」时 bundle 仍是**主包内的本地目录**（`assets/<bundle>/`），
  ⛔ 只有选「小游戏分包」才会挪进 `subpackages/`（那时才撞上微信分包规则）。Bundle 化有连带：资产离开 `main` ⇒ 全局 `loadAny({uuid})` 不再命中
  ⇒ 加载面需改 `loadBundle(name).load(path)`，⛔ 门禁也得逐 bundle 扫（只扫 `main/` 会把「已落地」误报成「没进包」）。
  ⑥ **同族新变体（2026-10-21 WXG-T-341 复现，但成因不是引用分析）**：按 **path** 取的大关封面也会“静默降级”——
  beads-studio 建章只把 256² 展示图写进 `games/beads/design/levels/assets/`（数据真源），
  而 bundle 根 = `games/beads/cocos/assets/themes/`，**中间没有任何腿负责搬图** ⇒ 真机上新章封面永远走
  程序化回退（旧章 mandala 有图 = 历史上人工拷进去的）。⚠ 最阴的一面：**浏览器 harness 把
  `/level-assets/*` 直连 design 目录**（`tools/scripts/serve-harness.mjs:76` 路由表 + `dev/harness/main.ts:149` 纹理注册表），
  所以图在浏览器里 **200 可见**、完全看不出真机缺图 ⇒ **dev 自建资源路由是一台假阳性机器**：
  凡是「dev 走自建路由、真机走 bundle」的资产，验存在与否必须验**产物目录**，⛔ 拿 harness 的 200 当进包证据。
  补腿法（不需开编辑器）：把 PNG `cp` 进 bundle 目录 → `pnpm run build:cocos` **无头构建会让资源库
  自动生成 `.png.meta`**（⛔ 不手写 `.meta`，L1）→ uuid 随即出现在 `assets/themes/native/<前 2 位>/<uuid>.png`。
  取证面接本条 ②，但要防一个手误：`grep -rl <uuid>` 查的是**文件内容**、而 uuid 在**文件名**上 ⇒
  会拿到 0 命中并误定论「未进包」（本批就差一点踩）；用 `find … -name "<uuid>*"` 或直接列 `native/` 目对照。
  代码锚：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts:110`（`BITMAP_ASSETS` 由 `OPEN_ARCS` 派生）、
  `games/beads/design/levels/levels-spec §3.1① v1.20`；同族 K-036（跑过 ≠ 检了）。
  判例引用：`tools/scripts/check-cocos-mask.mjs`、`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（`MASK_ASSETS` 头注与两腿装载）、`ADR-0030 §5.5`；同族 K-036/K-037（跑过 ≠ 检了）、K-106（门禁跑过 ≠ 新文件被看到）。

- **[引擎Cocos构建][K-111] 「顺手重建产物」前先确认构建档：脚本默认档（debug）≠ 门禁基线档（release）⇒ 一次重建就能原地覆盖在册产物并把包体门禁打红**（来源 WXG-T-256 / ADR-0030 §5.6，2026-10-05）
  现象：源码改动后为验证「产物里到底有没有生效」跑了一次 `pnpm -C games/<game> run build:cocos`（默认 `debug=true`）⇒ 产物主包由 2866.8 KB 涨到 6074.3 KB、`check:size` 当场 **FAIL**（超微信主包红线 4096 KB），
  而 `verify` 之前是 21/0 全绿——被覆盖的是**唯一一份**包体基线证据，且旧数字无法逐文件复算。
  根因：构建脚本默认 `debug=true`（含 sourcemap、不压缩），而包体红线只对 release 有意义；产物目录是**覆盖式**输出，没有档名分区，也没有「覆盖前备份/比对」的步骤。
  规避：① 目标是**验证代码是否进产物** ⇒ 用 debug（保留注释与符号名，`grep <函数名>` 只剩注释命中即证明函数已删）；目标是**刷新基线证据** ⇒ 必须 `-- --release`；
     ✅ **根因已拆（2026-10-18 · WXG-T-292）**：上条规避靠「人记得加旗标」，本批直接**把默认档翻成 release**（脚本现为 `DEBUG = argv.includes('--debug')`）⇒
     「顺手重建」不再能刷掉基线；`--release` 保留为显式同义旗标（旧文书指令不会反转）；要 debug 必须显式，且跑前会打一行「将覆盖在册基线」警告。
  ② 跑前先看真相源 = `cocos/temp/logs/cli-build-<platform>-release.log` 的 mtime（比 `build/` 目录时间更能说明上一次是什么档）；
  ③ 用户报「改了但画面上还在」时，**第一步比 `build/` 与 `src/` 的 mtime**，别先怀疑漏删——产物时间戳早于源码 = 必然旧画面；
  ④ 覆盖后 `check:size` 若报「疑似 debug」（`cc.js` ≥ 2500 KB 启发）⇒ 先换 release 复测再谈治理，⛔ 不要按 debug 数字去动分包。
  判例引用：`tools/scripts/build-cocos.mjs`（旧：`RELEASE = argv.includes('--release')`，默认 debug → 现：`DEBUG = argv.includes('--debug')`，默认 release，WXG-T-292）、`tools/scripts/check-bundle-size.mjs`（`debugSuspect` 启发 + K-089 内部目标口径）、`ADR-0030 §5.6`；同族 K-036/K-037（跑过 ≠ 检了）。

- **[引擎Cocos构建][K-112] 异步资源的「只取一次」memo 要记 Promise，不能记「试过」标志位 + 结果槽**（来源 WXG-T-256 / ADR-0030 §5.6，2026-10-05）
  现象：载体 warmup 对四张 mask `Promise.all` 并发调 `ensureMaskBundle()`；该函数第一行 `_maskBundleTried = true` 后立刻返回，后三个调用方进来看见 flag 已置、结果槽还是 `null` ⇒ **当场拿到 `null`** 走「按 uuid 全局取」回退腿；而两张已离开 `main` 的资产在全局腿解不出 ⇒ 产物实测 `masks=2/4 carrier=off`（灰度闸明明打开，画面仍是矢量臂）。
  根因：把「同步返回一个值」的 memo 模式（flag + 槽）套到了**异步**求值上——槽只在回调里被填，而并发调用方不等它。
  规避：① 单例异步初始化一律缓存 **Promise 本身**（`if (!p) p = new Promise(...); return p;`），失败结论也缓存（把 `null` resolve 出去，⛔ 不逐张重试）；
  ② 判据：只要一个函数被 `Promise.all` / `map` 并发调用过，它的 memo 就必须是 Promise 级的；
  ③ 这类 bug **屏幕上看不出来**（回退臂照常渲染）⇒ 必须留一行「哪条腿生效」的日志，并且**在构建产物里**跑一次，编辑器 Preview 会掩盖它（编辑器资产库按 uuid 全局可解，回退腿在编辑器里也是绿的）。
  判例引用：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（`ensureMaskBundle` / `loadImageAsset`）、`ADR-0030 §5.6` 装载腿更正行；同族 K-108（资产"在目录里" ≠ "进了包"）、K-036/K-037（跑过 ≠ 检了）。

- **[引擎Cocos构建][K-113] 跨 Bundle 按需加载用 `assetManager.loadAny({ bundle, path }, cb)`；`Bundle.load(path, Type, cb)` 三参在 3.8.8 把回调当 options**（来源 WXG-T-256 / ADR-0030 §5.6，2026-10-05）
  现象：`bundle.load(entry.path, ImageAsset, cb)` 在构建产物里抛 `this.onProgress is not a function`（第三参被当 `options`）；补成四参 `bundle.load(path, ImageAsset, {}, cb)` 后**不抛错但永不回调**——只请求到 `import/<uuid>.json`，原生 png 一次都不请求，warmup 卡死（连被 `redirect` 回 `main` 的那两张也挂）。同一时刻 `assetManager.loadAny({ bundle: 'textures', path }, cb)` 直接返回 `ImageAsset` + 128px `HTMLImageElement`。
  根因：`Bundle` 实例上的 `load` 与 `assetManager.loadAny` 是两套重载解析；Bundle 腿的 URL 组装依赖 bundle 句柄的注册态，产物里（`settings.assets.server = ''`）会退化成缺前缀的路径。
  规避：① 跨包取一张图 = 先 `loadBundle(name)` **只为注册**，取资产一律 `assetManager.loadAny({ bundle: name, path }, cb)`（`loadAny` 的 `{bundle, path}` 形式要求 bundle 已注册，未注册直接报 `Can not parse this input`）；
  ② 子资产路径要写全（`<name>/spriteFrame`、`<name>/texture`），只写 `<name>` 时 `paths` 里登记的是 `cc.ImageAsset` ⇒ 按 `SpriteFrame`/`Texture2D` 取会报 "Bundle doesn't contain"；
  ③ 判哪种写法可用**必须在构建产物里试**（web-mobile 产物 + Chromium 即可复现），编辑器 Preview 的资产库会替你把错误抹平；
  ④ 加载腿改动后至少留一条**产物级**证据（日志里的 `4/4`），⛔ 用「文件在包里」当「能加载」的证据。
  判例引用：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（`loadImageAsset` 两条腿）、`tools/scripts/check-cocos-mask.mjs`（只核 native png = 弱取证面）、`ADR-0030 §5.6`；同族 K-108、K-111（产物档 ≠ 编辑器档）。

- **[引擎Cocos构建][K-120] 镜像拷贝树删资产必须「正本 + 拷贝件 + `.meta`」三处成对；只删拷贝件会被 `sync:check` 拦下并拒绝构建（OUT 与 OVER 两个方向都红）**（来源 WXG-T-259，2026-10-06）
  现象：删一个早已零引用的旧 effect 时只删了 `games/beads/cocos/assets/scripts/game/view/tint-mask.effect(+.meta)`；随后
  `framework:sync:check` 报 `OUT … tint-mask.effect (missing)`，`build:cocos` **前置检查直接拒绝构建**（提示「直接构建会编出旧代码」）。
  根因：`cocos/assets/scripts/{framework,game}/**` 不是独立资产，而是 `packages/framework/src` 与 `games/<g>/src` 由
  `sync-framework-to-cocos.mjs` 镜像出的**拷贝件**；正本仍在 src 侧 ⇒ 拷贝树比正本**少**文件同样是「不同源」。
  规避：① 删镜像资产按**三文件**成对删（正本 + 拷贝件 + 拷贝件 `.meta`），改完必跑 `framework:sync:check` 确认双向一致再跑 `build:cocos`；
  ② 别把「构建被拦」当障碍——它正是防「编辑器里看不见但源码还在 / 源码删了但产物还在」那道门，**红得有价值**；
  ③ 判死文件按**运行时引用面**取证（grep 资产 uuid 在全仓的出现：只自见于自己的 `.meta` = 零引用），并先查它是否被**历史证据链**依赖
  （方案件/QA 判据曾拿它证明「运行时未落码」⇒ 属当时事实，记录不追改）；
  ④ 删后重建档位前先确认档别（同 K-111），并核对 `check:size` 与进包 JS 里**不再含**该资产 uuid。
  判例引用：K-108（产物级取证优先于源码 grep）、K-111（构建档）；代码锚：`tools/scripts/sync-framework-to-cocos.mjs`、
  `tools/scripts/check-framework-sync.mjs`；台账：`production/TASKS-DETAIL.md §WXG-T-259`。

- **[引擎Cocos构建][K-260] Agent 沙箱内跑 `build:cocos`：编辑器写自身用户数据目录 EACCES 崩在启动层，外层脚本照常打 Done 假绿；判真 = 产物 mtime + 当日构建日志体量**（来源 WXG-T-1264 / commit 246993a4，2026-12-14）
  现象：沙箱模式 `pnpm run build:cocos` 约 21 分钟后打印 `Done` 且注入件（`game.json` / `platform-config.js`）刷新到当前时刻，但引擎产物
  （`game.js` / `assets/main/index.js` / `cocos-js/`）mtime 停在旧构建；`games/beads/cocos/temp/logs/project.log` 记
  `(0, browser_1.init) is not a function`（编辑器启动层崩溃，从未进入构建），新 `cli-build-wechatgame-release.log` 仅 ~3 KB（真构建 ~2.9 MB）；
  后台任务通知列出一批被限制写入的 `~/Library/Application Support/CocosCreator/**` 文件。
  根因：CocosCreator 启动需写自身用户数据目录（Local Storage / sentry / Cookies 等），Agent 沙箱可写白名单不含该目录 ⇒ 进程崩在启动；
  外层 `build-cocos.mjs` 只等编辑器进程退出就做 staging 注入并打 `Done`，不校验「本次是否真构建」⇒ 假绿（同族 K-030 产物新鲜度）。
  规避/做法：① 凡会拉起 CocosCreator 的命令（`build:cocos` 等）在本机 Agent 侧一律直接申请沙箱外执行——这是**权限缺口**不是能力缺口，别按「环境做不到」登记；
  ② 构建后判真两读数：`assets/main/index.js` mtime ≥ 本次启动时刻 **且** 当日 `cli-build-*.log` 体量 MB 级，⛔ 不信 `Done` / exit code；
  ③ 确认假绿后若旧产物仍可用，须核对「上次真构建时刻」之后的源码提交序列（`git log --since` 对 `src/` 与镜像零改动 ⇒ 可采信旧产物），
  并在台账写明产物真实时间戳，⛔ 默默拿旧产物冒充新构建；
  ④ 崩溃首诊先看 `temp/logs/project.log`（编辑器启动层错误在这里，不在 CLI stdout），再查沙箱受限文件清单，避免误归因「多实例冲突」等旁因。
  判例引用：K-030（产物新鲜度假绿）、K-111（构建档基线）、K-142（机械取证优先）。

- **[引擎Cocos构建][K-264] 新增主包 Bundle 目录有三处隐性耦合点（载体装载表 / check-cocos-mask SHIPPED / check-assets bundles 数组），漏一处首跑门禁必红**（来源 WXG-T-1272 / commit `97af881b`，2026-12-14）
  现象：首屏 25 件（菜单 15 + mask 10）`git mv` 进新主包 Bundle `assets/mainres` 后重建，`check:cocos-mask` 绿但 `check:assets` 首跑报 **25 条「断链（登记了但源件缺失）」**——恰为移走的全部件。
  根因：`check-assets.mjs::audit` 的「源件集」来自**硬编码** bundles 数组 `['textures','themes']`，而「装载登记集」从载体 `BITMAP_ASSETS`/`MASK_ASSETS` 正则解析（需求集真源）⇒ 目录一挪，登记在、扫描不到 ⇒ 差集必报断链；`check-cocos-mask.mjs` 的 `SHIPPED`（源↔产物等值腿）同为硬编码路径，需同迁。
  规避/做法：① 拆/新增 Bundle 目录的随迁清单固定三处：**载体 bundle 键字面量 + `check-cocos-mask` 的 `SHIPPED` + `check-assets` 的 bundles 数组**（含头注与空扫描提示文案）；② 改完先单跑 `pnpm run check:assets` 定位（报错条数 = 移走件数即命中此坑），⛔ 直接跑全量 verify 等 26 项汇总；③ 产物级验收看 `game.json` 三读数：`subpackages` 不含新主包 Bundle、`parallelPreloadSubpackages` 按声明写入、`assets/<bundle>/native/` 有原图。同族 K-247（登记面与扫描面不同源 ⇒ 静默误报）。

- **[引擎Cocos构建][K-269] `check:cocos-mask` 长期红项多半只是「产物陈旧」，一条非沙箱 CLI 重构建即清——⛔ 别按「本机无编辑器」登记成不可修**（来源 WXG-T-1363，2026-12-22）
  现象：`pnpm run verify` 连续多批以 **26/27** 交卷，唯一红项 `check:cocos-mask` 恒报 `ui_btn_side_wood_normal` / `ui_btn_dialog_close` 不进包；1357 / 1358 / 1361 / 1362 四份 checklist 都按 K-243 写成「本机无 Cocos 编辑器 ⇒ 只报不修」，红项被当成环境天花板流传。
  根因：该门第四腿比对的是 **磁盘上的 `build/wechatgame` 产物**（本仓 `.gitignore` 排除，不进仓），产物停在两周前 ⇒ 新登记的位图自然「缺件」。而 `pnpm run build:cocos` 走的是 **CocosCreator 命令行**（`/Applications/Cocos/Creator/3.8.8/CocosCreator.app/…`）+ root `project.config.json` 的有效 AppID，**不需要 GUI 编辑器**；K-243 的「只报不修」本意是防执行端越界改源码/删资产凑绿，不是禁止刷新产物。
  规避/做法：① 见 `check:cocos-mask` 红先分诊——比 `build/wechatgame/assets/main/index.js` 的 mtime 与 `BITMAP_ASSETS`/`MASK_ASSETS` 最近一次变更提交时刻：**产物更旧 ⇒ 陈旧红**（一条命令即清），产物更新仍缺 ⇒ 真缺件（登记阻塞）；② 陈旧红直跑 `COCOS_NO_SANDBOX=1 pnpm --filter @wxgame/beads run build:cocos`（须申请沙箱外执行，沙箱内 Electron 会假绿，见 K-260），跑完按 K-260 双指标判真再复跑该门；③ 重构建会顺带递增 `games/beads/package.json` 版本号并在产物打 `version_label`，提交前须单独披露；④ 台账凡写「需 Cocos 编辑器人工 / 本机不可修」前，先核 CLI 与 AppID 是否在位——⛔ 把权限缺口登记成能力缺口（K-260 同族教训）。
