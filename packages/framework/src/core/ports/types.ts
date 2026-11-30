/**
 * Platform channel, capability matrix, build environment, and host configuration contracts.
 * Engine-free and platform-free (L2).
 */

import type {
  BackendConfig,
  BackendMode,
  BuildEnv,
  BuildMode,
  PlatformCapability,
  PlatformChannel,
  PlatformConfig,
} from '../../contracts/platform.js';

export type {
  BackendConfig,
  BackendMode,
  BuildEnv,
  BuildMode,
  PlatformCapability,
  PlatformChannel,
  PlatformConfig,
};

/** Resolve build environment with conservative dev defaults. */
export function resolveBuildEnv(partial?: Partial<BuildEnv>): BuildEnv {
  const mode: BuildMode = partial?.mode ?? 'dev';
  const debugAllowed = partial?.debugAllowed ?? mode !== 'release';
  return partial?.version !== undefined
    ? { mode, version: partial.version, debugAllowed }
    : { mode, debugAllowed };
}
