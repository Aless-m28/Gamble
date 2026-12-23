import { useState } from 'react';
import { CERCLE_MIN_BALANCE, CORRIDOR, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';
import { useBankBalance } from '../economy/bank';
import { formatChips } from '../economy/walletStore';
import { ENCHERES_CHAPTERS_REQUIRED, PRESTIGE_CHAPTERS_REQUIRED, PRESTIGE_LEVEL_REQUIRED, STUDIO_CHAPTERS_REQUIRED, isEncheresUnlocked, isPrestigeUnlocked, isStudioUnlocked } from '../games/phase20/career';
import { useCareerStore } from '../games/phase20/careerStore';
import { BELVEDERE_RANK_REQUIRED, isBelvedereUnlocked } from '../games/phase26/rank';
import { useRankStore } from '../games/phase26/rankStore';
import { useShop39Store } from '../games/phase39/shop39Store';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { useCercleUnlocked } from '../games/cercle/cercleTableStore';

interface MapModalProps {
  currentRoom?: RoomZone | null;
  onPick: (roomId: RoomId) => void;
  onClose: () => void;
}

/**
 * Plan du casino : les 24 salles et l'Avenue Royale sur une grille 15 × 3.
 * Un clic sur une salle y téléporte le joueur.
 */
export default function MapModal({ currentRoom, onPick, onClose }: MapModalProps) {
  const lang = usePolish((s) => s.lang);
  const level = useCareerStore((s) => s.metrics.level);
  const completedCount = useCareerStore((s) => s.completed.length);
  const prestigeUnlocked = isPrestigeUnlocked(level, completedCount);
  const rank = useRankStore((s) => s.rank);
  const belvedereUnlocked = isBelvedereUnlocked(rank);
  const studioUnlocked = isStudioUnlocked(completedCount);
  const encheresUnlocked = isEncheresUnlocked(completedCount);
  const vipArmed = useShop39Store((s) => s.vipArmed);
  const balance = useBankBalance();
  const cercleUnlocked = useCercleUnlocked();
  const [lockedNotice, setLockedNotice] = useState('');
  const pick = (roomId: RoomId) => {
    if (roomId === 'prestige' && !prestigeUnlocked && !vipArmed) {
      setLockedNotice(
        L(lang,
          `Salle Prestige verrouillée : atteignez le niveau ${PRESTIGE_LEVEL_REQUIRED} ou terminez ${PRESTIGE_CHAPTERS_REQUIRED} chapitres de carrière (niveau ${level}, ${completedCount} chapitre${completedCount > 1 ? 's' : ''}).`,
          `Prestige Room locked: reach level ${PRESTIGE_LEVEL_REQUIRED} or complete ${PRESTIGE_CHAPTERS_REQUIRED} career chapters (level ${level}, ${completedCount} chapter${completedCount > 1 ? 's' : ''}).`),
      );
      return;
    }
    if (roomId === 'belvedere' && !belvedereUnlocked) {
      setLockedNotice(
        L(lang,
          `Belvédère verrouillé : atteignez le rang ${BELVEDERE_RANK_REQUIRED} pour ouvrir la salle haute limite (votre rang : ${rank}).`,
          `Belvedere locked: reach rank ${BELVEDERE_RANK_REQUIRED} to open the high-limit room (your rank: ${rank}).`),
      );
      return;
    }
    if (roomId === 'studio' && !studioUnlocked) {
      setLockedNotice(
        L(lang,
          `Studio verrouillé : terminez les ${STUDIO_CHAPTERS_REQUIRED} chapitres des saisons 1 à 4 pour ouvrir la saison 5 (${completedCount}/${STUDIO_CHAPTERS_REQUIRED}).`,
          `Studio locked: finish the ${STUDIO_CHAPTERS_REQUIRED} chapters from seasons 1 to 4 to open season 5 (${completedCount}/${STUDIO_CHAPTERS_REQUIRED}).`),
      );
      return;
    }
    if (roomId === 'encheres' && !encheresUnlocked) {
      setLockedNotice(
        L(lang,
          `Les Enchères verrouillées : terminez les ${ENCHERES_CHAPTERS_REQUIRED} chapitres des saisons 1 à 5 pour ouvrir la saison 6 (${completedCount}/${ENCHERES_CHAPTERS_REQUIRED}).`,
          `Les Enchères locked: finish the ${ENCHERES_CHAPTERS_REQUIRED} chapters from seasons 1 to 5 to open season 6 (${completedCount}/${ENCHERES_CHAPTERS_REQUIRED}).`),
      );
      return;
    }
    if (roomId === 'cercle' && !cercleUnlocked) {
      setLockedNotice(
        L(lang,
          `Le Cercle est réservé aux membres : solde minimum ${formatChips(CERCLE_MIN_BALANCE)} RC (votre solde : ${formatChips(balance)} RC).`,
          `Le Cercle is for members only: minimum balance ${formatChips(CERCLE_MIN_BALANCE)} RC (your balance: ${formatChips(balance)} RC).`),
      );
      return;
    }
    setLockedNotice('');
    onPick(roomId);
  };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="map-title">
      <div className="modal__card modal__card--map">
        <p className="modal__eyebrow">{L(lang, 'Plan du casino', 'Casino map')}</p>
        <h2 id="map-title" className="modal__title">
          {L(lang, 'Où aller ?', 'Where to?')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">
          {L(lang,
            `Choisissez une salle pour vous y rendre immédiatement. Vous pouvez aussi explorer à pied par l’${CORRIDOR.name.toLowerCase()}.`,
            `Pick a room to go there right away. You can also explore on foot along the ${msg(lang, CORRIDOR.name)}.`)}
        </p>

        <div className="casino-map" role="group" aria-label={L(lang, 'Plan des salles', 'Room map')}>
          {[0, 1, 2].map((row) => (
            <div className="casino-map__row" key={row}>
              {row === 1 ? (
                <div className="casino-map__corridor">
                  <span>{msg(lang, CORRIDOR.name)}</span>
                  <i aria-hidden="true">{L(lang, '← couloir central →', '← central corridor →')}</i>
                </div>
              ) : (
                ROOM_LIST.filter((room) => room.map.row === row)
                  .sort((a, b) => a.map.col - b.map.col)
                  .map((room) => {
                    const locked = (room.id === 'prestige' && !prestigeUnlocked && !vipArmed) || (room.id === 'belvedere' && !belvedereUnlocked) || (room.id === 'studio' && !studioUnlocked) || (room.id === 'encheres' && !encheresUnlocked) || (room.id === 'cercle' && !cercleUnlocked);
                    return (
                      <button
                        key={room.id}
                        type="button"
                        className={`casino-map__room${currentRoom === room.id ? ' is-current' : ''}${locked ? ' is-locked' : ''}`}
                        style={{
                          ['--room-accent' as string]: room.accent,
                          gridColumn: `span ${room.map.span}`,
                        }}
                        onClick={() => pick(room.id)}
                        aria-current={currentRoom === room.id ? 'true' : undefined}
                        aria-disabled={locked ? 'true' : undefined}
                      >
                        <span className="casino-map__room-name">{msg(lang, room.shortName)} {locked ? '🔒' : ''}</span>
                        <span className="casino-map__room-tag">{msg(lang, room.tagline)}</span>
                        {locked && (
                          <span className="casino-map__room-lock">
                            {room.id === 'belvedere'
                              ? L(lang, `Rang ${BELVEDERE_RANK_REQUIRED} requis`, `Rank ${BELVEDERE_RANK_REQUIRED} required`)
                              : room.id === 'studio'
                                ? L(lang, '60 chapitres terminés requis', '60 completed chapters required')
                                : room.id === 'encheres'
                                  ? L(lang, '70 chapitres terminés requis', '70 completed chapters required')
                                  : room.id === 'cercle'
                                    ? L(lang, `Solde minimum ${formatChips(CERCLE_MIN_BALANCE)} RC`, `Minimum balance ${formatChips(CERCLE_MIN_BALANCE)} RC`)
                                    : L(lang, 'Niveau 5 ou 2 chapitres de carrière', 'Level 5 or 2 career chapters')}
                          </span>
                        )}
                        {currentRoom === room.id && <span className="casino-map__you">{L(lang, 'Vous êtes ici', 'You are here')}</span>}
                      </button>
                    );
                  })
              )}
            </div>
          ))}
        </div>
        {lockedNotice && <p className="p19-notice p19-notice--warn" role="alert">{lockedNotice}</p>}
        <p className="modal__note">{L(lang, 'Voyage instantané : aucune dépense, votre solde et vos machines restent intacts.', 'Instant travel: no cost, your balance and machines stay untouched.')}</p>
        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
