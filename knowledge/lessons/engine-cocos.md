# lessons · `engine-cocos` 分片（标签 `引擎Cocos`）

> **新标签 = 新片**（WXG-T-169 沉淀批建，2026-09-26）：`引擎Cocos` 早列在 `knowledge/INDEX.md §2`
> 的合法类别清单里，但此前**从无条目**，故无分片文件；本片收**渲染层 / 引擎适配 / 屏幕尺度**类教训
> （与 `criteria` 片的「证据与判据口径」、`testing` 片的「测试写法」互补）。条目**按 ID 升序**。
> 引用只写 **K-0NN**；口径正本（B 门不豁免 / 新标签 = 新片）见 `knowledge/INDEX.md` §1–§4。

## 引擎Cocos

- **[引擎Cocos][K-077] 给既有渲染路径加缩放/档位能力时，必须盘点该路径所有「绝对像素量」——凡与比例制几何同屏对照者要一起归一**（来源 WXG-T-169 收口余项 C-5 / commit c7d157d，2026-09-26）
  现象：真机报「放大时珠与背景差不多大、缩小时豆子比背景小很多」；而静息档（zoom=1）截图与全部既有测试全绿——只在非静息倍率下可感，纸面推演看不出来。
  根因：底图 tile 吃缩放后的 `snap.gridPitch`（比例制），而珠体内缩 `BEAD_DRAW_INSET = 4` 是绝对设计 px ⇒ 珠面/格距 = `(30z−8)/32z`，从 68.8% 漂到 fit 档（z≈0.6）的 52%。两类量混用无编译期/运行期报错；旧 art 裁定「保持绝对」的前提（当时全部 fit=1）已随能力上线失效。
  规避：① 上缩放前对该渲染路径 grep 一遍**绝对量**（inset / `minStroke` / 固定线宽 / 固定间隙），逐个问「它的对照物是不是比例制」；② 修法取**归一而不是加地板护栏**：`inset × outer / BEAD_CELL` —— 静息档数值逐字不变（既有 seal / 等值判据零冲击，这是能直接合入的关键），且比例天然不为 0，原拟的 `FACE_MIN` 护栏自动失效；③ 判据钉**比例不变量**（多倍率同比值，如 z=1/0.88/0.8/0.66 同一比值）而不是某档绝对值，否则防不住「偷回绝对量」；④ 同族的「可见性下限」型量（如 `minStroke`）**不属本条**——它是屏幕可读地板，归一反而错，应登记为已知钳平代价而不是跟着缩；⑤ 归一后原有观感不变量会转移（本例环带单边随缩至 ≈ 1.5 CSS px），必须**当场写清哪条读数换了承载通道**，不得拿「缩放已修」顺带宣布可辨性达标。
  判例引用：`games/beads/src/view/bead-render.ts::drawFilledBead`、`games/beads/tests/bead-render.test.ts` ③b、`assets-spec §1.10.2` C-5 裁定更替条；同族 K-035/K-040（纸面比例 ≠ 屏幕可辨，观感一律 `[待真机]`）、K-056（渲染里的视觉语言必须随语义常量派生）、K-053（旧裁定的前提条件得写在正文，否则反转时无人可发现）、K-062（同一渲染量在真机与单测上表现错开一层）。

