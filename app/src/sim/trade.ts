import { casteExtra, hasTag } from './defs';
import { Colony, ColonyMember, Shipment, memberDef } from './entities';
import { Hex, Layer, eq, key, neighbors } from './hex';
import { MATERIAL, PROTEIN, SECRETIONS, SUGAR } from './ledger';
import { groupAt, maxMP, moveGroup, mpLeft, onLayer, terrainCost, trailRate } from './movement';
import { registerOrder } from './orders';
import type { World } from './world';

export const TRADE_STOCK = [SUGAR, PROTEIN, MATERIAL, SECRETIONS] as const;
export type TradeStock = typeof TRADE_STOCK[number];
const surface = (at: Hex) => onLayer(at, Layer.SURFACE);
const gateOwner = (w: World, at: Hex) => {
  const t = w.map.get(at, Layer.SURFACE);
  return t?.entrance ? t.owner : undefined;
};

export function tradeCapacity(m: ColonyMember, resource: string): number {
  const d = memberDef(m);
  if (m.data.broodCargo || d.role !== 'worker' || hasTag(d, 'nurse') || (d.cargo_resource && resource !== d.cargo_resource)) return 0;
  return casteExtra(d, 'carry', 2);
}

function endpointIssue(w: World, sender: Colony, from: Hex, to: Hex, recipient: string) {
  if (gateOwner(w, from) !== sender.id) return 'Sending nest changed owner';
  if (!w.colonies[recipient] || gateOwner(w, to) !== recipient) return 'Receiving nest changed owner';
  if (eq(from, to)) return 'Choose two different nests';
  return '';
}

function occupied(w: World, sender: Colony, at: Hex, to: Hex, recipient: string) {
  return w.colonyList().some(c => c.id !== sender.id && !(c.id === recipient && eq(at, to)) &&
    groupAt(c, surface(at)).length > 0);
}

/** A replete can take a two-cost step only on its own trail on a fast turn. */
function walkable(w: World, sender: Colony, at: Hex, carrier?: ColonyMember) {
  const rate = carrier ? trailRate(carrier, sender, 2) : 2 / 3;
  return terrainCost(w, sender, surface(at), rate) <= (carrier ? maxMP(carrier, sender) : 2);
}

/** Prefer an open explored path. Once loaded, the carrier keeps that exact path. */
export function planTrade(w: World, sender: Colony, from: Hex, to: Hex, recipient: string, carrier?: ColonyMember) {
  const endpoints = endpointIssue(w, sender, from, to, recipient);
  const search = (avoidUnits: boolean, checkTerrain = true): Hex[] => {
    if (!sender.visitedSurface.has(key(from))) return [];
    const queue: Hex[] = [{ q: from.q, r: from.r }];
    const previous = new Map<string, Hex | null>([[key(from), null]]);
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i];
      if (eq(at, to)) {
        const path: Hex[] = [];
        for (let h: Hex | null = at; h; h = previous.get(key(h))!) path.push(h);
        return path.reverse();
      }
      for (const next of neighbors(at)) {
        const k = key(next);
        if (previous.has(k) || !sender.visitedSurface.has(k) || (checkTerrain && !walkable(w, sender, next, carrier))) continue;
        if (avoidUnits && occupied(w, sender, next, to, recipient)) continue;
        previous.set(k, at);
        queue.push(next);
      }
    }
    return [];
  };
  if (endpoints) return { path: [], reason: endpoints };
  if (occupied(w, sender, from, to, recipient)) return { path: [], reason: 'Sending nest occupied' };
  const path = search(true);
  if (path.length) return { path, reason: '' };
  const interrupted = search(false);
  if (interrupted.length) return { path: interrupted, reason: 'Route occupied' };
  const reason = search(false, false).length ? 'Terrain blocks this carrier' : 'Unvisited gap between nests';
  return { path: [], reason };
}

export function shipmentIssue(w: World, sender: Colony, m: ColonyMember, shipment: Shipment): string {
  const { path, recipient } = shipment;
  const to = path[path.length - 1];
  const endpoints = endpointIssue(w, sender, path[0], to, recipient);
  if (endpoints) return endpoints;
  if (m.layer !== Layer.SURFACE || !path.some(at => eq(at, m))) return 'Carrier off route';
  for (const at of path) {
    if (!sender.visitedSurface.has(key(at)) || !walkable(w, sender, at, m)) return 'Surface path interrupted';
    if (occupied(w, sender, at, to, recipient)) return 'Route occupied';
  }
  return '';
}

function isHex(value: unknown): value is Hex {
  const at = value as Partial<Hex> | null;
  return !!at && Number.isSafeInteger(at.q) && Number.isSafeInteger(at.r);
}

registerOrder('ship_stock', (w, sender, p) => {
  const { from, to, recipient, resource, amount } = p;
  if (!isHex(from) || !isHex(to) || typeof recipient !== 'string') return { ok: false, error: 'Select two nests' };
  if (!TRADE_STOCK.some(r => r === resource) || typeof resource !== 'string' ||
      typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1) return { ok: false, error: 'Choose a valid load' };
  const m = groupAt(sender, surface(from)).find(unit => unit.id === p.carrier);
  if (!m || m.data.cargo || m.data.shipment || m.data.mp_used || tradeCapacity(m, resource) < amount) {
    return { ok: false, error: 'An empty carrier with enough capacity must start its turn at the sending nest' };
  }
  const { path, reason } = planTrade(w, sender, from, to, recipient, m);
  if (reason) return { ok: false, error: reason };
  if (sender.ledger.get(resource) < amount || !sender.ledger.spend({ [resource]: amount }, 'shipment')) {
    return { ok: false, error: 'Insufficient stock' };
  }
  m.target = '';
  m.data.cargo = { resource, amount };
  m.data.shipment = { recipient, path };
  m.data.mp_used = maxMP(m, sender);
  return { ok: true };
});

export function advanceShipment(w: World, sender: Colony, m: ColonyMember, shipment: Shipment): void {
  const cargo = m.data.cargo;
  if (!cargo || !mpLeft(m, sender) || shipmentIssue(w, sender, m, shipment)) return;
  const { path, recipient } = shipment;
  const to = path[path.length - 1];
  const receiver = w.colonies[recipient];
  for (let i = path.findIndex(at => eq(at, m)) + 1; i < path.length; i++) {
    const next = surface(path[i]);
    // Pay for the last step to hand cargo across a foreign gate without besieging it.
    if (eq(next, to) && receiver !== sender) {
      const cost = terrainCost(w, sender, next, trailRate(m, sender, w.turn));
      if (mpLeft(m, sender) + 1e-9 < cost) return;
      m.data.mp_used = Number(m.data.mp_used ?? 0) + cost;
      break;
    }
    if (!moveGroup(w, sender.id, surface(m), next, undefined, { manual: false, ids: [m.id] }).ok) return;
  }
  cargo.amount -= receiver.ledger.accept(cargo.resource, cargo.amount, 'trade');
  if (cargo.amount === 0) {
    delete m.data.cargo;
    delete m.data.shipment;
  }
}

registerOrder('recall_shipment', (_w, sender, p) => {
  const m = sender.living().find(unit => unit.id === p.carrier);
  if (!m?.data.shipment) return { ok: false, error: 'No active shipment' };
  delete m.data.shipment;
  m.data.job = 'forage';
  return { ok: true };
});
