import { useEffect, useState } from 'react';
import { formatChips } from '../../economy/walletStore';
import { getSlotConfig } from '../../data/machines';
import {
  CASINO_EVENTS,
  CASINO_LIFE_RULES_EN,
  CASINO_LIFE_RULES_FR,
  HALL_JACKPOT_MACHINE,
  HALL_JACKPOT_SEED,
  activeCasinoEvent,
  casinoEventWindow,
  eventTableLimits,
  formatEventCountdown,
} from '../../games/phase19/casinoLife';
import { useCasinoLifeStore } from '../../games/phase19/casinoLifeStore';
import { TABLE_LIMITS } from '../../games/tableStore';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

const LIMIT_KEYS = ['roulette', 'blackjack', 'baccarat', 'craps'] as const;

function limitName(lang: Lang, key: string): string {
  if (key === 'roulette') return L(lang, 'Roulette', 'Roulette');
  if (key === 'blackjack') return L(lang, 'Blackjack', 'Blackjack');
  if (key === 'baccarat') return L(lang, 'Baccara', 'Baccarat');
  return L(lang, 'Craps', 'Craps');
}

export default function CasinoLifePanel() {
  const lang = usePolish((s) => s.lang);
  const hallPool = useCasinoLifeStore((s) => s.hallPool);
  const aiWagers = useCasinoLifeStore((s) => s.aiWagers);
  const hallHits = useCasinoLifeStore((s) => s.hallHits);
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

  const active = activeCasinoEvent(now);
  const win = casinoEventWindow(now);
  const nextWindow = win.active ? null : win;
  const machineName = getSlotConfig(HALL_JACKPOT_MACHINE)?.name ?? 'Cosmic Jackpot';

  return (
    <div className="p19-life">
      <section className="p19-life__active" style={{ borderColor: active.accent }}>
        <div>
          <p className="modal__eyebrow">{L(lang, 'Événement en cours · heure réelle locale', 'Current event · local real time')}</p>
          <h3><span aria-hidden="true">{active.icon}</span> {L(lang, active.fr, active.en)}</h3>
          <p className="p19-sub">{L(lang, active.descFr, active.descEn)}</p>
        </div>
        <div className="p19-life__count">
          <strong>{formatEventCountdown(win.active ? win.msLeft : nextWindow?.msLeft ?? 0)}</strong>
          <span>
            {win.active
              ? L(lang, 'avant la fin de l’événement', 'until the event ends')
              : nextWindow
                ? L(lang, `avant ${nextWindow.event.fr}`, `until ${nextWindow.event.en}`)
                : ''}
          </span>
        </div>
      </section>

      <section className="p19-section">
        <h4>{L(lang, 'Journal des événements', 'Event schedule')}</h4>
        <div className="p19-events">
          {CASINO_EVENTS.map((e) => (
            <div key={e.id} className={`p19-event${e.id === active.id ? ' is-active' : ''}`} style={{ borderColor: e.accent }}>
              <strong><span aria-hidden="true">{e.icon}</span> {L(lang, e.fr, e.en)}</strong>
              <span className="p19-sub">
                {String(e.startHour).padStart(2, '0')}:00–{String(e.endHour).padStart(2, '0')}:00
                {' · '}{L(lang, 'limites', 'limits')} ×{e.limitMultiplier}
                {' · '}{L(lang, 'fidélité', 'loyalty')} ×{e.rewardMultiplier}
                {' · '}{L(lang, 'jackpot', 'jackpot')} ×{e.jackpotMultiplier}
              </span>
              <p className="p19-sub">{L(lang, e.descFr, e.descEn)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="p19-section">
        <h4>{L(lang, 'Limites de table effectives maintenant', 'Effective table limits right now')}</h4>
        <div className="p19-table-wrap">
          <table className="p19-table">
            <thead>
              <tr>
                <th>{L(lang, 'Table', 'Table')}</th>
                <th>{L(lang, 'Minimum', 'Minimum')}</th>
                <th>{L(lang, 'Maximum', 'Maximum')}</th>
              </tr>
            </thead>
            <tbody>
              {LIMIT_KEYS.map((k) => {
                const lim = eventTableLimits(TABLE_LIMITS[k], now);
                return (
                  <tr key={k}>
                    <td>{limitName(lang, k)}</td>
                    <td>{formatChips(lim.min)} RC</td>
                    <td>{formatChips(lim.max)} RC</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="p19-jackpot" aria-live="polite">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Jackpot progressif du hall', 'Hall progressive jackpot')}</p>
          <h3>🎰 {formatChips(hallPool)} RC</h3>
          <p className="p19-sub">
            {L(
              lang,
              `Machine ${machineName} · départ ${formatChips(HALL_JACKPOT_SEED)} RC · monte avec 1 % des mises du joueur et les mises simulées des joueurs IA (${formatChips(aiWagers)} RC misés par les IA) · ${hallHits} jackpot(s) versé(s).`,
              `${machineName} machine · seed ${formatChips(HALL_JACKPOT_SEED)} RC · grows with 1% of player bets and simulated AI bets (${formatChips(aiWagers)} RC wagered by AI) · ${hallHits} jackpot(s) paid.`,
            )}
          </p>
        </div>
        <div className="p19-jackpot__bulb" aria-hidden="true">💎</div>
      </section>

      <section className="p19-section">
        <h4>{L(lang, 'Annonces du hall et du bar', 'Hall and bar announcements')}</h4>
        <p className="p19-text">{L(lang, CASINO_LIFE_RULES_FR, CASINO_LIFE_RULES_EN)}</p>
        <p className="p19-notice">
          📣 {L(lang, 'Hall & Bar', 'Hall & Bar')} : {L(lang, active.fr, active.en)} — {L(lang, active.descFr, active.descEn)} · {L(lang, 'Jackpot progressif', 'Progressive jackpot')} : {formatChips(hallPool)} RC
        </p>
      </section>
    </div>
  );
}
