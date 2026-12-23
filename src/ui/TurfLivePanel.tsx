import { useEffect } from 'react';
import { useTurfRoomStore, type TurfCamMode } from '../games/turf/turfRoomStore';
import type { TurfBetType } from '../games/turf/turf';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

interface LiveRow {
  key: number;
  rank: number;
  lane: number;
  name: string;
  value: string;
}

const CAM_MODES: TurfCamMode[] = ['player', 'follow', 'stands'];

function camLabel(mode: TurfCamMode, lang: Parameters<typeof L>[0]): string {
  if (mode === 'follow') return L(lang, 'Suivre la course', 'Follow the race');
  if (mode === 'stands') return L(lang, 'Tribunes', 'Grandstand');
  return L(lang, 'Vue joueur', 'Player view');
}

function betLabel(type: TurfBetType, lang: Parameters<typeof L>[0]): string {
  if (type === 'win') return L(lang, 'gagnant', 'win');
  if (type === 'place') return L(lang, 'placé', 'place');
  return L(lang, 'couplé', 'forecast');
}

/**
 * Étape 3 — panneau du Turf (salle uniquement) : compte à rebours, cotes,
 * positions en direct, résultat, ticket en cours, bilan d'arrivée et choix de la
 * caméra. Bouton pour ouvrir la fiche de pari du guichet (aussi via E au guichet).
 */
export default function TurfLivePanel() {
  const lang = usePolish((s) => s.lang);
  const cam = useTurfRoomStore((s) => s.cam);
  const setCam = useTurfRoomStore((s) => s.setCam);
  const cycleCam = useTurfRoomStore((s) => s.cycleCam);
  const shopOpen = useTurfRoomStore((s) => s.shopOpen);
  const toggleShop = useTurfRoomStore((s) => s.toggleShop);
  const raceNo = useTurfRoomStore((s) => s.raceNo);
  const phase = useTurfRoomStore((s) => s.phase);
  const bettingLeft = useTurfRoomStore((s) => s.bettingLeft);
  const raceTime = useTurfRoomStore((s) => s.raceTime);
  const odds = useTurfRoomStore((s) => s.odds);
  const standings = useTurfRoomStore((s) => s.standings);
  const results = useTurfRoomStore((s) => s.results);
  const tickets = useTurfRoomStore((s) => s.tickets);
  const settlement = useTurfRoomStore((s) => s.settlement);

  // Touche V : fait défiler vue joueur → poursuite → tribunes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyV') {
        e.preventDefault();
        cycleCam();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cycleCam]);

  const isRacing = phase === 'racing';
  const isResult = phase === 'result';
  const title = phase === 'betting'
    ? L(lang, `Départ dans ${bettingLeft} s`, `Start in ${bettingLeft} s`)
    : isRacing
      ? L(lang, `Course en cours · ${Math.round(raceTime)} s`, `Race in progress · ${Math.round(raceTime)} s`)
      : L(lang, 'Arrivée — résultat', 'Finish — result');
  const lead = standings[0]?.distance ?? 0;
  let rows: LiveRow[];
  if (isResult) {
    rows = results.map((r) => ({
      key: r.runnerId,
      rank: r.rank,
      lane: r.lane,
      name: r.name,
      value: `${r.time.toFixed(2)} s`,
    }));
  } else if (isRacing) {
    rows = standings.map((s) => ({
      key: s.runnerId,
      rank: s.rank,
      lane: s.lane,
      name: s.name,
      value: s.rank === 1
        ? L(lang, 'en tête', 'leading')
        : `-${Math.max(0, lead - s.distance).toFixed(1)} m`,
    }));
  } else {
    rows = odds.map((o, idx) => ({
      key: o.runnerId,
      rank: idx + 1,
      lane: o.lane,
      name: o.name,
      value: L(lang, `cote ${o.win.toFixed(1)}`, `odds ${o.win.toFixed(1)}`),
    }));
  }

  const ticketTotal = tickets.reduce((sum, t) => sum + t.stake, 0);
  const settledLines = settlement?.lines ?? [];

  return (
    <aside className="turf-live" aria-label={L(lang, 'Le Turf — course en direct', 'Le Turf — live race')}>
      <header className="turf-live__head">
        <span className="turf-live__badge">
          {L(lang, `TURF · COURSE N°${raceNo}`, `TURF · RACE #${raceNo}`)}
        </span>
        <span className={`turf-live__phase turf-live__phase--${phase}`}>{title}</span>
      </header>

      {(tickets.length > 0 || settledLines.length > 0) && (
        <div className="turf-live__tickets">
          {tickets.length > 0 && (
            <p className="turf-live__ticket-line">
              <span aria-hidden="true">🎫</span>{' '}
              {tickets.length === 1
                ? L(
                    lang,
                    `${betLabel(tickets[0]!.type, lang)} ${tickets[0]!.names.join(' / ')} · ${tickets[0]!.stake} RC · cote ${tickets[0]!.odds.toFixed(2)}`,
                    `${betLabel(tickets[0]!.type, lang)} ${tickets[0]!.names.join(' / ')} · ${tickets[0]!.stake} RC · odds ${tickets[0]!.odds.toFixed(2)}`,
                  )
                : L(lang, `${tickets.length} tickets · ${ticketTotal} RC en jeu`, `${tickets.length} tickets · ${ticketTotal} RC at stake`)}
            </p>
          )}
          {isResult && settledLines.length > 0 && (
            <>
              {settledLines.slice(0, 2).map((line) => (
                <p key={line.id} className={`turf-live__ticket-line${line.won ? ' is-won' : ' is-lost'}`}>
                  {line.names.join(' / ')} ·{' '}
                  {line.won ? L(lang, `gagné +${line.returned} RC`, `won +${line.returned} RC`) : L(lang, 'perdu', 'lost')}
                </p>
              ))}
              {settlement && settledLines.length > 2 && (
                <p className={`turf-live__ticket-line${settlement.totalReturned > 0 ? ' is-won' : ' is-lost'}`}>
                  {L(lang, `Total crédité : ${settlement.totalReturned} RC`, `Total credited: ${settlement.totalReturned} RC`)}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <ol className="turf-live__rows">
          {rows.slice(0, 8).map((row) => (
            <li
              key={row.key}
              className={`turf-live__row${row.rank === 1 && (isRacing || isResult) ? ' is-lead' : ''}`}
            >
              <span className="turf-live__rank">{row.rank}</span>
              <span className="turf-live__lane">{row.lane + 1}</span>
              <span className="turf-live__name">{row.name}</span>
              <span className="turf-live__value">{row.value}</span>
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        className={`turf-live__bet-btn${shopOpen ? ' is-open' : ''}`}
        aria-expanded={shopOpen}
        onClick={toggleShop}
      >
        {shopOpen
          ? L(lang, 'Fermer la fiche de pari', 'Close the betting sheet')
          : L(lang, 'Parier au guichet', 'Bet at the desk')}
      </button>

      <div className="turf-live__cam" role="group" aria-label={L(lang, 'Caméra du Turf', 'Turf camera')}>
        {CAM_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            className={`turf-live__cam-btn${cam === mode ? ' is-active' : ''}`}
            aria-pressed={cam === mode}
            onClick={() => setCam(mode)}
          >
            {camLabel(mode, lang)}
          </button>
        ))}
      </div>
      <p className="turf-live__hint">
        {L(lang, 'Touche V pour changer de caméra · E au guichet pour parier', 'Press V to switch camera · E at the desk to bet')}
      </p>
    </aside>
  );
}
