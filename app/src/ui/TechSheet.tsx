/** Compact tech picker: Founding + Expansion eras. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colony, KNOWLEDGE, knowledgePerTurn, techList, techs } from '../sim';
import { Sheet } from './Sheet';
import { GOLD, INK, MUTED, ui } from './theme';

const ERA = ['', 'I · Founding', 'II · Expansion'];

export function TechSheet({ colony, onClose, onPick }: { colony: Colony; onClose: () => void; onPick: (id: string) => void }) {
  const list = techList(colony);
  const per = knowledgePerTurn(colony);
  const cur = techs[colony.research.current];
  return (
    <Sheet title="Research" onClose={onClose}>
      <Text style={ui.small}>
        💡 +{per} knowledge a turn (more with population and Pathfinder scouts). {cur ? `Researching ${cur.name}: ${Math.floor(colony.research.progress)}/${cur.cost}.` : `${Math.floor(colony.ledger.get(KNOWLEDGE))} banked: pick a tech.`}
      </Text>
      {[1, 2].map((era) => (
        <View key={era}>
          <Text style={[ui.h2, { marginTop: 10, marginBottom: 2 }]}>{ERA[era]}</Text>
          {list.filter((t) => t.tech.era === era).map(({ tech, status }) => {
            const turns = Math.ceil(Math.max(0, tech.cost - (status === 'current' ? colony.research.progress : 0)) / per);
            return (
              <Pressable
                key={tech.id}
                disabled={status !== 'available'}
                onPress={() => onPick(tech.id)}
                style={({ pressed }) => [styles.item, status === 'current' && styles.cur, status === 'known' && styles.known, pressed && ui.pressed]}>
                <View style={[ui.row]}>
                  <Text style={styles.name}>{status === 'known' ? '✓ ' : status === 'locked' ? '🔒 ' : status === 'current' ? '▶ ' : ''}{tech.name}</Text>
                  <View style={{ flex: 1 }} />
                  <Text style={styles.cost}>{status === 'known' ? 'known' : `💡${tech.cost} · ~${turns}t`}</Text>
                </View>
                <Text style={ui.small}>{tech.blurb}</Text>
                {status === 'locked' && <Text style={styles.req}>Needs {tech.requires.map((r) => techs[r].name).join(' + ')}</Text>}
              </Pressable>
            );
          })}
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  item: { padding: 8, marginVertical: 3, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(216,178,90,0.4)', backgroundColor: '#2a1f15' },
  cur: { borderColor: '#7fb8e8', backgroundColor: '#1f2a33' },
  known: { opacity: 0.55 },
  name: { color: INK, fontSize: 15, fontWeight: '700' },
  cost: { color: GOLD, fontSize: 12, fontWeight: '700' },
  req: { color: MUTED, fontSize: 11, fontStyle: 'italic' },
});
