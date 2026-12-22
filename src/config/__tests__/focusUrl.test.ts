import { describe, expect, it } from 'vitest';
import { parseFocusSlot, parseFocusTable } from '../focusUrl';

describe('Phase 47 — ouverture directe d’une table par URL', () => {
  it('sans paramètre : aucun effet sur une visite normale', () => {
    expect(parseFocusTable('')).toBeNull();
    expect(parseFocusTable('?room=hall')).toBeNull();
    expect(parseFocusTable('?demo=slots')).toBeNull();
  });

  it('?table=poker et ?demo=table ouvrent la table de poker en vue de dessus', () => {
    expect(parseFocusTable('?table=poker')).toEqual({ tableId: 'pk-1', view: 'top' });
    expect(parseFocusTable('?demo=table')).toEqual({ tableId: 'pk-1', view: 'top' });
  });

  it('accepte les autres jeux, un identifiant direct et la vue siège', () => {
    expect(parseFocusTable('?table=roulette')).toEqual({ tableId: 'rl-1', view: 'top' });
    expect(parseFocusTable('?table=blackjack&view=seat')).toEqual({ tableId: 'bj-1', view: 'seat' });
    expect(parseFocusTable('?table=pk-2')).toEqual({ tableId: 'pk-2', view: 'top' });
    expect(parseFocusTable('?table=inconnue')).toBeNull();
  });

  it('?slot=classic-slots ou ?slot=1 ouvre une machine à sous', () => {
    expect(parseFocusSlot('')).toBeNull();
    expect(parseFocusSlot('?slot=classic-slots')).toBe('classic-slots');
    expect(parseFocusSlot('?slot=1')).toBe('classic-slots');
    expect(parseFocusSlot('?slot=0')).toBeNull();
    expect(parseFocusSlot('?slot=inconnue')).toBeNull();
  });
});
