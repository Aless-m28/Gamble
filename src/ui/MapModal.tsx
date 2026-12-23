import { useState } from 'react';
import { CERCLE_MIN_BALANCE, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';
import { ROOM_NUMBER, WINGS, roomsOfWing, wingOfZone, type WingId } from '../data/casinoPlan';
import { useBankBalance } from '../economy/bank';
import { formatChips } from '../economy/walletStore';
import { ENCHERES_CHAPTERS_REQUIRED, PRESTIGE_CHAPTERS_REQUIRED, PRESTIGE_LEVEL_REQUIRED, STUDIO_CHAPTERS_REQUIRED, isEncheresUnlocked, isPrestigeUnlocked, isStudioUnlocked } from '../games/phase20/career';
import { useCareerStore } from '../games/phase20/careerStore';
import { BELVEDERE_RANK_REQUIRED, isBelvedereUnlocked } from '../games/phase26/rank';
import { useRankStore } from '../games/phase26/rankStore';
import { useShop39Store } from '../games/phase39/shop39Store';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import './mapWings.css';

interface MapModalProps {
  currentRoom?: RoomZone | null;
  onPick: (roomId: RoomId) => void;
  onClose: () => void;
}

/** Plan schématique du bâtiment : parvis, hall d'accueil, rotonde et ailes thématiques. */
function BuildingSketch({ currentWing, currentRoom, lang }: { currentWing: WingId; currentRoom: RoomZone | null; lang: 'fr' | 'en' }) {
  const wingBox: Record<WingId, { x: number; y: number; w: number; h: number }> = {
    machines: { x: 14, y: 58, w: 120, h: 62 },
    tables: { x: 142, y: 14, w: 192, h: 62 },
    saveurs: { x: 342, y: 34, w: 124, h: 44 },
    prestige: { x: 342, y: 86, w: 124, h: 44 },
    entree: { x: 182, y: 92, w: 112, h: 58 },
  };
  return (
    <svg className="casino-plan-sketch" viewBox="0 0 480 196" role="img" aria-label={L(lang, 'Plan du bâtiment du Royale Casino', 'Royale Casino building map')}>
      <rect x="2" y="2" width="476" height="192" rx="14" fill="#080a14" stroke="rgba(212,175,58,0.45)" strokeWidth="1.5" />
      {/* Parvis et façade */}
      <rect x="206" y="156" width="64" height="30" rx="4" fill="#1a1f33" stroke="#d4a53a" strokeWidth="1.2" />
      <text x="238" y="175" textAnchor="middle" fontSize="9" fill="#e8d8b0" fontWeight="700">PARVIS</text>
      <rect x="210" y="146" width="56" height="8" rx="2" fill="#d4a53a" />
      <text x="238" y="139" textAnchor="middle" fontSize="8" fill="#ffe9a8" fontWeight="700">ROYAL CASINO</text>
      {/* Couloir / galerie */}
      <rect x="14" y="96" width="452" height="12" rx="4" fill="#232842" stroke="rgba(212,175,58,0.35)" />
      <text x="44" y="104.5" fontSize="7" fill="#cfc6da">Avenue Royale</text>
      {/* Rotonde */}
      <circle cx="238" cy="102" r="13" fill="#2d2440" stroke="#d4a53a" strokeWidth="1.4" />
      <text x="238" y="105" textAnchor="middle" fontSize="8" fill="#ffe9a8" fontWeight="700">HALL</text>
      {WINGS.map((w) => {
        const b = wingBox[w.id];
        const active = currentWing === w.id;
        return (
          <g key={w.id}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx="8"
              fill={active ? 'rgba(212,175,58,0.16)' : 'rgba(16,22,40,0.85)'}
              stroke={w.accent}
              strokeWidth={active ? 2.4 : 1.2}
            />
            <text x={b.x + 8} y={b.y + 15} fontSize="8.5" fontWeight="700" fill={w.accent}>
              {w.icon} {w.shortName.toUpperCase()}
            </text>
            {roomsOfWing(w.id)
              .slice(0, 8)
              .map((id, i) => {
                const room = ROOM_LIST.find((r) => r.id === id);
                if (!room) return null;
                const isHere = currentRoom === id;
                const num = ROOM_NUMBER[id];
                const cx = b.x + 12 + (i % 4) * ((b.w - 24) / 4);
                const cy = b.y + 32 + Math.floor(i / 4) * 18;
                return (
                  <g key={id}>
                    <circle cx={cx + 5} cy={cy} r="8.5" fill={isHere ? '#ffd166' : 'rgba(255,255,255,0.08)'} stroke={isHere ? '#fff' : w.accent} strokeWidth={isHere ? 1.8 : 0.8} />
                    <text x={cx + 5} y={cy + 3} textAnchor="middle" fontSize="6.8" fontWeight="700" fill={isHere ? '#1a1206' : '#f4eedf'}>
                      {num === 'HALL' ? 'H' : num}
                    </text>
                  </g>
                );
              })}
          </g>
        );
      })}
      {/* Marqueur « vous êtes ici » */}
      <circle cx="238" cy="146" r="4.5" fill="#ff4d6d" stroke="#fff" strokeWidth="1.4" />
      <text x="248" y="158" fontSize="8" fill="#ffd6de" fontWeight="700">
        {L(lang, 'Vous êtes ici', 'You are here')}
      </text>
    </svg>
  );
}

/**
 * Plan du casino (touche M ou voyage rapide T) : le bâtiment est présenté par ailes
 * thématiques (hall, machines, tables, loisirs, prestige). Un clic sur une salle y
 * téléporte le joueur ; la salle courante est marquée « Vous êtes ici ».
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
  const cercleUnlocked = balance >= CERCLE_MIN_BALANCE;
  const [lockedNotice, setLockedNotice] = useState('');
  const currentWing = wingOfZone(currentRoom).id;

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
        <p className="modal__eyebrow">{L(lang, 'Plan du casino · touche M', 'Casino map · M key')}</p>
        <h2 id="map-title" className="modal__title">
          {L(lang, 'Où aller ?', 'Where to?')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">
          {L(lang,
            'Le hall d’accueil distribue les ailes thématiques du bâtiment. Choisissez une salle pour vous y rendre immédiatement, ou explorez à pied par l’Avenue Royale.',
            'The welcome hall leads to the building’s themed wings. Pick a room to go there right away, or explore on foot along the Avenue Royale.')}
        </p>

        <BuildingSketch currentWing={currentWing} currentRoom={currentRoom ?? null} lang={lang} />

        <div className="casino-map casino-map--wings" role="group" aria-label={L(lang, 'Plan des salles par aile', 'Room map by wing')}>
          {WINGS.map((wing) => (
            <section key={wing.id} className="map-wing" style={{ ['--wing-accent' as string]: wing.accent }}>
              <h3 className="map-wing__title" style={{ color: wing.accent }}>
                {wing.icon} {L(lang, wing.name, wing.shortName)}
                {currentWing === wing.id && <span className="map-wing__here">{L(lang, ' · vous êtes ici', ' · you are here')}</span>}
              </h3>
              <p className="map-wing__tag">{L(lang, wing.tagline, wing.tagline)}</p>
              <div className="map-wing__rooms">
                {roomsOfWing(wing.id).map((roomId) => {
                  const room = ROOM_LIST.find((r) => r.id === roomId);
                  if (!room) return null;
                  const locked = (room.id === 'prestige' && !prestigeUnlocked && !vipArmed) || (room.id === 'belvedere' && !belvedereUnlocked) || (room.id === 'studio' && !studioUnlocked) || (room.id === 'encheres' && !encheresUnlocked) || (room.id === 'cercle' && !cercleUnlocked);
                  const num = ROOM_NUMBER[room.id];
                  return (
                    <button
                      key={room.id}
                      type="button"
                      className={`casino-map__room${currentRoom === room.id ? ' is-current' : ''}${locked ? ' is-locked' : ''}`}
                      style={{ ['--room-accent' as string]: room.accent }}
                      onClick={() => pick(room.id)}
                      aria-current={currentRoom === room.id ? 'true' : undefined}
                      aria-disabled={locked ? 'true' : undefined}
                    >
                      <span className="casino-map__room-name">
                        <span className="map-room__num" style={{ background: wing.accent }}>{num === 'HALL' ? 'H' : num}</span>
                        {msg(lang, room.shortName)} {locked ? '🔒' : ''}
                      </span>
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
                })}
              </div>
            </section>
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
