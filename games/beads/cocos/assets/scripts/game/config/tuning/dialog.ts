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
 * `[WXG-T-1210]` **包 D 已退场（用户 2026-12-08 裁定）**：不引入纹理字（包体不可控），
 * 标题恒走系统字缺图腿。纹理接线（22 id + BOX + carrier/harness 登记 + 22 投放件）已回退；
 * 22 张正本 + 出图脚本 + 字族留档 `games/beads/design/`（不入包）。若未来重开纹理路线，
 * 按包 D `production/specs/beads-dialog-title-texture/` 施工记录恢复（实测 BOX：高恒 125，
 * 宽 = 字数×64+32 ⇒ 160/224/288/352/480 五档）。
 */
export const DIALOG_TITLE_TEXTURES: Readonly<Record<DialogTitleKey, string>> = {
  levelDetail: '', levelSelect: '', settings: '', skins: '',
  skinConfirmBuy: '', skinConfirmEquip: '', staminaEmpty: '',
  signin: '', gallery: '', memorialCard: '', dailyChallenge: '', rank: '',
  pause: '', failTimeout: '', giveUpConfirm: '',
  clear: '', clearZen: '', clearDaily: '',
  finishAll: '', finishChapter: '',
  sprintSettle: '', buyConfirm: '',
};

/**
 * 标题纹理 blit 框（宽高），**per-key**：各标题字数不同（3 字「时间到」～ 6 字「确定放弃本关？」+
 * emoji），⛔ 不得共用单一框（共用会让短标题被拉伸 / 留大片透明边）。
 * `w = h = 0` ⇒ 该 key 的纹理腿不可达（缺图腿兜底）。
 *
 * `[WXG-T-1210]` 包 D 退场（用户 2026-12-08 裁定，见 `DIALOG_TITLE_TEXTURES` 注）⇒ 恒 `{0,0}`。
 * 留档实测值（若重开）：高恒 125；宽 = 字数×64 + 32 ⇒ 160（2 字）/ 224（3 字）/ 288（4 字）/
 * 352（5 字）/ 480（7 字）。
 */
export const DIALOG_TITLE_BOX: Readonly<Record<DialogTitleKey, { readonly w: number; readonly h: number }>> = {
  levelDetail: { w: 0, h: 0 }, levelSelect: { w: 0, h: 0 }, settings: { w: 0, h: 0 }, skins: { w: 0, h: 0 },
  skinConfirmBuy: { w: 0, h: 0 }, skinConfirmEquip: { w: 0, h: 0 }, staminaEmpty: { w: 0, h: 0 },
  signin: { w: 0, h: 0 }, gallery: { w: 0, h: 0 }, memorialCard: { w: 0, h: 0 },
  dailyChallenge: { w: 0, h: 0 }, rank: { w: 0, h: 0 },
  pause: { w: 0, h: 0 }, failTimeout: { w: 0, h: 0 }, giveUpConfirm: { w: 0, h: 0 },
  clear: { w: 0, h: 0 }, clearZen: { w: 0, h: 0 }, clearDaily: { w: 0, h: 0 },
  finishAll: { w: 0, h: 0 }, finishChapter: { w: 0, h: 0 },
  sprintSettle: { w: 0, h: 0 }, buyConfirm: { w: 0, h: 0 },
};
