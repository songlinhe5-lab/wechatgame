# wechatgame 项目长期笔记

> **正本路径**：仓库根 `memory/MEMORY.md`。  
> 四 IDE 索引：`.workbuddy/memory` · `.codebuddy/memory` · `.qoder/memory` 为目录符号链接；Cursor 为 `.cursor/memory/MEMORY.md` 入口指针（请读本文件）。  
> **分层**：常驻铁律与默认流程 → 根目录 `AGENTS.md`；本文件放**会随项目演进更新**的运行时约定、脚本备忘与已知限制。

## 日志蒸馏规程（R2 · WXG-T-041）
- `memory/YYYY-MM-DD.md` 满 30 天 → `pnpm run memory:distill`（dry-run 看候选）→ **AI/人工先把日志中长期有效的内容蒸馏进本文件相应章节** → `pnpm run memory:distill --write` 归档至 `memory/archive/`（原文逐字节保留、git 永久可查、不进 ctx 索引面）。脚本只做机械轮转，**蒸馏内容责任在人/会话**；完整规程见 `docs/agent/memory-distill.md`，归档待蒸馏项见文末「⏳ 归档待蒸馏提醒」段。
- **连座归档（WXG-T-106）**：归档某天 ⇒ 该天 `memory/details/<日期>-*` 一同进 `memory/archive/details/`；组内任一目标重名则**整组跳过**（日记与详情件同进同退，否则留孤儿）。
- **读日志先读 `memory/INDEX.md`**（摘要层，由 `pnpm run ctx:build` 生成）：它按「文件 → `##` 主题」列出**行区间 + 体量 + 「详情」列 + 节首句素描**；命中后先看「详情」列：为 `—` ⇒ `read_file('memory/YYYY-MM-DD.md', offset=行首, limit=行尾−行首+1)` 只读那一节；非 `—` ⇒ 日记只余骨架，**正文按该列路径读 `memory/details/<…>.md`**。别整读（历史单篇最大 12.6k tok ✗）。摘要是**节首句摘取**、非人工提要，只用来判断「要不要读」。
- **单节 >600 tok 即外移**（`node tools/scripts/split-memory-detail.mjs --date=<YYYY-MM-DD>`，默认 dry-run）：正文逐字节搬到 `memory/details/`、日记留「标题 + 指针」；详情件同受 B 门约束 ⇒ **机制自带防再膨胀，不得为其加豁免**（WXG-T-106）。

