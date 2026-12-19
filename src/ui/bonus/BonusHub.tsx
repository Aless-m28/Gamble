import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useBonusStore } from '../../games/bonus/bonusStore';
import { BINGO_BETS, bingoLetter } from '../../games/bonus/bingo';
import { CHESTS, CHEST_COSMETICS } from '../../games/bonus/chests';
import { DAILY_WHEEL_SEGMENTS, canSpinWheel, msUntilNextWheel, wheelTargetAngle } from '../../games/bonus/dailyWheel';
import {
  TOURNAMENT_ENTRY_FEE,
  TOURNAMENT_REWARDS,
  TOURNAMENT_SPINS,
  tournamentRankLabel,
} from '../../games/bonus/slotsTournament';
import {
  VIDEO_POKER_BETS,
  VIDEO_POKER_HANDS,
  cardLabel,
  videoPokerLabel,
  type PlayingCard,
} from '../../games/bonus/videoPoker';
import { getSlotConfig } from '../../data/machines';
import { useSlotStore } from '../../slots/slotStore';
import { useGameStore } from '../../game/store';
import BonusStage from '../../three/BonusStage';
import { activeEvents, EVENT_QUEST_STEPS, formatCountdown, questStepState } from '../../games/meta/liveEvents';
import { useMeta } from '../../games/meta/metaStore';

type Tab = 'vp' | 'bingo' | 'slots' | 'tournament' | 'wheel' | 'chests';

const TABS: Array<{ id: Tab; icon: string; label: string }> = [
  { id: 'vp', icon: '🃏', label: 'Poker vidéo' },
  { id: 'bingo', icon: '🎱', label: 'Bingo 3D' },
  { id: 'slots', icon: '🎰', label: 'Machines exclusives' },
  { id: 'tournament', icon: '🏆', label: 'Tournoi de slots' },
  { id: 'wheel', icon: '🎡', label: 'Roue du jour' },
  { id: 'chests', icon: '🎁', label: 'Coffres' },
];

const EXCLUSIVE_SLOTS: readonly string[] = ['las-vegas-retro', 'wild-west', 'atlantis'];

