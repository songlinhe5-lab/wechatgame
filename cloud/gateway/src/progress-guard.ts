/**
 * `[WXG-T-1366]` 方案 C：网关侧进度单调性硬校验（prod 默认开）。
 *
 * 只守「**有进度 → 无进度**」覆写（防未来某个 bug 把存档写成默认空档误清）；
 * 有进度 → 有进度的正常保存不受影响（兼容关卡退役等合法少量回退）。
 * 语义挂在 `player_progress` 集合（其他游戏/集合字段不匹配时两侧皆 false，天然不拦）。
 */

/** 受进度单调性保护的业务集合名（与 `WechatCloudCollectionMap.player_progress` 同口径）。 */
export const PROGRESS_GUARD_COLLECTION = 'player_progress';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function hasNonZeroValue(v: unknown): boolean {
  if (!isRecord(v)) return false;
  const keys = Object.keys(v);
  for (let i = 0; i < keys.length; i += 1) {
    const child = v[keys[i]!];
    if (typeof child === 'number' && Number.isFinite(child) && child > 0) return true;
    if (isRecord(child) && Object.keys(child).length > 0) return true;
  }
  return false;
}

/**
 * 判定一份进度档是否「有进度」：
 * 任一关星数 > 0 / 品质分·连击·首通账非空 / 冲刺最佳非零 / 已开局（runs>0 或已过引导）。
 * 默认空档（含 normalize 后的全 0 星账）返回 `false`。
 */
export function hasProgress(data: unknown): boolean {
  if (!isRecord(data)) return false;
  if (hasNonZeroValue(data['starsByUid'])) return true;
  if (hasNonZeroValue(data['settleBestByUid'])) return true;
  if (hasNonZeroValue(data['bestComboByUid'])) return true;
  if (hasNonZeroValue(data['firstClearByUid'])) return true;
  if (num(data['sprintBestScore']) > 0) return true;
  if (num(data['sprintBestStage']) > 0) return true;
  if (num(data['runs']) > 0) return true;
  if (data['onboarded'] === true) return true;
  return false;
}

/** 是否属于「有进度 → 无进度」覆写。 */
export function isProgressWipe(existingData: unknown, incomingData: unknown): boolean {
  return hasProgress(existingData) && !hasProgress(incomingData);
}