## 项目约定
- 仓库是 pnpm monorepo：`packages/framework`（共用框架）+ `games/breakout`（首款示例游戏）。
- Game 相关 Agent Skills 的**正本在项目根 `my-skills/`**：`.workbuddy/skills/`、`.codebuddy/skills/`、`.cursor/skills/`、`.qoder/skills/` 四处均为相对符号链接 `../../my-skills/<name>`，随仓库提交（用户明确要求不放全局目录）。新增 skill 时：正本放 `my-skills/<name>/`，四处各建链接。Qoder 官方支持标准 SKILL.md（.qoder/skills/，name 限小写字母数字连字符 ≤64 字符）。
- **项目长期笔记正本在 `memory/`**：同上四 IDE 索引；日记可放 `memory/YYYY-MM-DD.md`；单节 >600 tok 走 `memory:split` 外移到 `memory/details/`（WXG-T-106）。
- **知识沉淀正本已分片**（WXG-T-111）：条目正文在 `knowledge/lessons/<标签>.md`（工具链/流程/判据/测试/跨IDE/环境），`knowledge/lessons.md` 只是**指针页**；`ACTIVE_FILES` 动态枚举该目录 ⇒ 新标签建片即被采集，无需改码。引用条目**只写 K-0NN**（路径会跟布局漂），ID → 分片查 `knowledge/INDEX.md` 活跃表「分片」列；各片共用单份归档面，且同受 B 门约束、**不得加豁免**。
- **领号认工作树，不认已提交头注**（K-046）：号池真身 = 工作树 ∪ HEAD ∪ 归档的全局最大号 +1；并发会话未提交的号段只在树里，照 `TASKS.md` 头注领号必撞。
- **会话隔离工作树（WXG-T-412，2026-10-26）**：多会话共用一个工作树 ⇒ 暂存面/台账面互相清回（K-045 已记四种损失形态；同日出现第五形态：主仓停在别人 `pull --rebase` abort 后的 merge 冲突态，5 个文件 UU ⇒ 本会话根本无法提交）。配方走 `my-skills/using-git-worktrees` Step 1b（本环境无原生 worktree 工具）：
  - **建**：`git worktree add .worktrees/<slug> -b wt/<slug> <基点>` → 软链依赖 `for d in . packages/framework games/beads games/breakout; do ln -sfn "$MAIN/$d/node_modules" "<wt>/$d/node_modules"; done` → 基线 `pnpm run verify`。
  - **收**：`git push origin HEAD:develop`（基点取 `origin/develop` 才是 FF）→ `git worktree remove --force <wt>` → `git branch -D wt/<slug>`。
  - ⚠ `.gitignore` 里 `node_modules` **不能带尾斜杠**：目录规则不匹配软链 ⇒ 工作树露出 `?? node_modules`（实测修前 4 条未跟踪、修后 0；正本已为无斜杠写法，入库那一笔是 WXG-T-411，判例 K-178）。`.worktrees/` 自 WXG-T-160（`76392174`）已忽略 ⇒ ⛔ 不要再加重复规则，判据用 `git check-ignore -v <路径>` 看命中哪一条。
  - ⚠ `git rebase --continue` / `cherry-pick` **不跑 pre-commit**（实测：同树内 `git commit` 打全套钩子，rebase 续作零钩子回显且结果不含 ctx）⇒ rebase 后必须手工 `pnpm run ctx:build` 再 `git commit --amend`（判例 K-180）。
  - ⚠ **隔离树的磁盘面 ≠ 主仓**：`games/*/cocos/extensions/`（`.gitignore:92`，编辑器装的 vendor `cocos-mcp-server/README*.md`）不在 checkout 里 ⇒ 树内 `ctx:build` 只采到 **472** 个文件（主仓口径 **494**，差 22）⇒ 提交前先核 `ctx/index.json` 的 `files` 数，或先把该目录的 `*.md` 复制进树再 build（否则入库的索引替主仓“新文件”面，下次必报红）。`ctx:check` 只看树内自指，**拦不到这一类偏差**。
  - ⚠ 新树无构建产物 ⇒ `verify` 里 `check:size` / `check:cocos-mask` 必 SKIP（干净态实测 PASS 20｜SKIP 2｜FAIL 0）；要满档先在树内 `pnpm run build:cocos`。⚠ 另有一类假 FAIL：树里有**未入库的文档改动**时，`selftest:fast` 的 `ctx:check`（默认 HEAD 口径）会报「索引已过期」⇒ 这是 K-136 的暂存态形态，⛔ 不是隔离树的缺陷，入库即消。钩子跟仓库级 `core.hooksPath` ⇒ pre-commit / commitlint / K 项在树内照常跑。
