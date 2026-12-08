/**
 * 对话框外壳统一 · 包 A（`WXG-T-1207`）—— 弹窗外壳契约常量（spec `beads-dialog-shell-kit §3.1`）。
 *
 * 本文件只**登记契约**（关闭叉几何 / 标题纹理 key 表 / blit 框），不改任何弹窗绘制调用点；
 * 调用点切换归包 B（`WXG-T-1208` 菜单侧）/ 包 C（`WXG-T-1209` 对局侧）。
 *
 * ⛔ 属表现层几何，**不进 `systems-index.md §3`**（判例 K-052：表现层参数不入冻结表）。
 */

/** 关闭叉统一几何（判例 = 倒计时弹窗 WXG-T-1097：视觉 44² / 热区 ≥56² / 臂 11）。 */
export const DIALOG_CLOSE = {
  /** 视觉方框边长（`drawCloseInset` 的 w = h）。 */
  visual: 44,
  /** 合规热区最小边长（TOUCH_MIN 族；由调用方命中几何单源保证，本入口不发/不改热区）。 */
  hitMin: 56,
  /** ✕ 臂长。 */
  arm: 11,
} as const;

/**
 * 弹窗标题 key。
 *
 * **粒度 = 「一 key 一张静态图」**（纹理字体是静态位图，⛔ 不能表达多档/动态文案）：
 * 凡同一弹窗存在多档文案或渲染期动态文案者，**按档拆键**（如 `clear` 三档 / `finish` 两档 /
 * `skinConfirm` 两档）。扩键须回报，⛔ 不得自行扩联合类型。
 *
 * 菜单侧 11 弹窗（体力不足弹窗**有**标题 `'体力不足'`，由 `skins-content.ts::drawWoodConfirmShell`
 * 与装扮确认**共用**绘制 ⇒ 有 key）：
 * `levelDetail` 关卡详情 ｜ `levelSelect` 选关 ｜ `settings` 设置 ｜ `skins` 装扮馆 ｜
 * `skinConfirmBuy` 确认解锁 ｜ `skinConfirmEquip` 确认穿戴 ｜ `staminaEmpty` 体力不足 ｜
 * `signin` 七日签到 ｜ `gallery` 拼豆展厅 ｜ `memorialCard` 完成纪念卡 ｜ `dailyChallenge` 每日挑战 ｜ `rank` 好友榜
 *
 * 对局侧 6 弹窗 + 放弃确认子框：
 * `pause` 暂停 ｜ `failTimeout` 时间到 ｜ `giveUpConfirm` 确定放弃本关？ ｜
 * `clear` 过关 ｜ `clearZen` 禅意完工 ｜ `clearDaily` 每日通关 ｜
 * `finishAll` 全部通关 ｜ `finishChapter` 本章通关 ｜ `sprintSettle` 冲刺结束 ｜ `buyConfirm` 再用一次？
 * （`[WXG-T-1214]` 包 D §7-②③ 拍板随迁：`finish*` 去 🎊、`buyConfirm` 改静态）
 */
export type DialogTitleKey =
  // 菜单侧 11 弹窗 → 12 key（装扮确认按档拆两键）
  | 'levelDetail' | 'levelSelect' | 'settings' | 'skins'
  | 'skinConfirmBuy' | 'skinConfirmEquip' | 'staminaEmpty'
  | 'signin' | 'gallery' | 'memorialCard' | 'dailyChallenge' | 'rank'
  // 对局侧 6 弹窗 + 放弃确认子框 → 10 key（过关 / 全通关按档拆键）
  | 'pause' | 'failTimeout' | 'giveUpConfirm'
  | 'clear' | 'clearZen' | 'clearDaily'
  | 'finishAll' | 'finishChapter'
  | 'sprintSettle' | 'buyConfirm';

