import { audio } from '../audio';
import { L, type Lang } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

/**
 * Lot 24 — bascule FR/EN toujours accessible (hall, salles, tables solo, tables
 * entre amis). Le choix est mémorisé sur l'appareil par le magasin Polish.
 */
export default function LangToggle() {
  const lang = usePolish((s) => s.lang);
  const pick = (next: Lang) => {
    if (next === lang) return;
    audio.click();
    usePolish.getState().setLang(next);
  };
  return (
    <div
      className="lang-toggle"
      role="group"
      aria-label={L(lang, 'Langue de l’interface', 'Interface language')}
      data-testid="lang-toggle"
    >
      {(['fr', 'en'] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          className={`lang-toggle__btn${lang === l ? ' lang-toggle__btn--on' : ''}`}
          data-testid={`lang-toggle-${l}`}
          aria-pressed={lang === l}
          title={l === 'fr' ? 'Français' : 'English'}
          onClick={() => pick(l)}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
