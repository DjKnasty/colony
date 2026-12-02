import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  Colony, Hex, World, localChamber, projectDef, projectRef, projectCost, chamber, factionHasRule, key, nestDistricts, nestEntrances, productionLabor, feedBroodReason,
  productionRules, projectOption, projectProgress,
} from '../sim';
import { costText } from './labels';
import { ui } from './theme';

export type ProductionOrder = (type: 'set_rally' | 'feed_brood' | 'queue_project' | 'swap_projects' | 'cancel_project', payload: Record<string, unknown>) => void;

export function ProductionPanel({ world, colony, order, onPickRally }: { world: World; colony: Colony; order: ProductionOrder; onPickRally: (site: Hex) => void }) {
  const districts = nestDistricts(world, colony);
  return <View style={{ gap: 8 }}>
    <Text style={ui.small}>Assign workers inside the nest to Tend for +{productionRules.tend_labor} Labor each turn.</Text>
    {nestEntrances(world, colony).map(gate => {
      const nest = { q: gate.q, r: gate.r };
      const queue = gate.projects ?? [];
      const labor = productionLabor(world, colony, gate, districts);
      const feedReason = feedBroodReason(world, colony, gate);
      const nursery = chamber('nursery');
      const war = chamber('war_chamber');
      const trainer = localChamber(world, districts, gate, war.id);
      return <View key={key(nest)} style={{ gap: 4 }}>
        <Text style={ui.h2}>Nest ({key(nest)}) · {labor.amount} Labor/turn</Text>
        {localChamber(world, districts, gate, 'nursery') && <Text style={ui.small}>
          Nursery · +{Number(nursery.effects.unit_labor) * labor.multiplier} Labor/turn for cocoons
        </Text>}
        {trainer && <View style={{ gap: 4 }}>
          <Text style={ui.small}>War Chamber · +{Number(war.effects.military_labor) * labor.multiplier} Labor/turn for military cocoons</Text>
          <Text style={ui.body}>{trainer.rally ? `Rally to surface (${key(trainer.rally)})` : 'New soldiers hold in this chamber'}</Text>
          <View style={ui.row}>
            <Pressable accessibilityRole="button" style={ui.btn} onPress={() => onPickRally({ q: trainer.q, r: trainer.r })}>
              <Text style={ui.btnTxt}>{trainer.rally ? 'Change rally' : 'Set rally'}</Text>
            </Pressable>
            {trainer.rally && <Pressable accessibilityRole="button" style={ui.btn}
              onPress={() => order('set_rally', { chamber: { q: trainer.q, r: trainer.r }, to: null })}>
              <Text style={ui.btnTxt}>Clear rally</Text>
            </Pressable>}
          </View>
        </View>}
        {labor.royal && <Text style={ui.small}>Royal Chamber occupied · production halted</Text>}
        {labor.tunnels && !labor.royal && <Text style={ui.small}>Hostile in nest tunnels · {productionRules.tunnel_multiplier * 100}% Labor</Text>}
        {labor.tree && <Text style={ui.small}>Hostile at Great Tree · {productionRules.great_tree_multiplier * 100}% Labor</Text>}
        <Pressable accessibilityRole="button" disabled={!!feedReason} style={[ui.btn, !!feedReason && ui.btnOff]}
          onPress={() => order('feed_brood', { nest })}>
          <Text style={ui.btnTxt}>Feed the Brood · {productionRules.feed_honeydew} honeydew for +{productionRules.feed_labor} Labor</Text>
          <Text style={ui.small}>{feedReason || 'Available this turn'}</Text>
        </Pressable>
        <Text style={ui.small}>Production queue · {queue.length}/{productionRules.queue_limit}{gate.laborOverflow ? ' · ' + gate.laborOverflow + ' Labor carried over' : ''}</Text>
        {queue.map((p, i) => {
          const def = projectDef(p);
          const progress = projectProgress(p, world.turn);
          const turns = (p.expiresAt ?? 0) - world.turn;
          const state = i === 0 ? p.paid ? 'Active' : 'Waiting for resources'
            : turns > 0 ? 'Paused · ' + turns + ' turns left' : 'Queued';
          return <View key={p.cocoon?.larva.id ?? key(p.site)} style={{ gap: 4 }}>
            <Text style={ui.body}>{i + 1}. {def.name} · {state} · {progress}/{def.labor} Labor</Text>
            <Text style={ui.small}>{p.paid ? 'Paid' : 'Start cost'} · {costText(p.paid ?? projectCost(colony, p))}{p.cocoon && ' + 1 larva'} · ({key(p.site)})</Text>
            <View style={[ui.row, { flexWrap: 'wrap', gap: 4 }]}>
              {i > 0 && <Pressable style={ui.btn} onPress={() => order('swap_projects', { nest, first: projectRef(queue[i - 1]), second: projectRef(p) })}>
                <Text style={ui.btnTxt}>Move up</Text></Pressable>}
              <Pressable style={ui.btn} onPress={() => order('cancel_project', { nest, site: projectRef(p) })}>
                <Text style={ui.btnTxt}>{p.worked ? 'Cancel · no refund' : p.paid ? 'Cancel & refund' : 'Cancel'}</Text>
              </Pressable>
            </View>
          </View>;
        })}
        {!factionHasRule(colony.faction, 'no_chambers') && [nursery, war].map(building => {
          const { reason } = projectOption(world, colony, gate, building.id);
          return <Pressable key={building.id} style={[ui.btn, !!reason && ui.btnOff]} disabled={!!reason}
            onPress={() => order('queue_project', { nest, project: building.id })}>
            <Text style={ui.btnTxt}>{building.name} · {building.labor} Labor · {reason || 'Queue'}</Text>
            <Text style={ui.small}>{Object.entries(building.cost).map(([res, n]) => `${n} ${res}`).join(' + ')}</Text>
          </Pressable>;
        })}
      </View>;
    })}
  </View>;
}
