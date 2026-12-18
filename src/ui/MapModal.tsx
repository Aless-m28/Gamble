import { CORRIDOR, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';

interface MapModalProps {
  currentRoom?: RoomZone | null;
  onPick: (roomId: RoomId) => void;
  onClose: () => void;
}

/**
 * Plan du casino : les 10 salles et l'Avenue Royale sur une grille 7 × 3.
 * Un clic sur une salle y téléporte le joueur.
 */
export default function MapModal({ currentRoom, onPick, onClose }: MapModalProps) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="map-title">
      <div className="modal__card modal__card--map">
        <p className="modal__eyebrow">Plan du casino</p>
        <h2 id="map-title" className="modal__title">
          Où aller ?
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">
          Choisissez une salle pour vous y rendre immédiatement. Vous pouvez aussi explorer à pied par
          l’{CORRIDOR.name.toLowerCase()}.
        </p>

        <div className="casino-map" role="group" aria-label="Plan des salles">
          {[0, 1, 2].map((row) => (
            <div className="casino-map__row" key={row}>
              {row === 1 ? (
                <div className="casino-map__corridor">
                  <span>{CORRIDOR.name}</span>
                  <i aria-hidden="true">← couloir central →</i>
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
                      <span className="casino-map__room-name">{room.shortName}</span>
                      <span className="casino-map__room-tag">{room.tagline}</span>
                      {currentRoom === room.id && <span className="casino-map__you">Vous êtes ici</span>}
                    </button>
                  ))
              )}
            </div>
          ))}
        </div>
        <p className="modal__note">Voyage instantané : aucune dépense, votre solde et vos machines restent intacts.</p>
        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
