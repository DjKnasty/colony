import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  Colony, World, chamber, chamberCost, factionHasRule, key, nestDistricts, nestEntrances, nestLabor,
  productionRules, projectOption, projectProgress,
} from '../sim';
import { costText } from './labels';
import { ui } from './theme';

export type ProductionOrder = (type: 'queue_project' | 'swap_projects' | 'cancel_project', payload: Record<string, unknown>) => void;

export function ProductionPanel({ world, colony, order }: { world: World; colony: Colony; order: ProductionOrder }) {
  const districts = nestDistricts(world, colony);
  return <View style={{ gap: 8 }}>
    <Text style={ui.small}>Assign workers inside the nest to Tend for +{productionRules.tend_labor} Labor each turn.</Text>
    {nestEntrances(world, colony).map(gate => {
      const nest = { q: gate.q, r: gate.r };
      const queue = gate.projects ?? [];
      const nursery = chamber('nursery');
      const { reason } = projectOption(world, colony, gate, nursery.id);
      return <View key={key(nest)} style={{ gap: 4 }}>
        <Text style={ui.h2}>Nest ({key(nest)}) · {nestLabor(colony, gate, districts)} Labor/turn</Text>
        <Text style={ui.small}>Production queue · {queue.length}/{productionRules.queue_limit}{gate.laborOverflow ? ' · ' + gate.laborOverflow + ' Labor carried over' : ''}</Text>
        {queue.map((p, i) => {
          const def = chamber(p.chamber);
          const progress = projectProgress(p, world.turn);
          const turns = (p.expiresAt ?? 0) - world.turn;
          const state = i === 0 ? p.paid ? 'Active' : 'Waiting for resources'
            : turns > 0 ? 'Paused · ' + turns + ' turns left' : 'Queued';
          return <View key={key(p.site)} style={{ gap: 4 }}>
            <Text style={ui.body}>{i + 1}. {def.name} · {state} · {progress}/{def.labor} Labor</Text>
            <Text style={ui.small}>{p.paid ? 'Paid' : 'Start cost'} · {costText(p.paid ?? chamberCost(colony, p.chamber))} · tunnel ({key(p.site)})</Text>
            <View style={[ui.row, { flexWrap: 'wrap', gap: 4 }]}>
              {i > 0 && <Pressable style={ui.btn} onPress={() => order('swap_projects', { nest, first: queue[i - 1].site, second: p.site })}>
                <Text style={ui.btnTxt}>Move up</Text></Pressable>}
              <Pressable style={ui.btn} onPress={() => order('cancel_project', { nest, site: p.site })}>
                <Text style={ui.btnTxt}>{p.worked ? 'Cancel · no refund' : p.paid ? 'Cancel & refund' : 'Cancel'}</Text>
              </Pressable>
            </View>
          </View>;
        })}
        {!factionHasRule(colony.faction, 'no_chambers') && <Pressable style={[ui.btn, !!reason && ui.btnOff]} disabled={!!reason}
          onPress={() => order('queue_project', { nest, project: nursery.id })}>
          <Text style={ui.btnTxt}>{nursery.name} · {nursery.cost.material} material · {nursery.labor} Labor · {reason || 'Queue'}</Text>
        </Pressable>}
      </View>;
    })}
  </View>;
}
