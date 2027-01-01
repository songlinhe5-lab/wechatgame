/**
 * sieve-funnel-state.ts — 挑色盘（`randomRestore`）分豆碟漏斗零分配状态切片（WXG-T-1519）。
 */
export interface SieveFunnelSnapshotTarget {
  sieveFunnelElapsedMs: number;
  sieveFunnelTotalMs: number;
  sieveFunnelGatherMs: number;
  sieveFunnelChurnEndMs: number;
  sieveFunnelHubRow: number;
  sieveFunnelHubCol: number;
  sieveFunnelColorIdx: number;
  sieveFunnelCount: number;
  sieveFunnelSrcKind: number[];
  sieveFunnelSrcA: number[];
  sieveFunnelSrcB: number[];
}

export class SieveFunnelState {
  elapsedMs = -1;
  totalMs = 0;
  gatherMs = 620;
  churnEndMs = 1000;
  hubRow = -1;
  hubCol = -1;
  colorIdx = -1;
  count = 0;
  readonly srcKind = new Int8Array(48);
  readonly srcA = new Int16Array(48);
  readonly srcB = new Int16Array(48);

  clear(): void {
    this.elapsedMs = -1;
    this.totalMs = 0;
    this.hubRow = -1;
    this.hubCol = -1;
    this.colorIdx = -1;
    this.count = 0;
  }

  arm(
    hubRow: number,
    hubCol: number,
    colorIdx: number,
    sources: readonly { readonly kind: 0 | 1; readonly a: number; readonly b: number }[],
    totalMs: number,
    reduceMotion: boolean,
  ): void {
    if (reduceMotion || sources.length === 0) { this.clear(); return; }
    const n = Math.min(48, sources.length);
    for (let i = 0; i < n; i++) {
      const src = sources[i]!;
      this.srcKind[i] = src.kind;
      this.srcA[i] = src.a;
      this.srcB[i] = src.b;
    }
    this.hubRow = hubRow;
    this.hubCol = hubCol;
    this.colorIdx = colorIdx;
    this.count = n;
    this.totalMs = Math.max(900, totalMs);
    this.gatherMs = 620;
    this.churnEndMs = 1000;
    this.elapsedMs = 0;
  }

  step(dt: number): void {
    if (this.elapsedMs < 0) return;
    this.elapsedMs += Math.max(0, dt) * 1000;
    if (this.elapsedMs >= this.totalMs) this.clear();
  }

  projectTo(s: SieveFunnelSnapshotTarget): void {
    s.sieveFunnelElapsedMs = this.elapsedMs;
    s.sieveFunnelTotalMs = this.totalMs;
    s.sieveFunnelGatherMs = this.gatherMs;
    s.sieveFunnelChurnEndMs = this.churnEndMs;
    s.sieveFunnelHubRow = this.hubRow;
    s.sieveFunnelHubCol = this.hubCol;
    s.sieveFunnelColorIdx = this.colorIdx;
    s.sieveFunnelCount = this.count;
    for (let i = 0; i < this.count; i++) {
      s.sieveFunnelSrcKind[i] = this.srcKind[i]!;
      s.sieveFunnelSrcA[i] = this.srcA[i]!;
      s.sieveFunnelSrcB[i] = this.srcB[i]!;
    }
  }
}
