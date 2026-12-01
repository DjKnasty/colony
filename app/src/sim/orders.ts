/**
 * Orders are plain JSON so they can be logged to / replayed from Supabase
 * turn_actions (lockstep multiplayer). They're queued on world.pendingOrders and
 * applied in the COLONY phase.
 *
 * EXTENSION POINT: add gameplay by registering a handler, e.g.
 *   registerOrder('move_column', (world, colony, p) => { ... });
 * Never mutate the world from UI code; submit an order instead.
 */
import type { Colony } from './entities';
import type { World } from './world';

export interface Order<P extends Record<string, unknown> = Record<string, unknown>> {
  colony: string;
  type: string;
  payload: P;
}

export type OrderHandler = (world: World, colony: Colony, payload: Record<string, unknown>) => void;

export const ORDER_HANDLERS: Record<string, OrderHandler> = {
  queue_brood: (_w, c, p) => {
    c.queueBrood(String(p.caste ?? 'worker'));
  },
  set_research: (_w, c, p) => {
    c.research.current = String(p.tech ?? '');
  },
  // TODO(gameplay): 'move_column', 'lay_trail', 'build_chamber', 'attack',
  //                 'set_government', 'diplomacy_offer', 'spy_action' ...
};

export function registerOrder(type: string, handler: OrderHandler): void {
  ORDER_HANDLERS[type] = handler;
}

export function applyPendingOrders(world: World, warn: (msg: string) => void = () => {}): void {
  const orders = world.pendingOrders;
  world.pendingOrders = [];
  for (const o of orders) {
    const c = world.colonies[o.colony];
    if (!c) {
      warn(`Order for unknown colony: ${JSON.stringify(o)}`);
      continue;
    }
    const h = ORDER_HANDLERS[o.type];
    if (!h) {
      warn(`Unknown order type: ${o.type}`);
      continue;
    }
    h(world, c, o.payload ?? {});
  }
}
