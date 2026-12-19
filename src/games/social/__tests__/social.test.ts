import { describe, expect, it } from 'vitest';
import {
  acceptFriendRequest, addSpectator, aggregateBoard, boardRangeStart, canJoinFriendRoom, createInvite, defaultChatGuard,
  EMOTE_WHEEL, friendCodeFor, isFriendCode, isReplayCode, makeReaction, makeReplay, meta3DLook,
  moderateMessage, nextStepIndex, parseSlashCommand, presenceFromLobby, presenceLabel, refuseFriendRequest, removeFriend,
  removeSpectator, replayCode, respondInvite, sanitizeFriends, sendFriendRequest, stepAt, stepDurationMs, tableFelt3D,
  type Friend, type TableInvite,
} from '../social';
import { defaultSocial, loadSocial, sanitizeSocial, saveSocial, SOCIAL_STORAGE_KEY } from '../socialStore';

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);
const friend = (name: string, patch: Partial<Friend> = {}): Friend => ({ id: `f-${friendCodeFor(name)}`, name, code: friendCodeFor(name), status: 'offline', tableId: null, since: NOW, ...patch });

describe('amis', () => {
  it('code d’ami déterministe, partageable et validé', () => {
    expect(friendCodeFor('LeaRoyale')).toHaveLength(6);
    expect(friendCodeFor('LeaRoyale')).toBe(friendCodeFor('LeaRoyale'));
    expect(isFriendCode(friendCodeFor('LeaRoyale'))).toBe(true);
    expect(isFriendCode('abc')).toBe(false);
    expect(isFriendCode('IIIIII')).toBe(false);
    expect(friendCodeFor('Zoé Rouleaux')).not.toBe(friendCodeFor('LeaRoyale'));
  });
  it('demande par pseudo ou code, refus des doublons et de soi-même', () => {
    const base = sanitizeFriends(null, 'LeaRoyale');
    const r1 = sendFriendRequest(base, { name: 'Zoé Rouleaux', myName: 'LeaRoyale' }, NOW);
    expect(r1.ok).toBe(true);
    expect(r1.state.requests).toHaveLength(1);
    expect(r1.state.requests[0]!.direction).toBe('sent');
    expect(sendFriendRequest(r1.state, { name: 'Zoé Rouleaux', myName: 'LeaRoyale' }, NOW).ok).toBe(false);
    expect(sendFriendRequest(base, { name: 'LeaRoyale', myName: 'LeaRoyale' }, NOW).ok).toBe(false);
    expect(sendFriendRequest(base, { code: base.myCode, myName: 'LeaRoyale' }, NOW).ok).toBe(false);
    expect(sendFriendRequest(base, { code: 'zz', myName: 'LeaRoyale' }, NOW).ok).toBe(false);
    expect(sendFriendRequest(base, { code: friendCodeFor('Marco Slots'), myName: 'LeaRoyale' }, NOW).ok).toBe(true);
  });
  it('accepter, refuser, supprimer', () => {
    const base = sanitizeFriends(null, 'LeaRoyale');
    const r = sendFriendRequest(base, { name: 'Zoé Rouleaux', myName: 'LeaRoyale' }, NOW);
    const reqId = r.state.requests[0]!.id;
    const refused = refuseFriendRequest(r.state, reqId);
    expect(refused.ok).toBe(true);
    expect(refused.state.requests).toHaveLength(0);
    expect(refuseFriendRequest(r.state, 'inconnu').ok).toBe(false);
    const acc = acceptFriendRequest(r.state, reqId, NOW);
    expect(acc.ok).toBe(true);
    expect(acc.state.friends).toHaveLength(1);
    expect(acc.state.friends[0]!.status).toBe('offline');
    expect(acc.state.requests).toHaveLength(0);
    expect(sendFriendRequest(acc.state, { name: 'Zoé Rouleaux', myName: 'LeaRoyale' }, NOW).ok).toBe(false);
    expect(removeFriend(acc.state, acc.state.friends[0]!.id).state.friends).toHaveLength(0);
    expect(removeFriend(acc.state, 'x').ok).toBe(false);
  });
  it('présence et « rejoindre la salle »', () => {
    expect(presenceFromLobby(false, true)).toBe('offline');
    expect(presenceFromLobby(true, false)).toBe('online');
    expect(presenceFromLobby(true, true, 'poker')).toBe('room');
    expect(presenceLabel(friend('A', { status: 'room', room: 'poker' }))).toContain('poker');
    expect(canJoinFriendRoom(friend('A', { status: 'room', room: 'poker' }))).toEqual({ ok: true, room: 'poker' });
    expect(canJoinFriendRoom(friend('A', { status: 'online' })).ok).toBe(false);
    expect(canJoinFriendRoom(friend('A', { status: 'offline' })).ok).toBe(false);
  });
  it('assainit les données corrompues', () => {
    const s = sanitizeFriends({ myCode: 'bad', friends: [{ name: 'Zoé', code: 'abc234', status: 'room', room: 'slots' }, null, { name: 12 }], requests: [{ fromName: 'X', fromCode: 'ABC234', at: 'x' }] }, 'LeaRoyale');
    expect(s.myCode).toBe(friendCodeFor('LeaRoyale'));
    expect(s.friends).toHaveLength(1);
    expect(s.friends[0]!.status).toBe('room');
    expect(s.requests).toHaveLength(1);
  });
});

