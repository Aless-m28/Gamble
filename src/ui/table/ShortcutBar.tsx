import { usePolish } from '../../polish/polishStore';
import { L } from '../../polish/polish';
import { reminderShortcuts, shortcutKeysLabel, type QuickHelpId } from './tableHelp';

/** Petit rappel permanent des raccourcis de la table (Phase 40). */
export default function ShortcutBar({ id, max = 4 }: { id: QuickHelpId; max?: number }) {
  const lang = usePolish((s) => s.lang);
  const items = reminderShortcuts(id, max);
  return (
    <div className="t40-shortcuts" role="note" aria-label={L(lang, 'Raccourcis clavier', 'Keyboard shortcuts')} data-testid="shortcut-bar">
      {items.map((sc) => (
        <span key={sc.fr} className="t40-shortcuts__item">
          <kbd className="t3d__kbd">{shortcutKeysLabel(sc)}</kbd>
          {L(lang, sc.fr, sc.en)}
        </span>
      ))}
    </div>
  );
}
