/**
 * WeChat-exclusive CloudBase extension APIs (storage & content moderation).
 * Intentionally separated from cross-platform {@link CloudPort}.
 */

import type { WxCloudApi } from '../drivers/wechat.js';

export interface WechatTempFileUrl {
  readonly fileID: string;
  readonly tempFileURL: string;
}

export class WechatCloudExtension {
  constructor(
    private readonly _cloud: WxCloudApi | undefined,
    private readonly _gatewayFunction = 'game-gateway',
  ) {}

  isAvailable(): boolean {
    return Boolean(this._cloud);
  }

  async uploadFile(cloudPath: string, filePath: string): Promise<string | null> {
    if (typeof this._cloud?.uploadFile !== 'function') return null;
    try {
      const res = await this._cloud.uploadFile({ cloudPath, filePath });
      return typeof res?.fileID === 'string' ? res.fileID : null;
    } catch {
      return null;
    }
  }

  async getTempFileURL(fileList: readonly string[]): Promise<readonly WechatTempFileUrl[]> {
    if (typeof this._cloud?.getTempFileURL !== 'function' || fileList.length === 0) return [];
    try {
      const res = await this._cloud.getTempFileURL({ fileList: fileList.slice() });
      const raw = res?.fileList ?? [];
      const out: WechatTempFileUrl[] = [];
      for (let i = 0; i < raw.length; i += 1) {
        const item = raw[i];
        if (item?.fileID && item?.tempFileURL) {
          out.push({ fileID: item.fileID, tempFileURL: item.tempFileURL });
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  /** Text security check routed through CloudBase cloud function (`msgSecCheck`). */
  async checkContentSecurity(content: string, scene = 2): Promise<boolean> {
    if (typeof this._cloud?.callFunction !== 'function') return false;
    try {
      const res = await this._cloud.callFunction({
        name: this._gatewayFunction,
        data: { action: 'wechat.msgSecCheck', payload: { content, scene } },
      });
      const result = res?.result as { ok?: boolean; data?: { pass?: boolean } } | undefined;
      return Boolean(result?.ok && result.data?.pass);
    } catch {
      return false;
    }
  }
}
