import { describe, expect, it } from 'vitest';
import {
  avatarAccent, cardLabel, isOnlineRoom, lerpAngle, normalizeServerUrl, planarDistance, rc, serverUrlFromEnv, smoothFactor, statusLabel, uniquePresence,
} from '../onlineLogic';
import { useOnlineStore } from '../onlineStore';

describe('multijoueur : logique cliente', () => {
  it('normalise l’URL du serveur configurée au build', () => {
    expect(serverUrlFromEnv(undefined)).toBe('');
    expect(serverUrlFromEnv('')).toBe('');
    expect(serverUrlFromEnv(' http://localhost:8787/ ')).toBe('http://localhost:8787');
    expect(serverUrlFromEnv('https://royale.example.com///')).toBe('https://royale.example.com');
    expect(serverUrlFromEnv('same-origin')).toBe(typeof window === 'undefined' ? '' : window.location.origin);
    expect(serverUrlFromEnv('same-origin/')).toBe(typeof window === 'undefined' ? '' : window.location.origin);
  });

  it('valide l’adresse de serveur saisie à l’exécution (https ou localhost uniquement)', () => {
    expect(normalizeServerUrl('https://royale-casino-server.onrender.com/')).toBe('https://royale-casino-server.onrender.com');
    expect(normalizeServerUrl(' http://localhost:8787/ ')).toBe('http://localhost:8787');
    expect(normalizeServerUrl('')).toBe('');
    expect(normalizeServerUrl('pas une url')).toBe('');
    expect(normalizeServerUrl('javascript:alert(1)')).toBe('');
    expect(normalizeServerUrl('ftp://exemple.com')).toBe('');
    expect(normalizeServerUrl('https://user:pass@exemple.com')).toBe('');
    expect(normalizeServerUrl(42)).toBe('');
  });

  it('affiche un indicateur clair hors ligne / solo ou en ligne', () => {
    expect(statusLabel('solo', 0, false)).toBe('Hors ligne · solo');
    expect(statusLabel('unreachable', 0, true)).toBe('Serveur injoignable · solo');
    expect(statusLabel('solo', 0, true)).toBe('Hors ligne · solo');
    expect(statusLabel('connecting', 0, true)).toBe('Connexion…');
    expect(statusLabel('online', 1, true)).toBe('En ligne · 1 joueur');
    expect(statusLabel('online', 3, true)).toBe('En ligne · 3 joueurs');
  });

  it('lisse les déplacements des avatars de façon indépendante du fps', () => {
    expect(smoothFactor(0, 10)).toBe(0);
    // 30 images/s et 120 images/s convergent vers la même fraction après 100 ms.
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
  });

  it('reste en solo quand aucun serveur n’est configuré (aucune régression)', async () => {
    const store = useOnlineStore.getState();
    expect(store.configured).toBe(false);
    store.init();
    expect(useOnlineStore.getState().initialized).toBe(true);
    expect(useOnlineStore.getState().status).toBe('solo');
    const res = await useOnlineStore.getState().register('Alessio', 'secret123', 'wolf');
    expect(res.ok).toBe(false);
    const login = await useOnlineStore.getState().login('Alessio', 'secret123');
    expect(login.ok).toBe(false);
    expect(useOnlineStore.getState().profile).toBeNull();
    const link = await useOnlineStore.getState().linkSolo(true);
    expect(link.ok).toBe(false);
    expect(useOnlineStore.getState().setServerUrl('javascript:alert(1)').ok).toBe(false);
    expect(useOnlineStore.getState().configured).toBe(false);
    expect(useOnlineStore.getState().serverUrl).toBe('');
    const spin = await useOnlineStore.getState().spin('classic-slots', 10);
    expect(spin.ok).toBe(false);
    const table = await useOnlineStore.getState().quickMatch('roulette');
    expect(table.ok).toBe(false);
  });
});
