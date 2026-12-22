// [WXG-T-1372] Wave B1 拆分片：§3.8/§3.14 meta 镜像、消费与主菜单 v2 几何（原 `config/tuning/menu.ts`，由 barrel 重导出）。

// ══════════════ §3.8 / §3.14 meta 冻结常量镜像（真源：systems-index v1.28） ══════════════

/** §3.8 震动默认值：VIBRATE_DEFAULT = ON（用户 2026-09-18 拍板⑦）。 */
export const VIBRATE_DEFAULT = true;

/** §3.14 体力上限（宽容包 B：8 心）。 */
export const STAMINA_MAX = 8;
/** §3.14 体力恢复速率：8 分钟/心（离线恢复 f(Δt wallClock)，登录时钳上限）。 */
export const STAMINA_REGEN_MIN_MS = 8 * 60 * 1000;
/** §3.14 开局扣心：新局开局/重试各扣 1（PAUSED 恢复与菜单在途续进不重复扣）。 */
export const STAMINA_START_COST = 1;

/**
 * §3.14 **v1.99 改判（用户 2026-11-07 裁定）**：广告加心固定量 **3 → 5**，且
 * **⛔ 不再钳 `STAMINA_MAX`、⛔ 不再「溢出即弃」** —— 上限只约束**自然恢复**，
 * 看广告加心**允许突破上限**（例：6/8 看一次 ⇒ 11/8；满心 8/8 也可看）。
 * 唯一约束 = 日限 {@link HEART_AD_DAILY_LIMIT}。锚点仍**不重置**（不吃掉已累积的恢复进度）。
 *
 * 原 v1.80 口径（WXG-T-351，2026-10-22）：固定 3 颗 + 钳上限 + 溢出即弃 —— **已废**（K-053 留档）。
 * 5 = 8 分钟/心 × 5 = 40 分钟「时间等价」，覆盖一次较长会话的多局消耗。
 */
export const HEART_AD_GAIN = 5;
/**
 * §3.14 v1.80：广告加心**每日上限**（跨日按本地 `YYYY-M-D` 归零）。
 * ⚠ v1.99 起**满心也计次**（因加心可突破上限）⇒ 原「满心不计次」口径作废。
 */
export const HEART_AD_DAILY_LIMIT = 5;

/**
 * §3.14 签到奖励表（MF5 循环制：day cell = claims % 7，断签不清零）。
 * 冻结面只有第 3/5 天各 1 心（溢出即弃）；币数额**不冻结**（playtest 调参位）。
 */
export const SIGNIN_REWARDS: readonly { coins: number; hearts: number }[] = [
  { coins: 20, hearts: 0 },
  { coins: 30, hearts: 0 },
  { coins: 30, hearts: 1 },
  { coins: 40, hearts: 0 },
  { coins: 40, hearts: 1 },
  { coins: 60, hearts: 0 },
  { coins: 100, hearts: 0 },
];

// ─────────────────────── 结算按星发豆（§3.14 获取源「通关首通」落码；用户 2026-10-26 拍板）
/**
 * **首通奖励（按档、每档只发一次）**：索引 = `stars - 1`（1★/2★/3★），普通关 / Boss 关各自一组。
 *
 * ⚠ **发放 = 逐档累计，不是只看本次那一档**（用户 2026-10-26：「每个星级首通的奖励只会发放一次」）：
 * 直接 3★ 首通 ⇒ ★☆☆ 20 + ★★☆ 30 + ★★★ 40 = **90**（Boss 40+60+80 = **180**）；
 * 「先 1★ 后升 3★」⇒ 20 + 70 = 90（⛔ 同样总额，不存在先手生就永久少拿）。
 * 单关首通池上限 = 90 / 180；一章 9 普通 + 1 Boss 全满星 = 810 + 180 = **990**。
 * ⚠ v1.92 曾压到 660（单价减半），用户 2026-10-26 撤回：「~~990 → 660~~ 不需要，或者皮肤价格降低」
 * ⇒ **产出不砍，紧平衡改由皮肤定价达成**（见 §3.14 v1.93）。
 */
