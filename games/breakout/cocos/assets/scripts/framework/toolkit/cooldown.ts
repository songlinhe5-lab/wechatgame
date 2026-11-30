/**
 * L1 Toolkit — fixed-timestep-friendly cooldown timer (zero allocation).
 */

export class CooldownTimer {
  private _remaining = 0;

  constructor(readonly durationSec: number) {}

  get remaining(): number {
    return this._remaining;
  }

  get isReady(): boolean {
    return this._remaining <= 0;
  }

  /** Consume the cooldown if ready; returns true when triggered. */
  trigger(): boolean {
    if (this._remaining > 0) return false;
    this._remaining = Math.max(0, this.durationSec);
    return true;
  }

  tick(dtSec: number): void {
    if (this._remaining <= 0 || !Number.isFinite(dtSec) || dtSec <= 0) return;
    this._remaining = Math.max(0, this._remaining - dtSec);
  }

  reset(remainingSec = 0): void {
    this._remaining = Math.max(0, remainingSec);
  }
}
