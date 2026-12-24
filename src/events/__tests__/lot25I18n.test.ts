import { describe, expect, it } from 'vitest';
import { CASINO_EVENTS, FLASH_CHALLENGES } from '../casinoEvents';
import {
  GRAND_SOIR_BANNER_EN,
  GRAND_SOIR_BANNER_FR,
  nextGrandSoirText,
  nextGrandSoirTextEn,
} from '../../games/phase29/grandSoir';
import { hallMarqueeText } from '../../three/scenes/rooms/p32Decor';
import { L } from '../../polish/polish';

/**
 * Lot 25 — restes de traduction : en mode EN, les noms et bandeaux
 * d'événements et l'enseigne décorative du hall n'ont plus de français.
 */
describe('Lot 25 — événements traduits en anglais', () => {
  it('les trois événements du Cercle ont un nom et un résumé anglais', () => {
    for (const ev of CASINO_EVENTS) {
      expect(ev.nameEn.trim().length).toBeGreaterThan(1);
      expect(ev.summaryEn.trim().length).toBeGreaterThan(5);
      expect(ev.nameEn).not.toMatch(/éclair|Heure|Défi/i);
    }
    const flash = CASINO_EVENTS.find((e) => e.id === 'flash-challenge')!;
    expect(L('en', flash.name, flash.nameEn)).toBe('Flash Challenge');
    expect(L('fr', flash.name, flash.nameEn)).toBe('Défi éclair');
    const jackpot = CASINO_EVENTS.find((e) => e.id === 'jackpot-hour')!;
    expect(L('en', jackpot.name, jackpot.nameEn)).toBe('Jackpot Hour');
  });

  it('chaque Défi éclair a un titre et une description anglaises', () => {
    expect(FLASH_CHALLENGES.length).toBeGreaterThanOrEqual(3);
    for (const ch of FLASH_CHALLENGES) {
      expect(ch.titleEn.trim().length).toBeGreaterThan(2);
      expect(ch.descriptionEn.trim().length).toBeGreaterThan(8);
      expect(ch.titleEn).not.toBe(ch.title);
      expect(ch.descriptionEn).not.toBe(ch.description);
    }
    const first = FLASH_CHALLENGES[0]!;
    expect(L('en', first.title, first.titleEn)).toBe('Ten spins, go!');
    expect(L('fr', first.title, first.titleEn)).toBe('Dix tours, ça tourne');
  });

  it('le bandeau du Grand Soir est traduit, le français reste le défaut', () => {
    expect(GRAND_SOIR_BANNER_FR).toContain('LE GRAND SOIR');
    expect(GRAND_SOIR_BANNER_EN).toContain('THE GRAND SOIR');
    expect(GRAND_SOIR_BANNER_EN).not.toMatch(/CE SOIR|DÈS|lots doublés/);
    const evening = new Date(2026, 11, 24, 21, 0, 0);
    expect(nextGrandSoirText(evening)).toContain('En cours');
    expect(nextGrandSoirTextEn(evening)).toContain('On now');
    const morning = new Date(2026, 11, 24, 9, 0, 0);
    expect(nextGrandSoirText(morning)).toContain('Ce soir dès 20 h');
    expect(nextGrandSoirTextEn(morning)).toContain('Tonight from 8 pm');
    const night = new Date(2026, 11, 24, 23, 30, 0);
    expect(nextGrandSoirText(night)).toContain('Demain dès 20 h');
    expect(nextGrandSoirTextEn(night)).toContain('Tomorrow from 8 pm');
  });
});

describe('Lot 25 — enseigne décorative du hall', () => {
  it('affiche « EN DIRECT · LAS VEGAS » en français et « LIVE · LAS VEGAS » en anglais', () => {
    expect(hallMarqueeText('fr')).toBe('EN DIRECT · LAS VEGAS');
    expect(hallMarqueeText('en')).toBe('LIVE · LAS VEGAS');
  });
});
