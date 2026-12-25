import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { useActiveProfile } from '../../progression/profileStore';
import { usePolish } from '../../polish/polishStore';
import { L, msg } from '../../polish/polish';
import { rtpLine } from '../../games/rtp';
import { CERCLE_MIN_BALANCE, ROOM_LIST, isUpperRoom, type RoomId } from '../../data/rooms';
import {
  ENCHERES_CHAPTERS_REQUIRED, PRESTIGE_CHAPTERS_REQUIRED, PRESTIGE_LEVEL_REQUIRED, STUDIO_CHAPTERS_REQUIRED,
  isEncheresUnlocked, isPrestigeUnlocked, isStudioUnlocked,
} from '../../games/phase20/career';
import { useCareerStore } from '../../games/phase20/careerStore';
import { BELVEDERE_RANK_REQUIRED, isBelvedereUnlocked } from '../../games/phase26/rank';
import { useRankStore } from '../../games/phase26/rankStore';
import { useShop39Store } from '../../games/phase39/shop39Store';
import {
  P12_AMBIENCES, P12_GAME_NAMES, P12_ROOMS, SEASON2_NAME, SEASON2_REWARDS, type P12GameId,
} from '../../games/p12/games';
import { p12SeasonState, useP12 } from '../../games/p12/p12Store';
import type { AstralGameId } from '../../game/store';
import HelpButton from '../help/HelpButton';

type Tab = 'rooms' | 'games' | 'season';

const GAME_OPTIONS: Record<P12GameId, Array<[string, string, string]>> = {
  'roulette-fr': [['rouge', 'Rouge (1:1, partage sur 0)', 'Red (1:1, share on 0)'], ['noir', 'Noir (1:1)', 'Black (1:1)'], ['pair', 'Pair (1:1)', 'Even (1:1)'], ['impair', 'Impair (1:1)', 'Odd (1:1)'], ['manque', 'Manque 1-18 (1:1)', 'Low 1-18 (1:1)'], ['passe', 'Passe 19-36 (1:1)', 'High 19-36 (1:1)'], ['douzaine1', '1re douzaine (2:1)', '1st dozen (2:1)'], ['douzaine2', '2e douzaine (2:1)', '2nd dozen (2:1)'], ['douzaine3', '3e douzaine (2:1)', '3rd dozen (2:1)']],
  'double-exposure': [['main', 'Laisser jouer la stratégie de base', 'Let the basic strategy play']],
  'baccarat-banque': [['joueur', 'Joueur (1:1)', 'Player (1:1)'], ['banque', 'Banque (0,95:1)', 'Banker (0.95:1)'], ['egalite', 'Égalité (8:1)', 'Tie (8:1)']],
  war: [['main', 'Une carte contre le croupier (1:1)', 'One card vs the dealer (1:1)']],
  'kraken-dice': [['tentacule', 'Tentacule : triplet ×34 (666 ×40)', 'Tentacle: triple ×34 (666 ×40)'], ['kraken', 'Kraken : somme 12 ou 15 ×6', 'Kraken: sum 12 or 15 ×6'], ['tempete', 'Tempête : ≤5 ou ≥16 ×10', 'Storm: ≤5 or ≥16 ×10'], ['tresor', 'Trésor : un double + un 6 ×7', 'Treasure: a pair + a 6 ×7']],
  'cascade-243': [['main', 'Cascade 243 : 5 rouleaux, 3 rangées, 243 façons', 'Cascade 243: 5 reels, 3 rows, 243 ways']],
};

interface P12HubProps { onClose: () => void; initialTab?: Tab; initialGame?: P12GameId; onOpenAstral?: (game: AstralGameId) => void; onEnterRoom?: (roomId: RoomId) => void }

