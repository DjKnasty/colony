/**
 * Invite, join, and turn sync for Play a friend.
 * Two clients share one in-memory store (the stand-in for two browser tabs).
 */
import {
  FriendError, FriendMatch, INVITE_ALPHABET, kvTransport, memoryStore, normalizeInvite,
} from '../src/net/friend';
import { OnlineFriendSession, mockOnlineHub } from '../src/net/onlineFriend';
import {
  Layer, Simulation, groupAt, reachable, worldToJSONString,
} from '../src/sim';
import { GameController } from '../src/state/GameController';

function pair(seed = 1337) {
  const store = memoryStore();
  const hostTransport = kvTransport(store);
  const guestTransport = kvTransport(store);
  const code = hostTransport.create('red_ants', seed);
  const guest = FriendMatch.join(guestTransport, code, 'leafcutters');
  const host = FriendMatch.connect(hostTransport, code, 'col1');
  if (!host) throw new Error('host did not see the joined match');
  const resolve = (match: FriendMatch) => () => new Simulation(match.world).runTurn();
  return { code, host, guest, resolve };
}

describe('[friend invite]', () => {
  test('create returns a 6-character code from the lobby alphabet', () => {
    const code = kvTransport(memoryStore()).create('red_ants', 7);
    expect(code).toHaveLength(6);
    for (const ch of code) expect(INVITE_ALPHABET.includes(ch)).toBe(true);
  });

  test('normalize drops spaces and case', () => {
    expect(normalizeInvite(' ab2 cd3 ')).toBe('AB2CD3');
  });

  test('join accepts a lowercase spaced code and rejects a bad one', () => {
    const store = memoryStore();
    const host = kvTransport(store);
    const guest = kvTransport(store);
    const code = host.create('sugar_ants', 3);
    const messy = `${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`;
    const room = guest.join(messy);
    expect(room.status).toBe('active');
    expect(room.guestFaction).toBe('red_ants');
    expect(room.hostFaction).toBe('sugar_ants');
    expect(() => guest.join('ZZZZZZ')).toThrow(FriendError);
    expect(() => guest.join('ZZZZZZ')).toThrow('invalid invite code');
  });

  test('a second guest is refused, and the host faction is taken', () => {
    const store = memoryStore();
    const transport = kvTransport(store);
    const code = transport.create('red_ants', 1);
    transport.join(code, 'leafcutters');
    expect(() => transport.join(code, 'army_ants')).toThrow('lobby is full');
    const other = transport.create('bullet_ants', 2);
    expect(() => transport.join(other, 'bullet_ants')).toThrow('faction bullet_ants already taken');
  });
});

describe('[friend turns]', () => {
  test('an order shows up on the other client before the turn advances', async () => {
    const { host, guest, resolve } = pair();
    const fromMember = host.world.colonies.col1.living().find((m) => m.caste === 'worker')!;
    const from = { q: fromMember.q, r: fromMember.r, layer: fromMember.layer };
    const target = [...reachable(host.world, host.world.colonies.col1, from, 3).values()]
      .find((v) => v.cost === 1 && v.at.layer === Layer.SURFACE && groupAt(host.world.colonies.col1, v.at).length === 0);
    expect(target).toBeTruthy();
    const moved = await host.order('move_group', { from, to: target!.at }, resolve(host));
    expect(moved.ok).toBe(true);
    guest.catchUp(resolve(guest));
    expect(groupAt(guest.world.colonies.col1, from).length).toBe(0);
    expect(groupAt(guest.world.colonies.col1, target!.at).length).toBeGreaterThan(0);

    const research = await guest.order('set_research', { tech: 'pheromone_trails' }, resolve(guest));
    expect(research.ok).toBe(true);
    host.catchUp(resolve(host));
    expect(host.world.colonies.col2.research.current).toBe('pheromone_trails');
    expect(host.world.turn).toBe(1);
    expect(guest.world.turn).toBe(1);
  });

  test('one End Turn waits, the second End Turn advances both worlds together', async () => {
    const { host, guest, resolve } = pair();
    await host.order('set_research', { tech: 'brood_care' }, resolve(host));
    await host.end(resolve(host));
    expect(host.world.turn).toBe(1);
    expect(host.waiting).toBe(true);
    const rejected = await host.order('set_research', { tech: 'excavation' }, resolve(host));
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toBe('waiting for friend');

    guest.catchUp(resolve(guest));
    expect(guest.world.colonies.col1.research.current).toBe('brood_care');
    expect(guest.world.turn).toBe(1);
    await guest.order('set_research', { tech: 'pheromone_trails' }, resolve(guest));
    await guest.end(resolve(guest));
    expect(guest.world.turn).toBe(2);
    expect(guest.waiting).toBe(false);

    host.catchUp(resolve(host));
    expect(host.world.turn).toBe(2);
    expect(host.world.colonies.col2.research.current).toBe('pheromone_trails');
    expect(worldToJSONString(host.world)).toBe(worldToJSONString(guest.world));
  });

  test('two GameControllers share one store and one resolved turn', async () => {
    const store = memoryStore();
    const hostTransport = kvTransport(store);
    const guestTransport = kvTransport(store);
    const code = hostTransport.create('red_ants', 42);
    const guestMatch = FriendMatch.join(guestTransport, code, 'army_ants');
    const hostMatch = FriendMatch.connect(hostTransport, code, 'col1')!;
    const host = new GameController();
    const guest = new GameController();
    host.attachFriend(hostMatch);
    guest.attachFriend(guestMatch);

    expect((await host.order('set_research', { tech: 'excavation' })).ok).toBe(true);
    await guest.pullFriend();
    expect(guest.world.colonies.col1.research.current).toBe('excavation');
    await host.endTurn();
    expect(host.world.turn).toBe(1);
    expect(host.friendWaiting).toBe(true);
    await guest.pullFriend();
    await guest.endTurn();
    expect(guest.world.turn).toBe(2);
    await host.pullFriend();
    expect(host.world.turn).toBe(2);
    expect(host.friendWaiting).toBe(false);
    expect(worldToJSONString(host.world)).toBe(worldToJSONString(guest.world));
    host.stop();
    guest.stop();
  });
});

