// [WXG-T-1372] Wave B1 拆分片：位图纹理 id、按下态与公告面板（原 `config/tuning/menu.ts`，由 barrel 重导出）。

/**
 * 菜单位图 `textureId` 组（WXG-T-280 全量位图化，用户裁定；⚠ 资源条无条体资产 ⇒
 * 维持程序化 plaque，仅 coin/stamina 两 icon 走位图，落地单 §3）。
 * src 只存 id，⛔ 不存资产路径（bundle/path 属宿主：harness `main.ts` 注册表 /
 * Cocos `beads-blit-carrier.ts::BITMAP_ASSETS`）。后缀选型 = 宿主约定，不入本表。
 */
export const MENU_TEXTURES = {
  /**
   * `[WXG-T-587]` 2026-11-07 **v1 老件整批删键出包**（用户令「删那 12 枚零消费位图」）：
   * `logo`(ui_menu_logo 960×772) / `caseFrame`(ui_showcase_frame) / `plate`(ui_showcase_plate) /
   * `cta`+`ctaPressed`(ui_btn_start_9s 九宫件) / `btnArrow`+`btnArrowPressed`(圆底) /
   * `iconArrowLeft`+`iconArrowRight`(矢量向标) / `iconCoin`+`iconStamina`(条体图标) /
   * `ctaLabel`(艺术字) —— 切 v2 后全部零消费者，资产与本表一并下线（≈414.7 KB）。
   * 现存 `beam` 仍是「背板缺失 ⇒ 程序化降级腿」的绘制件，⛔ 不可跟着删
   *（`pot` 已随 `[WXG-T-1022]` 用户裁定退场）。
   */
  signboard: 'bitmap__menu_signboard',
  ctaV2: 'bitmap__menu_cta_v2',
  btnCircle: 'bitmap__menu_btn_circle',
  iconSettings: 'bitmap__menu_icon_settings',
  /**
   * 喇叭（在册语义 = 公告，切图规格 B2）。[WXG-T-493] 起**零消费者**：该枚自 WXG-T-365
   * 被借去顶替装扮馆入口，本批装扮馆换上真图标 `iconSkins` ⇒ 本键不再被任何画法引用。
   * [WXG-T-494] 去向已裁（用户四案拍板「甲」）= **不入顶栏**，公告改作信封（消息中心）
   * 弹窗内的一类内容 ⇒ 本枚保留 = 将来「公告条目」图标的候选件（规格正本 `ux-spec §3.8` + `§8 U19`）。
   * [WXG-T-496] 归类澄清：图形 = **扩音喇叭（megaphone，带两道声波）**，中文游戏语境读作
   * 「公告 / 广播」，**⛔ 不作音量 / 静音开关**（设置内音效开关现为文字钮 `音效 开/关`）；
   * 将来若需音量类图标，**另绘扬声器**，⛔ 复用本枚（同图两义 = 玩家误读源）。
   */
  // `[WXG-T-1013]` 投放件 `ui_icon_sound.png` 已出包（零消费、Bundle 整目录入包会白占
  // 2.9 KB + warmup 预装载）；**键保留**为候选件 id 与旧文案债留档，⛔ 宿主不再登记。
  iconSound: 'bitmap__menu_icon_sound',
  // `[WXG-T-581]` 信封 `iconMail` **已删键出包**：`[WXG-T-497]` 起签到钮改挂 `iconCalendar`
  // （用户 2026-10-29 裁「信封替换成日历 / 礼盒」）⇒ 本枚零消费者，长期占包 2.1 KB。
  // 消息中心（公告 / 奖励邮件）方向见 `ux-spec §8 U19`，入口暂缓；真要做时图仍在
  // `design/art/final/assets/menu/icons/`，按 §5 预算流程重新入包。
  /**
   * `[WXG-T-497]` 签到 / 每日奖励（顶栏右上第一枚）：日历 + 对勾切图（规格 **B10**）。
   * 用户 2026-10-29 裁：原信封语义（消息中心）与「签到」错位 ⇒ 换专用日历形。
   */
  iconCalendar: 'bitmap__menu_icon_calendar',
  /** `[WXG-T-488]` 好友榜（顶栏左上第二枚）。缺 ⇒ 空圆底（⛔ 不自造替代图形）。 */
  iconRank: 'bitmap__menu_icon_rank',
  /** `[WXG-T-493]` 装扮馆（顶栏右下第二枚）= 衣架 + 圆领小衫切图，闭 WXG-T-365 的 `[待 UI 设计]`。 */
  iconSkins: 'bitmap__menu_icon_skin',
  /** 橱窗翻页钮共享圆木底板（110×116）+ 抠图左右箭头，高亮态由 normal 图程序化实现。 */
  arrowBg: 'bitmap__menu_arrow_bg',
  arrowIconLeft: 'bitmap__menu_arrow_icon_left',
  arrowIconRight: 'bitmap__menu_arrow_icon_right',
  /** `[WXG-T-585]` 通关章 90×89.5（玻璃右上），`[WXG-T-566]` 退场后本批按 v2 坐标图复位。 */
  seal: 'bitmap__menu_seal',
  /**
   * Figma v2 拼豆锁（`47:19`）；消费者两处：选关墙锁定格 + 橱窗锁定态。
   * `[WXG-T-578]` 旧 `frame`（沙漏圆牌）/ `seal`（通关飘带）两键**已删** —— 源码零消费者，
   * 只在测试里当负断言的空靶子；Cocos 两件一并出包（省 43.5 KB 主包）。
   */
  lock: 'bitmap__menu_lock',
  /**
   * `[WXG-T-579]` Figma v2 金色珠圈装裱框（`46:21`），**满星态**专用。缺 ⇒ 不画框（⛔ 不自造替代）。
   * ⚠ 只有 1x（518²，pal-256 53.5 KB）—— `@2x` 需 ≈158 KB，超出主包余量。
   */
  arcRing: 'bitmap__menu_arc_ring',
  /** `[WXG-T-585]` Figma 整张扩图（750×1750 设计 / @2x 1500×3500）；就绪即走一次 blit 覆盖全机型，缺图回落程序化底。 */
  backdropFull: 'bitmap__menu_backdrop_expanded',
  // `[2026-11-21]` v1 结算背板三键（木纹标题牌 / 9-slice 木框 / 纸面板）已清理出包；
  // `[WXG-T-581]` 更早的 `woodFrame` 亦已删键出包（历史留痕 K-053）。
  /**
   * `[P0 静态温暖 · 2026-10-30]` 左上斜射光束（400×650 RGBA 白，alpha 峰值 0.857）。
   * 用 alpha 承载提亮强度而非用低 alpha 叠色 —— bg_base 241 → 253 只有 14 级，
   * alpha 低于 0.1 的白几乎提不动（实测 0.06 只变 0.8/255）。缺 ⇒ 该层缺席。
   * `[WXG-T-587]` 曾与陶盆同为「背板缺失 ⇒ 程序化降级腿」绘制件（⛔ 不可跟着删）；
   * `[WXG-T-1022]` 用户裁定陶盆「没用」连腿清理退场，beam 为缺图腿唯一氛围件保留。
   */
  beam: 'bitmap__menu_beam',
  // `[2026-11-21]` v1 结算背板三键（木纹标题牌 / 9-slice 木框 / 纸面板）已清理出包；
  // `[WXG-T-581]` 更早的 `woodFrame` 亦已删键出包（历史留痕 K-053）。
  /** `[WXG-T-515]` 纸次钮 9-slice（设置页缺图腿共用 ⇒ 保留）。 */
  btnPaper: 'bitmap__ui_btn_paper_9s',
  /**
   * `[WXG-T-949]` 结算·过关面板新版四件（Figma `过关结算 269:44`，2026-11-15）：
   * 整张木牌 545×585（含四角铆钉 / 标题凹槽 / 自带阴影）、金星 96×99、
   * 主钮 279×106、次钮 192×101。`[2026-11-21]` board / star 已投放并由宿主登记 ⇒ 恒走位图腿。
   */
  clearPanelBoard: 'bitmap__ui_clear_panel_board',
  clearStar: 'bitmap__ui_clear_star',
  clearNextBtn: 'bitmap__ui_btn_clear_next',
  clearMenuBtn: 'bitmap__ui_btn_clear_menu',
  /**
   * `[WXG-T-1170]` 暂停面板位图四件（Figma `暂停对话框 644:71` · 抠图层 `644:72`，2026-12-04
   * REST `img --scale 2` 节点导出）：木板背景 581×1044（含标题凹槽 / 四角铆钉）、
   * 橙色继续钮 400×128、奶油托管钮 400×112、奶油小钮 192×96（重玩 / 回菜单共用）。
   * 母版 `design/art/final/assets/menu/pause/`；缺图腿 = 纸面板 + 纯色圆角钮（同 timeout 口径）。
   */
  pauseBoard: 'bitmap__ui_pause_board',
  pauseBtnResume: 'bitmap__ui_btn_pause_resume',
  pauseBtnAssist: 'bitmap__ui_btn_pause_assist',
  pauseBtnSmall: 'bitmap__ui_btn_pause_small',
  /**
   * `[WXG-T-938]` 设置弹窗按钮底板：自选关页「关闭」烘图（`ui_level_select_close@2x`）派生的
   * **无字**厚木 9-slice（235×210，capX 70）。用户令「设置页面的按钮不是选关页面的按钮设计」。
   */
  btnSettings: 'bitmap__ui_btn_settings_9s',
  /**
   * `[WXG-T-1337]` 主菜单侧钮族厚木切图（无字单张；320×216 @2x = 280×176 钮体 + 四边 20px 阴影留白）。
   * 四枚侧钮（看演示/展厅/每日/公告）共用，按下态走程序化高亮叠层（与 CTA/顶栏圆钮同口径），文字恒系统字。
   */
  btnSideWood: 'bitmap__ui_btn_side_wood_normal',
  /**
   * 通用对话框关闭叉按钮（单张 108×108 @2x = 88×88 钮体 + 四边 10px 阴影留白；按下态走程序化叠层）。
   */
  btnDialogClose: 'bitmap__ui_btn_dialog_close',
  /**
   * 设置项 cell（Figma `设置页面` 抠图层 · 设置项cell，2026-11-14 从 Figma REST 原图导出）：
   * 图标 ≈ 97×103 ~ 113×115 RGBA，开关 168×95 RGBA。宿主未注册 ⇒ 缺图腿（不画图标 / 程序化开关）。
   */
  settingsIconMusic: 'bitmap__settings_icon_music',
  settingsIconSound: 'bitmap__settings_icon_sound',
  settingsIconMotion: 'bitmap__settings_icon_motion',
  settingsIconVibrate: 'bitmap__settings_icon_vibrate',
  settingsToggleOn: 'bitmap__settings_toggle_on',
  settingsToggleOff: 'bitmap__settings_toggle_off',
  /** 通用对话框 9-slice 纹理（Figma 434:45 通用按钮·9s + 448:52 内容背景框·9s；高亮态由 Normal 图程序化合成）。 */
  btnConfirm9s: 'bitmap__ui_btn_confirm_9s',
  btnCancel9s: 'bitmap__ui_btn_cancel_9s',
  contentBox9s: 'bitmap__ui_content_box_9s',
  /** 方案 D 对局页暖木作坊纹理（Figma `321:36`：底槽外/内 9s、道具卡 9s、闹钟木牌常态/告急）。 */
  trayOuter9s: 'bitmap__ui_tray_outer_9s',
  trayInner9s: 'bitmap__ui_tray_inner_9s',
  powerupCard9s: 'bitmap__ui_powerup_card_9s',
  hudTimerWood: 'bitmap__ui_hud_timer_wood',
  hudTimerUrgent: 'bitmap__ui_hud_timer_urgent',
  /**
   * `[WXG-T-1424 · Wave2 9-slice 提示切图]` `final/assets/play|menu/` 四件：
   * #13 局内引导泡 / #14 开局小标 / #17 托管中徽标 / #29-#30 锁定胶囊。
   * 端帽（源纹 px）= inset×2：`72×48 / 64×40 / 60×36 / 60×36`；缺 Cocos `.meta` ⇒ 程序化降级腿。
   */
  hintBubble9s: 'bitmap__play_hint_bubble_9s',
  openingTag9s: 'bitmap__play_opening_tag_9s',
  assistBadge9s: 'bitmap__play_assist_badge_9s',
  lockedCapsule9s: 'bitmap__ui_locked_capsule_9s',
  /** `[WXG-T-1428 · spec §3.2]` 外框猫爪四向通知泡（380×128 @2x，inset 40/24 ⇒ 源端帽 80/48；缺图走程序化浮雕降级）。 */
  catPawBubble9s: 'bitmap__ui_cat_paw_bubble_9s',
} as const;

