import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BroodCargo, Colony, ColonyMember, OrderResult, World, caste, raidReason, raidTargets } from '../sim';
import { Sheet } from './Sheet';
import { ui } from './theme';

export const broodLabel = (b: BroodCargo) =>
  `${b.kind === 'larva' ? 'Larva' : caste(b.caste).name + ' cocoon'} #${b.broodId}`;

type BroodOrder = 'raid_brood' | 'deliver_brood' | 'abandon_brood';

export function BroodRaidSheet({ world, colony, members, order, close }: {
  world: World; colony: Colony; members: ColonyMember[];
  order: (type: BroodOrder, payload: Record<string, unknown>) => OrderResult; close: () => void;
}) {
  const [selected, select] = useState(members.find(m => m.data.broodCargo)?.id ?? members[0]?.id);
  const [error, setError] = useState('');
  const unit = members.find(m => m.id === selected) ?? members[0];
  const cargo = unit?.data.broodCargo;
  const targets = unit ? raidTargets(world, colony, unit) : [];
  const reason = unit && raidReason(world, unit);
  const act = (type: BroodOrder, target?: BroodCargo) => {
    const result = order(type, { carrier: unit.id, ...target });
    if (result.ok) close();
    else setError(String(result.error));
  };
  return <Sheet title={cargo ? 'Carried brood' : 'Raid brood'} onClose={close}>
    <View style={{ gap: 8 }}>
      {members.length > 1 && <Text style={ui.h2}>Choose carrier</Text>}
      {members.map(m => <Pressable key={m.id} accessibilityRole="button" accessibilityState={{ selected: m === unit }}
        style={[ui.btn, m === unit && ui.btnGo]} onPress={() => { select(m.id); setError(''); }}>
        <Text style={ui.btnTxt}>{caste(m.caste).name} · {m.id}{m.data.broodCargo && ' · loaded'}</Text>
      </Pressable>)}
      {cargo ? <>
        <Text style={ui.body}>Carrying {broodLabel(cargo)} from {world.colonies[cargo.victim].faction.name}</Text>
        <Text style={ui.small}>Move this unit to your Royal Chamber or Nursery to deliver. {cargo.kind === 'cocoon' &&
          (colony.faction.castes.includes(cargo.caste) ? 'Training restarts at zero Labor with the usual cost.' : 'Your colony can raise this brood as an unassigned larva.')}</Text>
        <Pressable accessibilityRole="button" style={ui.btn} onPress={() => act('deliver_brood')}>
          <Text style={ui.btnTxt}>Deliver brood</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={ui.btn} onPress={() => act('abandon_brood')}>
          <Text style={ui.btnTxt}>Abandon and lose brood</Text>
        </Pressable>
      </> : <>
        <Text style={ui.small}>{reason || (targets.length ? 'Choose one brood to carry away this turn.' : 'No brood to raid here.')}</Text>
        {targets.map(b => <Pressable key={b.broodId} accessibilityRole="button" disabled={!!reason}
          style={[ui.btn, !!reason && ui.btnOff]} onPress={() => act('raid_brood', b)}>
          <Text style={ui.btnTxt}>Take {broodLabel(b)}</Text>
        </Pressable>)}
      </>}
      {!!error && <Text style={ui.body}>{error}</Text>}
    </View>
  </Sheet>;
}