export const CLEAR_COIN_FIRST: readonly number[] = [20, 30, 40];
export const CLEAR_COIN_FIRST_BOSS: readonly number[] = [40, 60, 80];
/**
 * **前 3 章学徒期梯次首通豆**（systems-index §3.14 v2.33；WXG-T-1351 落码）：
 * 索引 = `arcIndex`（0 = A00 / 1 = A01 / 2 = A02），每组 `[普通, Boss]`，档位口径同
 * `CLEAR_COIN_FIRST[_BOSS]`（1★/2★/3★ 逐档累进）。A03+ 或未传 `arcIndex` 回退正篇表。
 */
export const CLEAR_COIN_FIRST_BY_ARC: readonly (readonly [readonly number[], readonly number[]])[] = [
    [[10, 15, 20], [20, 30, 40]],
    [[15, 20, 25], [30, 40, 50]],
    [[15, 25, 35], [30, 50, 70]],
];
/** 按章取首通豆档位表；`arcIndex` 缺省 / A03+ 回退冻结正篇 `CLEAR_COIN_FIRST[_BOSS]`。 */
export function firstClearCoinTable(
    arcIndex: number | undefined,
    isBoss: boolean,
): readonly number[] {
    if (arcIndex !== undefined && arcIndex >= 0 && arcIndex < CLEAR_COIN_FIRST_BY_ARC.length) {
        return CLEAR_COIN_FIRST_BY_ARC[arcIndex][isBoss ? 1 : 0];
    }
    return isBoss ? CLEAR_COIN_FIRST_BOSS : CLEAR_COIN_FIRST;
}
/** **复刷奖励**（已通关过）：普通 / Boss。用户 2026-10-26：「每盘奖励还是恢复到 5/10」。 */
export const CLEAR_COIN_REPLAY_NORMAL = 5;
export const CLEAR_COIN_REPLAY_BOSS = 10;
/**
 * **超日上限后的安慰奖**（普通 / Boss）—— ⛔ 不清零（用户 2026-10-26 拍板「柔和，非硬顶」），
 * 但只有 1/2，且结算页必须写明「今日复刷已达上限」，否则玩家看不出为什么变少。
 */
export const CLEAR_COIN_REPLAY_CAPPED_NORMAL = 1;
export const CLEAR_COIN_REPLAY_CAPPED_BOSS = 2;
/**
 * 复刷日上限 = 签到日均 `320 / 7 ≈ 45.7` 取整 **45**（用户 2026-10-26 拍板「与签到一致」）。
 * 普通关 5🪙 ⇒ 9 盘到顶；Boss 10🪙 ⇒ 4.5 盘。按本地日期键（`dateKey`）归零，与签到同口径。
 */
export const CLEAR_COIN_REPLAY_DAILY_CAP = 45;

/**
 * §3.14 买心阶梯价（钱包 A 包）。**不冻结**——待 playtest 调参（systems-index
 * §3.14 明文「阶梯价不冻结」）；第 n 次购买（当日计数）取 `ladder[min(n, len-1)]`。
 *
 * @deprecated §3.14 v1.80（WXG-T-351）：豆子买心**下线**（改纯广告加心），
 * `MetaState.buyHeart()` 降为内部 API、UI 不得接 ⇒ 本常量**保留不删**（§3.14 明写），
 * 仅供 `MetaState.heartPrice` 与单测、旧调用；值本身仍未冻结 `[待 playtest]`
 * （判例 `SPRINT_K_CURVE`）。
 */
export const HEART_PRICE_LADDER: readonly number[] = [50, 100, 200];

/**
 * 皮肤买断价（§3.7 v1.83「外观 = 金币买断」，用户 2026-10-23 令「换皮肤也用豆子吧」）。
 * 形状先例 = {@link BEAD_STYLE_LABELS}（按 skinId 建表），⛔ 不拿注册序当下标
 * （注册序 = 玩家可见循环序，随手 append 会同时改价格 ⇒ 双错）。
 *
 * **未列入本表的 skinId = 不可购买**（`MetaState.buySkin` 直接拒），而非 0 价免费 ⇒
 * 新肤入注册表时必须同批在此加一档，否则玩家侧表现为「买不了」而不是「白送」。
 * 默认肤不靠本表获得，走存档初值 `ownedSkinIds = [DEFAULT_SKIN_ID]`（⛔ 不回收）。
 *
 * ⚠ 数值仍为 `[提案·Q3 待拍板]`，**不入 §3 冻结**（判例 `SPRINT_K_CURVE`：先落 tuning 可调参位）。
 * 150 = 提案 §4.1 首档（按 P1 稳态 ≈116🪙/天 = 约 1.3 天结余）；⚠ 但 P1 产出腿未落码，
 * 当下唯一产出 = 签到 ≈45.7🪙/天（§6.1）⇒ 实际到达第 3–4 天，需随首通币/每日任务一起看读数。
 *
 * `[WXG-T-1330]` 第 2–3 周台面垫 5 款买断价（`[非冻结·playtest 可调参位]`；正本 =
 * `star-economy-and-retention.md §17.2`）：250 / 350 / 450 / 500 / 600，入序与注册表索引 2..6 对齐。
 */