describe('[friend online]', () => {
  test('a bad invite and a third player are refused', async () => {
    const hub = mockOnlineHub();
    const host = hub.client();
    const opened = await OnlineFriendSession.host(host, 'red_ants');
    await expect(OnlineFriendSession.guest(hub.client(), 'ZZZZZZ')).rejects.toThrow('invalid invite code');
    await OnlineFriendSession.guest(hub.client(), opened.code, 'leafcutters');
    await expect(OnlineFriendSession.guest(hub.client(), opened.code, 'army_ants')).rejects.toThrow('lobby is full');
  });

  test('two mocked Supabase clients sync orders and advance only when both have ended', async () => {
    const hub = mockOnlineHub(() => 0.25);
    const hostSession = await OnlineFriendSession.host(hub.client(), 'red_ants');
    const guestSession = await OnlineFriendSession.guest(hub.client(), hostSession.code, 'leafcutters');
    const hostMatch = await hostSession.poll();
    const guestMatch = await guestSession.poll();
    expect(hostMatch).toBeTruthy();
    expect(guestMatch).toBeTruthy();
    expect(hostSession.code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    expect(hostMatch!.world.seed).toBe(guestMatch!.world.seed);
    expect(hostMatch!.seat).toBe('col1');
    expect(guestMatch!.seat).toBe('col2');

    const resolve = (match: FriendMatch) => () => new Simulation(match.world).runTurn();
    const research = await hostMatch!.order('set_research', { tech: 'excavation' }, resolve(hostMatch!));
    expect(research.ok).toBe(true);
    await guestMatch!.transport.refresh?.(guestMatch!.code);
    guestMatch!.catchUp(resolve(guestMatch!));
    expect(guestMatch!.world.colonies.col1.research.current).toBe('excavation');

    await hostMatch!.end(resolve(hostMatch!));
    expect(hostMatch!.world.turn).toBe(1);
    expect(hostMatch!.waiting).toBe(true);
    await guestMatch!.transport.refresh?.(guestMatch!.code);
    guestMatch!.catchUp(resolve(guestMatch!));
    expect(guestMatch!.world.turn).toBe(1);

    await guestMatch!.order('set_research', { tech: 'pheromone_trails' }, resolve(guestMatch!));
    await guestMatch!.end(resolve(guestMatch!));
    expect(guestMatch!.world.turn).toBe(2);
    await hostMatch!.transport.refresh?.(hostMatch!.code);
    hostMatch!.catchUp(resolve(hostMatch!));
    expect(hostMatch!.world.turn).toBe(2);
    expect(hostMatch!.world.colonies.col2.research.current).toBe('pheromone_trails');
    expect(worldToJSONString(hostMatch!.world)).toBe(worldToJSONString(guestMatch!.world));

    const host = new GameController();
    const guest = new GameController();
    const again = mockOnlineHub();
    const againHost = await OnlineFriendSession.host(again.client(), 'sugar_ants');
    const againGuest = await OnlineFriendSession.guest(again.client(), againHost.code, 'army_ants');
    const againHostMatch = await againHost.poll();
    const againGuestMatch = await againGuest.poll();
    host.attachFriend(againHostMatch!);
    guest.attachFriend(againGuestMatch!);
    expect((await host.order('set_research', { tech: 'brood_care' })).ok).toBe(true);
    await guest.pullFriend();
    expect(guest.world.colonies.col1.research.current).toBe('brood_care');
    await host.endTurn();
    expect(host.world.turn).toBe(1);
    expect(host.friendWaiting).toBe(true);
    await guest.pullFriend();
    expect(guest.world.turn).toBe(1);
    await guest.endTurn();
    expect(guest.world.turn).toBe(2);
    await host.pullFriend();
    expect(host.world.turn).toBe(2);
    expect(host.friendWaiting).toBe(false);
    expect(worldToJSONString(host.world)).toBe(worldToJSONString(guest.world));
    host.stop();
    guest.stop();
  });
});