- **[引擎Cocos][K-079] 「参数还在、通道已死」：换肤/转正会让表现层入参失去承载体，改值前先验消费者**（来源 beads 选中抬起立体感批（未挂 Task 号），2026-09-26；原登 `判据` 片，由 WXG-T-169 沉淀批**代归位**至本片——该片越 8000 红线，且本条实体是渲染层事）
  现象：用户反馈「选中珠子只是突兀地上移、没有立体感」。按旧规格的「抬起四通道」（投影偏移 / 投影变淡 / 接触面收窄 / 侧壁变长）准备调参，实读才发现四条通道**全部只住对照臂**——默认皮肤在上一轮「十层退役」转正时换成 6 图元集（1 rect + 4 polygon + 1 circle），**既无阴影层也无侧壁**，`shadowAlpha` / `contactAlpha` / `shadowDy` 这些入参在默认皮肤下没有消费方。参数卡字段、规格通道表、单测注释三套资产都还活着，盘面实际只剩「平移 + 4% 放大」两条线索。
  根因：「退役旧实现」与「换默认档」是同一动作的两面，但**只有代码跟着换**，参数与文档留在原地继续被引用；层序判据又按臂切分（旧判据整体改指对照臂），于是新臂上「通道缺失」不会让任何测试变红。属 K-035（规格已写 ≠ 代码已实现）与 K-060（文档声称有门、实际无门）的**第三形态**：不是没写、不是没门，而是**曾经有、后来没了，周边资产没跟着退役**。
  规避：① 动任何表现层参数前先做一次**消费者核对**——查该字段在**默认档实际层集**里是否被读（只看参数卡与注释必然被骗）；② 结构性换肤（改层集）必须同批把「哪些入参从此无承载体」写进函数注释，并在规格表对应行标「仅对照臂成立」，否则下一轮排查会照旧表开药；③ 要补的视觉线索优先走**与风格无关的层**（底图/格级族），既免逐风格参数化，也不占单卡图元预算（计数口径常把底图另计）；④ 观感结论一律 `[待真机]`，⛔ 不得以「比率与常数齐了」判绿。
  判例引用：`games/beads/src/view/bead-render.ts`（`FilledBeadOptions` 各通道的「无承载体」注）、`games/beads/src/view/bead-styles/facet-4.ts`、`games/beads/src/config/tuning.ts::BEAD_CARD.liftShadow*`；正本 `games/beads/design/proposals/bead-visual-style-spec.md §11.6`。同族 K-035、K-040、K-060；与本片 K-077 同域（都是「尺子/层集在变，旧资产未跟着退役」一类）。

- **[引擎Cocos][K-097] 「不为高 DPR 投放高分辨率资产」≠「高 DPR 设备上不会运行时放大」——投放决策与放大率是两个正交维度，裁一个必须成对登记另一个**（来源 WXG-T-247 / ADR-0030 DEC-4·§7.1 (A)，2026-10-05）
  现象：为控包体裁「mask 只投 128² 一档、不特做 dpr3 资源，小程序兼顾高低设备」。该算术本身没错（`BEAD_CELL 30 × zoom 2 × dpr 2 = 120 ≤ 128`，与 `tuning.ts:316` 在册注释和单测逐字相同），但被顺推成「于是不存在运行时放大问题」。实际 dpr3 真机上 `30 × zoom × dpr` 照算 ⇒ 满 zoom = 180 px = **1.41× 放大照旧发生**。
  根因：把**资产投放档位**（我们放什么进包）与**运行时采样比例**（设备上外框 / 纹理边长）当成同一个量。前者可控、后者由 `cell × zoom × dpr` 的乘积决定，⛔ 不受资产决策约束。第二层根因：仓内规范（`control-manifest §19`「⛔ 运行时放大 ⇒ 该帧回矢量臂，不靠显式豁免绕过」）与这条资产裁定方向相反，而冲突点是**注释级**的，没有任何守卫会因此变红。
  规避：① 裁任何位图档位前先写一行**包络式**：`外框 ≤ 纹理档 ⇔ ？ × zoom_max × dpr_实读`，并明确该式对**哪一档设备成立**——不给全设备结论；② 用 `pitch` 还是 `cell` 作外框基准要显式写明（本例差 2 px ⇒ 包络从 4.27 掉到 4.0 = 满 zoom **零余量**，取整/适配边差即翻向放大）；③ 与既有硬纪律冲突时，**要么改纪律（登记例外并写边界）、要么改做法（回退阀）**，⛔ 不得以"没有测试变红"当作无冲突；例外必须绑成**开工门禁**（本案 = `§19` 例外未落正本前，生产开关不得默认开），否则就是隐性漂移；④ 例外要写清**跟什么走**（本案跟「128 唯一档」走、不跟渲染载体走 ⇒ 换代后仍适用，不得当作已解决重开）；⑤ 决定"接受还是回退"的关键观测量（本案 = 真机 `screen.devicePixelRatio`）要先查是否**有实读**——桌面/web 档若被引擎封顶（本仓 web 档 DPR 封顶 2，`TC-COORD-03`），则桌面取证**结构上看不到**那条腿，必须列为真机必采项。
  判例引用：`games/beads/src/config/tuning.ts::TINT_LOD_MAX_UPSCALE`（注释与裁定语义反转，S1 顺带更正）、`games/beads/tests/bead-tint-arm.test.ts` 档位组、`docs/architecture/control-manifest.md §19`；同族 K-053（旧裁定的前提条件要写在正文，反转时才发现无人可防）、K-079（参数还在、通道已死）、K-056（渲染量在真机与单测上错开一层）、K-040（观感结论一律 `[待真机]`）。

