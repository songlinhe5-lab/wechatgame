/**
 * Block Blast 的 Cocos 入口（方案 C 物理拷贝基线）。
 *
 * 这是整个 Cocos 工程里唯一"懂游戏"的文件：把 BlockBlastGame 交给框架的
 * Bootstrap，其余一切（节点树 / 渲染 / 输入 / 循环）由框架在运行时构建
 * （ADR-0003：空场景 + 代码驱动）。
 *
 * 导入指向 `assets/scripts/` 内的拷贝件（由 `pnpm run framework:sync`
 * 从 packages/framework/src 与 games/block-blast/src 生成，禁止手改拷贝件）。
 * 相对导入无 `.js` 后缀，与 Cocos 3.8.8 执行期模块加载器一致。
 */

import { _decorator } from 'cc';

import { Bootstrap } from './framework/adapters/cocos/bindings';
import type { Game } from './framework/core/game/game';
import type { PlatformConfig } from './framework/core/ports/index';
import type { BannerAdPort } from './framework/platform/minigame/banner-ad';
import {
  DEFAULT_BLOCK_BLAST_SHARE,
  resolveBlockBlastBannerUnitId,
  resolveBlockBlastPlatformConfig,
  type RawBlockBlastPlatformConfig,
} from './game/config/ad-placements';
import { createBlockBlastGame } from './game/index';

const { ccclass } = _decorator;

/** Bootstrap 内部私有平台实例的最小结构视图（仅取 Banner 端口，零裸 `wx.`）。 */
interface BannerPlatformView {
  createBannerAdPort?(adUnitId?: string): BannerAdPort;
}

@ccclass('BlockBlastBootstrap')
export class BlockBlastBootstrap extends Bootstrap {
  /** 构建期注入的宿主配置白名单解析（无配置 ⇒ 仅默认分享，走冷启动双免费降级）。 */
  protected override createPlatformConfig(): PlatformConfig {
    const raw = (globalThis as { __WXGAME_PLATFORM_CONFIG__?: RawBlockBlastPlatformConfig })
      .__WXGAME_PLATFORM_CONFIG__;
    return resolveBlockBlastPlatformConfig(raw, DEFAULT_BLOCK_BLAST_SHARE);
  }

  /** 版式已按 `viewport.designHeight` 动态适配（长屏/刘海屏）。 */
  protected override useDynamicHeight(): boolean {
    return true;
  }

  protected override createGame(): Game {
    const hostEnv = this.getHostEnv();
    const raw = (globalThis as { __WXGAME_PLATFORM_CONFIG__?: RawBlockBlastPlatformConfig })
      .__WXGAME_PLATFORM_CONFIG__;
    const platform = (this as unknown as { _platform?: BannerPlatformView })._platform;
    const bannerAd = platform?.createBannerAdPort?.(resolveBlockBlastBannerUnitId(raw));
    return createBlockBlastGame({
      ...(bannerAd ? { bannerAd } : {}),
      showDebugSkinControls:
        hostEnv.debugAllowed && hostEnv.getLaunchQuery()['debugSkins'] === '1',
    });
  }
}
