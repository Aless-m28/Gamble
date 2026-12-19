import { CORRIDOR, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

interface MapModalProps {
  currentRoom?: RoomZone | null;
  onPick: (roomId: RoomId) => void;
  onClose: () => void;
}

/**
 * Plan du casino : les 12 salles et l'Avenue Royale sur une grille 9 × 3.
 * Un clic sur une salle y téléporte le joueur.
 */
export default function MapModal({ currentRoom, onPick, onClose }: MapModalProps) {
  const lang = usePolish((s) => s.lang);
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
                  .map((room) => (
                    <button
                      key={room.id}
                      type="button"
                      className={`casino-map__room${currentRoom === room.id ? ' is-current' : ''}`}
                      style={{
                        ['--room-accent' as string]: room.accent,
                        gridColumn: `span ${room.map.span}`,
                      }}
                      onClick={() => onPick(room.id)}
                      aria-current={currentRoom === room.id ? 'true' : undefined}
                    >
                      <span className="casino-map__room-name">{msg(lang, room.shortName)}</span>
                      <span className="casino-map__room-tag">{msg(lang, room.tagline)}</span>
                      {currentRoom === room.id && <span className="casino-map__you">{L(lang, 'Vous êtes ici', 'You are here')}</span>}
                    </button>
                  ))
              )}
            </div>
          ))}
        </div>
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
