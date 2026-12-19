import { describe, expect, it } from 'vitest';
import { ROOM_LIST } from '../../../data/rooms';
import { RoomBuildCache } from '../roomCache';

describe('cache de construction des salles', () => {
  it('construit une salle une seule fois et la réutilise à chaque entrée', () => {
    const cache = new RoomBuildCache<{ id: string }>();
    let builds = 0;
    const build = (id: string) => () => {
      builds += 1;
      return { id };
    };

    const first = cache.getOrBuild('astral', build('astral'));
    const second = cache.getOrBuild('astral', build('astral'));
    const third = cache.getOrBuild('astral', build('astral'));

    expect(builds).toBe(1);
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(cache.buildCount('astral')).toBe(1);
    expect(cache.has('astral')).toBe(true);
    expect(cache.size).toBe(1);
  });

  it('chaque salle a son entrée : 13 salles, 13 constructions, puis 0 reconstruction', () => {
    const cache = new RoomBuildCache<{ id: string }>();
    let builds = 0;
    const build = (id: string) => () => {
      builds += 1;
      return { id };
    };
    // Premier chargement : chaque salle est construite une fois.
    const firstPass = ROOM_LIST.map((room) => cache.getOrBuild(room.id, build(room.id)));
    expect(builds).toBe(ROOM_LIST.length);
    expect(cache.size).toBe(ROOM_LIST.length);

    // Entrées suivantes (passage de porte, téléportation, aller-retour) : rien n'est reconstruit.
    let moved = 0;
    for (let lap = 0; lap < 3; lap += 1) {
      for (const room of ROOM_LIST) {
        const group = cache.getOrBuild(room.id, build(room.id));
        const original = firstPass.find((entry) => entry.id === room.id);
        expect(group).toBe(original);
        if (lap > 0) moved += 1;
      }
    }
    expect(moved).toBeGreaterThan(0);
    expect(builds).toBe(ROOM_LIST.length);
    for (const room of ROOM_LIST) expect(cache.buildCount(room.id)).toBe(1);
  });

  it('sépare les salles et se vide proprement', () => {
    const cache = new RoomBuildCache<number>();
    expect(cache.getOrBuild('hall', () => 1)).toBe(1);
    expect(cache.getOrBuild('taverne', () => 2)).toBe(2);
    expect(cache.size).toBe(2);
    expect(cache.buildCount('hall')).toBe(1);
    expect(cache.buildCount('slots')).toBe(0);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.has('hall')).toBe(false);
    expect(cache.getOrBuild('hall', () => 3)).toBe(3);
    expect(cache.buildCount('hall')).toBe(1);
  });
});
