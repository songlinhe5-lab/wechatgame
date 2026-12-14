/**
 * 文案令牌单源（copy tokens）— WXG-T-269-S6 · 子单 T-2A（EP12-S6 工程切片首落）。
 *
 * 真源链 = `games/beads/design/art/proposals/ui-style-redesign/tokens.md` **§7**（对外称名唯一出处）
 *   ⇄ `games/beads/design/art/proposals/ui-style-redesign/menu-architecture.md` **§6**（屏内落点表，两表同值）。
 *
 * 纪律（照抄 §6 抬头，⛔ 不在工程侧放宽）：
 * - **UI 侧不散落字面，落码一律读表**；判据**只看令牌键**，字面可换（`ux-spec §3.3`「文案映射」判例）。
 * - 本文件**不发明文案、不改值、不加键**：键名与值逐行照抄设计表；新键须设计侧先落表。
 * - ⛔ 零 `systems-index §3` 变更：文案不是冻结数值，不住 `tuning.ts`（数值）也不住 `palette`（颜色）。
 *
 * 键名口径：以设计表全名为准（`btn_*_label`）；任务单口语写作 `btn_signin`/`btn_settings` 同指本表。
 * 未收键（诚实登记）：`wall_module_name` = `千面拼豆`（§6/§10.6 第五轮改名随游戏名同步；第四轮「只留一个词」纪律沿用）—— 该键**不上屏**
 * 「是否显示归 art 单（林绘澄）」（`tokens.md §7` 同行注），故**不设未被消费的令牌**，待其消费批再入表。
 */