describe('invitations de table privée', () => {
  it('crée un code de table et répond (accepter / refuser, une seule fois)', () => {
    const inv = createInvite({ fromName: 'LeaRoyale', fromCode: friendCodeFor('LeaRoyale'), friend: { name: 'Zoé Rouleaux', code: friendCodeFor('Zoé Rouleaux') }, game: 'poker', code: 'ABC234' }, NOW);
    expect(inv.status).toBe('pending');
    expect(inv.tableCode).toBe('ABC234');
    expect(inv.game).toBe('poker');
    const auto = createInvite({ fromName: 'LeaRoyale', fromCode: friendCodeFor('LeaRoyale'), friend: { name: 'Zoé Rouleaux', code: friendCodeFor('Zoé Rouleaux') } }, NOW);
    expect(auto.tableCode).toMatch(/^[A-Z0-9]{6}$/);
    const list: TableInvite[] = [inv];
    const acc = respondInvite(list, inv.id, true);
    expect(acc.ok).toBe(true);
    expect(acc.invite?.status).toBe('accepted');
    expect(acc.invites[0]!.status).toBe('accepted');
    expect(respondInvite(acc.invites, inv.id, false).ok).toBe(false);
    expect(respondInvite(list, inv.id, false).invite?.status).toBe('refused');
    expect(respondInvite(list, 'inconnu', true).ok).toBe(false);
  });
});

describe('chat : anti-spam, émotes, commandes', () => {
  it('modération et anti-spam', () => {
    const g = defaultChatGuard();
    expect(moderateMessage('  ', g, NOW).ok).toBe(false);
    expect(moderateMessage('x'.repeat(200), g, NOW).ok).toBe(false);
    expect(moderateMessage('viens sur https://exemple.com', g, NOW).ok).toBe(false);
    const m1 = moderateMessage('  Bonne   chance ! ', g, NOW);
    expect(m1.ok).toBe(true);
    expect(m1.text).toBe('Bonne chance !');
    expect(moderateMessage('Salut', m1.guard, NOW + 200).ok).toBe(false);
    expect(moderateMessage('Bonne chance !', m1.guard, NOW + 1000).ok).toBe(false);
    expect(moderateMessage('Salut', m1.guard, NOW + 1000).ok).toBe(true);
    expect(moderateMessage('Bonne chance !', m1.guard, NOW + 9000).ok).toBe(true);
  });
  it('roue d’émotes et réactions rapides', () => {
    expect(EMOTE_WHEEL.length).toBeGreaterThanOrEqual(12);
    expect(EMOTE_WHEEL).toContain('🔥');
    const rx = makeReaction('🔥', 'LeaRoyale', NOW);
    expect(rx.emoji).toBe('🔥');
    expect(rx.x).toBeGreaterThanOrEqual(10);
    expect(rx.x).toBeLessThanOrEqual(90);
    expect(makeReaction('inconnu', 'LeaRoyale', NOW).emoji).toBe('👍');
  });
  it('commandes simples /amis, /inviter, /table', () => {
    expect(parseSlashCommand('/amis')).toEqual({ kind: 'friends' });
    expect(parseSlashCommand('/inviter Zoé')).toEqual({ kind: 'invite', target: 'Zoé' });
    expect(parseSlashCommand('/inviter')).toEqual({ kind: 'invite', target: '' });
    expect(parseSlashCommand('/table')).toEqual({ kind: 'table', game: 'poker' });
    expect(parseSlashCommand('/table blackjack')).toEqual({ kind: 'table', game: 'blackjack' });
    expect(parseSlashCommand('/table roulette')).toEqual({ kind: 'table', game: 'roulette' });
    expect(parseSlashCommand('/table inconnu')).toEqual({ kind: 'table', game: 'poker' });
    expect(parseSlashCommand('Bonjour')).toEqual({ kind: 'text', text: 'Bonjour' });
  });
});

