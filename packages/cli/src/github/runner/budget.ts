import type { CallBudgetLike } from '../types';

/** Simple call budget. tryTake() before every non-cached API call. */
export class CallBudget implements CallBudgetLike {
  private _used = 0;
  constructor(private _max: number) {}
  get max(): number {
    return this._max;
  }
  get used(): number {
    return this._used;
  }
  tryTake(): boolean {
    if (this._used >= this._max) return false;
    this._used++;
    return true;
  }
  remaining(): number {
    return Math.max(0, this._max - this._used);
  }
  /** Lower the cap (never raises it). */
  shrinkTo(max: number): void {
    this._max = Math.max(this._used, Math.min(this._max, Math.floor(max)));
  }
}