export const SKIN_PRICES_COINS: Readonly<Record<string, number>> = Object.freeze({
  'cool-violet': 150,
  'sakura-linen': 250,
  'celadon-cloth': 350,
  'walnut-light': 450,
  'winter-fleece': 500,
  'gingham-linen': 600,
});

/**
 * 装扮馆卡外框高（**WXG-T-363** · ux-spec v1.25 §3.8）。版面派生值 ⇒ ⛔ 不进 §3
 * （判例同 `SETTINGS_GRID` / `LEVELS_*`）。
 * 300 = 卡面两行内容（`skins-content` 的 2×40 行高 + 2×24 内缩 + 12 行距 = 152）
 * + 148 余量（留给真美术预览图位 `[待 art]`）。
 */
export const SKINS_CARD_H = 240;
/**
 * 卡顶缘自木牌顶缘下缩（ux-spec v1.57 §3.8）：复用 581×1044 关卡详情木牌后，
 * 190 避开顶部「装扮馆」牌匾槽，两行 300 高卡仍留出充足底边距。
 */
export const SKINS_CARD_TOP_INSET = 190;

// 2026-10-13 用户裁定第二批：底部次级行（签到 / 设置纸钮）**整行退役** ⇒
// `MENU_SECONDARY_W` / `MENU_ROW_GAP` / `MENU_SECONDARY_GAP` 三常量零消费者已删
//（设置改左上顶栏圆钮，签到待信箱实装；`menu-architecture §5.1/§5.1b` 留档，需重建时读那里）。
// **第十四批静态锚（`MENU_TITLE_Y`/`MENU_SLOGAN_Y`/`MENU_PRIMARY_Y`/`MENU_VERSION_Y`）已随
// [WXG-T-280] 锚定档唯一整体退场**（零生产消费者；历史坐标与推导读 git 史 / 落地单 §6）。

/** 橱窗高（含楣，v3.3 裁定**恒定不拉伸**）。 */
export const MENU_CASE_H = 871;

/**
 * 走马灯裁切区 = 橱窗白底。`ui_showcase_frame` 白卡：x197、宽 361，距柜顶 168、高 527。
 * `[WXG-T-602]` **v1 白卡几何留档**：⛔ 不再驱动走马灯槽宽——v2 视图的相邻页间距与
 * 裁切都取 `MENU_V2.clip.w`(457)，继续用 361 会让吸附终点与对页摆位差 96px ⇒ 结束帧跳变。
 * 槽宽唯一真源 = `MENU_V2.clip.w`（`menu-carousel.ts` / `main-menu-presenter.ts` 共读）。
 */
export const MENU_CLIP = { x: 197, yOff: 168, w: 361, h: 527 } as const;
/**
 * `[WXG-T-566]` 通关飘带 / 未开启大锁 / 进行中沙漏**已全部退场**（用户 2026-11-02 裁：
 * 状态由「作品灰度 + 柜灯」表达，⛔ 不往玻璃上贴纸）。
 * `MENU_SEAL` 仅保留 `inset`（选关墙锁定格的角标内缩复用，见 `meta-widgets.ts`）；
 * `MENU_LOCK_D` / `MENU_PROGRESS` 随三章一并删除（⛔ 别为历史留死常量）。
 */