- **[引擎Cocos][K-099] Cocos 宿主里「拿玩法读数」要先分对象层：`app.game` 是 Shell、盘面真身在 `game.play`；取错一层静默返回 0 / setter 无效，而不是报错**（来源 WXG-T-247 / ADR-0030 §5.0.1 三臂实测，2026-10-06）
  现象：自建的页内探针拿 `this._app.game` 当「游戏」调 `snapshot()` / `setZoomForDebug()`：冒烟表里 `filled 0`、`zoom` 三档完全不变，但**无任何异常抛出**——看起来像「没进盘」或「参数被 clamp」，实际是取错了对象。真机分层：`app.game` = **BeadsShell**（只有 `screen` / `startGame`），玩法真身 = **`shell.play`（BeadsGame）**（`snapshot` / `setZoomForDebug` / `goToLevel`）；且 `initialScreen='menu'` ⇒ 不主动 `enterPlay()` 永远在菜单。
  根因：壳与玩法是两个类，harness 侧**本来就是分两个字段暴露的**（`dev/harness/main.ts` 里 `game: beads` 与 `shell: beadsShell` 并列）；而 Cocos 侧只给了 `app.game` 一个入口，名字极易误读成「玩法对象」。访问器不存在时 TS 不报错（调试面走 `AnyObj`），wx/引擎也不会报 `TypeError`——因为 shell 上确实有同名风格的 getter，返回了空集合。
  规避：① 写跨宿主探针前先**把对象图打印出来**（`Object.keys(app.game)` + `typeof app.game.play`），而不是按名字推；② 每个调试 setter 都要**回读验证**（setter 返回布尔 + 下一次 `phase()` 里带该量），不能只信「调了不报错 = 生效」（同 K-092）；③ 「读数全 0」先查**层级**再查业务；④ 进盘类探针必须显式 `enterPlay()` 并 `waitForFunction(screen==='play' && filled>0)`，等待条件不能只看 `cmds>0`（首帧重绘前会误报）。
  判例引用：`games/beads/cocos/assets/scripts/spike/carrier-bench.ts`（`_play()` / `phase()` / `_filled()`）、`dev/harness/main.ts`（`__beads` 暴露面）、`games/beads/src/game/beads-shell.ts`；同族 K-092、K-061（「点名了但不动手」）、K-038（旁路 API 假绿）。

- **[引擎Cocos][K-100] 比「换渲染载体」便宜的第一收益往往在载体之外：先量脏帧再比载体；探针热切换载体时「载体状态位」必须最后改**（来源 WXG-T-247 / ADR-0030 §5.0.1，2026-10-06）
  现象：三臂（矢量 / 离屏 canvas 上传 / 图集 Sprite 池）同宿主实测，**静置不动的 150 帧里模型签名只变 3–4 帧**（`chg = 3–4/150`）⇒ 其余 146 帧都在重放相同几何；另一次 `TypeError: Cannot read properties of null (reading 'draw')` 间歇崩溃于载体切换后的几帧。
  根因：① 现役渲染回路没有脏帧门控 ⇒ 「每帧全量重放」是现状而非载体代价，于是**载体对比实际测的是无效重放的相对成本**；② `setArm()` 里 `this._arm = arm` 写在 `await ensureMasks()` **之前** ⇒ await 窗口内回路已经认新臂但它的载体（`_c2d` / 图集）还是 null。
  规避：① 性能对比批开工前先加一个**签名计数器**（计时之后 `JSON.stringify(model)` 与上一帧比，⛔ 不得放进被测计时段内污染 `drawMs`），拿不到脏帧数就不能宣布「X 臂比 Y 臂快 ⇒ 应换 X」；② 「热切换载体」的写法固定为**先备资产、最后改状态位**（`await ensure…()` 全部完成 → 才 `this._arm = arm`）；③ 另记一个对比口径陷阱：若三臂**画的不是同一模型**（tint 运行时把 12 命令/珠压成 1 blit ⇒ `cmds 2031 → 479`），则「矢量↔其他两臂」混有换模型收益，**只有命令数相同的两臂之间才是纯载体对比**——写表时必须把这一列并列输出并明写哪一对才是干净对比；④ 需要一个**最坏档**参数（每帧抖一个微小量使全盘变脏）与静置档成对跑，否则「数据好」可能只是「没扰动」。
  判例引用：`games/beads/cocos/assets/scripts/spike/carrier-bench.ts`（`modelChanges` / `setArm` / `disturb`）、`docs/architecture/adr/ADR-0030-beads-cocos-production-blit-carrier.md §5.0.1` 结论 5·8；同族 K-088（换轨先重设判据）、K-051（规格数值落码后必须差分复算）、K-092。

