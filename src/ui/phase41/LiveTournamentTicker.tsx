import { useEffect } from 'react';
import { useGameStore } from '../../game/store';
import {
  formatLiveCountdownLabel,
  liveSlotLabel,
  nextLiveSlot,
} from '../../games/phase41/tournamentLive';
import { useLiveTournamentStore } from '../../games/phase41/tournamentLiveStore';
import { formatEventCountdown, primaryActive } from '../../games/phase41/events41';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { useNow } from './useNow';

/**
 * Horloge globale du tournoi en direct (montée une seule fois dans App) :
 * le départ automatique au créneau réel fonctionne dans toutes les salles,
 * même quand le bandeau du hall et le hub sont fermés.
 */
export function LiveTournamentClock() {
  const now = useNow(1000);
  useEffect(() => {
    useLiveTournamentStore.getState().tick(now);
  }, [now]);
  return null;
}

/**
 * Bandeau Phase 41 visible dans le hall et dans la salle des Tournois :
 * prochain tournoi en direct + compte à rebours (ou tournoi en cours / inscrit),
 * et raccourci vers l'événement saisonnier actif. Un clic ouvre le hub.
 */
export default function LiveTournamentTicker({ visible }: { visible: boolean }) {
  const lang = usePolish((s) => s.lang);
  const now = useNow(1000);
  const phase = useLiveTournamentStore((s) => s.phase);
  const registeredSlot = useLiveTournamentStore((s) => s.registeredSlot);
  const tournament = useLiveTournamentStore((s) => s.tournament);
  const lastResult = useLiveTournamentStore((s) => s.lastResult);

  if (!visible) return null;
  const slot = registeredSlot ?? nextLiveSlot(now);
  const event = primaryActive(now);

  let line: string;
  if (phase === 'registered' && registeredSlot !== null) {
    line = L(lang, `Inscrit au tournoi de ${liveSlotLabel(registeredSlot)} · départ dans ${formatLiveCountdownLabel(registeredSlot - now, lang)}`, `Entered in the ${liveSlotLabel(registeredSlot)} tournament · starts in ${formatLiveCountdownLabel(registeredSlot - now, lang)}`);
  } else if (phase === 'playing' && tournament) {
    line = L(lang, `Tournoi en direct — main #${tournament.handNumber} · ${tournament.entrants.filter((e) => !e.out).length} en course`, `Live tournament — hand #${tournament.handNumber} · ${tournament.entrants.filter((e) => !e.out).length} left`);
  } else if (phase === 'finished' && lastResult) {
    line = L(lang, `Tournoi terminé — rang ${lastResult.rank} · gain ${lastResult.rc} RC`, `Tournament over — rank ${lastResult.rank} · prize ${lastResult.rc} RC`);
  } else {
    line = L(lang, `Prochain tournoi en direct : ${liveSlotLabel(nextLiveSlot(now))} · dans ${formatLiveCountdownLabel(nextLiveSlot(now) - now, lang)} · 300 RC`, `Next live tournament: ${liveSlotLabel(nextLiveSlot(now))} · in ${formatLiveCountdownLabel(nextLiveSlot(now) - now, lang)} · 300 RC`);
  }

  return (
    <div className="p41-ticker" data-testid="p41-ticker" role="status" aria-live="polite">
      <button
        type="button"
        className="p41-ticker__main"
        data-testid="p41-ticker-open"
        onClick={() => useGameStore.getState().openP41('tournament')}
      >
        <span aria-hidden="true">🏆</span> {line}
      </button>
      {event && (
        <button
          type="button"
          className="p41-ticker__event"
          data-testid="p41-ticker-event"
          onClick={() => useGameStore.getState().openP41('events')}
        >
          <span aria-hidden="true">{event.def.icon}</span> {L(lang, event.def.name.fr, event.def.name.en)} · {L(lang, 'se termine dans', 'ends in')} {formatEventCountdown(event.end - now)}
        </button>
      )}
      <span className="p41-ticker__slot" aria-hidden="true">{phase === 'idle' ? liveSlotLabel(slot) : '●'}</span>
    </div>
  );
}
