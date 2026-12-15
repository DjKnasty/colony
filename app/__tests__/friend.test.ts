/**
 * Invite, join, and turn sync for Play a friend.
 * Two clients share one in-memory store (the stand-in for two browser tabs).
 */
import {
  FriendError, FriendMatch, INVITE_ALPHABET, kvTransport, memoryStore, normalizeInvite,
} from '../src/net/friend';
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
  test('an order shows up on the other client before the turn advances', () => {
    const { host, guest, resolve } = pair();
    const fromMember = host.world.colonies.col1.living().find((m) => m.caste === 'worker')!;
    const from = { q: fromMember.q, r: fromMember.r, layer: fromMember.layer };
    const target = [...reachable(host.world, host.world.colonies.col1, from, 3).values()]
      .find((v) => v.cost === 1 && v.at.layer === Layer.SURFACE && groupAt(host.world.colonies.col1, v.at).length === 0);
    expect(target).toBeTruthy();
    const moved = host.order('move_group', { from, to: target!.at }, resolve(host));
    expect(moved.ok).toBe(true);
    guest.catchUp(resolve(guest));
    expect(groupAt(guest.world.colonies.col1, from).length).toBe(0);
    expect(groupAt(guest.world.colonies.col1, target!.at).length).toBeGreaterThan(0);

    const research = guest.order('set_research', { tech: 'pheromone_trails' }, resolve(guest));
    expect(research.ok).toBe(true);
    host.catchUp(resolve(host));
    expect(host.world.colonies.col2.research.current).toBe('pheromone_trails');
    expect(host.world.turn).toBe(1);
    expect(guest.world.turn).toBe(1);
  });

  test('one End Turn waits, the second End Turn advances both worlds together', () => {
    const { host, guest, resolve } = pair();
    host.order('set_research', { tech: 'brood_care' }, resolve(host));
    host.end(resolve(host));
    expect(host.world.turn).toBe(1);
    expect(host.waiting).toBe(true);
    const rejected = host.order('set_research', { tech: 'excavation' }, resolve(host));
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toBe('waiting for friend');

    guest.catchUp(resolve(guest));
    expect(guest.world.colonies.col1.research.current).toBe('brood_care');
    expect(guest.world.turn).toBe(1);
    guest.order('set_research', { tech: 'pheromone_trails' }, resolve(guest));
    guest.end(resolve(guest));
    expect(guest.world.turn).toBe(2);
    expect(guest.waiting).toBe(false);

    host.catchUp(resolve(host));
    expect(host.world.turn).toBe(2);
    expect(host.world.colonies.col2.research.current).toBe('pheromone_trails');
    expect(worldToJSONString(host.world)).toBe(worldToJSONString(guest.world));
  });

  test('two GameControllers share one store and one resolved turn', () => {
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

    expect(host.order('set_research', { tech: 'excavation' }).ok).toBe(true);
    guest.pullFriend();
    expect(guest.world.colonies.col1.research.current).toBe('excavation');
    host.endTurn();
    expect(host.world.turn).toBe(1);
    expect(host.friendWaiting).toBe(true);
    guest.pullFriend();
    guest.endTurn();
    expect(guest.world.turn).toBe(2);
    host.pullFriend();
    expect(host.world.turn).toBe(2);
    expect(host.friendWaiting).toBe(false);
    expect(worldToJSONString(host.world)).toBe(worldToJSONString(guest.world));
    host.stop();
    guest.stop();
  });
});