- **[引擎Cocos][K-104] 测「去掉某层能省多少」的上界档：必须停用组件本身，不能只是不喂命令——`clear()` 在绘制入口内部，不喂 = 上一帧内容继续提交 ⇒ 读数是一份冻住的旧画面而不是该层的缺席成本**（来源 WXG-T-249 / ADR-0030 §5.0.3，2026-10-05）
  现象：取证面加 `layers=beads` 档（甲 臂只提交珠池）以量「非珠层整体值多少 dc / ms」。若实现成「该层不喂 `RenderModel` 命令」，读数会**低得离谱且不可解释**
  ——`CocosRenderModelRenderer.draw()` 里才做 `g.clear()`，所以不喂 ⇒ buffer 不清 ⇒ 引擎照常把**上一帧的整份 Geometry** 提交，`dc`/`tris` 反映的是残留画面。
  根因：`Graphics`（及多数即时模式绘制组件）的「清空」与「绘制」不是同一入口；跳过喂命令只跳过了写入，没跳过提交。
  规避：① 上界档一律走**组件级停用**（`component.enabled = false` 或 `node.active = false`），并显式区分「隐藏」与「不更新」两种语义；② 停用的那一档**画面必然不完整**，
  写结论时只能记「上界」⛔ 不得记作可交付形态的成本；③ 多档共用一套显隐逻辑时收敛成**单一 `_syncLayers()`**（`setArm` 与 `setLayers` 各写一遍必漂）；④ 若只需一侧变化，
  驱动脚本按臂收敛循环（非该臂恒走单档），⛔ 不为其余臂白跑一遍取证。
  判例引用：`games/beads/cocos/assets/scripts/spike/carrier-bench.ts`（`_syncLayers` / `setAtlasLayers`）、`tools/scripts/carrier-bench.mjs`（`--layers`）、`ADR-0030 §5.0.3` 结论 1·5；同族 K-100（先量脏帧再比载体）。

- **[引擎Cocos][K-109] 层序死结优先「删掉引起冲突的对象」，而不是给数据模型加「层归属标记」——同一绘制体里两成员必须分别站在另一层上/下两侧时，加标记 = 扩协议，删对象 = 缩问题面**（来源 WXG-T-256 / ADR-0030 §5.6，2026-10-05）
  现象：一块 `Graphics` 同时承载「盘面底板（必须在珠层之下）」与「三处全屏遮罩（必须在珠层之上）」⇒ 载体节点无论插在 `Graphics` 之前还是之后，必有一侧错。
  当初预想的解 = 框架 `RenderModel` 加 `layer?: 'back'` 归属标记 + 宿主按标记分派 ⇒ 要改跨宿主公共契约、要两宿主同步实现、要判据跟改。
  根因：冲突不是「缺一个排序字段」，而是「有一块对象的职责本不属于这里」。底板既无动效也无状态，只是被顺手画进了 UI 层。
  规避：① 遇到层序冲突，先问「引起冲突的那层能不能整个不要」，再问「能不能拆开分别归位」，最后才问「能不能加排序标记」；
  ② 判定「能不能不要」的尺 = 该对象是否参与交互/动效/状态呈现；三者皆否 ⇒ 大概率是可裁的视觉皮；
  ③ 冲突面消失后，Cocos UI 靠**节点序**即可定层（⛔ 不需要 `zIndex`，更不需要改框架），框架零改动 = diff 最短且无跨宿主连带；
  ④ 反过来若确实要加排序字段，先确认「现有消费方是否真的需要它」——本仓 `model.background` 就是加了没人吃（见下条）。
  判例引用：`ADR-0030 §5.2 裁②′`（改判：按有无动效切层的尺在容器板上失效）、`§5.6`；`games/beads/cocos/assets/scripts/framework/adapters/cocos/cocos-renderer.ts`（节点序 `GameRoot → Background → BlitLayer → Graphics → Labels`）；同族 K-051（判据只引实测不引纸面值）。