export const MENU_SEAL = { w: 101, h: 140, inset: 12 } as const;
/**
 * 走马灯手感。`flickPxPerMs` / `endFollow` / `snapMs` 是临时值，真机验收后回填落地单 §8。
 * ponytail: 到头只乘一个系数、松手用一条三次曲线，别先加弹簧。
 * `[WXG-T-602]` 顿挫修复：`snapMs` ~~180~~ → **240**（easeOutCubic 在 180ms 内初速
 * 3·450/180 = 7.5 px/ms，远快于手指 ≈1–2 px/ms ⇒ 松手猛窜）；曲线改**渐入渐出**
 * （`easeInOutCubic`，端点导数 0）⇒ 起步与收尾都连续。旧值划线留档（K-053）。
 */
export const MENU_CAROUSEL = {
  tapPx: 10,
  pageFrac: 0.3,
  flickPxPerMs: 0.6,
  endFollow: 0.35,
  snapMs: 240,
} as const;
/** 状态徽标 64² @x[538,602]，窗内偏移顶 y=142（玻璃区右上角、内缩 12；三态图形资产待裁 ⇒ 程序化占位）。 */
export const MENU_BADGE = { x: 538, yOff: 142, d: 64 } as const;
/**
 * `[WXG-T-566]` 走马灯三态（用户 2026-11-02 裁「都是用大关 PNG，只是全灰、部分灰、全彩的区别」）。
 * `[WXG-T-916]` 2026-11-12 用户改裁：**未开启 = 锁图占位**（参考选关锁格，不画大关图）
 * ⇒ 本档「磨砂玻璃 + 半透明灰」叠加管线**退场、当前无生产消费方**（K-053 留档；力场能力仍在
 * framework `frostFx`，⛔ 勿按本档恢复未开启态）。
 * - 推关 ⇒ **竖向揭彩**（`grayWipe`：彩色自下而上，比例 = `done/total`，柔带见
 *   {@link MENU_GRAY_WIPE}）；⚠ 2026-11-20 起橱窗改 boss 关珠面缩略 ⇒ 揭彩腿**退役**，
 *   推关 = `beadGrayInksFor` 整体置灰；
 * - 通关 / 满星 ⇒ 不传 fx（全彩）。
 * ⛔ 不得把推关改回固定 0.55 整图灰（用户明确改为「从下到上的彩色 mask」）。
 * 档位口径 = `_arcState`（未开启 = 无小关解锁，
 * ⛔ 不用 `done === 0` 判：首关已解锁未通关也算「正在推关」）。
 */
export const MENU_FROST = { radius: 8, gray: 0.3 } as const;
/**
 * `[WXG-T-567]` 锁形 Sprite 配置。`[WXG-T-916]` 起 = **未开放大关的橱窗占位主体**
 * （不再叠在磨砂作品上；`locked` 态不画大关图）。锁形尺寸 = 展示作品框宽 × 比例。
 */
/**
 * `[WXG-T-579]` 满星态珠圈框：**显示边长 = 作品框宽 × 本比例**（两条作品腿共用，故不钉死像素）。
 * 推导 = 设计稿「中空区占框宽 0.695」× 花心占作品框 2/3 ⇒ 框宽 ≈ 360 / 0.695 ≈ 518（原分母 540 = 已退役的 v1 图位 `MENU_BOSS_ART_D`）。
 * ⚠ 该 518 已是主包能容的极限（pal-256 53.5 KB）；再往上就得上 `themes` 分包。
 */
export const MENU_FULLSTAR_FRAME = { k: 518 / 540 } as const;
export const MENU_LOCKED_ICON = {
    /** 锁形纹理 id（= `MENU_TEXTURES.lock`）。 */
    textureId: 'bitmap__menu_lock',
    /**
     * `[WXG-T-917]` art 定版（2026-11-12）：锁宽 = 作品框宽 × 0.45（锁 146×198 @ 325 框宽）。
     * 占玻璃可视高（374）53%、四周留白 88–90 ⇒ 唯一主体但不读作 CTA；旧 0.30 是叠在
     * 模糊作品上的徽标比例，锁图占位后嫌小。
     */
    scale: 0.45,
    /**
     * `[WXG-T-578]` 纹理宽高比（Figma v2 拼豆锁 192×260 @2x ⇒ 0.7385）。
     * 出图按宽 × 1/aspect 求高，⛔ 不许拉成正方形（旧 128² 白盘锁时代是方形槽位，已不适用）。
     */
    aspect: 192 / 260,
} as const;
/**
 * `[WXG-T-566]` 竖向揭彩交界柔带**总高度占作品高度的比例**（0.08 @ 340px ≈ 27px）。
 * 硬度上限 = 相邻小关进度差（章内 8–10 关 ⇒ 每档 ≈ 10–12%），柔带略窄于档距才能看出台阶。
 * ⚠ **退役（2026-11-20）**：主菜单橱窗改固定样式展示腿（`drawShowcaseFace`：基色填充 +
 * 按进度自下而上置灰，用户令「取消纹理展示 / 用基色填充代替」）⇒ 揭彩腿随位图腿整条退场，
 * 本常量**当前无生产消费方**（K-053 留档；framework `grayWipeFx` 能力不动）。
 */
