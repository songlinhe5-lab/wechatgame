# lessons · `motion-runtime` 分片（标签 `动效运行时`）

> 立项缘由（WXG-T-1149 返工批 · 用户 2026-12-05 bug 报告，2026-12-05）：`判据渲染` 片常驻 25–26 KB
> ≈ 98–99% ctx B 门（见 `knowledge/INDEX.md` §3 注），再收一条必越 ⇒ 按 §2「**新标签 = 新建一片**」
> 与 §4「⛔ 不走豁免」取向，新开 **动效运行时** 片，收固定槽位动效池 / 飞行降级口径这一族条目（首条 = 本批沉淀）。
> ⛔ 本片**不新增任何豁免**。

## 动效运行时

- **[动效运行时][K-249] 固定槽位动效池的「完成后的装饰性占用段」会把占用窗撑到远大于可视窗；池满兜底必须优先回收已触底槽，⛔ 不得一律「立即落位/跳过动画」**（来源 WXG-T-1149 返工批 / commit c2c6b825，2026-12-05）
  现象：用户报「移动的豆子超过 20 个，有部分豆子直接出现在空槽那里，看起来是飞行时间来不及直接变过去了」。飞行池 32 槽（`FLIGHT_POOL_MAX`）在连点时判满，第 33 颗起走「原地落座」兜底 ⇒ 玩家读到动画被跳过；而判满时多数槽里的珠子**早已画在目标位**，剩余 ~120ms 只是落座回弹（fillPop）装饰段——该段飞行珠已不渲染，槽却被白占。
  根因：槽占用窗 = 错峰 delay + 飞行 duration + 回弹 pop ≈ 340–360ms，其中回弹段对「飞行画面」贡献为零；兜底策略把**装饰性占用**当硬并发处理。同报告还有第二条独立根因（视图层）：**屏外起点**被「钉死在目标槽」静止渲染（盘→托）或「头顶 22px 瞬现下落」（盘→盘）⇒「超过 20 颗」实为**空间阈值**（大组蔓延出视口的成员中招），不是数量阈值。
  规避：① 设计固定槽位池时把**占用窗逐段拆开**，先问每段在画面上到底贡献什么——装饰段（回弹/淡出）与硬占用分离，能回收的先回收；② 池满兜底优先级 = **回收「已完成主动画、回弹最久」的槽**（零视觉瞬移）⇒ 仅全部在途（单帧 > 池容量级极端并发）才落回立即落位；③ 收到「第 N 个开始瞬移/丢失」类反馈，先分清 N 是**数量阈值**（池/缓冲/上限）还是**空间·相机阈值**（屏外退化/裁剪），两者修法不同（数据层池策略 vs 视图层退化口径）；④ 兜底口径若写在冻结表里（本例 GDD §3.16「第 33 颗起原地落座」），改判**先改文档行 + changelog 再改码**；⑤ 屏外起点退化 ⛔ 选「静止画在目标位」——玩家看得见目标位，看不见起点 ⇒ 读作瞬移；应**钳到屏幕边缘飞入**（起点可见、无窜入感）。
  判例引用：`games/beads/src/game/beads-game/feedback-fx.ts::_pushFlight`（回弹槽回收腿 + 极端并发兜底腿）、`games/beads/src/view/play-page.ts::drawFlights`（钳边飞入，`directToTarget` 退役）、`games/beads/tests/flight-fx.test.ts`（I1 回收腿 / I1b 兜底腿 / 屏外退化钳边公式对拍）、`games/beads/design/gdd/systems-index.md §3.16` + changelog v2.12；同族 K-052（动效时长常量决定事件发生在哪一帧 ⇒ 属玩法时序非纯表现层）。

- **[动效运行时][K-258] 热路径改「模块级预分配写槽」时，槽位类型必须与源类型同形；⛔ 只写部分字段再 `as` 强转回源类型交给消费者**（来源 WXG-T-1220 / commit `2844d7a8`，2026-12-10）
  现象：为消除选关动效帧的每帧临时数组，把缩放帧格位改成模块级预分配 9 格，只写 `box` 与 `pressDy` 再 `as LevelSelectCellViewModel` 传进画格函数 ⇒ typecheck 全绿、既有定向单测全绿，但每个缩放帧的九格珠面缩略 / 星级 / 角标 / 当前态整片消失（金样 `level-select-mid` `total 4879 → 1612`）。
  根因：`as` 抹掉了「字段缺失」这一类型信号，而消费者是用 `cell.levelIdx === undefined` / `cell.level === undefined` 判分支 ⇒ 恒走锁格 + 空槽降级腿；静态类型看不见，只有渲染命令流能看见（immediate-mode canvas2d 下 harness 全绿也能漏，K-030 同族）。
  规避：① 槽位类型用映射类型派生 `-readonly [K in keyof VM]: K extends 'box' ? MutableBox : VM[K]`，缺字段直接编译不过；② 帧内整只搬运 `Object.assign(t, c)` 后只覆写需换算的字段（VM 将来加字段自动跟上，⛔ 手写字段白名单）；③ 换算几何写进自有预分配盒，⛔ 回写 VM 的布局 / 命中缓存（L5 + §20-4）；④ 门 = 断「补间帧与静息帧同命令数 + 同 kind 计数」，别只断缩放同比；并配一条删搬运行的变异自证。
  判例引用：`games/beads/src/view/level-select-view.ts`（`MutableAnimCell` 派生格 + `_animBoxes` 自有盒）、`games/beads/tests/dialog-template-menu.test.ts`（补间帧不截断例）、`docs/architecture/ui-architecture-beads.md §12` 包 2 行 G10；同族 K-186（整体缩放四件套，入 `判据渲染` 片）、K-249（固定槽位动效池）、K-257（同帧结构对齐定性缺陷 / 漂移）。

- **[动效运行时][K-273] Cocos 动态合图（`packable=true` 默认）与显式 `uniform sampler2D mainTexture` 冲突 ⇒ 全量 VFX 精灵隐身**（来源 WXG-T-1483，2026-12-30）
  现象：Cocos Creator 3.8.8 实机/预览下，使用自定义 Shader（显式声明 `uniform sampler2D mainTexture` 并绑定 `512×256` 8 格合图）的 `Sprite` 粒子/烟花/冲击碎片全部不可见，但同节点池中用程序化极坐标计算 UV 的 `ring` 却正常显示；Node 单测全绿测不出。
  根因：运行时 `new SpriteFrame()` 默认 `packable = true`，Cocos DynamicAtlasManager 自动把 128×128 切片 `SpriteFrame` 打包进 `2048×2048` 动态图集（实测 `sf.rect` 被改写为 `[628, 2, 128, 128]`），导致顶点 `a_texCoord` 落在 2048 空间，而自定义材质 `mainTexture` 仍绑在原 `512×256` 纹理 ⇒ 采样落到透明留白像素。
  规避/做法：① 凡绑定自定义材质 `mainTexture` 的运行时 `SpriteFrame`（`vfx-theme-loader.ts` 全套切片与程序化帧）必须显式设 `sf.packable = false`；② 用静态单测守卫锁定 `sf.packable = false` 防回归；③ 遇到「逻辑活跃数正常但画面隐身」优先在 Cocos 预览打印 `sf.rect` 与材质 `mainTexture.width` 对拍。