/**
 * 弹窗标题纹理字体 id 表（宿主注册表键；⛔ 不存资产路径，与 `MENU_TEXTURES` 同口径）。
 *
 * `[WXG-T-1210]` 包 D 阶段 2 已填值：22 键全量接纹理腿（美术轨 `WXG-T-1213` 交付 22 正本
 * + 22 pal-256 投放件；§7-②③ 拍板去 🎊 + `buyConfirm` 静态 `'再用一次？'` ⇒ 出图 21→22）。
 * id 命名 = `bitmap__dialog_title_<key_snake>`；装载登记见宿主 `beads-blit-carrier.ts::BITMAP_ASSETS`
 * 与 harness `MENU_FILE`（三方一致由 `tests/dialog-title-texture.test.ts` 守卫）。
 */
export const DIALOG_TITLE_TEXTURES: Readonly<Record<DialogTitleKey, string>> = {
  levelDetail: 'bitmap__dialog_title_level_detail',
  levelSelect: 'bitmap__dialog_title_level_select',
  settings: 'bitmap__dialog_title_settings',
  skins: 'bitmap__dialog_title_skins',
  skinConfirmBuy: 'bitmap__dialog_title_skin_confirm_buy',
  skinConfirmEquip: 'bitmap__dialog_title_skin_confirm_equip',
  staminaEmpty: 'bitmap__dialog_title_stamina_empty',
  signin: 'bitmap__dialog_title_signin',
  gallery: 'bitmap__dialog_title_gallery',
  memorialCard: 'bitmap__dialog_title_memorial_card',
  dailyChallenge: 'bitmap__dialog_title_daily_challenge',
  rank: 'bitmap__dialog_title_rank',
  pause: 'bitmap__dialog_title_pause',
  failTimeout: 'bitmap__dialog_title_fail_timeout',
  giveUpConfirm: 'bitmap__dialog_title_give_up_confirm',
  clear: 'bitmap__dialog_title_clear',
  clearZen: 'bitmap__dialog_title_clear_zen',
  clearDaily: 'bitmap__dialog_title_clear_daily',
  finishAll: 'bitmap__dialog_title_finish_all',
  finishChapter: 'bitmap__dialog_title_finish_chapter',
  sprintSettle: 'bitmap__dialog_title_sprint_settle',
  buyConfirm: 'bitmap__dialog_title_buy_confirm',
};

/**
 * 标题纹理 blit 框（宽高），**per-key**：各标题字数不同（3 字「时间到」～ 6 字「确定放弃本关？」+
 * emoji），⛔ 不得共用单一框（共用会让短标题被拉伸 / 留大片透明边）。
 * `w = h = 0` ⇒ 该 key 的纹理腿不可达（缺图腿兜底）。
 *
 * `[WXG-T-1210]` 包 D 阶段 2 已填**实测**值：= 投放件像素 ÷ 2（@2x 换算，1x 设计尺度）。
 * 画布高恒 125（em 行框 + 每边留白 16）；宽 = 字数×64 + 2×16 ⇒ 160（2 字）/ 224（3 字）/
 * 288（4 字）/ 352（5 字）/ 480（7 字「确定放弃本关？」）。真源 = `WXG-T-1213` 交付件（`sips` 实测）。
 */
export const DIALOG_TITLE_BOX: Readonly<Record<DialogTitleKey, { readonly w: number; readonly h: number }>> = {
  levelDetail: { w: 288, h: 125 }, levelSelect: { w: 160, h: 125 }, settings: { w: 160, h: 125 }, skins: { w: 224, h: 125 },
  skinConfirmBuy: { w: 288, h: 125 }, skinConfirmEquip: { w: 288, h: 125 }, staminaEmpty: { w: 288, h: 125 },
  signin: { w: 288, h: 125 }, gallery: { w: 288, h: 125 }, memorialCard: { w: 352, h: 125 },
  dailyChallenge: { w: 288, h: 125 }, rank: { w: 224, h: 125 },
  pause: { w: 160, h: 125 }, failTimeout: { w: 224, h: 125 }, giveUpConfirm: { w: 480, h: 125 },
  clear: { w: 160, h: 125 }, clearZen: { w: 288, h: 125 }, clearDaily: { w: 288, h: 125 },
  finishAll: { w: 288, h: 125 }, finishChapter: { w: 288, h: 125 },
  sprintSettle: { w: 288, h: 125 }, buyConfirm: { w: 352, h: 125 },
};