- git 仓库 2026-09-11 才初始化；首个提交 `8263e58` 只含 skill 路径，项目代码基线尚未提交。
- **提交前必须先同步目标分支（2026-11-29 用户令）**：每次 `git commit` 前先 `git fetch`，再对目标分支（默认 `develop`）执行 `git pull --rebase`（或 `merge`），确认已跟上远端、无冲突后才提交；特性分支要先合入最新 `develop` 再提交。⛔ 在落后分支上直接提交（判例：A02 分支未先同步，落后 develop 43 个提交，收尾才补合并）。
- **设计图 / 资源图格式统一 PNG**（2026-10-17 用户令）：小程序不支持 WebP。之后所有设计图到资源图的生成与落盘一律 `.png`（脚本输出、final 台账、交付清单）；已存在的 `.webp` 原件不回溯转换，除非用户另令。
- **按钮资源只保留 `normal` 底图，状态全走程序化**（2026-11-29 用户令）：所有按钮（含主菜单、设置、过关结算、HUD）只保留 1 张 `normal` 底图（UI 带透明底走 8-bit 调色板量化 PNG，纯不透明全屏背景走 JPG），不再单出 `pressed` / `highlight` / `disabled` 贴图；按下/高亮态统一走 `pressDy` 位移 + 叠层压暗/提亮，禁用态走 `alpha` 置灰程序化实现；左右翻页类按钮共享单张圆底板，箭头与背景分离。
- **拼豆 Stage D Figma 三槽抽卡模型锁定（2026-12-18 用户令 · WXG-T-1327）**：珠面重绘抽卡 **只允许** Figma 官方 MCP `generate_image`，且 **`model` 固定 = `gpt-image-2.5-flare`**（网页端对应「GPT Image 2.6 Flare」便宜档；MCP 枚举无 `2.6-*`，⛔ 勿用 `gpt-image-2.5-sunburst` 或 `generate_vector_illustration` 与 flare 混跑同批，避免画风偏差）。文件 `PBIK3RbfGlfzFsAnd97ZsP`、页 **`821:71` AI拼豆图库**、每关一行三图 A/B/C（排版沿用 `865:*` 区：列 x=5792/6936/8080，行距 1120，命名 `L00xxx-主题-A|B|C`）。**确认前不下载 PNG**；拍板后用 `nodeId` 再 `get_screenshot`/REST 导出 → `figma-to-bead.py`。正本流程 `games/beads/design/art/proposals/levels-struct-regen-20261218/GACHA-WORKFLOW.md`；任务进度 `gacha-progress.json`。**`.env.local` 的 `FIGMA_API_KEY` 只服务 REST 导出，不生图。**
- 框架核心 `packages/framework/src/core` 禁止依赖 DOM / `cc` / `wx`，保证能在 Node 里单元测试。
- Cocos 绑定 `packages/framework/src/adapters/cocos/bindings.ts` 不进入框架 barrel，不能由浏览器 harness 直接编译。
- 浏览器验证器：`dev/harness` 通过 `tsconfig.harness.json` 单独编译为 ESM，用 `<script type="importmap">` 解析 `@wxgame/framework`。
- 运行入口：`pnpm harness` 或 `node tools/scripts/serve-harness.mjs`。
- 关卡数据以 JSON 为准（`design/levels/levels-01-05.json`），生成到 `games/breakout/src/config/levels-data.ts`，由 `tools/scripts/sync-levels-data.mjs` 同步。
- 全量验证命令：`pnpm run verify`（架构守卫 + 关卡同步 + 类型检查 + 测试 + harness 编译 + 运行时冒烟）。

## 常用脚本
- `pnpm run harness` — 启动浏览器验证器。
- `pnpm run harness:build` / `pnpm run harness:smoke` — 编译产物 / 运行时冒烟。
- `pnpm run preview:frames` — 生成 5 个关卡的 SVG 预览。
- `pnpm run preview:clip --level 1 --seconds 8` — 生成该关卡的 MP4 实录（需要 ffmpeg + 隔离空间里的 @resvg/resvg-js）。
- `pnpm run memory:split` — 把日记里超阈的 `##` 节逐字节外移到 `memory/details/`（默认 dry-run，`--date=` 必填；桩自测 `memory:split:selftest`）。
- `pnpm run knowledge:split` — lessons 按行内标签分片（一次性迁移；默认 dry-run；自测 `knowledge:split:selftest`，生命周期桩自测 `kb:selftest`）。
- `pnpm run check:links` — 扫描 `my-agents`/`my-skills` 为真源；验 frontmatter、INDEX、编排路由表、四 IDE 符号链接；`.githooks/pre-commit` 强制。
- `pnpm run verify` — 完整门禁（含 check:links）。
- `node tools/scripts/install-githooks.mjs`（或 `pnpm install` 的 prepare）— 设置 `core.hooksPath=.githooks`。

## SubAgent
- 正本 `my-agents/`；Cursor 已实测跟随 agents symlink。勿在共享 frontmatter 加未验证的 `tools`/`permissionMode`/`skills`。
- 主理人触发条件见 `AGENTS.md` §2（条件式，非默认人格）。