/**
 * 按下态整体下沉量（设计 px；art-bible-proposal §4 / §T7「按下 = y+2 位移」，y-up ⇒ 绘制减此值）。
 * `reduceMotion` ⇒ 不位移、只换面（accessibility D1 同族）。
 */
export const UI_PRESS_SINK = 2;

/** CTA pressed 源纹的台面下移量（源 px，menu-showcase-asset-spec §5.1「逐列下移 D=16」）⇒ 文案随台面同比下沉。 */
export const MENU_CTA_PRESSED_D = 16;
/** CTA 源纹高（源 px，同上 200×240）。 */
export const MENU_CTA_SRC_H = 240;

/**
 * `[WXG-T-1265]` 主菜单「公告」纸钮几何（spec §3.4）：与 {@link DAILY_MENU_BTN}（`daily-challenge.ts`）
 * 严格左右镜像 —— 左侧留边 24、`140×88 ≥ TOUCH_MIN` ⇒ 热区与视觉同对象；
 * 落位 `y = ctaBox.y + h + gapY`（看演示 `demoBox` 正上方），推导腿在 `view/meta-layout.ts::anchoredGeoV2`。
 */
export const ANNOUNCEMENTS_MENU_BTN = { x: 24, gapY: 8, w: 140, h: 88 } as const;

/**
 * `[WXG-T-1265]` 公告弹窗内容带几何（spec §3.4，`drawAnnouncementsPage` 单屏卡片行）：
 * `maxRows` = 单屏渲染上限（= 裁剪上限，与 `cloud-sync.ANNOUNCEMENTS_MAX_ITEMS` 同值，
 * 视图侧不 import game 层 ⇒ 本常量给绘制腿）；`rowGap` = 卡片纵向间隙（设计 px）；
 * `[T-Fix-01]` `maxRowH` = 单卡行高上限（设计 px）——少条（1–4）时卡片不撑满整窗，
 * 行高 = `min((content.h − rowGap·(n−1)) / n, maxRowH)`。
 */
export const ANNOUNCEMENTS_PANEL = { maxRows: 10, rowGap: 12, maxRowH: 130 } as const;
