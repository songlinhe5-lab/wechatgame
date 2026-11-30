/**
 * Douyin-exclusive CloudRun extension APIs (content moderation & sidebar reward verification).
 * Intentionally separated from cross-platform {@link CloudPort}.
 */

import type { TtCloudInstance } from '../drivers/douyin.js';

export class DouyinCloudExtension {
  private readonly _pathPrefix: string;

  constructor(
    private readonly _cloud: TtCloudInstance | null | undefined,
    pathPrefix = '/rpc',
  ) {
    this._pathPrefix = pathPrefix.replace(/\/+$/, '');
  }

  isAvailable(): boolean {
    return Boolean(this._cloud && typeof this._cloud.callContainer === 'function');
  }

  async checkContentSecurity(content: string): Promise<boolean> {
    if (!this._cloud) return false;
    try {
      const res = await this._cloud.callContainer({
        path: `${this._pathPrefix}/douyin.antidirt`,
        method: 'POST',
        header: { 'content-type': 'application/json' },
        data: { content },
      });
      const body = res?.data as { ok?: boolean; data?: { pass?: boolean } } | undefined;
      return Boolean(body?.ok && body.data?.pass);
    } catch {
      return false;
    }
  }

  async verifySidebarReward(launchQuery: Readonly<Record<string, string>>): Promise<boolean> {
    if (!this._cloud) return false;
    try {
      const res = await this._cloud.callContainer({
        path: `${this._pathPrefix}/douyin.sidebarVerify`,
        method: 'POST',
        header: { 'content-type': 'application/json' },
        data: { launchQuery },
      });
      const body = res?.data as { ok?: boolean; data?: { eligible?: boolean } } | undefined;
      return Boolean(body?.ok && body.data?.eligible);
    } catch {
      return false;
    }
  }
}
