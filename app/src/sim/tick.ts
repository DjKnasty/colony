/**
 * TickSystem: fixed-rate simulation clock, decoupled from rendering (port of core/tick_system.gd).
 * TURN mode (default): idle until requestEndTurn(), then one tick per phase at
 * `tickRate` ticks/sec x speed so phases can be animated, then idle again.
 * AUTO mode keeps running turns (AI-vs-AI, soak tests, spectating).
 * Drive it with advance(dtSeconds) from a requestAnimationFrame loop, or step() in tests.
 */
import { Emitter } from './events';
import { PHASE_COUNT, Phase } from './phases';

export enum TickMode { TURN, AUTO }
export const MAX_TICKS_PER_FRAME = 8;

export type TickEvents = {
  ticked: [tickIndex: number];
  turnResolutionFinished: [];
  pausedChanged: [paused: boolean];
  speedChanged: [speed: number];
};

export class TickSystem {
  readonly events = new Emitter<TickEvents>();
  mode = TickMode.TURN;
  tickRate = 4;
  speed = 1;
  paused = false;
  tickIndex = 0;
  private accum = 0;
  private pending = 0;

  configure(mode: TickMode, tickRate = 4): void {
    this.mode = mode;
    this.tickRate = Math.max(tickRate, 0.01);
  }

  setPaused(v: boolean): void {
    if (v === this.paused) return;
    this.paused = v;
    this.events.emit('pausedChanged', v);
  }

  setSpeed(v: number): void {
    this.speed = Math.min(16, Math.max(0.1, v));
    this.events.emit('speedChanged', this.speed);
  }

  /** Player pressed End Turn. Ignored while a turn is already resolving. */
  requestEndTurn(nextPhase = Phase.DAWN): boolean {
    if (this.isResolving()) return false;
    this.pending = PHASE_COUNT - nextPhase;
    return true;
  }

  isResolving(): boolean {
    return this.pending > 0;
  }

  /** Call every frame with the frame delta (seconds). Returns how many ticks fired. */
  advance(delta: number): number {
    if (this.paused) return 0;
    if (this.mode === TickMode.TURN && this.pending <= 0) {
      this.accum = 0;
      return 0;
    }
    this.accum += delta * this.speed;
    const interval = 1 / this.tickRate;
    let fired = 0;
    while (this.accum >= interval - 1e-9 && fired < MAX_TICKS_PER_FRAME) {
      this.accum -= interval;
      this.step();
      fired += 1;
      if (this.mode === TickMode.TURN && this.pending <= 0) {
        this.accum = 0;
        break;
      }
    }
    return fired;
  }

  /** Fire exactly one tick regardless of timing. */
  step(): void {
    this.tickIndex += 1;
    this.events.emit('ticked', this.tickIndex);
    if (this.mode === TickMode.TURN && this.pending > 0) {
      this.pending -= 1;
      if (this.pending === 0) this.events.emit('turnResolutionFinished');
    }
  }

  /** Resolve a whole turn instantly (tests, "skip animations"). */
  resolveTurnNow(): void {
    if (!this.isResolving()) this.requestEndTurn();
    while (this.pending > 0) this.step();
  }
}
