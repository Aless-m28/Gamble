import { useEffect, useState } from 'react';
import { CERCLE_MIN_BALANCE, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';
import { ROOM_NUMBER, WINGS, roomsOfWing, wingOfZone, type WingId } from '../data/casinoPlan';
import { CORRIDOR_RECTS, ELEVATOR_SHAFT, HALL_NORTH_OPENING, MEZZANINE, PARVIS, STAIR, UPPER_CORRIDOR_RECTS } from '../data/rooms';
import { isUpperRoom, placedBounds, placedSpawn } from '../data/roomPlacement';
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

/** Plan schématique du bâtiment, généré depuis les placements réels (ROOM_PLACEMENT). */
function BuildingSketch({ currentWing, currentRoom, lang, floor }: { currentWing: WingId; currentRoom: RoomZone | null; lang: 'fr' | 'en'; floor: 0 | 1 }) {
  void currentWing;
  // Repère monde : X de -88 à 72, Z de -106 à 27. Le plan garde les proportions.
  const sx = (x: number) => 34 + (x + 88) * 2.85;
  const sz = (z: number) => 22 + (z + 106) * 2.85;
  const rect = (b: { minX: number; maxX: number; minZ: number; maxZ: number }) => ({
    x: sx(b.minX),
    y: sz(b.minZ),
    width: (b.maxX - b.minX) * 2.85,
    height: (b.maxZ - b.minZ) * 2.85,
  });
  const here = (() => {
    if (currentRoom && currentRoom !== 'corridor') {
      const room = ROOM_LIST.find((r) => r.id === currentRoom);
      if (room) {
        const b = placedBounds(room);
        return { x: sx((b.minX + b.maxX) / 2), z: sz((b.minZ + b.maxZ) / 2) };
      }
    }
    if (currentRoom === 'corridor') {
      // Dans un couloir : marqueur dans la rotonde d'accueil.
      return { x: sx(0), z: sz(-5) };
    }
    const spawn = placedSpawn(ROOM_LIST.find((r) => r.id === 'hall')!);
    return { x: sx(spawn.x), z: sz(spawn.z) };
  })();
  const hall = ROOM_LIST.find((r) => r.id === 'hall')!;
  const hallBox = rect(placedBounds(hall));
  const parvis = rect(PARVIS);
  const corridors = floor === 1 ? UPPER_CORRIDOR_RECTS : CORRIDOR_RECTS;
  const mezz = rect(MEZZANINE);
  const shaft = rect(ELEVATOR_SHAFT);
  const stair = rect(STAIR);
  return (
    <svg className="casino-plan-sketch" viewBox="0 0 540 420" role="img" aria-label={L(lang, 'Plan du bâtiment du Royale Casino', 'Royale Casino building map')}>
      <defs>
        <radialGradient id="mapGlow" cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#1b2238" />
          <stop offset="100%" stopColor="#070912" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="536" height="416" rx="14" fill="url(#mapGlow)" stroke="rgba(212,175,58,0.45)" strokeWidth="1.5" />
      {/* Parvis et façade */}
      {floor === 0 && (
        <>
          <rect x={parvis.x} y={parvis.y} width={parvis.width} height={parvis.height} rx="4" fill="#1a1f33" stroke="#d4a53a" strokeWidth="1.2" />
          <text x={parvis.x + parvis.width / 2} y={parvis.y + parvis.height - 6} textAnchor="middle" fontSize="8" fill="#e8d8b0" fontWeight="700">PARVIS</text>
        </>
      )}
      {floor === 1 && (
        <>
          <rect x={mezz.x} y={mezz.y} width={mezz.width} height={mezz.height} rx="3" fill="rgba(143,123,255,0.22)" stroke="#8f7bff" strokeWidth="1.2" />
          <text x={mezz.x + mezz.width / 2} y={mezz.y + mezz.height + 9} textAnchor="middle" fontSize="6.5" fill="#cfc6ff">MEZZANINE</text>
          <rect x={shaft.x} y={shaft.y} width={shaft.width} height={shaft.height} rx="2" fill="#1a1f33" stroke="#8f7bff" strokeWidth="1.2" />
          <text x={shaft.x + shaft.width / 2} y={shaft.y + shaft.height / 2 + 2} textAnchor="middle" fontSize="5" fill="#e8d8b0">ASC.</text>
          <rect x={stair.x} y={stair.y} width={stair.width} height={stair.height} rx="2" fill="rgba(212,165,58,0.14)" stroke="#d4a53a" strokeWidth="1" strokeDasharray="2 1.5" />
          <text x={stair.x + stair.width / 2} y={stair.y + stair.height / 2 + 2} textAnchor="middle" fontSize="5" fill="#ffe9a8">ESC.</text>
        </>
      )}
      {/* Réseau de couloirs : rotonde, trois ailes, rotonde secondaire (rez) ou couloirs d'étage */}
      {corridors.map((r) => {
        const box = rect(r);
        return (
          <g key={r.id}>
            <rect x={box.x} y={box.y} width={box.width} height={box.height} rx={r.id === 'hub' || r.id === 'rotunda' ? 6 : 3} fill="#232842" stroke="rgba(212,175,58,0.45)" strokeWidth="1" />
            {(r.id === 'hub' || r.id === 'rotunda') && (
              <circle cx={box.x + box.width / 2} cy={box.y + box.height / 2} r={Math.min(box.width, box.height) * 0.34} fill="rgba(212,175,58,0.10)" stroke="#d4a53a" strokeWidth="0.8" />
            )}
          </g>
        );
      })}
      {/* Hall et salles, à leur position et orientation réelles */}
      <rect x={hallBox.x} y={hallBox.y} width={hallBox.width} height={hallBox.height} rx="4" fill="rgba(212,165,58,0.16)" stroke="#d4a53a" strokeWidth="1.6" />
      <text x={hallBox.x + hallBox.width / 2} y={hallBox.y + hallBox.height / 2 + 3} textAnchor="middle" fontSize="8" fill="#ffe9a8" fontWeight="700">HALL</text>
      {ROOM_LIST.filter((r) => r.id !== 'hall' && isUpperRoom(r.id) === (floor === 1)).map((room) => {
        const b = placedBounds(room);
        const box = rect(b);
        const wing = WINGS.find((w) => w.id === wingOfZone(room.id).id)!;
        const isHere = currentRoom === room.id;
        const num = ROOM_NUMBER[room.id];
        return (
          <g key={room.id}>
            <rect
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              rx="2.5"
              fill={isHere ? 'rgba(255,209,102,0.38)' : 'rgba(16,22,40,0.78)'}
              stroke={isHere ? '#fff' : wing.accent}
              strokeWidth={isHere ? 2 : 1.1}
            />
            <text x={box.x + box.width / 2} y={box.y + box.height / 2 + 2.5} textAnchor="middle" fontSize="7" fontWeight="700" fill={isHere ? '#fff6d8' : '#d9d2c2'}>
              {num}
            </text>
          </g>
        );
      })}
      {/* Repères des ailes */}
      {floor === 0 ? (
        <>
          <text x={sx(-72)} y={sz(-9.4)} fontSize="8" fontWeight="700" fill={WINGS.find((w) => w.id === 'machines')!.accent}>← AILE OUEST</text>
          <text x={sx(36)} y={sz(-9.4)} fontSize="8" fontWeight="700" fill={WINGS.find((w) => w.id === 'tables')!.accent}>AILE EST →</text>
          <text x={sx(3.4)} y={sz(-40)} fontSize="8" fontWeight="700" fill={WINGS.find((w) => w.id === 'prestige')!.accent}>↑ AILE NORD</text>
          <text x={sx(0)} y={sz(-4.6)} textAnchor="middle" fontSize="6.5" fill="#cfc6da">ROTONDE</text>
          <text x={sx(0)} y={sz(-97)} textAnchor="middle" fontSize="6.5" fill="#cfc6da">ROTONDE SUD</text>
        </>
      ) : (
        <text x={sx(0)} y={sz(-40)} textAnchor="middle" fontSize="8" fontWeight="700" fill="#8f7bff">{L(lang, 'ÉTAGE · COULOIR PRESTIGE', 'UPPER FLOOR · PRESTIGE CORRIDOR')}</text>
      )}
      {/* Marqueur « vous êtes ici » */}
      <circle cx={here.x} cy={here.z} r="5" fill="#ff4d6d" stroke="#fff" strokeWidth="1.5" />
      <text x={here.x + 8} y={here.z - 7} fontSize="8" fill="#ffd6de" fontWeight="700">
        {L(lang, 'Vous êtes ici', 'You are here')}
      </text>
      {floor === 0 && HALL_NORTH_OPENING.maxX - HALL_NORTH_OPENING.minX > 0 && <rect x={sx(HALL_NORTH_OPENING.minX)} y={sz(3) - 2} width={(HALL_NORTH_OPENING.maxX - HALL_NORTH_OPENING.minX) * 2.85} height="4" fill="#d4a53a" opacity="0.8" />}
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
  // Étape 3 : deux niveaux — rez-de-chaussée et étage.
  const [floor, setFloor] = useState<0 | 1>(() => (currentRoom && currentRoom !== 'corridor' && isUpperRoom(currentRoom) ? 1 : 0));
  useEffect(() => {
    if (currentRoom && currentRoom !== 'corridor' && isUpperRoom(currentRoom)) setFloor(1);
  }, [currentRoom]);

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
            'La rotonde d’accueil distribue les trois ailes du bâtiment (ouest, est, nord). Choisissez une salle pour vous y rendre immédiatement, ou explorez à pied.',
            'The welcome rotunda leads to the building’s three wings (west, east, north). Pick a room to go there right away, or explore on foot.')}
        </p>

        <div style={{ display: 'flex', gap: 8, margin: '8px 0' }} role="tablist" aria-label={L(lang, 'Niveau', 'Floor')}>
          <button type="button" role="tab" aria-selected={floor === 0} className={`btn${floor === 0 ? ' btn--gold' : ''}`} onClick={() => setFloor(0)}>
            {L(lang, 'Rez-de-chaussée', 'Ground floor')}
          </button>
          <button type="button" role="tab" aria-selected={floor === 1} className={`btn${floor === 1 ? ' btn--gold' : ''}`} onClick={() => setFloor(1)}>
            {L(lang, 'Étage', 'Upper floor')}
          </button>
        </div>
        <BuildingSketch currentWing={currentWing} currentRoom={currentRoom ?? null} lang={lang} floor={floor} />

        <div className="casino-map casino-map--wings" role="group" aria-label={L(lang, 'Plan des salles par aile', 'Room map by wing')}>
          {WINGS.map((wing) => (
            <section key={wing.id} className="map-wing" style={{ ['--wing-accent' as string]: wing.accent }}>
              <h3 className="map-wing__title" style={{ color: wing.accent }}>
                {wing.icon} {L(lang, wing.name, wing.shortName)}
                {currentWing === wing.id && <span className="map-wing__here">{L(lang, ' · vous êtes ici', ' · you are here')}</span>}
              </h3>
              <p className="map-wing__tag">{L(lang, wing.tagline, wing.tagline)}</p>
              <div className="map-wing__rooms">
                {roomsOfWing(wing.id).filter((roomId) => isUpperRoom(roomId) === (floor === 1)).map((roomId) => {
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