export const COPY_TOKENS = Object.freeze({
    /** `tokens.md §7` / `menu-architecture §6`：招牌 4 字、对外称名唯一出处。**第五轮改名（2026-11-05 · WXG-T-584）**：~~`拼豆小铺`~~ 因微信注册页判重不可用 ⇒ 现名 `千面拼豆`（裁定正本 = `menu-architecture §10.6`；字模集 = `sign-glyphs.ts` 转写自 `menu-wall-signage-spec §1.5-b`）。 */
    app_name: '千面拼豆',
    /** `tokens.md §7`（第三轮 Q3=①）：招牌下唯一副行（`font_label` 28 · `text_secondary`）。 */
    app_slogan: '一颗一颗，拼出你的小铺',
    /** `tokens.md §7`：boot/主菜单底部 label 28。版本段 = 发布基线 `v1.0.0`（WXG-T-468：USER 裁首发 = `1.0.x`、x = build 号）；产物构建时由 `build-cocos.mjs` 版本腿把 `v1.0.0` 打成实际 build 号（源码恒显基线值）。「演示版」后缀 = **分环境**（WXG-T-473：USER 2026-10-28 裁 C）——源码基线/开发/harness/金样本恒显后缀，**发布产物由版本腿连带剥掉**（`lib/version-label.mjs`），提审包只显 `vX.Y.Z`。 */
    version_label: 'v1.0.0 · 演示版',
    /** `tokens.md §7` / §6：**取代码实装值**（原 `开始拼豆` 降为史证）；唯一木主钮标签。 */
    btn_start_label: '开始游戏',
    /**
     * `tokens.md §7` **新增·已裁**（2026-10-29 · WXG-T-490 用户裁「甲 + A」）；**2026-11-07 起不上屏**
     * （WXG-T-593 用户令「去掉『继续 · 第N关』字样」）：原为主菜单木主钮**浏览态**文案，现主钮恒读
     * `btn_start_label`、本键**零引用**，仅按 K-053 留档（值不改 ⇒ 与 `tokens.md §7` 逐值一致仍成立）。
     * `{n}` = 续玩关 1-based 关号，渲染期替换（`powerup_buy_confirm_price` 同判例）。
     */
    btn_start_resume_label: '继续 · 第{n}关',
    /** §6「承（实装值）」：次级纸钮 1。 */
    btn_signin_label: '签到',
    /** §6「承（实装值）」：次级纸钮 2。 */
    btn_settings_label: '设置',
    /**
     * §6（第五轮 §1.3 新增）：走马灯小卡下部第一行前缀（后接 `${cleared}/${total}` 数据段）。
     * ⚠ **退役（设计表 2026-10-22 · WXG-T-346 art 批 TODO-8）**：小卡形态已随 v3.8 走马灯退场 ⇒ 本键零消费；
     * 且新门票制下「闯关进度」会被读成「全部通关即解锁」⇒ ⛔ 不得复用给累计星进度件（该件 = 符号串 `★ n/门槛`，
     * 与顶栏 `❤ n/n` 同族 ⇒ **不设令牌**）。值按退役惯例保留不删（`btn_levels_label` 同判例）。
     */
    carousel_progress_label: '闯关进度',
    /**
     * §6 标 **退役**（第四轮 Q5=①：作品墙上提 ⇒ 主菜单钮删除）。
     * 退役 = **入口退役**，非字面作废：`levels` overlay 与代码按 Q5① **保留不删** ⇒ 其钮/标题仍读本值。
     */
    btn_levels_label: '选关',
    /**
     * `[WXG-T-993]` **新增·[待 art 确认]**（2026-11-19 · EP15 机器人演示入口）：
     * 主菜单 CTA 左侧纸钮文案（`ux/bot-replay-spec.md` §3.4 演示入口）。
     * ⛔ 不写「回放」（回放钮已归结算面板 / 回放页退出），此处语义 = **看机器人打一局**。
     */
    btn_bot_demo_label: '看演示',
    btn_gallery_label: '展厅',
    /** `[WXG-T-1190]` 主菜单「每日」纸钮文案（每日同图挑战入口，叠于展厅正上方）。 */
    btn_daily_label: '每日',
    /** `[WXG-T-1265]` **新增**（spec §3.4）：主菜单「公告」纸钮文案（CTA 左侧、看演示正上方，与每日镜像）。 */
    btn_announcements_label: '公告',
    /**
     * `tokens.md §7`（2026-10-22 · WXG-T-351 落码批草案）：道具购买确认弹窗标题。
     * `[WXG-T-1214]` 包 D §7-③ 拍板**静态化**（用户 2026-12-08 裁）：~~`用 {n} 豆子再用一次？`~~
     * ⇒ 包 C E4 改短 ~~`花 {n} 豆再用？`~~ ⇒ 现静态 `再用一次？`（纹理腿可达，出图归包 D）；
     * 单价读数拆到 **`powerup_buy_confirm_price`** 另起一行。
     */
    powerup_buy_confirm_title: '再用一次？',
    /**
     * `tokens.md §7` **新增**（2026-12-08 · WXG-T-1214，包 D §7-③ 拍板「标题静态 + 单独一行价格读数」）：
     * 道具购买确认弹窗**价格读数行**。`{n}` = 单价（`POWERUP_BUY_PRICE_*` = 150/80/60，§3.6 v2.23 梯度），
     * **渲染期替换**，余字不改。措辞 = 原拍板件「花 {n} 豆再用？」拆行保留原文（用户 2026-12-08 裁）。
     */
    powerup_buy_confirm_price: '花 {n} 豆',
    /**
     * `[WXG-T-1262]` **新增**（`powerups-v2 §2.6` L1239「面板须显示单价与余额」）：
     * 购买确认弹窗第二行余额读数；`{n}` 渲染期替换（同 `powerup_buy_confirm_price` 判例）。
     */
    powerup_buy_confirm_balance: '余额 {n}',
    /** `tokens.md §7` **新增·[待 art 确认]**（同上）：确认类弹窗主钮。 */
    btn_confirm_label: '确定',
    /** `tokens.md §7` **新增·[待 art 确认]**（同上）：确认类弹窗次钮（点板外同义）。 */
    btn_cancel_label: '取消',
    /** 双通道道具弹窗看激励视频主钮（`powerups-v2 §2.6-c` T-19 选项 A）。 */
    btn_watch_ad_label: '看视频',
    /** 双通道道具弹窗豆子购买次钮（`powerups-v2 §2.6`）。 */
    btn_buy_coins_label: '豆子购买',
    /**
     * `tokens.md §7` / `menu-architecture §6` **新增·[待 art 确认]**（2026-11-12 · WXG-T-914，
     * 用户裁「当前大关没有正在推的关 ⇒ 第二行显示状态词：已通关 / 未开启」）：
     * 木牌第二行的**状态词腿**——大关全通（`_arcState = cleared`）时替代 `第 N 关`。
     * ⚠ 只在「陈列关回落 boss」（本大关无在推的关）时消费；有在推的关 ⇒ 恒显示该关关序。
     */
    plate_arc_cleared_label: '已通关',
    /** 同上（大关未解锁 `_arcState = locked`）：未解锁章的木牌第二行「未开启」。 */
    plate_arc_locked_label: '未开启',
    /**
     * `tokens.md §7` **新增·[待发布侧确认]**（2026-11-07 · WXG-T-589）：
     * 结算面板分享卡片标题（`effects-dispatch.ts::fireShare` → `services.share({ title })`）。
     * 约束：平台限 **30 字**（`ShareOptions.title` 注释，超长微信自行截断）；⛔ 不含旧名
     * 「拼豆小铺」、⛔ 不写皮肤款数、⛔ 不写「免费 / 无限」（对外文案三条红线）。
     *
     * 2026-11-07 订正（WXG-T-592，用户指正）：原稿「一颗一颗，拼满一整幅」**与玩法不符** ——
     * 一次操作不是放一颗，而是**同色整组归位、批量填回**（`input-control §2.1 v2.4` 路由 5b /
     * `bead-grid §2.3 路径 B` v2.1：锚 = 托盘时「同色全组批量填充」）。现行值按玩法重写。
     * 卡片配图见 `SHARE_IMAGE_REL`（WXG-T-590 已补，不再走平台默认）。
     */
    share_title: '打乱的拼豆，一组组拼回来。',
} as const);