describe('spectateurs', () => {
  it('ajout, doublons, limite et retrait', () => {
    let list: ReturnType<typeof addSpectator>['spectators'] = [];
    const a = addSpectator(list, 'Zoé', NOW);
    expect(a.ok).toBe(true);
    expect(a.spectators).toHaveLength(1);
    list = a.spectators;
    expect(addSpectator(list, 'Zoé', NOW).ok).toBe(false);
    expect(addSpectator(list, 'x', NOW).ok).toBe(false);
    for (let i = 0; i < 11; i++) list = addSpectator(list, `Spec${i}`, NOW).spectators;
    expect(list).toHaveLength(12);
    expect(addSpectator(list, 'Trop', NOW).ok).toBe(false);
    const rm = removeSpectator(list, list[0]!.id);
    expect(rm.ok).toBe(true);
    expect(rm.spectators).toHaveLength(11);
    expect(removeSpectator(list, 'inconnu').ok).toBe(false);
  });
});

describe('classements par salle et par jeu', () => {
  const entries = [
    { at: NOW, room: 'slots', game: 'slots', name: 'LeaRoyale', bet: 100, win: 350 },
    { at: NOW - 3600_000, room: 'slots', game: 'slots', name: 'Zoé', bet: 100, win: 600 },
    { at: NOW - 3600_000, room: 'roulette', game: 'roulette', name: 'LeaRoyale', bet: 50, win: 150 },
    { at: NOW - 8 * 86400_000, room: 'slots', game: 'slots', name: 'Marco', bet: 100, win: 4000 },
    { at: Date.UTC(2026, 9, 1), room: 'slots', game: 'slots', name: 'Ancien', bet: 10, win: 999 },
  ];
  it('filtres jour / semaine / saison, salle et jeu', () => {
    expect(boardRangeStart('day', NOW)).toBeLessThanOrEqual(NOW);
    expect(boardRangeStart('week', NOW)).toBeLessThanOrEqual(NOW);
    expect(boardRangeStart('season', NOW)).toBe(Date.UTC(2026, 10, 1));
    const slotsDay = aggregateBoard(entries, { room: 'slots', game: 'slots', range: 'day', now: NOW });
    expect(slotsDay.map((r) => r.name)).toEqual(['Zoé', 'LeaRoyale']);
    expect(slotsDay[0]!.score).toBe(500);
    expect(slotsDay[1]!.rank).toBe(2);
    const slotsSeason = aggregateBoard(entries, { room: 'slots', game: 'slots', range: 'season', now: NOW });
    expect(slotsSeason.map((r) => r.name)).toContain('Marco');
    expect(slotsSeason.map((r) => r.name)).not.toContain('Ancien');
    const allRooms = aggregateBoard(entries, { room: 'toutes', game: 'tous', range: 'day', now: NOW });
    expect(allRooms.find((r) => r.name === 'LeaRoyale')?.score).toBe(350);
    const roulette = aggregateBoard(entries, { room: 'toutes', game: 'roulette', range: 'day', now: NOW });
    expect(roulette).toHaveLength(1);
    expect(roulette[0]!.name).toBe('LeaRoyale');
    expect(aggregateBoard(entries, { room: 'slots', game: 'slots', range: 'day', now: NOW, limit: 1 })).toHaveLength(1);
  });
});

