import { describe, expect, it } from 'vitest';
import {
  avatarAccent, cardLabel, isOnlineRoom, jt, lerpAngle, planarDistance, rc, smoothFactor, uniquePresence,
} from '../onlineLogic';
import { useOnlineStore } from '../onlineStore';

describe('multijoueur entre amis (Phase 45) : logique cliente', () => {
  it('lisse les déplacements des avatars de façon indépendante du fps', () => {
    expect(smoothFactor(0, 10)).toBe(0);
    const at30 = 1 - (1 - smoothFactor(1 / 30, 10)) ** 3;
    const at120 = 1 - (1 - smoothFactor(1 / 120, 10)) ** 12;
    expect(Math.abs(at30 - at120)).toBeLessThan(0.01);
    expect(smoothFactor(1, 10)).toBeGreaterThan(0.5);
    expect(planarDistance(0, 0, 3, 4)).toBe(5);
    expect(uniquePresence([{ socketId: 'a' }, { socketId: 'b' }, { socketId: 'a' }]).length).toBe(2);
  });

  it('interpole les angles par le chemin le plus court', () => {
    const a = lerpAngle(3.0, -3.0, 0.5);
    expect(Math.abs(a)).toBeGreaterThan(3.0);
    expect(lerpAngle(0, Math.PI / 2, 0.5)).toBeCloseTo(Math.PI / 4, 5);
  });

  it('reconnaît les salles partageables et les accents d’avatar', () => {
    expect(isOnlineRoom('hall')).toBe(true);
    expect(isOnlineRoom('corridor')).toBe(true);
    expect(isOnlineRoom('inconnue')).toBe(false);
    expect(isOnlineRoom(null)).toBe(false);
    expect(avatarAccent('wolf')).toMatch(/^#/);
    expect(avatarAccent('inconnu')).toBe('#e7b64a');
    expect(cardLabel({ r: 'A', s: '♠' })).toBe('A♠');
    expect(rc(1234.5)).toContain('RC');
    expect(jt(1500).replace(/\s/g, ' ')).toBe('1 500 JT');
    expect(jt(10)).toBe('10 JT');
  });

  it('aucun serveur, aucun compte : les stubs historiques restent inertes', async () => {
    const store = useOnlineStore.getState();
    expect(store.configured).toBe(false);
    store.init();
    expect(useOnlineStore.getState().initialized).toBe(true);
    expect(useOnlineStore.getState().status).toBe('solo');
    expect(useOnlineStore.getState().profile).toBeNull();
    expect(useOnlineStore.getState().serverUrl).toBe('');
    const res = await useOnlineStore.getState().register('Alessio', 'secret123', 'wolf');
    expect(res.ok).toBe(false);
    const login = await useOnlineStore.getState().login('Alessio', 'secret123');
    expect(login.ok).toBe(false);
    const link = await useOnlineStore.getState().linkSolo(true);
    expect(link.ok).toBe(false);
    expect(useOnlineStore.getState().setServerUrl('https://exemple.com').ok).toBe(false);
    expect(useOnlineStore.getState().configured).toBe(false);
    expect(useOnlineStore.getState().serverUrl).toBe('');
    const spin = await useOnlineStore.getState().spin('classic-slots', 10);
    expect(spin.ok).toBe(false);
    const table = await useOnlineStore.getState().quickMatch('roulette');
    expect(table.ok).toBe(false);
    const lb = await useOnlineStore.getState().leaderboard('chips', 'poker');
    expect(lb.ok).toBe(false);
    expect(lb.rows).toEqual([]);
    const ack = await useOnlineStore.getState().emitAck<{ ok: boolean }>('presence:move', {});
    expect(ack.ok).toBe(false);
    expect(useOnlineStore.getState().presence).toEqual([]);
  });

  it('l’identité de table tient dans sessionStorage (propre à chaque onglet), sans compte', () => {
    useOnlineStore.getState().setIdentity('Alessio', 'wolf');
    const me = useOnlineStore.getState().me;
    expect(me.name).toBe('Alessio');
    expect(me.avatar).toBe('wolf');
    expect(me.id).toMatch(/^[a-zA-Z0-9_-]{6,64}$/);
    // Aucun stockage persistant global n'est utilisé quand localStorage existe.
    if (typeof localStorage !== 'undefined') expect(localStorage.length).toBe(0);
  });
});