function formatMs(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/** Hub des activités bonus (Phase 8) : poker vidéo, bingo, machines exclusives, tournoi, roue, coffres. */
export default function BonusHub({ onClose, onOpenMeta }: { onClose: () => void; onOpenMeta?: () => void }) {
  const [tab, setTab] = useState<Tab>('vp');
  const balance = useWallet((s) => s.balance);
  return (
    <div className="modal bonus-modal" role="dialog" aria-modal="true" aria-labelledby="bonus-title">
      <div className="modal__card modal__card--wide bonus-card">
        <div className="bonus-head">
          <div>
            <p className="modal__eyebrow">Royale Casino · Activités bonus</p>
            <h2 id="bonus-title" className="modal__title">
              Activités bonus
            </h2>
          </div>
          <div className="bonus-head__right">
            <span className="bonus-wallet">💰 {formatChips(balance)} RC</span>
            <button type="button" className="prog-close" aria-label="Fermer les activités bonus" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>
        <EventBanner onOpenMeta={onOpenMeta} />
        <div className="bonus-tabs" role="tablist" aria-label="Activités bonus">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`bonus-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => {
                audio.unlock();
                audio.click();
                setTab(t.id);
              }}
            >
              <span aria-hidden="true">{t.icon}</span> {t.label}
            </button>
          ))}
        </div>
        <div className="bonus-body">
          {tab === 'vp' && <VideoPokerPanel />}
          {tab === 'bingo' && <BingoPanel />}
          {tab === 'slots' && <SlotsPanel onClose={onClose} />}
          {tab === 'tournament' && <TournamentPanel />}
          {tab === 'wheel' && <WheelPanel />}
          {tab === 'chests' && <ChestsPanel />}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Bandeau événements live
function EventBanner({ onOpenMeta }: { onOpenMeta?: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const counters = useMeta((s) => s.quest.counters);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const events = activeEvents(now);
  const quest = EVENT_QUEST_STEPS.map((st) => ({ def: st, state: questStepState(st, counters) }));
  const questDone = quest.filter((q) => q.state.done).length;
  if (events.length === 0) return null;
  return (
    <div className="event-banner" role="status" aria-label="Événements live actifs">
      <div className="event-banner__list">
        {events.map(({ def, window }) => (
          <span key={def.id} className="event-banner__item" style={{ borderColor: def.accent }}>
            <b>{def.icon} {def.name}</b>
            <em>{formatCountdown(window.msLeft)}</em>
          </span>
        ))}
      </div>
      <div className="event-banner__quest">
        <span>🗺️ Quête : {questDone}/{quest.length}</span>
        <div className="event-banner__bar"><span style={{ width: `${(questDone / quest.length) * 100}%` }} /></div>
      </div>
      {onOpenMeta && (
        <button type="button" className="btn btn--ghost event-banner__btn" onClick={onOpenMeta}>
          🎫 Pass & Événements
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Poker vidéo

function suitColor(suit: PlayingCard['suit']): string {
  return suit === 'hearts' || suit === 'diamonds' ? '#ef5a6f' : '#f4efe2';
}

function VideoPokerPanel() {
  const vp = useBonusStore((s) => s.videoPoker);
  const setBet = useBonusStore((s) => s.vpSetBet);
  const deal = useBonusStore((s) => s.vpDeal);
  const toggleHold = useBonusStore((s) => s.vpToggleHold);
  const draw = useBonusStore((s) => s.vpDraw);
  const clearNotice = useBonusStore((s) => s.vpClearNotice);

  return (
    <div className="bonus-game bp">
      <div className="bonus-game__head">
        <div>
          <h3>Poker vidéo · Jacks or Better</h3>
          <p>Recevez 5 cartes, gardez celles que vous voulez, remplacez les autres. Une paire de Valets ou mieux paie.</p>
        </div>
        <div className="bp__bets" role="group" aria-label="Mise">
          {VIDEO_POKER_BETS.map((b) => (
            <button
              key={b}
              type="button"
              className={`bp__bet${vp.bet === b ? ' is-active' : ''}`}
              disabled={vp.phase === 'held'}
              onClick={() => {
                audio.click();
                setBet(b);
              }}
            >
              {b} RC
            </button>
          ))}
        </div>
      </div>

      {vp.notice && (
        <p className="bonus-notice" role="alert" onClick={clearNotice}>
          {vp.notice}
        </p>
      )}

      <div className="bp__layout">
      <BonusStage model="video_poker" height={168} accent="#5b9dff" pulse={vp.phase === 'done' ? vp.win + 1 : vp.phase === 'held' ? 2 : 0} label="Machine de poker vidéo · scène 3D" />
      <div className="bp__table" role="group" aria-label="Main de poker vidéo">
        {Array.from({ length: 5 }, (_, i) => {
          const card = vp.hand[i];
          const held = vp.held[i];
          const faceDown = !card;
          return (
            <button
              key={i}
              type="button"
              className={`bp__card${held && vp.phase === 'held' ? ' is-held' : ''}${faceDown ? ' is-empty' : ''}`}
              disabled={vp.phase !== 'held'}
              aria-pressed={held}
              aria-label={card ? `Carte ${i + 1} : ${cardLabel(card)}${held ? ', gardée' : ''}` : `Emplacement ${i + 1}`}
              onClick={() => toggleHold(i)}
            >
              {card ? (
                <span className="bp__face" style={{ color: suitColor(card.suit) }}>
                  {cardLabel(card)}
                </span>
              ) : (
                <span className="bp__back" aria-hidden="true">
                  ♛
                </span>
              )}
              {held && vp.phase === 'held' && <span className="bp__hold">GARDÉE</span>}
            </button>
          );
        })}
        {vp.phase === 'done' && (
          <div className={`bp__verdict${vp.win > 0 ? ' is-win' : ''}`} role="status">
            <strong>{videoPokerLabel(vp.handName ?? 'nothing')}</strong>
            <span>{vp.win > 0 ? `+${formatChips(vp.win)} RC (×${vp.multiplier})` : 'Aucun gain'}</span>
          </div>
        )}
      </div>
      </div>

      <div className="bonus-actions">
        {vp.phase !== 'held' ? (
          <button
            type="button"
            className="btn btn--gold"
            onClick={() => {
              audio.unlock();
              deal();
            }}
          >
            🃏 Distribuer · {vp.bet} RC
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--gold"
            onClick={() => {
              audio.unlock();
              draw();
            }}
          >
            🔄 Relancer les cartes non gardées
          </button>
        )}
      </div>

      <details className="bonus-rules">
        <summary>Table de paiement (par mise)</summary>
        <ul className="bp__paytable">
          {VIDEO_POKER_HANDS.map((h) => (
            <li key={h.hand}>
              <span>{h.label}</span>
              <strong>{h.multiplier > 0 ? `×${h.multiplier}` : '—'}</strong>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

// ------------------------------------------------------------------------ Bingo

function BingoPanel() {
  const b = useBonusStore((s) => s.bingo);
  const setBet = useBonusStore((s) => s.bingoSetBet);
  const play = useBonusStore((s) => s.bingoPlay);
  const revealNext = useBonusStore((s) => s.bingoRevealNext);
  const clearNotice = useBonusStore((s) => s.bingoClearNotice);

  useEffect(() => {
    if (b.phase !== 'drawing') return;
    const id = window.setInterval(() => revealNext(), 260);
    return () => window.clearInterval(id);
  }, [b.phase, revealNext]);

  const shown = b.drawn.slice(0, b.revealed);
  const marked = new Set(shown);
  const lastBall = shown[shown.length - 1];

  return (
    <div className="bonus-game bg">
      <div className="bonus-game__head">
        <div>
          <h3>Bingo 3D · 75 boules</h3>
          <p>Un carton, 35 boules tirées par la machine. Ligne ×4, double ligne ×15, carton plein ×150.</p>
        </div>
        <div className="bp__bets" role="group" aria-label="Mise du carton">
          {BINGO_BETS.map((bet) => (
            <button
              key={bet}
              type="button"
              className={`bp__bet${b.bet === bet ? ' is-active' : ''}`}
              disabled={b.phase === 'drawing'}
              onClick={() => {
                audio.click();
                setBet(bet);
              }}
            >
              {bet} RC
            </button>
          ))}
        </div>
      </div>

      {b.notice && (
        <p className="bonus-notice" role="alert" onClick={clearNotice}>
          {b.notice}
        </p>
      )}

      <BonusStage model="bingo_machine" height={170} accent="#ff6f9c" pulse={b.revealed} label="Machine à boules de bingo · scène 3D" />
      <div className="bg__stage">
        <div className={`bg__machine${b.phase === 'drawing' ? ' is-running' : ''}`} aria-hidden="true">
          <div className="bg__glass">
            <span className="bg__ball bg__ball--a" />
            <span className="bg__ball bg__ball--b" />
            <span className="bg__ball bg__ball--c" />
            <span className="bg__ball bg__ball--d" />
          </div>
          <div className="bg__cage" />
          <div className="bg__base">ROYALE BINGO</div>
        </div>
        <div className="bg__call">
          <div className={`bg__last${lastBall ? ' is-on' : ''}`}>
            {lastBall ? (
              <>
                <span className="bg__last-letter">{bingoLetter(lastBall)}</span>
                <span className="bg__last-num">{lastBall}</span>
              </>
            ) : (
              <span className="bg__last-idle">Prêt</span>
            )}
          </div>
          <p className="bg__count">
            {b.revealed} / {b.drawn.length || 35} boules
          </p>
          {lastBall && (
            <div className="bg__history" aria-label="Boules tirées">
              {shown
                .slice(-8)
                .reverse()
                .map((n) => (
                  <span key={n} className="bg__chip">
                    {bingoLetter(n)}
                    {n}
                  </span>
                ))}
            </div>
          )}
        </div>
      </div>

      {b.ticket ? (
        <div className="bg__ticket" role="grid" aria-label="Carton de bingo">
          {['B', 'I', 'N', 'G', 'O'].map((letter, col) => (
            <div key={letter} className="bg__col" role="columnheader">
              <div className="bg__letter">{letter}</div>
              {Array.from({ length: 5 }, (_, row) => {
                const n = b.ticket![col]![row]!;
                const free = n === 0;
                const isMarked = free || marked.has(n);
                return (
                  <div key={row} className={`bg__cell${isMarked ? ' is-marked' : ''}${free ? ' is-free' : ''}`} role="gridcell">
                    {free ? '★' : n}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg__ticket bg__ticket--empty">Achetez un carton pour commencer.</div>
      )}

      {b.phase === 'done' && b.result && (
        <div className={`bp__verdict${b.win > 0 ? ' is-win' : ''}`} role="status">
          <strong>
            {b.result.fullCard ? 'CARTON PLEIN !' : b.result.doubleLine ? 'DOUBLE LIGNE !' : b.result.line ? 'LIGNE !' : 'Aucune ligne'}
          </strong>
          <span>{b.win > 0 ? `+${formatChips(b.win)} RC (×${b.multiplier})` : 'Pas de gain cette fois'}</span>
        </div>
      )}

      <div className="bonus-actions">
        <button
          type="button"
          className="btn btn--gold"
          disabled={b.phase === 'drawing'}
          onClick={() => {
            audio.unlock();
            void play();
          }}
        >
          {b.phase === 'drawing' ? '🎱 Tirage en cours…' : `🎱 Acheter un carton · ${b.bet} RC`}
        </button>
      </div>
      <p className="bonus-note">Solo hors ligne contre la machine. En ligne, le tirage et le gain sont calculés par le serveur.</p>
    </div>
  );
}

// ----------------------------------------------------------- Machines exclusives

function SlotsPanel({ onClose }: { onClose: () => void }) {
  const enter = (id: string) => {
    audio.unlock();
    audio.click();
    const ok = useSlotStore.getState().enterMachine(id);
    if (ok) {
      useGameStore.getState().enterGame();
      onClose();
    }
  };
  return (
    <div className="bonus-game bs">
      <div className="bonus-game__head">
        <div>
          <h3>3 nouvelles machines à sous</h3>
          <p>Mêmes rouleaux 3D, lignes de paiement, jackpot progressif et musique propre. Modèles Blender dédiés.</p>
        </div>
      </div>
      <div className="bs__grid">
        {EXCLUSIVE_SLOTS.map((id) => {
          const cfg = getSlotConfig(id);
          if (!cfg) return null;
          return (
            <article key={id} className="bs__card" style={{ borderColor: cfg.theme.accent, boxShadow: `0 0 26px ${cfg.theme.accentEmissive}33` }}>
              <div className="bs__marquee" style={{ background: `linear-gradient(160deg, ${cfg.theme.body}, ${cfg.theme.panel})`, color: cfg.theme.glow }}>
                {cfg.theme.headerText}
              </div>
              <h4>{cfg.name}</h4>
              <p>{cfg.tagline}</p>
              <p className="bs__jackpot">
                Jackpot progressif : <strong>{formatChips(cfg.jackpot.seed)} RC</strong>
              </p>
              <button type="button" className="btn btn--gold" onClick={() => enter(id)}>
                🎰 Jouer à {cfg.name}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// --------------------------------------------------------------------- Tournoi

function TournamentPanel() {
  const t = useBonusStore((s) => s.tournament);
  const balance = useWallet((s) => s.balance);
  const [slotId, setSlotId] = useState<string>('las-vegas-retro');
  const play = useBonusStore((s) => s.tournamentPlay);
  const spin = useBonusStore((s) => s.tournamentSpin);
  const leave = useBonusStore((s) => s.tournamentLeave);
  const playerName = useProfileName();

  return (
    <div className="bonus-game bt">
      <div className="bonus-game__head">
        <div>
          <h3>Tournoi de machines à sous</h3>
          <p>
            10 tours, 90 secondes, contre 5 bots. Inscription {TOURNAMENT_ENTRY_FEE} RC. Récompenses : 1er {TOURNAMENT_REWARDS[0]} RC, 2e{' '}
            {TOURNAMENT_REWARDS[1]} RC, 3e {TOURNAMENT_REWARDS[2]} RC.
          </p>
        </div>
      </div>

      {t.notice && <p className="bonus-notice" role="alert">{t.notice}</p>}

      {t.phase === 'idle' && (
        <>
          <div className="bt__slots" role="group" aria-label="Machine du tournoi">
            {EXCLUSIVE_SLOTS.concat(['lucky-seven']).map((id) => {
              const cfg = getSlotConfig(id);
              if (!cfg) return null;
              return (
                <button
                  key={id}
                  type="button"
                  className={`bt__slot${slotId === id ? ' is-active' : ''}`}
                  onClick={() => {
                    audio.click();
                    setSlotId(id);
                  }}
                >
                  {cfg.name}
                </button>
              );
            })}
          </div>
          <div className="bonus-actions">
            <button
              type="button"
              className="btn btn--gold"
              disabled={balance < TOURNAMENT_ENTRY_FEE}
              onClick={() => {
                audio.unlock();
                void play(slotId, playerName);
              }}
            >
              🏆 S’inscrire · {TOURNAMENT_ENTRY_FEE} RC
            </button>
          </div>
          <p className="bonus-note">Solo contre bots hors ligne. En ligne, les 10 tours sont résolus par le serveur.</p>
        </>
      )}

      {t.phase === 'running' && (
        <>
          <div className="bt__score">
            <div>
              <span>Machine</span>
              <strong>{getSlotConfig(t.slotId)?.name ?? t.slotId}</strong>
            </div>
            <div>
              <span>Tours restants</span>
              <strong>
                {t.spinsLeft} / {TOURNAMENT_SPINS}
              </strong>
            </div>
            <div>
              <span>Score</span>
              <strong>{formatChips(t.score)} RC</strong>
            </div>
            <div>
              <span>Dernier tour</span>
              <strong>{t.lastWin > 0 ? `+${formatChips(t.lastWin)} RC` : '—'}</strong>
            </div>
          </div>
          <div className="bt__bar" aria-hidden="true">
            <div style={{ width: `${((TOURNAMENT_SPINS - t.spinsLeft) / TOURNAMENT_SPINS) * 100}%` }} />
          </div>
          <div className="bonus-actions">
            <button
              type="button"
              className="btn btn--gold"
              onClick={() => {
                audio.unlock();
                spin();
              }}
            >
              🎰 Tour {TOURNAMENT_SPINS - t.spinsLeft + 1} / {TOURNAMENT_SPINS}
            </button>
            <button type="button" className="btn btn--ghost" onClick={leave}>
              Abandonner
            </button>
          </div>
        </>
      )}

      {t.phase === 'done' && t.outcome && (
        <>
          <div className={`bp__verdict${t.outcome.reward > 0 ? ' is-win' : ''}`} role="status">
            <strong>
              {tournamentRankLabel(t.outcome.rank)} sur {t.outcome.standings.length} — score {formatChips(t.score)} RC
            </strong>
            <span>{t.outcome.reward > 0 ? `Récompense : +${formatChips(t.outcome.reward)} RC` : 'Pas de récompense cette fois'}</span>
          </div>
          <ol className="bt__standings">
            {t.outcome.standings.map((s) => (
              <li key={`${s.name}-${s.rank}`} className={s.isPlayer ? 'is-player' : ''}>
                <span className="bt__rank">{tournamentRankLabel(s.rank)}</span>
                <span className="bt__name">{s.name}</span>
                <strong>{formatChips(s.score)} RC</strong>
              </li>
            ))}
          </ol>
          <div className="bonus-actions">
            <button
              type="button"
              className="btn btn--gold"
              onClick={() => {
                audio.click();
                leave();
              }}
            >
              🔁 Nouveau tournoi
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function useProfileName(): string {
  const [name, setName] = useState('Vous');
  useEffect(() => {
    import('../../progression/profileStore').then((m) => {
      setName(m.useProfile.getState().profile.name || 'Vous');
    });
  }, []);
  return name;
}

// ------------------------------------------------------------------------ Roue

function WheelPanel() {
  const wheel = useBonusStore((s) => s.wheel);
  const lastDay = useBonusStore((s) => s.lastWheelDay);
  const spin = useBonusStore((s) => s.wheelSpin);
  const clearNotice = useBonusStore((s) => s.wheelClearNotice);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
  const available = lastDay === null || (now > 0 && canSpinWheel(lastDay, now));
  const target = wheel.segmentIndex !== null ? wheelTargetAngle(wheel.segmentIndex, 5) : 0;
  const segment = 360 / DAILY_WHEEL_SEGMENTS.length;
  const gradient = DAILY_WHEEL_SEGMENTS.map((s, i) => `${s.color} ${i * segment}deg ${(i + 1) * segment}deg`).join(', ');

  return (
    <div className="bonus-game bw">
      <div className="bonus-game__head">
        <div>
          <h3>Roue de la fortune quotidienne</h3>
          <p>Un seul tour par jour. Royal Chips ou clé de coffre, avec un anti-abus par date.</p>
        </div>
      </div>
      {wheel.notice && (
        <p className="bonus-notice" role="alert" onClick={clearNotice}>
          {wheel.notice}
        </p>
      )}
      <BonusStage model="daily_wheel" height={190} accent="#ffd45e" angle={(target * Math.PI) / 180} pulse={wheel.segmentIndex !== null ? wheel.segmentIndex + 1 : 0} label="Roue de la fortune · scène 3D" />
      <div className="bw__stage">
        <div className="bw__pointer" aria-hidden="true">
          ▼
        </div>
        <div
          className={`bw__wheel${wheel.spinning ? ' is-spinning' : ''}`}
          style={{ background: `conic-gradient(${gradient})`, transform: `rotate(${target}deg)` }}
          aria-hidden="true"
        >
          {DAILY_WHEEL_SEGMENTS.map((s, i) => (
            <span key={s.id} className="bw__label" style={{ transform: `rotate(${i * segment + segment / 2}deg)` }}>
              {s.kind === 'key' ? '🔑' : `${s.amount}`}
            </span>
          ))}
          <span className="bw__hub">♛</span>
        </div>
      </div>
      {wheel.prize && (
        <div className={`bp__verdict is-win`} role="status">
          <strong>{wheel.prize.kind === 'key' ? 'Clé de coffre gagnée !' : `+${formatChips(wheel.prize.amount)} RC`}</strong>
          <span>{wheel.prize.label}</span>
        </div>
      )}
      <div className="bonus-actions">
        <button
          type="button"
          className="btn btn--gold"
          disabled={!available || wheel.spinning}
          onClick={() => {
            audio.unlock();
            void spin();
          }}
        >
          {wheel.spinning ? '🎡 La roue tourne…' : available ? '🎡 Tourner la roue' : '✅ Déjà tournée aujourd’hui'}
        </button>
      </div>
      {!available && <p className="bonus-note">Prochain tour dans {formatMs(msUntilNextWheel(now))}.</p>}
    </div>
  );
}

// --------------------------------------------------------------------- Coffres

function ChestsPanel() {
  const chest = useBonusStore((s) => s.chest);
  const keys = useBonusStore((s) => s.keys);
  const cosmetics = useBonusStore((s) => s.cosmetics);
  const opened = useBonusStore((s) => s.chestsOpened);
  const openChest = useBonusStore((s) => s.openChest);
  const close = useBonusStore((s) => s.chestClose);
  const balance = useWallet((s) => s.balance);

  return (
    <div className="bonus-game bc">
      <div className="bonus-game__head">
        <div>
          <h3>Coffres virtuels</h3>
          <p>Ouvrez un coffre avec des Royal Chips ou une clé gagnée à la roue. Gains en Royal Chips et titres cosmétiques conservés.</p>
        </div>
        <div className="bc__inv">
          <span>🔑 {keys} clé{keys > 1 ? 's' : ''}</span>
          <span>📦 {opened} ouvert{opened > 1 ? 's' : ''}</span>
        </div>
      </div>

      {chest.notice && <p className="bonus-notice" role="alert" onClick={close}>{chest.notice}</p>}

      {chest.reward && (
        <div className="bc__reward" role="status">
          <span className="bc__chest-icon" aria-hidden="true">{chest.opening === 'gold' ? '💎' : chest.opening === 'silver' ? '🎁' : '📦'}</span>
          <div>
            <strong>+{formatChips(chest.reward.rc)} RC</strong>
            {chest.reward.cosmetic && <p>Cosmétique débloqué : {CHEST_COSMETICS[chest.reward.cosmetic]?.icon} {chest.reward.cosmeticLabel}</p>}
          </div>
          <button type="button" className="btn btn--ghost" onClick={close}>
            Fermer
          </button>
        </div>
      )}

      <div className="bc__grid">
        {CHESTS.map((def) => (
          <article key={def.tier} className="bc__card" style={{ borderColor: def.color }}>
            <span className="bc__icon" aria-hidden="true">{def.icon}</span>
            <h4>{def.name}</h4>
            <p>
              {formatChips(def.rcMin)} à {formatChips(def.rcMax)} RC{def.cosmeticChance > 0 ? ` · ${def.cosmeticChance} % de titre cosmétique` : ''}
            </p>
            <div className="bc__buttons">
              <button
                type="button"
                className="btn btn--gold"
                disabled={!!chest.opening || balance < def.priceRc}
                onClick={() => {
                  audio.unlock();
                  openChest(def.tier, 'rc');
                }}
              >
                Ouvrir · {def.priceRc} RC
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                disabled={!!chest.opening || keys < def.keys}
                onClick={() => {
                  audio.unlock();
                  openChest(def.tier, 'key');
                }}
              >
                🔑 {def.keys} clé{def.keys > 1 ? 's' : ''}
              </button>
            </div>
          </article>
        ))}
      </div>

      {cosmetics.length > 0 && (
        <div className="bc__collection">
          <h4>Collection de titres cosmétiques</h4>
          <div className="bc__badges">
            {cosmetics.map((c) => (
              <span key={c} className="bc__badge">
                {CHEST_COSMETICS[c]?.icon} {CHEST_COSMETICS[c]?.label ?? c}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
