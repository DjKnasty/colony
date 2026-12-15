/** Play a friend: create a code, or join one, then hand the match to the game. */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FriendMatch, loadRememberedSeat, rememberSeat, sharedFriendTransport, type SeatId,
} from '../net/friend';
import { OnlineFriendSession, supabaseOnlineClient } from '../net/onlineFriend';
import { isConfigured } from '../net/supabase';
import { ROSTER, factions } from '../sim';
import { GOLD, INK, MUTED, PANEL, ui } from './theme';

export function FriendLobby({ onBack, onStart }: { onBack: () => void; onStart: (match: FriendMatch) => void }) {
  const insets = useSafeAreaInsets();
  const online = isConfigured();
  const local = online ? null : sharedFriendTransport();
  const ready = online || !!local;
  const [faction, setFaction] = useState('red_ants');
  const [picked, setPicked] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [invite, setInvite] = useState<string | null>(null);
  const [session, setSession] = useState<OnlineFriendSession | null>(null);
  const [resume, setResume] = useState<{ code: string; seat: SeatId } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waitingNote, setWaitingNote] = useState('Waiting for the other player…');

  useEffect(() => {
    let cancel = false;
    void (async () => {
      if (online) {
        const saved = loadRememberedSeat();
        if (!saved?.online || !saved.gameId) return;
        try {
          const client = await supabaseOnlineClient();
          const resumed = await OnlineFriendSession.resume(client, saved.gameId, saved.code);
          if (cancel) return;
          setSession(resumed);
          setInvite(saved.code);
          const match = await resumed.poll();
          if (!cancel && match) onStart(match);
        } catch {
          if (!cancel) rememberSeat(null);
        }
        return;
      }
      if (!local) return;
      const saved = loadRememberedSeat();
      if (!saved || saved.online) return;
      try {
        const room = local.read(saved.code);
        if (room.status === 'lobby' && saved.seat === 'col1') setInvite(saved.code);
        else if (room.status === 'active') setResume(saved);
        else rememberSeat(null);
      } catch {
        rememberSeat(null);
      }
    })();
    return () => { cancel = true; };
  }, [online, local, onStart]);

  useEffect(() => {
    if (!local || !invite || session) return;
    const look = () => {
      const match = FriendMatch.connect(local, invite, 'col1');
      if (match) onStart(match);
    };
    look();
    const id = setInterval(look, 700);
    const onStorage = () => look();
    if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(id);
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    };
  }, [local, invite, session, onStart]);

  useEffect(() => {
    if (!session) return;
    let stop = false;
    const look = async () => {
      try {
        const match = await session.poll();
        if (!stop && match) onStart(match);
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : 'Could not refresh the match');
      }
    };
    void look();
    const id = setInterval(() => void look(), 1500);
    return () => { stop = true; clearInterval(id); };
  }, [session, onStart]);

  const create = async () => {
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      if (online) {
        const client = await supabaseOnlineClient();
        const opened = await OnlineFriendSession.host(client, faction);
        rememberSeat({ code: opened.code, seat: 'col1', gameId: opened.gameId, online: true });
        setCopied(false);
        setWaitingNote('Waiting for the other player…');
        setInvite(opened.code);
        setSession(opened);
        return;
      }
      if (!local) return;
      const code = local.create(faction);
      rememberSeat({ code, seat: 'col1' });
      setCopied(false);
      setWaitingNote('Waiting for the other player…');
      setInvite(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create an invite');
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      if (online) {
        const client = await supabaseOnlineClient();
        const joined = await OnlineFriendSession.guest(client, joinCode, picked ? faction : undefined);
        rememberSeat({ code: joined.code, seat: joined.seat, gameId: joined.gameId, online: true });
        const match = await joined.poll();
        if (match) {
          onStart(match);
          return;
        }
        setWaitingNote('Waiting for your friend to start…');
        setInvite(joined.code);
        setSession(joined);
        return;
      }
      if (!local) return;
      const match = FriendMatch.join(local, joinCode, picked ? faction : undefined);
      rememberSeat({ code: match.code, seat: 'col2' });
      onStart(match);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join');
    } finally {
      setBusy(false);
    }
  };

  const resumeMatch = () => {
    if (!local || !resume) return;
    const match = FriendMatch.connect(local, resume.code, resume.seat);
    if (!match) {
      setResume(null);
      rememberSeat(null);
      setError('That match is no longer available');
      return;
    }
    onStart(match);
  };

  const copy = async () => {
    if (!invite || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
    } catch {
      setError('Select the code above to copy it');
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" style={styles.back}>
        <Text style={styles.backTxt}>Main menu</Text>
      </Pressable>
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.kicker}>COLONY</Text>
        <Text style={styles.title}>{invite ? 'Invite a friend' : 'Play a friend'}</Text>
        <Text style={styles.intro}>
          {online
            ? 'Share a 6-character code. Both phones sign in anonymously. The round advances when you have both ended the turn. If you each pick a colony, pick different ones.'
            : local
              ? 'Share a 6-character code. You both play the turn. The round advances when you have both ended it. Supabase is not configured, so two tabs in this browser can play. Nothing is sent to a server.'
              : 'This device has no shared lobby. Open the web build and use two tabs, or set the Supabase URL and anon key in app/.env.'}
        </Text>
        {invite ? (
          <View style={[ui.panel, styles.card]}>
            <Text selectable style={styles.code}>{invite}</Text>
            <Pressable onPress={copy} accessibilityRole="button" style={({ pressed }) => [ui.btn, ui.btnPrimary, styles.action, pressed && ui.pressed]}>
              <Text style={ui.btnTxt}>{copied ? 'Copied' : 'Copy code'}</Text>
            </Pressable>
            <Text style={styles.status}>{waitingNote}</Text>
          </View>
        ) : (
          <View style={[ui.panel, styles.card]}>
            <Text style={styles.label}>Your colony</Text>
            <View style={styles.options}>
              {ROSTER.map((id) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: id === faction, disabled: !ready || busy }}
                  disabled={!ready || busy}
                  onPress={() => { setFaction(id); setPicked(true); }}
                  style={({ pressed }) => [styles.choice, id === faction && styles.chosen, pressed && ui.pressed]}>
                  <Text style={styles.choiceTxt}>{factions[id].name}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => void create()} disabled={!ready || busy} accessibilityRole="button" style={({ pressed }) => [ui.btn, ui.btnPrimary, styles.action, (!ready || busy) && ui.btnOff, pressed && ui.pressed]}>
              <Text style={ui.btnTxt}>{busy ? 'Connecting…' : 'Create invite'}</Text>
            </Pressable>
            <Text style={styles.label}>Have a code</Text>
            <TextInput
              value={joinCode}
              onChangeText={setJoinCode}
              editable={ready && !busy}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="AB2CD3"
              placeholderTextColor={MUTED}
              maxLength={8}
              accessibilityLabel="Invite code"
              style={styles.input}
            />
            <Pressable onPress={() => void join()} disabled={!ready || busy || joinCode.trim().length < 6} accessibilityRole="button" style={({ pressed }) => [ui.btn, styles.action, (!ready || busy || joinCode.trim().length < 6) && ui.btnOff, pressed && ui.pressed]}>
              <Text style={ui.btnTxt}>Join match</Text>
            </Pressable>
            {resume && (
              <Pressable onPress={resumeMatch} accessibilityRole="button" style={({ pressed }) => [ui.btn, styles.action, pressed && ui.pressed]}>
                <Text style={ui.btnTxt}>Resume last match</Text>
              </Pressable>
            )}
          </View>
        )}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Text style={styles.foot}>
          {online
            ? 'This match uses the Supabase lobby and turn log. The anon key stays in app/.env and is not part of the game.'
            : 'Two phones need EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in app/.env. The URL is noted in app/.env.example. Do not commit the key.'}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14100b' },
  wrap: { paddingHorizontal: 20, paddingBottom: 24, width: '100%', maxWidth: 480, alignSelf: 'center' },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginLeft: 16, marginBottom: 8 },
  backTxt: { color: GOLD, fontSize: 15, fontWeight: '700' },
  kicker: { color: GOLD, fontSize: 13, fontWeight: '800', letterSpacing: 3 },
  title: { color: INK, fontSize: 36, fontWeight: '900', marginVertical: 8 },
  intro: { color: MUTED, fontSize: 16, lineHeight: 23, marginBottom: 16 },
  card: { padding: 16, backgroundColor: PANEL },
  label: { color: INK, fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#2d241c', borderRadius: 9, borderWidth: 1, borderColor: '#6a5035' },
  chosen: { backgroundColor: '#58401f', borderColor: GOLD },
  choiceTxt: { color: INK, fontSize: 14, fontWeight: '700' },
  code: { color: GOLD, fontSize: 36, fontWeight: '900', letterSpacing: 6, textAlign: 'center', marginVertical: 8 },
  action: { minHeight: 48, marginTop: 12 },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1.5, borderColor: GOLD, color: INK, paddingHorizontal: 12, fontSize: 20, letterSpacing: 4, backgroundColor: '#1c1610' },
  status: { color: MUTED, fontSize: 14, marginTop: 12 },
  error: { color: '#ffac96', fontSize: 15, marginTop: 12 },
  foot: { color: MUTED, fontSize: 13, marginTop: 16, lineHeight: 18 },
});
