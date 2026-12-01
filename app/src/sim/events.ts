/** Tiny typed event emitter so the sim has no React / platform dependencies. */
export class Emitter<Events extends Record<string, unknown[]>> {
  private listeners: { [K in keyof Events]?: Array<(...args: Events[K]) => void> } = {};

  on<K extends keyof Events>(ev: K, fn: (...args: Events[K]) => void): () => void {
    (this.listeners[ev] ??= []).push(fn);
    return () => this.off(ev, fn);
  }

  off<K extends keyof Events>(ev: K, fn: (...args: Events[K]) => void): void {
    this.listeners[ev] = (this.listeners[ev] ?? []).filter((f) => f !== fn);
  }

  emit<K extends keyof Events>(ev: K, ...args: Events[K]): void {
    for (const fn of this.listeners[ev] ?? []) fn(...args);
  }
}