- **[引擎Cocos][K-110] 改「渲染真源」字段前必须先 grep 两侧消费方：canvas2d 吃了 ≠ Cocos 吃了，harness 全绿掩盖的是「某个宿主根本没读这个字段」**（来源 WXG-T-256 / ADR-0030 §5.6，2026-10-05）
  现象：`RenderModel.background` 由 `RenderModelBuilder.setBackground()` 产出，canvas2d 臂 `canvas2d-renderer.ts` 逐帧消费 ⇒ harness 里背景观感一直是对的；
  Cocos 臂**零消费方** ⇒ 同一份模型在真机侧背景色从未生效，而 `Main.scene` 的 `cc.Camera` 只有 `_color`、没有 `_clearColor`/`clearFlags` ⇒ 引擎默认清屏色**静态读不出来**，屏幕上"看起来有背景"其实来自容器板自己铺的矩形。
  根因：双宿主（harness + 引擎壳）共用一份 `RenderModel`，但字段是**逐宿主各自实现**的；框架侧新增字段没有"必须有 N 个消费方"的门禁，测试也只跑有实现的那一侧。
  规避：① 凡动 `RenderModel` / 公共契约字段的语义（含"删掉某个绘制体"），先 `grep` 全宿主消费面再改，把「谁读它」写进 ADR 或代码注释；
  ② 静态读不出的引擎默认值（清屏色等）**不猜**：要么让宿主自己显式铺一层底色（职责回到代码里、可 grep 可测），要么改引擎属性并留下真机读数；
  ③ 若把职责挪进编辑器场景（相机 `clearColor`），代价是**色值双真源**（`palette.ts` 与 `.scene` 各一份）⇒ 只有实测证明能换掉 N 枚绘制命令才值得，⛔ 纸面宣称收益；
  ④ 「顺带修」要在台账里独立成行（本次 = 去板批顺带修掉 Cocos 不消费背景），否则下次读 diff 的人会以为背景一直生效。
  判例引用：`packages/framework/src/core/render/render-model.ts`（`setBackground`）、`adapters/canvas2d/canvas2d-renderer.ts` vs `adapters/cocos/cocos-renderer.ts`（消费面不对称）、`ADR-0030 §5.6` 残留；同族 K-036/K-037（跑过 ≠ 检了）、K-108（资产"在目录里" ≠ "进了包"）。

- **[引擎Cocos][K-116] 给渲染命令加「层归属」标记前，先枚举每个宿主的绘制模型：单趟按命令序绘制的宿主天然免疫，可能只有一个 adapter 需要改**（来源 WXG-T-256 / ADR-0030 §5.7，2026-10-05）
  现象：Cocos 侧「桌面级图元（托盘白瓷面板底）被 blit 载体盖住/盖住 blit」的层序死结，预想解是「两趟绘制 + 层标记」⇒ 看起来必须同时改 canvas2d 与 Cocos 两个 adapter + 视图层。
  根因：两个 adapter 的绘制模型不同 —— Cocos 只有一块 `Graphics` 提交体（层序由节点决定，命令序无关），canvas2d 是**一帧按命令序单趟** `fillRect`。视图本来就先铺桌面再画珠 ⇒ 同一份 `back: true` 在 canvas2d 上**无副作用**，在 Cocos 上才需要路由。
  规避：① 加协议前先问「哪个宿主真的看不见这个信息」，把改动面收敛到那一处（本批 = Cocos 一行 `const t = cmd.back ? (back ?? g) : g`，canvas2d 零改动）；
  ② 新标记一律**可选 + 条件展开**（`...(back !== undefined ? { back } : {})`），缺省不落 JSON 键 ⇒ 未打标记者的字节级基准（seal / signature）零漂移，修订面可枚举；
  ③ 未注入底图体的宿主必须**回落原层**（breakout / 未接线场景逐字节等价），⛔ 让新通道的缺席变成报错或丢图元；
  ④ 产物级自证法：把上层节点 `active = false` 截一张图 —— 沉底图元仍在 ⇒ 提交体确实换了（比读代码注释硬）。
  判例引用：`packages/framework/src/core/render/render-model.ts`（`back` 注释）、`packages/framework/src/adapters/cocos/cocos-renderer.ts`、`ADR-0030 §5.7`；同族 K-110（改渲染真源前先 grep 两侧消费方）、K-109（层序死结优先删对象）。
  ⚠ 违反实例（2026-10-28，WXG-T-461 / d7c12850）：WXG-T-261 三批给托盘槽 tint 臂补「底 rect」（`bead-render.ts`）时**漏打 back**——承载珠下层的槽底色以矢量命令落主 `Graphics`（Cocos 层序在 BlitLayer **之上**）⇒ 真机 carrier=on 时深灰槽底盖住珠 blit（用户读作「豆子上盖着槽底色」）。两道既有门都**结构性**测不到：harness canvas2d 按命令序单趟（本标记无副作用＝缺陷也不显形）、封箱无 tint 运行时不覆盖该分支；浏览器 Cocos 又因构建档 mask 不齐 carrier 静默 off 而从未暴露（K-198）⇒ 只有真机 4/4 才踩到。修 = 一行 `back: true`；P2 探针读数 `mask__grid__holed|#4A5060` 全透明（槽底色全靠底 rect 承担）是定位铁证。规避补充：**⑤ 凡在 blit 宿主形态下新增「语义在珠下」的矢量图元，落码当批即打 back**（⛔ 等 harness 截图验证——它天然复现不了分层序），评审检查单对应加「新矢量图元的 Cocos 层归属」一条。

