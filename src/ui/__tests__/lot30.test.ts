import { describe, expect, it } from 'vitest';
declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
import {
  goToWarCasinoWar,
  startCasinoWarRound,
  surrenderCasinoWar,
  warDebugRig,
  type CasinoWarSettlement,
} from '../../games/casinoWar';
import { createRng } from '../../slots/rng';

const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/lot30.css'), 'utf8');
const main = fs.readFileSync(path.join(process.cwd(), 'src/main.tsx'), 'utf8');

describe('Lot 30 — Casino War : mise au point de l’égalité (?war=)', () => {
  it('lit uniquement tie, tie-win et tie-lose', () => {
    expect(warDebugRig('')).toBeNull();
    expect(warDebugRig('?war=abc')).toBeNull();
    const tie = warDebugRig('?war=tie');
    expect(tie?.first?.map((c) => c.rank)).toEqual(['8', '8']);
    expect(tie?.war).toBeUndefined();
    const win = warDebugRig('?war=tie-win');
    expect(win?.war?.map((c) => c.rank)).toEqual(['K', '5']);
    const lose = warDebugRig('?war=tie-lose');
    expect(lose?.war?.map((c) => c.rank)).toEqual(['5', 'K']);
  });

  it('force une égalité réelle puis l’Abandon rend la moitié de l’Ante', () => {
    const rig = warDebugRig('?war=tie');
    const started = startCasinoWarRound(createRng(1), { ante: 100, balance: 1000, rig: rig ?? undefined });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.state.stage).toBe('tie');
    expect(started.state.playerCards[0]?.rank).toBe(started.state.dealerCards[0]?.rank);
    const done = surrenderCasinoWar(started.state);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const s = done.state.settlement as CasinoWarSettlement;
    expect(s.result).toBe('surrender');
    expect(s.mainReturned).toBe(50);
    expect(done.state.balance).toBe(950);
  });

  it('force une bataille gagnée (joueur K, croupier 5) : +1 Ante nette', () => {
    const rig = warDebugRig('?war=tie-win');
    const started = startCasinoWarRound(createRng(2), { ante: 100, balance: 1000, rig: rig ?? undefined });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.state.stage).toBe('tie');
    const done = goToWarCasinoWar(started.state);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const s = done.state.settlement as CasinoWarSettlement;
    expect(done.state.decision).toBe('war');
    expect(s.result).toBe('win');
    expect(s.mainNet).toBe(100);
    expect(done.state.playerCards[1]?.rank).toBe('K');
    expect(done.state.dealerCards[1]?.rank).toBe('5');
    expect(done.state.balance).toBe(1100);
  });

  it('force une bataille perdue (joueur 5, croupier K) : perte de 2 Antes', () => {
    const rig = warDebugRig('?war=tie-lose');
    const started = startCasinoWarRound(createRng(3), { ante: 100, balance: 1000, rig: rig ?? undefined });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const done = goToWarCasinoWar(started.state);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const s = done.state.settlement as CasinoWarSettlement;
    expect(s.result).toBe('lose');
    expect(s.mainNet).toBe(-200);
    expect(done.state.playerCards[1]?.rank).toBe('5');
    expect(done.state.dealerCards[1]?.rank).toBe('K');
    expect(done.state.balance).toBe(800);
  });

  it('sans rig, le moteur reste aléatoire et inchangé', () => {
    const started = startCasinoWarRound(createRng(4), { ante: 100, balance: 1000 });
    expect(started.ok).toBe(true);
  });
});

describe('Lot 30 — CSS des panneaux et cibles tactiles', () => {
  it('lot30.css est importé après lot29.css', () => {
    expect(main.indexOf('./styles/lot30.css')).toBeGreaterThan(main.indexOf('./styles/lot29.css'));
  });

  it('fige le transform des cartes et centre les modales plein écran', () => {
    expect(css).toMatch(/\.modal__card[\s\S]*animation:\s*none\s*!important/);
    expect(css).toMatch(/transform:\s*none\s*!important/);
    expect(css).toMatch(/\.modal,\s*\n\s*\.p20-modal,\s*\n\s*\.prog-modal\s*\{[\s\S]*inset:\s*0\s*!important/);
    expect(css).toMatch(/max-height:\s*calc\(100dvh - 8px/);
    expect(css).toMatch(/\.prog-name-edit[\s\S]*min-height:\s*44px/);
  });

  it('en-tête Audio et overlay 2D à 44 px, sous-titre masqué en paysage', () => {
    expect(css).toMatch(/\.audio-panel \.audio-panel__head \.audio-mute[\s\S]*min-height:\s*44px\s*!important/);
    expect(css).toMatch(/\.p34-overlay \.p34-btn[\s\S]*min-height:\s*44px\s*!important/);
    expect(css).toMatch(/\.p35-card \.p34-sub\s*\{\s*display:\s*none\s*!important/);
  });
});
