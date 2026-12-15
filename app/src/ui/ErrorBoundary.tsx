/** Last-resort catcher: never leave the player on a red screen; offer a way back. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { GOLD, INK, ui } from './theme';

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; onReset: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Colony UI error', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#14100b', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: GOLD, fontSize: 26, fontWeight: '800' }}>Something broke</Text>
        <Text style={{ color: INK, marginVertical: 12, textAlign: 'center' }}>{String(this.state.error.message ?? this.state.error)}</Text>
        <Pressable
          onPress={() => {
            this.setState({ error: null });
            this.props.onReset();
          }}
          style={({ pressed }) => [ui.btn, ui.btnPrimary, { alignSelf: 'stretch', minHeight: 50 }, pressed && ui.pressed]}
        >
          <Text style={ui.btnTxt}>Back to the main menu</Text>
        </Pressable>
      </View>
    );
  }
}
