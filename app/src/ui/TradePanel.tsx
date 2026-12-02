import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  Colony, Hex, Layer, TRADE_STOCK, TradeStock, World, eq, groupAt, key, nestEntrances, onLayer,
  planTrade, shipmentIssue, tradeCapacity,
} from '../sim';
import { casteName } from './labels';
import { ui } from './theme';

type TradeOrder = (type: 'ship_stock' | 'recall_shipment', payload: Record<string, unknown>) => void;
const label = (res: string) => res === 'sugar' ? 'honeydew' : res;
const coords = (h: Hex) => ({ q: h.q, r: h.r });

function Choice({ title, selected, press }: { title: string; selected: boolean; press: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={press}
    style={[ui.btn, selected && ui.btnGo]}><Text style={ui.btnTxt}>{title}</Text></Pressable>;
}

export function TradePanel({ world, colony, order }: { world: World; colony: Colony; order: TradeOrder }) {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [stock, setStock] = useState<TradeStock>('sugar');
  const [caste, setCaste] = useState('');
  const [quantity, setQuantity] = useState(1);
  const origins = nestEntrances(world, colony);
  const from = origins.find(t => key(t) === origin) ?? origins[0];
  const destinations = world.map.tiles(Layer.SURFACE).filter(t => t.entrance && world.colonies[t.owner] && from && !eq(t, from));
  const to = destinations.find(t => key(t) === destination) ?? destinations[0];
  const carriers = from ? groupAt(colony, onLayer(from, Layer.SURFACE)).filter(m =>
    !m.data.cargo && !m.data.mp_used && tradeCapacity(m, stock) > 0) : [];
  const carrier = carriers.find(m => m.caste === caste) ?? carriers[0];
  const limit = carrier ? Math.min(tradeCapacity(carrier, stock), Math.floor(colony.ledger.get(stock))) : 0;
  const amount = Math.min(limit, quantity);
  const route = from && to && planTrade(world, colony, from, to, to.owner, carrier);
  const choices = { flexDirection: 'row', flexWrap: 'wrap', gap: 4 } as const;
  return <View style={{ gap: 8 }}>
    {colony.living().filter(m => m.data.shipment && m.data.cargo).map(m => {
      const shipment = m.data.shipment!;
      const cargo = m.data.cargo!;
      const receiver = world.colonies[shipment.recipient];
      const blocked = shipmentIssue(world, colony, m, shipment);
      const full = receiver.ledger.get(cargo.resource) >= (receiver.ledger.caps[cargo.resource] ?? Infinity);
      return <View key={m.id} style={{ gap: 4 }}>
        <Text style={ui.body}>{casteName(m.caste)} at ({key(m)}) · {cargo.amount} {label(cargo.resource)} to {receiver.faction.name} ({key(shipment.path[shipment.path.length - 1])})</Text>
        <Text style={ui.small}>{blocked ? 'Blocked · ' + blocked : full ? 'Open · destination storage full' : 'Open · shipment in transit'}</Text>
        <Pressable style={ui.btn} onPress={() => order('recall_shipment', { carrier: m.id })}><Text style={ui.btnTxt}>Return cargo to a friendly nest</Text></Pressable>
      </View>;
    })}
    <Text style={ui.h2}>Send from</Text>
    <View style={choices}>{origins.map(t => <Choice key={key(t)} title={'Nest (' + key(t) + ')'} selected={t === from} press={() => setOrigin(key(t))} />)}</View>
    <Text style={ui.h2}>Deliver to</Text>
    <View style={choices}>{destinations.map(t => <Choice key={key(t)} title={world.colonies[t.owner].faction.name + ' (' + key(t) + ')'}
      selected={t === to} press={() => setDestination(key(t))} />)}</View>
    <Text style={ui.body}>{!route ? 'Choose two nests' : route.reason ? 'Blocked · ' + route.reason : 'Open · ' + (route.path.length - 1) + ' surface hexes'}</Text>
    <Text style={ui.h2}>Stock to ship</Text>
    <View style={choices}>{TRADE_STOCK.map(r => <Choice key={r} title={label(r) + ' · ' + Math.floor(colony.ledger.get(r))}
      selected={stock === r} press={() => setStock(r)} />)}</View>
    <Text style={ui.h2}>Carrier</Text>
    <View style={choices}>{[...new Set(carriers.map(m => m.caste))].map(id => <Choice key={id} title={id === 'replete' ? casteName(id) : casteName(id) + ' · Trail runner'}
      selected={carrier?.caste === id} press={() => setCaste(id)} />)}</View>
    {!carrier && <Text style={ui.small}>Move an empty worker to the sending entrance and start a turn there. Repletes carry honeydew.</Text>}
    {limit > 0 && <Text style={ui.h2}>Load size</Text>}
    {limit > 0 && <View style={choices}>{Array.from({ length: limit }, (_, i) => i + 1).map(n =>
      <Choice key={n} title={String(n)} selected={n === amount} press={() => setQuantity(n)} />)}</View>}
    <Pressable disabled={!route || !!route.reason || !amount} style={[ui.btn, ui.btnPrimary, (!route || !!route.reason || !amount) && ui.btnOff]}
      onPress={() => from && to && carrier && order('ship_stock', { from: coords(from), to: coords(to), recipient: to.owner,
        resource: stock, amount, carrier: carrier.id })}>
      <Text style={ui.btnTxt}>{amount ? 'Load ' + amount + ' ' + label(stock) : 'Load shipment'}</Text>
    </Pressable>
  </View>;
}
