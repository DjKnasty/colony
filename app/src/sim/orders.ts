/**
 * Orders are plain JSON so they can be logged to / replayed from Supabase
 * turn_actions (lockstep multiplayer) and saved deterministically.
 *
 * Two ways in:
 *  - queued: world.pendingOrders, applied in the COLONY phase;
 *  - instant: executeInstantOrder() for the player's own turn (move, attack,
 *    dig, build, brood, research), so the UI gets immediate feedback.
 * Both run the same handler. Never mutate the world from UI code.
 *
 * EXTENSION POINT: registerOrder('type', (world, colony, payload) => result).
 */
import type { Colony } from './entities';
import type { World } from './world';

export interface Order<P extends Record<string, unknown> = Record<string, unknown>> {
  colony: string;
  type: string;
  payload: P;
}

export interface OrderResult {
  ok: boolean;
  error?: string;
  [extra: string]: unknown;
}

export type OrderHandler = (world: World, colony: Colony, payload: Record<string, unknown>) => OrderResult | void;

export const ORDER_HANDLERS: Record<string, OrderHandler> = {};

export function registerOrder(type: string, handler: OrderHandler): void {
  ORDER_HANDLERS[type] = handler;
}

export function runOrder(world: World, o: Order): OrderResult {
  const c = world.colonies[o.colony];
  if (!c) return { ok: false, error: `unknown colony ${o.colony}` };
  if (c.eliminated) return { ok: false, error: 'colony eliminated' };
  if (world.winner) return { ok: false, error: 'match over' };
  const h = ORDER_HANDLERS[o.type];
  if (!h) return { ok: false, error: `unknown order ${o.type}` };
  return h(world, c, o.payload ?? {}) ?? { ok: true };
}

export function applyPendingOrders(world: World, warn: (msg: string) => void = () => {}): void {
  const orders = world.pendingOrders;
  world.pendingOrders = [];
  for (const o of orders) {
    const r = runOrder(world, o);
    if (!r.ok) warn(`${o.type}: ${r.error}`);
  }
}

/** Run an order right now (player's turn / AI planning). */
export function executeInstantOrder(world: World, order: Order): OrderResult {
  return runOrder(world, order);
}
