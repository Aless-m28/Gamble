import { useGameStore } from '../game/store';

/** Touche M : ouvre (ou referme) le plan du casino depuis n'importe où en jeu, comme le voyage rapide T. */
export function installMapHotkey(): void {
  const onKey = (e: KeyboardEvent) => {
    const isMapKey = e.code === 'KeyM' || e.key.toLowerCase() === 'm';
    if (!isMapKey) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    const store = useGameStore.getState();
    if (store.screen !== 'playing' || store.error) return;
    e.preventDefault();
    store.toggleFastTravel();
  };
  window.addEventListener('keydown', onKey);
}
