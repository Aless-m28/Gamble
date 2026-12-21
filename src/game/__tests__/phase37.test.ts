import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../store';
import { useTableStore } from '../../games/tableStore';

describe('Phase 37 — voyage rapide (touche T / bouton HUD)', () => {
  beforeEach(() => {
    useGameStore.setState({ screen: 'playing', panel: null, paused: false, mapOrigin: 'direct' });
  });

  it('toggleFastTravel ouvre le plan (pause) puis le referme au second appel', () => {
    useGameStore.getState().toggleFastTravel();
    let s = useGameStore.getState();
    expect(s.panel).toBe('map');
    expect(s.paused).toBe(true);
    expect(s.mapOrigin).toBe('direct');
    s.toggleFastTravel();
    s = useGameStore.getState();
    expect(s.panel).toBeNull();
    expect(s.paused).toBe(false);
  });

  it('toggleFastTravel ouvre le voyage rapide depuis n’importe quel panneau (ex. pause)', () => {
    useGameStore.getState().openPanel('pause');
    useGameStore.getState().toggleFastTravel();
    const s = useGameStore.getState();
    expect(s.panel).toBe('map');
    expect(s.mapOrigin).toBe('direct');
  });

  it('ouvert depuis le menu pause, le plan revient à la pause ; ouvert directement, il revient au jeu', () => {
    useGameStore.getState().openPanel('pause');
    useGameStore.getState().openPanel('map');
    let s = useGameStore.getState();
    expect(s.mapOrigin).toBe('pause');
    expect(s.paused).toBe(true);
    // Fermeture directe (Échap / bouton) : le jeu reprend.
    s.closePanel();
    s = useGameStore.getState();
    expect(s.panel).toBeNull();
    expect(s.paused).toBe(false);
    s.openPanel('map');
    s = useGameStore.getState();
    expect(s.mapOrigin).toBe('direct');
    expect(s.panel).toBe('map');
  });

  it('openPanel(map) depuis le jeu (sans pause) est une ouverture directe', () => {
    useGameStore.getState().openPanel('map');
    const s = useGameStore.getState();
    expect(s.panel).toBe('map');
    expect(s.paused).toBe(true);
    expect(s.mapOrigin).toBe('direct');
  });
});

describe('Phase 37 — caméra vue de dessus par défaut', () => {
  it('la vue de dessus est le défaut et la bascule fonctionne', () => {
    const store = useTableStore.getState();
    expect(store.cameraView).toBe('top');
    store.toggleCameraView();
    expect(useTableStore.getState().cameraView).toBe('seat');
    useTableStore.getState().toggleCameraView();
    expect(useTableStore.getState().cameraView).toBe('top');
  });
});
