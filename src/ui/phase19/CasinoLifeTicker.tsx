import { useEffect, useState } from 'react';
import { formatChips } from '../../economy/walletStore';
import { activeCasinoEvent, casinoEventWindow, formatEventCountdown } from '../../games/phase19/casinoLife';
import { useCasinoLifeStore } from '../../games/phase19/casinoLifeStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/**
 * Annonces de la vie du casino visibles dans le hall, au bar et sur l'écran
 * d'accueil : événement actif selon l'heure réelle, compte à rebours et
 * montant du jackpot progressif. Le tick simule aussi les mises des joueurs IA.
 */
export default function CasinoLifeTicker({ visible }: { visible: boolean }) {
  const lang = usePolish((s) => s.lang);
  const hallPool = useCasinoLifeStore((s) => s.hallPool);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      useCasinoLifeStore.getState().syncAi(t);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!visible) return null;
  const active = activeCasinoEvent(now);
  const win = casinoEventWindow(now);
  return (
    <div className="p19-ticker" role="status" aria-live="polite">
      <span className="p19-ticker__event">
        <span aria-hidden="true">{active.icon}</span> {L(lang, active.fr, active.en)}
        {' · '}{formatEventCountdown(win.msLeft)}
      </span>
      <span className="p19-ticker__jackpot">
        🎰 {L(lang, 'Jackpot progressif du hall', 'Hall progressive jackpot')} : <strong>{formatChips(hallPool)} RC</strong>
      </span>
      <span className="p19-ticker__place">{L(lang, 'Annonce hall & bar', 'Hall & bar announcement')}</span>
    </div>
  );
}
