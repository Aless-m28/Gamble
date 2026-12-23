import { describe, expect, it } from 'vitest';
import { ROOM_LIST } from '../rooms';
import { ENTRANCE, ROOM_NUMBER, WINGS, WING_MAP, doorLabel, roomsOfWing, wingOfRoom, wingOfZone } from '../casinoPlan';

describe('Plan du bâtiment — ailes thématiques et portes numérotées', () => {
  it('les 24 salles sont réparties dans les ailes, chacune une seule fois', () => {
    const all = WINGS.flatMap((w) => roomsOfWing(w.id));
    expect(all.sort()).toEqual(ROOM_LIST.map((r) => r.id).sort());
    expect(new Set(all).size).toBe(ROOM_LIST.length);
    expect(roomsOfWing('entree')).toEqual(['hall']);
    expect(roomsOfWing('machines')).toEqual(expect.arrayContaining(['slots', 'neon80']));
    expect(roomsOfWing('tables')).toEqual(expect.arrayContaining(['blackjack', 'poker', 'roulette', 'craps', 'turf', 'cercle']));
    expect(roomsOfWing('saveurs')).toEqual(expect.arrayContaining(['bar', 'social', 'taverne', 'cabaret', 'lagoon']));
    expect(roomsOfWing('prestige')).toEqual(expect.arrayContaining(['astral', 'prestige', 'belvedere', 'vista', 'studio', 'highroller']));
  });

  it('chaque salle a un numéro de porte unique (01..24) et un libellé lisible', () => {
    const nums = ROOM_LIST.filter((r) => r.id !== 'hall').map((r) => ROOM_NUMBER[r.id]);
    expect(nums).toHaveLength(23);
    expect(new Set(nums).size).toBe(23);
    expect(nums.every((n) => /^\d{2}$/.test(n))).toBe(true);
    expect(ROOM_NUMBER.hall).toBe('HALL');
    for (const room of ROOM_LIST) {
      const label = doorLabel(room.id);
      expect(label).toContain(room.shortName.toUpperCase());
      if (room.id !== 'hall') expect(label).toContain(`N° ${ROOM_NUMBER[room.id]}`);
    }
  });

  it('les portes, le hall et le parvis sont cohérents avec la façade', () => {
    expect(wingOfZone('hall').id).toBe('entree');
    expect(wingOfZone('corridor').id).toBe('entree');
    expect(wingOfRoom('slots')).toBe(WING_MAP.machines);
    // L'entrée perce le mur sud du hall sans toucher le comptoir d'accueil (0, 20.3) ni la banque (13, 18.8).
    expect(ENTRANCE.z).toBe(22);
    expect(Math.abs(ENTRANCE.x - 13)).toBeGreaterThan(2.5);
    expect(ENTRANCE.parvisMinZ).toBe(22);
    expect(ENTRANCE.parvisMaxZ).toBeGreaterThan(ENTRANCE.parvisMinZ + 10);
  });
});
