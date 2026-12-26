/**
 * Meta screen UI binding (A4): lifts `beads-shell.ts -> view/*` runtime edges up to `ui/`.
 */

import { getBeadBakeRuntime } from '../view/bead-render.js';

export {
  buildMetaModal,
  buildMetaView,
  galleryStyleScrollLimit,
  galleryStyleViewport,
  hitTestMeta,
  inBox,
  settingsScrollLimit,
  settingsViewport,
} from '../view/meta-view.js';
export { setSkinOwnedResolver, setTableMatOwnedResolver, setVfxThemeOwnedResolver } from '../view/skins-content.js';
export { skinsTotalPages } from '../view/skins-geometry.js';

/**
 * Shrink or evict the cached bead-bake atlas under low-memory warnings.
 */
export function shrinkBeadBakeCache(maxBytes: number): void {
  const lruRuntime = getBeadBakeRuntime();
  if (lruRuntime?.shrinkTo) {
    lruRuntime.shrinkTo(maxBytes);
  } else if (lruRuntime?.evictAll) {
    lruRuntime.evictAll();
  }
}