/** Hub « Salles & nouveaux jeux » : Salon Astral, Taverne du Pirate, jeux p12, Cascade Astrale 243, Tour de bonus Astral (Phase 14) et Saison 2. */
export default function P12Hub({ onClose, initialTab = 'rooms', initialGame, onOpenAstral, onEnterRoom }: P12HubProps) {
  const lang = usePolish((s) => s.lang);
  const demoActive = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const balance = useBankBalance();
  const xp = useActiveProfile().xp;
  // Lot 48 : état réel des salles (mêmes conditions que le plan du casino).
  const level = useCareerStore((s) => s.metrics.level);
  const completedCount = useCareerStore((s) => s.completed.length);
  const rank = useRankStore((s) => s.rank);
  const vipArmed = useShop39Store((s) => s.vipArmed);
  const prestigeUnlocked = isPrestigeUnlocked(level, completedCount);
  const belvedereUnlocked = isBelvedereUnlocked(rank);
  const studioUnlocked = isStudioUnlocked(completedCount);
  const encheresUnlocked = isEncheresUnlocked(completedCount);
  const cercleUnlocked = balance >= CERCLE_MIN_BALANCE;
  const roomLock = (roomId: RoomId): string | null => {
    if (roomId === 'prestige' && !prestigeUnlocked && !vipArmed) {
      return L(lang, `Niveau ${PRESTIGE_LEVEL_REQUIRED} ou ${PRESTIGE_CHAPTERS_REQUIRED} chapitres de carrière`, `Level ${PRESTIGE_LEVEL_REQUIRED} or ${PRESTIGE_CHAPTERS_REQUIRED} career chapters`);
    }
    if (roomId === 'belvedere' && !belvedereUnlocked) {
      return L(lang, `Rang ${BELVEDERE_RANK_REQUIRED} requis`, `Rank ${BELVEDERE_RANK_REQUIRED} required`);
    }
    if (roomId === 'studio' && !studioUnlocked) {
      return L(lang, `${STUDIO_CHAPTERS_REQUIRED} chapitres terminés requis`, `${STUDIO_CHAPTERS_REQUIRED} completed chapters required`);
    }
    if (roomId === 'encheres' && !encheresUnlocked) {
      return L(lang, `${ENCHERES_CHAPTERS_REQUIRED} chapitres terminés requis`, `${ENCHERES_CHAPTERS_REQUIRED} completed chapters required`);
    }
    if (roomId === 'cercle' && !cercleUnlocked) {
      return L(lang, `Solde minimum ${formatChips(CERCLE_MIN_BALANCE)} RC`, `Minimum balance ${formatChips(CERCLE_MIN_BALANCE)} RC`);
    }
    return null;
  };
  const floorGroups = [
    { id: 'ground', title: L(lang, 'Rez-de-chaussée', 'Ground floor'), rooms: ROOM_LIST.filter((room) => !isUpperRoom(room.id)) },
    { id: 'upper', title: L(lang, 'Étage', 'Upper floor'), rooms: ROOM_LIST.filter((room) => isUpperRoom(room.id)) },
  ];
  const [tab, setTab] = useState<Tab>(initialGame ? 'games' : initialTab);
  const [game, setGame] = useState<P12GameId>(initialGame ?? 'roulette-fr');
  const [bet, setBet] = useState(50);
  const [option, setOption] = useState(() => GAME_OPTIONS[initialGame ?? 'roulette-fr'][0]![0]);
  const [last, setLast] = useState<{ ok: boolean; win: number; detail: string; error?: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const log = useP12((s) => s.log);
  const plays = useP12((s) => s.plays);
  const season = p12SeasonState();
  void xp;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const play = () => {
    const res = useP12.getState().play(game, bet, option);
    setLast(res);
    if (!res.ok && res.error) setNotice(res.error);
    else setNotice(null);
  };
  const claim = (tier: number) => {
    const res = useP12.getState().claimSeason(tier);
    if (res.ok) setNotice(L(lang, `Palier ${tier} réclamé${res.cosmetic ? ` : ${res.cosmetic}` : ''}${res.chips ? ` (+${res.chips} RC)` : ''}.`, `Tier ${tier} claimed${res.cosmetic ? `: ${res.cosmetic}` : ''}${res.chips ? ` (+${res.chips} RC)` : ''}.`));
  };
  const tabs: Array<[Tab, string]> = [
    ['rooms', L(lang, '🌌 Nouvelles salles', '🌌 New rooms')],
    ['games', L(lang, '🎲 Nouveaux jeux', '🎲 New games')],
    ['season', L(lang, '🎁 Saison 2', '🎁 Season 2')],
  ];

  return (
    <div className="modal modal--p12" role="dialog" aria-modal="true" aria-labelledby="p12-title">
      <div className="modal__card modal__card--wide p12-card">
        <p className="modal__eyebrow">{L(lang, 'Royale Casino · Phase bonus 12', 'Royale Casino · Bonus phase 12')}</p>
        <div className="p19-head__actions p12-head__actions">
          <HelpButton id={tab === 'games' ? 'videopoker' : 'roue'} ctx={{ videoPhase: 'idle', fortuneSpinning: false }} />
        </div>
        <h2 id="p12-title" className="modal__title">{L(lang, 'Nouvelles salles & jeux', 'New rooms & games')}</h2>
        <div className="modal__rule" aria-hidden="true" />
        <div className="p12-tabs" role="tablist" aria-label={L(lang, 'Sections', 'Sections')}>
          {tabs.map(([id, label]) => (
            <button key={id} id={`p12-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`p12-panel-${id}`} className={`bonus-tab${tab === id ? ' is-active' : ''}`} onClick={() => { audio.click(); setTab(id); }}>{label}</button>
          ))}
        </div>
        {notice && <p className="polish-hint" role="status">{notice}</p>}

        <div className="p12-panel" id={`p12-panel-${tab}`} role="tabpanel" aria-labelledby={`p12-tab-${tab}`}>
          {tab === 'rooms' && (
            <>
            <div className="p12-rooms">
              {P12_ROOMS.map((room) => {
                const amb = P12_AMBIENCES[room.ambience];
                return (
                  <article key={room.id} className={`p12-room p12-room--${room.id}`} style={{ borderColor: room.lightColor }}>
                    <h3>{room.name[lang]}</h3>
                    <p>{room.tagline[lang]}</p>
                    <p className="polish-hint">{L(lang, 'Ambiance sonore', 'Sound ambience')} : {amb.label[lang]} · {amb.notes.map((n) => Math.round(n)).join(' / ')} Hz · {L(lang, 'lumière', 'light')} <span style={{ color: room.lightColor }}>{room.lightColor}</span></p>
                    <p>{L(lang, 'Machines / tables jouables', 'Playable machines / tables')} :</p>
                    <div className="p12-room__games">
                      {room.machines.map((m) => (
                        <button key={m.id} type="button" className="btn btn--gold btn--small" onClick={() => { audio.click(); setGame(m.id); setOption(GAME_OPTIONS[m.id][0]![0]); setLast(null); setTab('games'); }}>{m.name[lang]}</button>
                      ))}
                    </div>
                    {room.id === 'astral' && onOpenAstral && (
                      <div className="p12-room__games">
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => { audio.click(); onOpenAstral('astral-cascade'); }}>{L(lang, '🪐 Cascade Astrale 243 (machine 3D)', '🪐 Astral Cascade 243 (3D machine)')}</button>
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => { audio.click(); onOpenAstral('astral-bonus'); }}>{L(lang, '🎡 Tour de bonus Astral (roue 3D)', '🎡 Astral Bonus Wheel (3D wheel)')}</button>
                      </div>
                    )}
                    {room.id === 'astral' && onEnterRoom && (
                      <div className="p12-room__games">
                        <button type="button" className="btn btn--gold btn--small" data-testid="p12-enter-astral" onClick={() => { audio.click(); onEnterRoom('astral'); }}>
                          {L(lang, '🌌 Entrer dans le Salon Astral', '🌌 Enter Astral Lounge')}
                        </button>
                      </div>
                    )}
                    {room.id === 'taverne' && onEnterRoom && (
                      <div className="p12-room__games">
                        <button type="button" className="btn btn--gold btn--small" data-testid="p12-enter-taverne" onClick={() => { audio.click(); onEnterRoom('taverne'); }}>
                          {L(lang, '🏴‍☠️ Entrer à la Taverne du Pirate', '🏴‍☠️ Enter Pirate Tavern')}
                        </button>
                      </div>
                    )}
                    {room.id === 'astral' && (
                      <p className="polish-hint">{L(lang, 'La machine Cascade Astrale 243 (GLB astral_cascade_slot) et la roue Tour de bonus Astral (GLB astral_bonus_wheel) sont cliquables dans la salle 3D.', 'The Astral Cascade 243 machine (astral_cascade_slot GLB) and the Astral Bonus Wheel (astral_bonus_wheel GLB) are clickable in the 3D room.')}</p>
                    )}
                    <p className="p12-meta">{L(lang, 'Modèles GLB', 'GLB models')} : {room.models.join(', ')} · {L(lang, 'budget draw calls', 'draw-call budget')} ≤ {room.drawCallsBudget}</p>
                  </article>
                );
              })}
              <article className="p12-room p12-room--turf" style={{ borderColor: '#d9b24a' }}>
                <h3>{L(lang, 'Le Turf', 'Le Turf')}</h3>
                <p>{L(lang, 'Hippodrome du casino : huit partants, courses en direct et paris au guichet.', 'Casino racecourse: eight runners, live races and betting desk.')}</p>
                <p>{L(lang, 'Salle jouable', 'Playable room')} :</p>
                <div className="p12-room__games">
                  <button
                    type="button"
                    className="btn btn--gold btn--small"
                    data-testid="p12-enter-turf"
                    onClick={() => { audio.click(); onEnterRoom?.('turf'); }}
                  >
                    {L(lang, '🏇 Entrer dans la salle Le Turf', '🏇 Enter Le Turf room')}
                  </button>
                </div>
              </article>
            </div>
            <div className="p12-all-rooms">
              <h3 className="p12-section-title">{L(lang, 'Toutes les salles', 'All rooms')} ({ROOM_LIST.length})</h3>
              {floorGroups.map((group) => (
                <section key={group.id} className="p12-floor" data-testid={`p12-floor-${group.id}`} aria-label={group.title}>
                  <h4 className="p12-floor__title">{group.title}</h4>
                  <div className="p12-rooms p12-rooms--all">
                    {group.rooms.map((room) => {
                      const lock = roomLock(room.id);
                      return (
                        <article key={room.id} className={`p12-room p12-room--all${lock ? ' is-locked' : ''}`} style={{ borderColor: room.accent }} data-testid={`p12-all-room-${room.id}`}>
                          <h3>{msg(lang, room.name)}</h3>
                          <p>{msg(lang, room.tagline)}</p>
                          {lock ? (
                            <p className="p12-room__lock" role="note"><span aria-hidden="true">🔒</span> {lock}</p>
                          ) : (
                            <div className="p12-room__games">
                              <button type="button" className="btn btn--gold btn--small p12-room__enter" data-testid={`p12-all-enter-${room.id}`} onClick={() => { audio.click(); onEnterRoom?.(room.id); }}>
                                {L(lang, 'Entrer', 'Enter')}
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            </>
          )}

          {tab === 'games' && (
            <section aria-label={L(lang, 'Nouveaux jeux jouables', 'New playable games')}>
              <div className="p12-games" role="tablist" aria-label={L(lang, 'Choisir un jeu', 'Choose a game')}>
                {(Object.keys(P12_GAME_NAMES) as P12GameId[]).map((g) => (
                  <button key={g} type="button" role="tab" aria-selected={game === g} className={`bonus-tab${game === g ? ' is-active' : ''}`} onClick={() => { audio.click(); setGame(g); setOption(GAME_OPTIONS[g][0]![0]); setLast(null); }}>{P12_GAME_NAMES[g][lang]}</button>
                ))}
              </div>
              {onOpenAstral && (
                <div className="p12-table">
                  <h3>{L(lang, 'Jeux astraux dédiés', 'Dedicated astral games')}</h3>
                  <p className="polish-hint">{L(lang, 'Deux jeux complets avec leur propre interface, ouverts depuis la machine ou la roue 3D du Salon Astral. Gains crédités dans le portefeuille unifié, journal et historique dédiés.', 'Two full games with their own interface, opened from the 3D machine or wheel in the Astral Lounge. Winnings credited to the unified wallet, dedicated log and history.')}</p>
                  <div className="p12-room__games">
                    <button type="button" className="btn btn--gold btn--small" onClick={() => { audio.click(); onOpenAstral('astral-cascade'); }}>{L(lang, '🪐 Cascade Astrale 243 — 243 façons, multi croissant ×1 → ×8', '🪐 Astral Cascade 243 — 243 ways, rising multiplier ×1 → ×8')}</button>
                    <button type="button" className="btn btn--gold btn--small" onClick={() => { audio.click(); onOpenAstral('astral-bonus'); }}>{L(lang, '🎡 Tour de bonus Astral — 3 mises, roue de 12 secteurs', '🎡 Astral Bonus Wheel — 3 stakes, 12-sector wheel')}</button>
                  </div>
                </div>
              )}
              <div className="p12-table">
                <h3>{P12_GAME_NAMES[game][lang]}</h3>
                <p className="table-rules__rtp">{rtpLine(({ 'roulette-fr': 'rouletteFr', 'double-exposure': 'doubleExposure', 'baccarat-banque': 'baccaratBanque', war: 'war', 'kraken-dice': 'krakenDice', 'cascade-243': 'astralCascade' } as Record<string, string>)[game] ?? '', lang)}</p>
                <div className="polish-row">
                  <span>{L(lang, 'Mise (RC)', 'Bet (RC)')}</span>
                  <div className="polish-choice">
                    {[10, 25, 50, 100, 250].map((v) => (
                      <button key={v} type="button" className={`btn btn--small ${bet === v ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={bet === v} onClick={() => setBet(v)}>{v}</button>
                    ))}
                  </div>
                </div>
                <div className="polish-row">
                  <span>{L(lang, 'Pari / mode', 'Bet / mode')}</span>
                  <div className="polish-choice">
                    {GAME_OPTIONS[game].map(([id, fr, en]) => (
                      <button key={id} type="button" className={`btn btn--small ${option === id ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={option === id} onClick={() => setOption(id)}>{L(lang, fr, en)}</button>
                    ))}
                  </div>
                </div>
                <p className="polish-hint">{demoActive ? L(lang, `Mode démo : la mise de ${bet} RC est débitée du solde de démo (${formatChips(demoBalance)} RC).`, `Demo mode: the ${bet} RC bet is taken from the demo balance (${formatChips(demoBalance)} RC).`) : L(lang, `Solde : ${formatChips(balance)} RC.`, `Balance: ${formatChips(balance)} RC.`)}</p>
                <div className="modal__actions">
                  <button type="button" className="btn btn--gold" onClick={play}>{L(lang, 'Jouer le tour', 'Play round')}</button>
                  <span className="p12-meta">{plays} {L(lang, 'tours joués', 'rounds played')}</span>
                </div>
                {last && (
                  <div className={`p12-result${last.ok && last.win > 0 ? ' is-win' : ''}`} role="status" aria-live="polite">
                    {last.ok ? <p><strong>{last.win > 0 ? `+${last.win} RC` : '0 RC'}</strong> · {last.detail}</p> : <p>{last.error}</p>}
                  </div>
                )}
                {log.length > 0 && (
                  <ul className="p12-log">
                    {log.slice(-3).reverse().map((e) => <li key={e.id}>{P12_GAME_NAMES[e.game][lang]} · {e.bet} → {e.win} RC{e.demo ? ' · démo' : ''}</li>)}
                  </ul>
                )}
              </div>
            </section>
          )}

          {tab === 'season' && (
            <section aria-label={L(lang, 'Saison 2 et event de fin d’année', 'Season 2 and year-end event')}>
              <h3>{SEASON2_NAME[lang]}</h3>
              <p>{L(lang, 'Event de fin d’année : gagnez de l’XP dans toutes les salles (y compris le Salon Astral et la Taverne du Pirate) pour monter les paliers et débloquer des cosmétiques exclusifs : tapis Nébuleuse, émote Comète, effet Tempête du Kraken et titre Légende Astrale.', 'Year-end event: earn XP in every room (including the Astral Lounge and the Pirate Tavern) to climb tiers and unlock exclusive cosmetics: Nebula felt, Comet emote, Kraken Storm effect and Astral Legend title.')}</p>
              <p className="polish-hint">{L(lang, 'Le tapis Nébuleuse, l’émote Comète et l’effet Tempête du Kraken sont ajoutés à votre inventaire et équipés au moment de la réclamation : ils apparaissent en 3D dans le Salon Astral et la Taverne du Pirate. Vous pouvez les rééquiper depuis la boutique.', 'The Nebula felt, Comet emote and Kraken Storm effect are added to your inventory and equipped when claimed: they show up in 3D in the Astral Lounge and Pirate Tavern. You can re-equip them from the shop.')}</p>
              <div className="p12-season__bar" aria-hidden="true"><span style={{ width: `${Math.round(season.progress.ratio * 100)}%` }} /></div>
              <p className="p12-meta">{L(lang, 'Palier', 'Tier')} {season.progress.tier} / {SEASON2_REWARDS.length} · {xp} XP{season.progress.nextXp ? ` · ${L(lang, 'prochain palier', 'next tier')} ${season.progress.nextXp} XP` : ''}</p>
              <ul className="p12-rewards">
                {SEASON2_REWARDS.map((r) => {
                  const unlocked = xp >= r.xp;
                  const claimed = season.claimed.includes(r.tier);
                  return (
                    <li key={r.tier} className={unlocked ? (claimed ? 'is-claimed' : 'is-ready') : ''}>
                      <span>{L(lang, 'Palier', 'Tier')} {r.tier} · {r.xp} XP · {r.label[lang]}</span>
                      {claimed ? <span> ✅ {L(lang, 'Réclamé', 'Claimed')}</span> : unlocked ? <button type="button" className="btn btn--gold btn--small" onClick={() => claim(r.tier)}>{L(lang, 'Réclamer', 'Claim')}</button> : <span className="p12-meta">🔒</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>{L(lang, 'Fermer', 'Close')}</button>
        </div>
      </div>
    </div>
  );
}