- **[引擎Cocos][K-230] 修 Cocos 层序不要逐帧钉全量兄弟位：建独立父节点把层级一次固定**（来源 WXG-T-1122 / commit 8fbf240e，2026-11-28）
  现象：真机放大后整格底 tile 偶发压住相邻珠面。给每块 tile 每帧 `setSiblingIndex(0)` 后观感修好，但拖动从 26fps 跌到 7fps；分段读数为 `绘 66.2ms · 位 65.2ms`（修复前位图段约 2.3ms）。
  根因：Cocos 的 `setSiblingIndex` 每次都要在父节点 children 数组里 `indexOf` 并搬移节点。几百块 tile 每帧各钉一次，把成本从「一次节点树分层」变成「每帧 O(图元数) 的全量重排」，且 `getSiblingIndex` 的前置比较挡不住父节点被其它节点追加后索引变化。
  规避/做法：① 同一层内需要固定相对层级时，优先**新建专用父节点**并把它的兄弟位一次钉死（本次 = `BlitTiles` 挂在 `BlitLayer` 首位，恒在 `BlitAtlas` 之下），热路径只切父节点、零兄弟重排；② 逐帧 `setSiblingIndex` 只适合数量很小且层级确需动态切换的对象（如选中项置顶），⛔ 不用于成百上千的底图块；③ 修复后必须回读分段读数——观感对了但位图段从 2.3ms 涨到 65ms，属于用性能换正确性的假修复；④ 静态源码门可锁住「不再出现逐帧钉 tile 兄弟位」这条回归线。
  判例引用：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`（`_tileNode()` / `accept()` 的 `tileBlit` 路由）、`games/beads/tests/blit-carrier-reuse.test.ts`；同族 K-116（新矢量图元先判 Cocos 层归属）、K-100（先量脏帧再比载体）。

- **[引擎Cocos][K-255] CLI 为新投放图签发 `.meta` 默认 `type=texture`，不产 spriteFrame 子资源 ⇒ blit 装载解不出**（来源 WXG-T-1210 / commit 28f47a5e，2026-12-08）
  现象：22 张标题 PNG 投放后跑 `cocos:import-metas`，`.meta` 全部签为 `userData.type:"texture"`、`subMetas` 仅 texture 子资源（无 `@f9941` spriteFrame、无 `rawWidth`）⇒ 宿主 `loadBitmapSpriteFrame` 取 `<path>/spriteFrame` 解不出 ⇒ 真机恒走缺图腿；同目录现役 16 件却都是 `sprite-frame`。
  根因：Cocos Creator 3.8.8 asset-db 对**新导入图片**的默认导入类型 = texture；存量件系当年在 GUI 手工改过类型（仓内无记录，探针实测确认默认值）。
  规避/做法：① 投放新位图资产后、提交 `.meta` 前**必查**顶层 `userData.type` 是否 = `sprite-frame`（`import-metas:check` 绿**不代表**类型对）；② 类型不确定时放一张 1×1 探针 PNG 跑一次签发即可先验编辑器默认值（验完删除）；③ 类型错 ⇒ 在 GUI 多选资产改 Type→Sprite Frame 保存、由编辑器重签（⛔ 手写 meta / 猜 uuid，L1）；④ trim 类判据（`width ≠ rawWidth`）依赖 spriteFrame 子资源，类型错则判据机械不可读。

- **[引擎Cocos][K-256] 「帧尾只收本帧活跃集」的池回收 × 条件兜底门 × 脏帧门 = 弃用层永久残留（弹窗关闭残字）**（来源 WXG-T-1216，2026-12-09）
  现象：真机/Cocos 端关闭弹窗后，弹窗文字全部残留页面（底板与矢量正常消失）；harness canvas2d 与金样全绿测不出。
  根因：三机制各自成立、组合出洞——① 渲染器帧尾只对**本帧** `_seenScopes` 收 `endFrame`，弹窗关闭帧该容器层不在其中；② 帧首 `releaseAll` 遇 `_closed=true`（上帧已收口）只复位不隐藏（T-1125 复用位免翻转优化，隐含「层会持续被用」假设）；③ 底页静止 ⇒ `sig` 不变 ⇒ 脏帧门跳过绘制 ⇒ `beginFrame` 永不再执行 ⇒ 该层 Labels 恒 `node.active=true`。canvas2d 即时模式每帧全重绘，结构性无此问题 ⇒ **Cocos 端池状态机残留属 harness 盲区**。
  规避/做法：① 任何「帧尾增量收口」的池/节点树设计，必须为「本帧**整层**弃用」留收口路径（本仓解法 = `_prevScopes` 上帧快照 + 帧尾对「上帧用过、本帧未用」层 `endFrame`，`_used=0` ⇒ `trim(0)` 全隐，同帧清账）；② 此类 bug 用**池状态机 Node 用例**钉（真 `PooledLabelSource` + fake 可见性追踪 label + 两帧序列断言），⛔ 别指望 harness/金样复现；③ 排障口诀：残留物「矢量没剩、文字剩」= 分层生命周期不一致，先查各层清理路径差异而非状态机。

- **[引擎Cocos][K-268] 长驻离屏画布复用格未清像素 ⇒ source-over 透出旧图（图集溢出自愈后串色）**（来源 WXG-T-1316，2026-12-15）
  现象：玩若干关后豆变不透明、底槽串色；harness 与金样全绿。
  根因：图集画布长驻，溢出自愈清键且格号归零 ⇒ 同格被 `drawImage`（只叠不覆写）二次写入，mask 真透区透出旧 sprite。
  规避/做法：① 病灶只在「画布长期持有」×「格号可复用」同时成立处，排查按此双轴收敛（新建画布的烘图腿天然干净）；② 复用格贴新图前对目标矩形 `clearRect`；③ 此类像素残留 harness 测不出（同 K-256），用静态门锁「长驻画布字段只图集一枚」。

- **[引擎Cocos][K-273] 动态合图（`packable=true` 默认）与显式 `uniform sampler2D mainTexture` 冲突 ⇒ 全量 VFX 精灵隐身**（来源 WXG-T-1483，2026-12-30）
  现象：Cocos Creator 3.8.8 实机/预览下，使用自定义 Shader（显式声明 `uniform sampler2D mainTexture` 并绑定 `512×256` 8 格合图）的 `Sprite` 粒子/烟花/冲击碎片全部不可见，但同节点池中用程序化极坐标计算 UV 的 `ring` 却正常显示；Node 单测全绿测不出。
  根因：运行时 `new SpriteFrame()` 默认 `packable = true`，Cocos DynamicAtlasManager 自动把 128×128 切片 `SpriteFrame` 打包进 `2048×2048` 动态图集（实测 `sf.rect` 被改写为 `[628, 2, 128, 128]`），导致顶点 `a_texCoord` 落在 2048 空间，而自定义材质 `mainTexture` 仍绑在原 `512×256` 纹理 ⇒ 采样落到透明留白像素。
  规避/做法：① 凡绑定自定义材质 `mainTexture` 的运行时 `SpriteFrame`（`vfx-theme-loader.ts` 全套切片与程序化帧）必须显式设 `sf.packable = false`；② 用静态单测守卫锁定 `sf.packable = false` 防回归；③ 遇到「逻辑活跃数正常但画面隐身」优先在 Cocos 预览打印 `sf.rect` 与材质 `mainTexture.width` 对拍。