describe('replay des coups', () => {
  const base = makeReplay({ game: 'roulette', player: 'LeaRoyale', bet: 50, win: 100, at: NOW, steps: [
    { label: 'Mise', detail: '50 RC sur rouge' }, { label: 'Lancer', detail: 'La roue tourne' }, { label: 'Résultat', detail: 'Rouge 17', pot: 50, win: 100 },
  ] });
  it('enregistre les étapes et les borne', () => {
    expect(base.steps).toHaveLength(3);
    expect(base.steps[2]!.index).toBe(2);
    expect(base.steps[2]!.win).toBe(100);
    expect(base.id).toMatch(/^rp-roulette-/);
    const long = makeReplay({ game: 'poker', player: 'X', bet: 10, win: 0, steps: Array.from({ length: 60 }, (_, i) => ({ label: `S${i}`, detail: 'd' })) }, NOW);
    expect(long.steps).toHaveLength(40);
    expect(['roulette', 'blackjack', 'poker', 'craps']).toContain(long.game);
  });
  it('code de replay partageable avec somme de contrôle', () => {
    const c = replayCode(base);
    expect(isReplayCode(c)).toBe(true);
    expect(isReplayCode(c.slice(0, -1) + '0')).toBe(false);
    expect(isReplayCode('n’importe quoi')).toBe(false);
    expect(isReplayCode('')).toBe(false);
  });
  it('lecture étape par étape et vitesses', () => {
    expect(stepAt(base, 0)?.label).toBe('Mise');
    expect(stepAt(base, 2)?.label).toBe('Résultat');
    expect(stepAt(base, 99)?.index).toBe(2);
    expect(stepAt(base, -5)?.index).toBe(0);
    expect(nextStepIndex(0, 3, 1)).toBe(1);
    expect(nextStepIndex(2, 3, 1)).toBe(2);
    expect(nextStepIndex(0, 3, -1)).toBe(0);
    expect(stepDurationMs(1)).toBe(1400);
    expect(stepDurationMs(2)).toBe(700);
    expect(stepDurationMs(0.5)).toBe(2800);
    expect(stepDurationMs(99)).toBe(1400);
  });
});

describe('objets méta en 3D', () => {
  it('tapis, émote et effet du joueur', () => {
    expect(tableFelt3D('table-ocean')).toBe('#0d3a66');
    expect(tableFelt3D('ocean')).toBe('#0d3a66');
    expect(tableFelt3D('inconnu')).toBe('#0f5a38');
    const look = meta3DLook({ table: 'table-galaxy', effect: 'victory-tempest', emote: '🔥', name: 'LeaRoyale' });
    expect(look).toEqual({ felt: '#1e1a52', effect: 'tempest', emote: '🔥', name: 'LeaRoyale' });
    expect(meta3DLook({ effect: 'or', emote: 'x', name: 'abcdefghijklmnopqrstuvwxyz' })).toEqual({ felt: '#0f5a38', effect: 'none', emote: '😀', name: 'abcdefghijklmnop' });
    expect(meta3DLook({ table: 'table-sunset', effect: 'royal' }).effect).toBe('royal');
    expect(meta3DLook({ table: 'table-gold', effect: 'gold' }).effect).toBe('gold');
  });
});

describe('sauvegarde sociale locale', () => {
  it('assainit et persiste', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const clean = sanitizeSocial({ tableCode: 'bad code', invites: [{ id: 'i1', tableCode: 'ABC234', game: 'poker', at: 5, status: 'pending', fromName: 'Zoé', toName: 'Lea' }], replays: [{ id: 'r1', game: 'craps', steps: [{ label: 'Lancer', detail: '7' }], at: 2, bet: 10, win: 20 }], spectators: [{ id: 's1', name: 'Zoé', since: 1 }, null] }, 'LeaRoyale');
    expect(clean.tableCode).toBeNull();
    expect(clean.invites).toHaveLength(1);
    expect(clean.replays[0]!.game).toBe('craps');
    expect(clean.spectators).toHaveLength(1);
    expect(sanitizeSocial(null, 'LeaRoyale').friends.myCode).toBe(friendCodeFor('LeaRoyale'));
    saveSocial(storage, clean);
    expect(mem.has(SOCIAL_STORAGE_KEY)).toBe(true);
    expect(loadSocial(storage, 'LeaRoyale').invites[0]!.tableCode).toBe('ABC234');
    expect(loadSocial(null, 'LeaRoyale')).toEqual(defaultSocial('LeaRoyale'));
    expect(defaultSocial('Lea').friends.friends).toEqual([]);
  });
});
