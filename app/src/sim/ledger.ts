/**
 * Per-colony resource ledger (GDD 3.3); port of entities/resource_ledger.gd.
 * Stockpiled: sugar, protein, material, larvae, knowledge, secretions, genome. Scent lives on tiles.
 */
export const SUGAR = 'sugar';
export const PROTEIN = 'protein';
export const MATERIAL = 'material';
export const LARVAE = 'larvae';
export const KNOWLEDGE = 'knowledge';
export const SECRETIONS = 'secretions';
export const GENOME = 'genome';
export const ALL_RESOURCES = [SUGAR, PROTEIN, MATERIAL, LARVAE, KNOWLEDGE, SECRETIONS, GENOME] as const;
export type ResourceId = (typeof ALL_RESOURCES)[number];
export type Amounts = Record<string, number>;

/** Snap balances to a fixed grid so JSON round-trips stay bit-identical. */
export const QUANTUM = 0.0001;
export const snap = (v: number, q = QUANTUM): number => Math.round(v / q) * q;

export interface TurnFlow {
  income: Amounts;
  expense: Amounts;
}

export class ResourceLedger {
  amounts: Amounts = {};
  caps: Amounts = {};
  turnFlow: TurnFlow = { income: {}, expense: {} };

  constructor(start: Partial<Amounts> = {}) {
    for (const r of ALL_RESOURCES) this.amounts[r] = Number(start[r] ?? 0);
  }

  get(res: string): number {
    return this.amounts[res] ?? 0;
  }

  add(res: string, amount: number, _reason = ''): void {
    if (amount <= 0) return;
    let v = this.get(res) + amount;
    if (res in this.caps) v = Math.max(this.get(res), Math.min(v, this.caps[res]));
    this.amounts[res] = v;
    this.flow('income', res, amount);
  }

  /** Return the entire start payment, even when storage filled after the debit. */
  refund(paid: Amounts): void {
    for (const [res, amount] of Object.entries(paid)) {
      this.amounts[res] = this.get(res) + amount;
      this.flow('income', res, amount);
    }
  }

  /** Deposit a physical load up to the storage cap and return what was accepted. */
  accept(res: string, amount: number, reason: string): number {
    const space = (this.caps[res] ?? Infinity) - this.get(res);
    const accepted = Math.max(0, Math.min(amount, space));
    this.add(res, accepted, reason);
    return accepted;
  }

  canAfford(cost: Partial<Amounts>): boolean {
    for (const res in cost) if (this.get(res) + 0.0001 < Number(cost[res])) return false;
    return true;
  }

  /** Atomic: spends everything or nothing. */
  spend(cost: Partial<Amounts>, _reason = ''): boolean {
    if (!this.canAfford(cost)) return false;
    for (const res in cost) {
      const amt = Number(cost[res]);
      this.amounts[res] = Math.max(0, this.get(res) - amt);
      this.flow('expense', res, amt);
    }
    return true;
  }

  /** Spend as much as possible of one resource; returns the unpaid shortfall. */
  drain(res: string, amount: number): number {
    const have = this.get(res);
    const paid = Math.min(have, amount);
    this.amounts[res] = have - paid;
    this.flow('expense', res, paid);
    return amount - paid;
  }

  foodTotal(): number {
    return this.get(SUGAR) + this.get(PROTEIN);
  }

  /** Eat generic food, sugar first then protein. Returns shortfall. */
  consumeFood(amount: number): number {
    let short = this.drain(SUGAR, amount);
    if (short > 0) short = this.drain(PROTEIN, short);
    return short;
  }

  turnsOfFood(upkeepPerTurn: number): number {
    return upkeepPerTurn <= 0 ? Infinity : this.foodTotal() / upkeepPerTurn;
  }

  totals(): Amounts {
    return { ...this.amounts };
  }

  quantize(): void {
    for (const r in this.amounts) this.amounts[r] = snap(this.amounts[r]);
  }

  resetTurnFlow(): void {
    this.turnFlow = { income: {}, expense: {} };
  }

  private flow(kind: keyof TurnFlow, res: string, amt: number): void {
    this.turnFlow[kind][res] = (this.turnFlow[kind][res] ?? 0) + amt;
  }

  toJSON() {
    return { amounts: { ...this.amounts }, caps: { ...this.caps } };
  }

  static fromJSON(d: { amounts?: Amounts; caps?: Amounts }): ResourceLedger {
    const l = new ResourceLedger(d.amounts ?? {});
    l.caps = { ...(d.caps ?? {}) };
    return l;
  }
}