## Rules
- 常驻规则正本：`my-rules/agents-md.md`；四 IDE `rules/` 为相对符号链接（见 `my-rules/INDEX.md`）。
- **珠面设计硬裁定（2026-11-29 用户令）**：① 之后生成珠面纹理**一律必须使用 AI 生图（`bead-surface-gen.py --mode ai` + Token Plan `qwen-image-3.0-pro`）**，⛔ **禁止使用程序化/Studio 生成**；② 生成最终 tint 纹理图时，有孔与无孔的**尺寸与轮廓（B 通道）必须直接对齐经典四棱纹理**（`games/beads/cocos/assets/textures/bead-hole-tint-128-mask.png` 与 `bead-holeless-tint-128-mask.png`，两者尺寸与轮廓不同），所有新板式均须与之保持一致，且有孔与无孔表面设计须一致。

## Hooks
- 实践正本：`docs/agent/hooks-best-practices.md`
- 跨 IDE 拦提交：`.githooks/pre-commit` → `check:links`；Cursor 另见 `.cursor/hooks.json`（Agent 侧禁 `--no-verify` / L1）。
- ⚠ **待提交里含被索引 .md 时，先不要跑默认 `pnpm run ctx:build`**（默认模式按 **HEAD** 索引）：它会把 pre-commit 已生成的 `memory/INDEX.md` 回退成 HEAD 基线，而钩子那轮 `--staged-blobs` 又按暂存 blob 记账 ⇒ `ctx:check --staged` 反复报「暂存与索引不一致」（判例：WXG-T-097 连编 2 次被拦）。做法：**连跑 2–3 轮 `node tools/scripts/build-context-index.mjs --staged-blobs` + `git add ctx/index.json ctx/BUDGET.md ctx/hot-files.md memory/INDEX.md`**，到 `check-context-budget.mjs --staged` 绿后再提交。
- ⚠ **IDE 侧存在「commit 后自动 push」（2026-10-18 实测；裁定演化：10-18 关掉 → 2026-10-19 用户改裁 = **保留（开自动推送）**）**：本仓 11 笔提交在**未跑过 `git push`** 的情况下已全部落到 `origin/develop`——`git reflog show origin/develop` 有 `update by push` 多跳（时机在每次 commit 后 30–60 s），`git ls-remote origin refs/heads/develop` 直查 = 本地 HEAD，而仓内 `.githooks` 只有 pre-commit / commit-msg（`grep "git push" .githooks/` 零命中）⇒ 推送既不来自仓内也不来自 agent。现口径：把它当**约定**用（提交即入远端 ⇒ pre-commit 质门必须真绿，CI `ci.yml` 对 develop push 跑全链），而不是当事故。2026-10-20 起改为会话主动 push，本机制仅作叠加兜底。
- **当前口径（2026-10-20 用户令，覆盖 10-19 裁）**：① 每次修改完成即由会话 `git commit` + `git push origin develop`，并在回复里回传提交总结（哈希 / 标题 / 改动面 / 验证读数 / 遗留；流程 `docs/ci/commit-and-review-rules.md` §2.6、口径 `docs/agent/output-style.md`）；⛔ 强推、⛔ `--no-verify`；发布与删除高影响产物仍须用户明确要求。② 任何“未 push”式状态句必须带取证：`git ls-remote <remote> <branch>` + `git reflog show origin/<branch> --date=iso`，⛔ 靠 `git status` 推定（K-142）。

## Headless / CI
- 正本：`docs/agent/headless-ci-pr-review.md`
- Workflows：`.github/workflows/ci.yml`（`verify`）· `pr-review.yml`（`agent -p` → PR 评论；**必过门禁**）
- 门禁：`VERDICT: FAIL` / 无合法 VERDICT / 缺 `CURSOR_API_KEY` → job 失败；`PASS`/`CONCERNS` 通过
- 分支保护须勾选 required：`CI / verify`、`PR Review (Headless) / review`
- 本地预审：`./tools/scripts/ci-pr-review.sh origin/main`（需 `CURSOR_API_KEY`）
- Secret：`CURSOR_API_KEY`；可选 Variable：`CURSOR_REVIEW_MODEL`

