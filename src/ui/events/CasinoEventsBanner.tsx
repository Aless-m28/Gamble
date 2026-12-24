import { useEffect } from 'react';
import type { RoomId } from '../../data/rooms';
import { getCurrentGame } from '../../game/engineBridge';
import { formatBuffRemaining } from '../../game/barDrinks';
import {
  activeFlashOccurrence,
  casinoEventAt,
  type CasinoEventOccurrence,
  type FlashChallengeDef,
} from '../../events/casinoEvents';
import { useCasinoEventsStore } from '../../events/casinoEventsStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { useNow } from '../phase41/useNow';

/** Heure locale HH:MM du prochain événement. */
function clockLabel(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Salle vers laquelle le raccourci emmène, selon l'événement en cours. */
export function eventRoomFor(occurrence: CasinoEventOccurrence): RoomId {
  if (occurrence.event.id === 'happy-hour') return 'bar';
  if (occurrence.event.id === 'jackpot-hour') return 'slots';
  return roomForFlashChallenge(occurrence.challenge);
}

/** Salle du Défi éclair : machines à sous, Le Cercle (stud / war) ou salle de blackjack. */
export function roomForFlashChallenge(challenge: FlashChallengeDef | undefined): RoomId {
  if (!challenge) return 'hall';
  if (challenge.metric === 'slotSpins') return 'slots';
  if (challenge.tableId?.startsWith('cercle-')) return 'cercle';
  if (challenge.tableId?.startsWith('bj-')) return 'blackjack';
  return 'hall';
}

/**
 * Bandeau discret des Soirées du Cercle (hall et salles, jamais en mode table) :
 * - événement en cours : nom + compte à rebours (« Happy Hour · 6:12 restantes ») ;
 * - rien en cours : prochain événement et son heure (« Prochain : Heure du Jackpot à 14:40 ») ;
 * - pour le Défi éclair : titre, progression et marqueur « récompense reçue ».
 * Un petit bouton « Y aller » emmène vers la salle concernée par l'événement en cours.
 * Le bandeau se rafraîchit une fois par seconde en React, sans relancer le rendu 3D.
 */
export default function CasinoEventsBanner({ visible }: { visible: boolean }) {
  const lang = usePolish((s) => s.lang);
  // Horloge locale (1 s). Le tick sert aussi à reprendre le Défi éclair en cours
  // et à créditer une récompense en attente, même quand le bandeau est masqué.
  const now = useNow(1000);
  const flash = useCasinoEventsStore((s) => s.flash);

  useEffect(() => {
    useCasinoEventsStore.getState().sync(now);
  }, [now]);

  if (!visible) return null;
  const schedule = casinoEventAt(now);
  const active = schedule.active;
  const flashLive = activeFlashOccurrence(now);
  const flashProgress =
    flashLive && flash.key === flashLive.key && flashLive.challenge
      ? Math.min(flashLive.challenge.target, flash.progress)
      : 0;
  const flashTarget = flashLive?.challenge?.target ?? 0;
  const flashRewarded = Boolean(flashLive && flash.key === flashLive.key && flash.rewarded);

  const goToEventRoom = (roomId: RoomId) => {
    const game = getCurrentGame();
    if (game) game.teleportToRoom(roomId);
  };

  return (
    <div className="casino-events-banner" data-testid="casino-events-banner" role="status" aria-live="polite">
      {active ? (
        <>
          <span className="casino-events-banner__text" data-testid="casino-event-active">
            <span aria-hidden="true">{active.event.icon}</span>{' '}
            {L(lang, active.event.name, active.event.nameEn)} ·{' '}
            <strong className="casino-events-banner__count">
              {formatBuffRemaining(schedule.msUntilEnd)} {L(lang, 'restantes', 'left')}
            </strong>
            {active.challenge && (
              <>
                {' · '}
                <span className="casino-events-banner__challenge">
                  {L(lang, active.challenge.title, active.challenge.titleEn)} ({flashProgress}/{flashTarget})
                </span>
                {flashRewarded && (
                  <span className="casino-events-banner__done" data-testid="casino-event-rewarded">
                    {' '}· ✓ {L(lang, 'récompense reçue', 'reward received')}
                  </span>
                )}
              </>
            )}
          </span>
          <button
            type="button"
            className="casino-events-banner__go"
            data-testid="casino-event-go"
            onClick={() => goToEventRoom(eventRoomFor(active))}
            title={L(lang, 'Aller dans la salle de l’événement en cours', 'Go to the current event room')}
          >
            {L(lang, 'Y aller', 'Go')} →
          </button>
        </>
      ) : (
        <span className="casino-events-banner__text" data-testid="casino-event-next">
          {L(lang, 'Prochain :', 'Next:')} {schedule.next.event.icon}{' '}
          {L(lang, schedule.next.event.name, schedule.next.event.nameEn)}{' '}
          {L(lang, 'à', 'at')} <strong className="casino-events-banner__count">{clockLabel(schedule.next.startAt)}</strong>
        </span>
      )}
    </div>
  );
}
