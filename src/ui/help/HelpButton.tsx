import { audio } from '../../audio';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import UiIcon from '../icons/UiIcon';
import type { HelpContext, HelpId } from './helpContent';
import { useHelpStore } from './helpStore';

interface HelpButtonProps {
  id: HelpId;
  /** Contexte local (ex. phase d'un jeu géré par useState). */
  ctx?: Partial<HelpContext>;
  /** Attribut data-help pour cibler le bouton dans une étape de salle. */
  dataHelp?: string;
  className?: string;
}

/** Phase 27 — mini bouton d'aide compact, présent dans chaque jeu et chaque salle. */
export default function HelpButton({ id, ctx, dataHelp, className = '' }: HelpButtonProps) {
  const lang = usePolish((s) => s.lang);
  const open = useHelpStore((s) => s.open);
  const active = useHelpStore((s) => s.helpId === id);
  return (
    <button
      type="button"
      className={`help-btn${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
      data-help={dataHelp ?? 'help'}
      data-help-id={id}
      aria-label={L(lang, 'Comment jouer : ouvrir l’aide en direct', 'How to play: open live help')}
      aria-haspopup="dialog"
      aria-expanded={active}
      title={L(lang, 'Comment jouer ?', 'How to play?')}
      onClick={(e) => {
        e.stopPropagation();
        audio.unlock();
        audio.click();
        open(id, ctx);
      }}
    >
      <UiIcon name="help" />
      <span className="help-btn__label">{L(lang, 'Aide', 'Help')}</span>
    </button>
  );
}
