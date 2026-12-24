// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BJ_RESULT_MS, POKER_HANDOVER_MS } from '../p2p/hostEngine';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

describe('Lot 14 — table entre amis : connexion, disposition, résultat, mobile', () => {
  it('connexion invité : 3 essais automatiques de 14 s, aide, bouton Réessayer et code long', () => {
    const tr = src('src/net/p2p/transport.ts');
    expect(tr).toContain('opts.attempts ?? 3');
    expect(tr).toContain('opts.attemptTimeoutMs ?? 14000');
    expect(tr).toContain('onAttempt');
    expect(tr).toContain('peer-unavailable');
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain('connectAttempts: 3');
    expect(store).toContain('onAttempt');
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('data-testid="p2p-retry"');
    expect(lobby).toContain('data-testid="p2p-connect-help"');
    expect(lobby).toContain('code d’invitation long');
    expect(lobby).toContain('Math.round((attempts * 14');
  });

  it('cartes et jetons de la table entre amis sont posés directement à leur place finale', () => {
    const poker = src('src/three/online/OnlinePokerScene.ts');
    expect(poker).toContain('rebuildBetChips');
    expect(poker).toContain('phase: \'stay\'');
    expect(poker).toContain('phase: \'idle\'');
    // Plus de distribution ni de vol de jetons dépendants du temps de la scène.
    expect(poker).not.toContain('pushBetChips');
    expect(poker).not.toContain('phase: \'fly\'');
    const stage = src('src/three/online/pokerSceneStage.ts');
    expect(stage).toContain('chairSpot(slot)');
    expect(stage).toContain('buildChairs');
    const layout = src('src/three/online/pokerTableLayout.ts');
    expect(layout).toContain('CHAIR_OFFSET = 0.46');
    expect(layout).toContain('POKER_SELF_CARD_Z');
    expect(layout).toContain('POKER_BOARD_Z');
    expect(layout).toContain('POKER_POT_Z');
    expect(layout).toContain('POKER_BET_SPOTS');
  });

  it('le résultat sort de la scène 3D, avec Rejouer et Copier le lien', () => {
    const poker = src('src/ui/online/Poker3DTable.tsx');
    const bj = src('src/ui/online/Blackjack3DTable.tsx');
    for (const ui of [poker, bj]) {
      expect(ui).not.toContain('p3d__result--anchored');
      expect(ui).toContain('online-result-panel');
      expect(ui).toContain('copyInviteLink');
      expect(ui).toContain('table:replay');
    }
    expect(poker).toContain('p2p-poker-copy-link');
    expect(bj).toContain('p2p-bj-copy-link');
    // Le résultat est rendu après la fermeture de la scène 3D (donc hors .p3d__stage).
    expect(poker).toContain('p3d__stage-');
    expect(poker).toMatch(/<\/div>\s*\n\s*\{canReplay && result && \(/);
    expect(bj).toMatch(/<\/div>\s*\n\s*\{phase === 'result' && \(/);
  });

  it('les minuteurs de fin laissent le temps de cliquer Rejouer (12 s)', () => {
    expect(POKER_HANDOVER_MS).toBeGreaterThanOrEqual(12000);
    expect(BJ_RESULT_MS).toBeGreaterThanOrEqual(12000);
  });

  it('mobile : table pleine largeur, boutons visibles, aucun scroll horizontal', () => {
    const css = src('src/styles/poker3d.css');
    expect(css).toContain('width: 100vw');
    expect(css).toContain('height: min(44vh, 275px)');
    expect(css).toContain('max-height: 520px');
    expect(css).toContain('max-width: 560px');
    expect(css).toContain('.p3d__bet-tag');
    expect(css).toContain('.online-result-panel');
  });
});