export const MENU_GRAY_WIPE = { soft: 0.08 } as const;

// `[2026-11-20 · WXG-T-1006] MENU_SHOWCASE_CELL_SEAM = 1` ⚠ **已删除（2026-12-12 · WXG-T-1256）**：
// 用户令「主界面珠面绘制与 boss 详情页一致」⇒ 橱窗改走 `drawBeadFace` 并吃详情页同款
// `BEAD_GAP`（旧缝 ×2 = 2 = `BEAD_GAP` ⇒ 块边逐字节不漂移），本常量无消费方（K-053 留档）。
/**
 * `[2026-11-23 · WXG-T-1036]` 橱窗豆面**上下呼吸位**（设计 px，每边）：contain-fit 的有效高度
 * 从 `showcaseFrameBox.h` 减去 `2×本值` ⇒ 整幅缩一圈且仍在框内两轴居中。
 * 缘由：T-1035 描边骑在剪影边线上、外缘越内容区约 1.4px；内容顶原本贴玻璃裁切顶、底贴台面
 * 接触线 ⇒ 顶被裁、底压台面亮缘读作悬浮。3px 留出描边外扩 + 1px 余量（用户 B 裁「上下各缩小
 * 2–3px」）。⛔ 水平不动（两侧离玻璃内腔本就有余量）。派生版面值，不进 §3。
 */
export const MENU_SHOWCASE_BREATH = 3;
export const MENU_V2 = {
  /**
   * 招牌整图 549×**361** @(**101, 0**)：板体 549×243 在图内下方（`y=118..361`），上方 118 是绳，
   * 绳顶正好接屏顶 ⇒ 坐标图上该框的绿色标线首行即 `y=0`。
   * 2026-11-07 绳加长 24（正本 674→722 图 px，见 `signboard-rope-extend.py`）：原 337 / 绳 94。
   */
  sign: { x: 101, y: 0, w: 549, h: 361 },
  /** 开始钮 378×179（「开始」二字已烘进图 ⇒ 起点页不再叠 `ctaLabel`）。 */
  cta: { x: 186, y: 1051, w: 378, h: 179 },
  prev: { x: 18, y: 605, w: 110, h: 116 },
  next: { x: 625, y: 605, w: 109, h: 116 },
  /** 橱窗展品框 325×314（作品按 325² 居中画；锁 = 0.30 宽 ≈ 97.5，与坐标图 95.3 同档）。 */
  art: { x: 212, y: 530, w: 325, h: 314 },
  /** 玻璃区裁切（走马灯滑动边界）：左 150 / 右 607 = 背板实测玻璃内腔（2026-11-20 八改：左缘不压木框倒角）。 */
  clip: { x: 150, y: 470, w: 457, h: 434 },
  /** 通关章 90×89.5（玻璃右上角）。 */
  seal: { x: 545, y: 405, w: 90, h: 90 },
  /**
   * 资源条**条体实测框**（背板已烘条体 + 两端图标）：x219..538 / y353..388
   * （`ui_menu_backdrop@2x.png` 逐行逐列扫，2026-11-07）。
   * 原 `225,342,305,46` 是 Figma 图标节点反推值，比实拍**高 11、窄 14** ⇒ 文本垂直居中会偏高。
   * ⛔ 换背板必须同批重扫；本框只服务资源条绘制（零热区）。
   */
  bar: { x: 219, y: 353, w: 319, h: 35 },
  /** 木牌两行文字框（牌体已烘进背板，⛔ 不再贴 `ui_showcase_plate`）。两框中心 x 同为 375。 */
  plateTitle: { x: 313, y: 901, w: 124, h: 42 },
  plateSub: { x: 330, y: 950, w: 90, h: 17 },
} as const;