## 已知限制
- 需要安装 `@resvg/resvg-js` 到 WorkBuddy 托管 Node workspace：`cd ~/.workbuddy/binaries/node/workspace && npm install @resvg/resvg-js`。
- **构建可用，上真机不可**（2026-10-18 订正本条旧文）：Cocos 构建走 `pnpm run build:cocos`（编辑器自带 CLI；默认 wechatgame，**默认即 release 基线档**（旧默认 debug 会覆盖在册基线产物，判例 K-111；2026-10-18 WXG-T-292 翻面，排错显式 `--debug`），2026-10-18 实测 17.1s）；缺的是**真机预览 / 上传**（微信开发者工具侧 AppID + 上传密钥，密钥严禁入仓）。**2026-12-07 再订正（WXG-T-1192/1193 会话取证）**：① 真机预览腿**已通**——`wechatwebdevtools` CLI `preview` 走编辑器登录态出二维码，**不需上传密钥**（12-06 实测 `✔ preview`，见 `wxgame-minigame-bridge` §场景三步骤 0）；上传 `publish` 才需密钥（`.env.local` 已配 `WECHAT_APPID`/`WECHAT_PRIVATE_KEY_PATH` 并经 `tools/scripts/mcp-with-env.sh` 注入 MCP）。② 从**沙箱化 Shell** 起 `build:cocos` 必挂：编辑器写 `~/.CocosCreator/profiles` 报 `EACCES` 后 0% CPU 挂起、`spawnSync` 永等 ⇒ 构建必须非沙箱执行；且**同工程僵尸编辑器占 :3000** 会让新构建 `EADDRINUSE` 插件注册失败（先 `pgrep -fl 'CocosCreator --project'` 清残留）。旧文两个坑（留此作史证）：① 它引用的 `build:wx` 脚本已于 2026-09-11 删除，现役名 = `build:cocos`；② 「Cocos Creator CLI 尚未接入」是误记，2026-09-14（WXG-T-049）已实测推翻——**只有 MCP 通道不可**。环境事实真源 = `docs/engine-reference/cocos/VERSION.md`（带 2026-10-05 复核块；引用前先跑一次廉价复核，判例 K-096）。浏览器 harness 仍是不依赖真机的平常验证通道。**构建档定义**：release = minify on / sourcemap off（= 包体基线档）；**关卡不加密**（裁定 = `games/beads/design/levels/levels-spec.md` §5.0.3；本条自 AGENTS.md §1 因常驻预算外移至此，2026-10-18 WXG-T-292）。
- **beads 发布档 = 引擎分离**（2026-11-05 USER 定档，WXG-T-583）：`games/beads/package.json` 的 `cocosRelease.separateEngine: true` ⇒ `build:cocos` 的 release 档默认走微信引擎插件（本地产物 −1152.9 KB；平台是否计入插件待上传实测），**无需再传** `--separate-engine`；`--no-separate-engine` 出对照包，`--debug` 不套发布档。硬前提 = 微信后台已添加「Cocos 引擎」插件；脚本在产物 `game.json` 缺 `plugins.cocos.provider` 时直接失败（不递增版本号）。
- **当前工程 AppID 是小游戏测试号**（2026-11-05 核实）：`wx8cf9f756e5390749` 的后台页面为「小游戏测试号」，只有开发者 ID / AppSecret / 服务器域名，无「设置 → 第三方设置 → 插件管理」⇒ Cocos 引擎插件无法在该账号授权；提审/发布需**正式小游戏 AppID**，测试号仅用于开发预览。⚠ **2026-12-13 用户裁定（本条复核项 ① 已解）**：构建产物与 `.env.local` 现用的 `wxc4****c916`（脱敏；原值只住本机 `.env.local`，⛔ 严禁写入任何入库文件）= **正式 AppID 已取得**，上传私钥亦已就位（`WECHAT_PRIVATE_KEY_PATH`）。仍待处理：②「Cocos 引擎」插件授权 **✅ 已添加**（2026-12-13 USER 确认，判例 80082 解除）；③ 好友互动**无需后台开关**——`getFriendCloudStorage` 仅需用户授权 `scope.WxFriendInteraction` 且正式号有真实同玩好友（测试号无关系链），真机验证即可；④ 上传出口 IP 白名单 `[待开通]`。测试号仅保留历史走查史证意义。
- **真机取证通道（2026-10-19）**：`brew install --cask android-platform-tools` 已装 ⇒ `adb` = 1.0.41 / 37.0.1（`/opt/homebrew/bin/adb`）。⚠ 但**对本项目的 L-A 机无效**（纯血鸿蒙无 ADB，见下条）⇒ adb 只作将来接安卓机时的备用通道，⛔ 不要默认它能用于这台机。
- **Mac 侧截图与点击（同日实测）**：`screencapture -x` 需 macOS 录屏权限，且**沙箱内会报 `could not create image from display`** ⇒ 必须走提权执行。`osascript -e 'tell application "System Events" to click at {x,y}'` 能驱动微信开发者工具的**模拟器**（命令本身可能报 AppleEvent 超时 -1712，但点击已落地 ⇒ 判据 = 之后那一帧画面，不是命令退出码）。⛔ 模拟器读数一律禁作真机判据（K-044 §0-4）。
- **选关墙锁格不可判（走查前置）**：默认存档只到第 1 关 ⇒ 第 2–9 格走 `drawLockedWallCell` 的「灰色珠阵 + 锁」合形（WXG-T-290 预期），**boss 第 9 关的照片缩略在锁态下看不到** ⇒ 验 D-77 前必须先把存档推进到第 9 关。
- **本机 USB 探针有坑（2026-10-19 实测）**：`system_profiler SPUSBDataType` 在本机输出 **0 行**（不可信，⛔ 不要拿它的空输出断言"没插设备"）⇒ 看 USB 请用 `ioreg -p IOUSB -l -w0 | grep "USB Product Name"`。华为/鸿蒙机插 USB 时枚举为 **`HDC Device`（vendor HUAWEI）**，不是 ADB 设备 ⇒ `adb devices` 必空；该机走无线调试：`adb connect <IP>:<主界面端口>`（**配对端口 ≠ 连接端口**，用错就一直 `offline`）。
- **L-A 机 = 纯血鸿蒙（HarmonyOS NEXT）⇒ 没有 ADB，只有 HDC**（用户 2026-10-19 确认）：`adb connect` 会一直 `offline`（实测 TCP 可达但握手不完成），⛔ 别再在 adb 路线上耗轮次。**hdc 已定位并接入环境**：`/Users/stephenhe/Development/command-line-tools/sdk/default/openharmony/toolchains/hdc`（Ver 3.2.0f，同目录还有 `hvigor` / `ohpm` / `codelinter` / `emulator`），已写入 `~/.zshrc` 的 `PATH`。取证配方：`hdc list targets` → `hdc shell snapshot_display -f /data/local/tmp/s.png` → `hdc file recv /data/local/tmp/s.png <本地路径>`；无线则 `hdc tconn <ip>:<port>`。
- **HDC 授权坑（2026-10-19 已解除）**：曾长时间 `Unauthorized`（`hdc kill`/`hdc start` 重启服务无效，⛔ 不靠重试磨），需在手机上确认「允许调试」弹窗；弹窗不出现时拔插一次数据线重触发。之后 `hdc list targets -v` = `USB Connected`，`hdc shell` 可用。
- **真机截图配方（L-A 实测可用，注意两个坑）**：命令必须带 `-t <序列号>`（不带会报 `need connect-key`）；截图后缀**只能是 `.jpeg`**（`.png` 会被设备拒：`suffix must be .jpeg`）。完整链：
  `hdc -t $T shell "snapshot_display -f /data/local/tmp/s.jpeg"` → **取回不能用 `hdc file recv`**（本机 hdc 3.2.0f 实测会把文件**截断到正好 64 KiB**，设备侧 169,930 B / 本地 65,536 B，图开不了）⇒ 改走 base64：
  `hdc -t $T shell "base64 /data/local/tmp/s.jpeg" | tr -d '\r\n' | base64 -D > 本目录/D-xx_LA_1.jpeg`（实测得到完整 169,930 B / 1128×2444 可读图）。
- **L-A 机实测参数（补设设备矩阵）**：型号 `CHZ-AL00`，系统 `CHZ-AL00 7.0.0.109(SP6C00E109R2P4)`（HarmonyOS NEXT），屏 **1128×2444**；微信鸿蒙版包名 = `com.tencent.wechat`（`bm dump -a` 可查）。⚠ 手机系统时间与 Mac 不同步（截图里 06:28 vs 本机 18:28）⇒ 取证时间一律以 Mac 侧为准。
