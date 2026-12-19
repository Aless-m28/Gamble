import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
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
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

type Tab = 'vp' | 'bingo' | 'slots' | 'tournament' | 'wheel' | 'chests';

const TABS: Array<{ id: Tab; icon: string; label: string; labelEn: string }> = [
  { id: 'vp', icon: '🃏', label: 'Poker vidéo', labelEn: 'Video poker' },
  { id: 'bingo', icon: '🎱', label: 'Bingo 3D', labelEn: '3D Bingo' },
  { id: 'slots', icon: '🎰', label: 'Machines exclusives', labelEn: 'Exclusive slots' },
  { id: 'tournament', icon: '🏆', label: 'Tournoi de slots', labelEn: 'Slots tournament' },
  { id: 'wheel', icon: '🎡', label: 'Roue du jour', labelEn: 'Daily wheel' },
  { id: 'chests', icon: '🎁', label: 'Coffres', labelEn: 'Chests' },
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
  const balance = useBankBalance();
  const lang = usePolish((s) => s.lang);
  return (
    <div className="modal bonus-modal" role="dialog" aria-modal="true" aria-labelledby="bonus-title">
      <div className="modal__card modal__card--wide bonus-card">
        <div className="bonus-head">
          <div>
            <p className="modal__eyebrow">Royale Casino · {L(lang, 'Activités bonus', 'Bonus activities')}</p>
            <h2 id="bonus-title" className="modal__title">
              {L(lang, 'Activités bonus', 'Bonus activities')}
            </h2>
          </div>
          <div className="bonus-head__right">
            <span className="bonus-wallet">💰 {formatChips(balance)} RC</span>
            <button type="button" className="prog-close" aria-label={L(lang, 'Fermer les activités bonus', 'Close bonus activities')} onClick={onClose}>
              ✕
            </button>
          </div>
        </div>
        <EventBanner onOpenMeta={onOpenMeta} />
        <div className="bonus-tabs" role="tablist" aria-label={L(lang, 'Activités bonus', 'Bonus activities')}>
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
              <span aria-hidden="true">{t.icon}</span> {L(lang, t.label, t.labelEn)}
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
  const lang = usePolish((s) => s.lang);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const events = activeEvents(now);
  const quest = EVENT_QUEST_STEPS.map((st) => ({ def: st, state: questStepState(st, counters) }));
  const questDone = quest.filter((q) => q.state.done).length;
  if (events.length === 0) return null;
  return (
    <div className="event-banner" role="status" aria-label={L(lang, 'Événements live actifs', 'Active live events')}>
      <div className="event-banner__list">
        {events.map(({ def, window }) => (
          <span key={def.id} className="event-banner__item" style={{ borderColor: def.accent }}>
            <b>{def.icon} {msg(lang, def.name)}</b>
            <em>{msg(lang, formatCountdown(window.msLeft))}</em>
          </span>
        ))}
      </div>
      <div className="event-banner__quest">
        <span>🗺️ {L(lang, 'Quête', 'Quest')} : {questDone}/{quest.length}</span>
        <div className="event-banner__bar"><span style={{ width: `${(questDone / quest.length) * 100}%` }} /></div>
      </div>
      {onOpenMeta && (
        <button type="button" className="btn btn--ghost event-banner__btn" onClick={onOpenMeta}>
          🎫 {L(lang, 'Pass & Événements', 'Pass & Events')}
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
  const lang = usePolish((s) => s.lang);

  return (
    <div className="bonus-game bp">
      <div className="bonus-game__head">
        <div>
          <h3>{L(lang, 'Poker vidéo', 'Video poker')} · Jacks or Better</h3>
          <p>{L(lang, 'Recevez 5 cartes, gardez celles que vous voulez, remplacez les autres. Une paire de Valets ou mieux paie.', 'Get 5 cards, keep the ones you want and replace the rest. A pair of Jacks or better pays.')}</p>
        </div>
        <div className="bp__bets" role="group" aria-label={L(lang, 'Mise', 'Bet')}>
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
          {msg(lang, vp.notice)}
        </p>
      )}

      <div className="bp__layout">
      <BonusStage model="video_poker" height={168} accent="#5b9dff" pulse={vp.phase === 'done' ? vp.win + 1 : vp.phase === 'held' ? 2 : 0} label={L(lang, 'Machine de poker vidéo · scène 3D', 'Video poker machine · 3D scene')} />
      <div className="bp__table" role="group" aria-label={L(lang, 'Main de poker vidéo', 'Video poker hand')}>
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
              aria-label={card ? L(lang, `Carte ${i + 1} : ${cardLabel(card)}${held ? ', gardée' : ''}`, `Card ${i + 1}: ${cardLabel(card)}${held ? ', held' : ''}`) : L(lang, `Emplacement ${i + 1}`, `Slot ${i + 1}`)}
              onClick={() => toggleHold(i)}
            >
              {card ? (
                <span className="bp__face" style={{ color: suitColor(card.suit) }}>
                  {msg(lang, cardLabel(card))}
                </span>
              ) : (
                <span className="bp__back" aria-hidden="true">
                  ♛
                </span>
              )}
              {held && vp.phase === 'held' && <span className="bp__hold">{L(lang, 'GARDÉE', 'HELD')}</span>}
            </button>
          );
        })}
        {vp.phase === 'done' && (
          <div className={`bp__verdict${vp.win > 0 ? ' is-win' : ''}`} role="status">
            <strong>{msg(lang, videoPokerLabel(vp.handName ?? 'nothing'))}</strong>
            <span>{vp.win > 0 ? `+${formatChips(vp.win)} RC (×${vp.multiplier})` : L(lang, 'Aucun gain', 'No win')}</span>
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
            🃏 {L(lang, 'Distribuer', 'Deal')} · {vp.bet} RC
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
            🔄 {L(lang, 'Relancer les cartes non gardées', 'Draw to the unheld cards')}
          </button>
        )}
      </div>

      <details className="bonus-rules">
        <summary>{L(lang, 'Table de paiement (par mise)', 'Paytable (per bet)')}</summary>
        <ul className="bp__paytable">
          {VIDEO_POKER_HANDS.map((h) => (
            <li key={h.hand}>
              <span>{msg(lang, h.label)}</span>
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
  const lang = usePolish((s) => s.lang);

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
          <h3>{L(lang, 'Bingo 3D · 75 boules', '3D Bingo · 75 balls')}</h3>
          <p>{L(lang, 'Un carton, 35 boules tirées par la machine. Ligne ×4, double ligne ×15, carton plein ×150.', 'One card, 35 balls drawn by the machine. Line ×4, double line ×15, full card ×150.')}</p>
        </div>
        <div className="bp__bets" role="group" aria-label={L(lang, 'Mise du carton', 'Card bet')}>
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
          {msg(lang, b.notice)}
        </p>
      )}

      <BonusStage model="bingo_machine" height={170} accent="#ff6f9c" pulse={b.revealed} label={L(lang, 'Machine à boules de bingo · scène 3D', 'Bingo ball machine · 3D scene')} />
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
              <span className="bg__last-idle">{L(lang, 'Prêt', 'Ready')}</span>
            )}
          </div>
          <p className="bg__count">
            {b.revealed} / {b.drawn.length || 35} {L(lang, 'boules', 'balls')}
          </p>
          {lastBall && (
            <div className="bg__history" aria-label={L(lang, 'Boules tirées', 'Drawn balls')}>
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
        <div className="bg__ticket" role="grid" aria-label={L(lang, 'Carton de bingo', 'Bingo card')}>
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
        <div className="bg__ticket bg__ticket--empty">{L(lang, 'Achetez un carton pour commencer.', 'Buy a card to get started.')}</div>
      )}

      {b.phase === 'done' && b.result && (
        <div className={`bp__verdict${b.win > 0 ? ' is-win' : ''}`} role="status">
          <strong>
            {b.result.fullCard ? L(lang, 'CARTON PLEIN !', 'FULL CARD!') : b.result.doubleLine ? L(lang, 'DOUBLE LIGNE !', 'DOUBLE LINE!') : b.result.line ? L(lang, 'LIGNE !', 'LINE!') : L(lang, 'Aucune ligne', 'No line')}
          </strong>
          <span>{b.win > 0 ? `+${formatChips(b.win)} RC (×${b.multiplier})` : L(lang, 'Pas de gain cette fois', 'No win this time')}</span>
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
          {b.phase === 'drawing' ? L(lang, '🎱 Tirage en cours…', '🎱 Drawing…') : L(lang, `🎱 Acheter un carton · ${b.bet} RC`, `🎱 Buy a card · ${b.bet} RC`)}
        </button>
      </div>
      <p className="bonus-note">{L(lang, 'Solo hors ligne contre la machine. En ligne, le tirage et le gain sont calculés par le serveur.', 'Offline solo against the machine. Online, the draw and winnings are calculated by the server.')}</p>
    </div>
  );
}

// ----------------------------------------------------------- Machines exclusives

function SlotsPanel({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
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
          <h3>{L(lang, '3 nouvelles machines à sous', '3 new slot machines')}</h3>
          <p>{L(lang, 'Mêmes rouleaux 3D, lignes de paiement, jackpot progressif et musique propre. Modèles Blender dédiés.', 'Same 3D reels, paylines, progressive jackpot and custom music. Dedicated Blender models.')}</p>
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
              <h4>{msg(lang, cfg.name)}</h4>
              <p>{msg(lang, cfg.tagline)}</p>
              <p className="bs__jackpot">
                {L(lang, 'Jackpot progressif', 'Progressive jackpot')} : <strong>{formatChips(cfg.jackpot.seed)} RC</strong>
              </p>
              <button type="button" className="btn btn--gold" onClick={() => enter(id)}>
                🎰 {L(lang, 'Jouer à', 'Play')} {msg(lang, cfg.name)}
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
  const balance = useBankBalance();
  const [slotId, setSlotId] = useState<string>('las-vegas-retro');
  const play = useBonusStore((s) => s.tournamentPlay);
  const spin = useBonusStore((s) => s.tournamentSpin);
  const leave = useBonusStore((s) => s.tournamentLeave);
  const lang = usePolish((s) => s.lang);
  const playerName = useProfileName(lang);

  return (
    <div className="bonus-game bt">
      <div className="bonus-game__head">
        <div>
          <h3>{L(lang, 'Tournoi de machines à sous', 'Slots tournament')}</h3>
          <p>
            {L(lang, '10 tours, 90 secondes, contre 5 bots. Inscription', '10 spins, 90 seconds, against 5 bots. Entry fee')} {TOURNAMENT_ENTRY_FEE} RC. {L(lang, 'Récompenses', 'Prizes')} : {L(lang, '1er', '1st')} {TOURNAMENT_REWARDS[0]} RC, {L(lang, '2e', '2nd')}{' '}
            {TOURNAMENT_REWARDS[1]} RC, {L(lang, '3e', '3rd')} {TOURNAMENT_REWARDS[2]} RC.
          </p>
        </div>
      </div>

      {t.notice && <p className="bonus-notice" role="alert">{msg(lang, t.notice)}</p>}

      {t.phase === 'idle' && (
        <>
          <div className="bt__slots" role="group" aria-label={L(lang, 'Machine du tournoi', 'Tournament machine')}>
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
                  {msg(lang, cfg.name)}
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
              🏆 {L(lang, 'S’inscrire', 'Enter')} · {TOURNAMENT_ENTRY_FEE} RC
            </button>
          </div>
          <p className="bonus-note">{L(lang, 'Solo contre bots hors ligne. En ligne, les 10 tours sont résolus par le serveur.', 'Offline solo against bots. Online, the 10 spins are resolved by the server.')}</p>
        </>
      )}

      {t.phase === 'running' && (
        <>
          <div className="bt__score">
            <div>
              <span>{L(lang, 'Machine', 'Machine')}</span>
              <strong>{msg(lang, getSlotConfig(t.slotId)?.name ?? t.slotId)}</strong>
            </div>
            <div>
              <span>{L(lang, 'Tours restants', 'Spins left')}</span>
              <strong>
                {t.spinsLeft} / {TOURNAMENT_SPINS}
              </strong>
            </div>
            <div>
              <span>{L(lang, 'Score', 'Score')}</span>
              <strong>{formatChips(t.score)} RC</strong>
            </div>
            <div>
              <span>{L(lang, 'Dernier tour', 'Last spin')}</span>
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
              🎰 {L(lang, 'Tour', 'Spin')} {TOURNAMENT_SPINS - t.spinsLeft + 1} / {TOURNAMENT_SPINS}
            </button>
            <button type="button" className="btn btn--ghost" onClick={leave}>
              {L(lang, 'Abandonner', 'Forfeit')}
            </button>
          </div>
        </>
      )}

      {t.phase === 'done' && t.outcome && (
        <>
          <div className={`bp__verdict${t.outcome.reward > 0 ? ' is-win' : ''}`} role="status">
            <strong>
              {msg(lang, tournamentRankLabel(t.outcome.rank))} {L(lang, 'sur', 'of')} {t.outcome.standings.length} — {L(lang, 'score', 'score')} {formatChips(t.score)} RC
            </strong>
            <span>{t.outcome.reward > 0 ? L(lang, `Récompense : +${formatChips(t.outcome.reward)} RC`, `Prize: +${formatChips(t.outcome.reward)} RC`) : L(lang, 'Pas de récompense cette fois', 'No prize this time')}</span>
          </div>
          <ol className="bt__standings">
            {t.outcome.standings.map((s) => (
              <li key={`${s.name}-${s.rank}`} className={s.isPlayer ? 'is-player' : ''}>
                <span className="bt__rank">{msg(lang, tournamentRankLabel(s.rank))}</span>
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
              🔁 {L(lang, 'Nouveau tournoi', 'New tournament')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function useProfileName(lang: 'fr' | 'en'): string {
  const fallback = L(lang, 'Vous', 'You');
  const [name, setName] = useState(fallback);
  useEffect(() => {
    import('../../progression/profileStore').then((m) => {
      setName(m.useProfile.getState().profile.name || fallback);
    });
  }, [fallback]);
  return name;
}

// ------------------------------------------------------------------------ Roue

function WheelPanel() {
  const wheel = useBonusStore((s) => s.wheel);
  const lastDay = useBonusStore((s) => s.lastWheelDay);
  const spin = useBonusStore((s) => s.wheelSpin);
  const clearNotice = useBonusStore((s) => s.wheelClearNotice);
  const lang = usePolish((s) => s.lang);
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
          <h3>{L(lang, 'Roue de la fortune quotidienne', 'Daily fortune wheel')}</h3>
          <p>{L(lang, 'Un seul tour par jour. Royal Chips ou clé de coffre, avec un anti-abus par date.', 'One spin per day. Royal Chips or a chest key, with one-spin-per-day protection.')}</p>
        </div>
      </div>
      {wheel.notice && (
        <p className="bonus-notice" role="alert" onClick={clearNotice}>
          {msg(lang, wheel.notice)}
        </p>
      )}
      <BonusStage model="daily_wheel" height={190} accent="#ffd45e" angle={(target * Math.PI) / 180} pulse={wheel.segmentIndex !== null ? wheel.segmentIndex + 1 : 0} label={L(lang, 'Roue de la fortune · scène 3D', 'Fortune wheel · 3D scene')} />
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
          <strong>{wheel.prize.kind === 'key' ? L(lang, 'Clé de coffre gagnée !', 'Chest key won!') : `+${formatChips(wheel.prize.amount)} RC`}</strong>
          <span>{msg(lang, wheel.prize.label)}</span>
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
          {wheel.spinning ? L(lang, '🎡 La roue tourne…', '🎡 Wheel spinning…') : available ? L(lang, '🎡 Tourner la roue', '🎡 Spin the wheel') : L(lang, '✅ Déjà tournée aujourd’hui', '✅ Already spun today')}
        </button>
      </div>
      {!available && <p className="bonus-note">{L(lang, 'Prochain tour dans', 'Next spin in')} {formatMs(msUntilNextWheel(now))}.</p>}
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
  const balance = useBankBalance();
  const lang = usePolish((s) => s.lang);

  return (
    <div className="bonus-game bc">
      <div className="bonus-game__head">
        <div>
          <h3>{L(lang, 'Coffres virtuels', 'Virtual chests')}</h3>
          <p>{L(lang, 'Ouvrez un coffre avec des Royal Chips ou une clé gagnée à la roue. Gains en Royal Chips et titres cosmétiques conservés.', 'Open a chest with Royal Chips or a key won on the wheel. Win Royal Chips and cosmetic titles kept in your collection.')}</p>
        </div>
        <div className="bc__inv">
          <span>🔑 {keys} {L(lang, keys > 1 ? 'clés' : 'clé', keys > 1 ? 'keys' : 'key')}</span>
          <span>📦 {opened} {L(lang, opened > 1 ? 'ouverts' : 'ouvert', opened > 1 ? 'opened' : 'opened')}</span>
        </div>
      </div>

      {chest.notice && <p className="bonus-notice" role="alert" onClick={close}>{msg(lang, chest.notice)}</p>}

      {chest.reward && (
        <div className="bc__reward" role="status">
          <span className="bc__chest-icon" aria-hidden="true">{chest.opening === 'gold' ? '💎' : chest.opening === 'silver' ? '🎁' : '📦'}</span>
          <div>
            <strong>+{formatChips(chest.reward.rc)} RC</strong>
            {chest.reward.cosmetic && <p>{L(lang, 'Cosmétique débloqué', 'Cosmetic unlocked')} : {CHEST_COSMETICS[chest.reward.cosmetic]?.icon} {msg(lang, chest.reward.cosmeticLabel ?? '')}</p>}
          </div>
          <button type="button" className="btn btn--ghost" onClick={close}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      )}

      <div className="bc__grid">
        {CHESTS.map((def) => (
          <article key={def.tier} className="bc__card" style={{ borderColor: def.color }}>
            <span className="bc__icon" aria-hidden="true">{def.icon}</span>
            <h4>{msg(lang, def.name)}</h4>
            <p>
              {formatChips(def.rcMin)} {L(lang, 'à', 'to')} {formatChips(def.rcMax)} RC{def.cosmeticChance > 0 ? L(lang, ` · ${def.cosmeticChance} % de titre cosmétique`, ` · ${def.cosmeticChance}% cosmetic title chance`) : ''}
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
                {L(lang, 'Ouvrir', 'Open')} · {def.priceRc} RC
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
                🔑 {def.keys} {L(lang, def.keys > 1 ? 'clés' : 'clé', def.keys > 1 ? 'keys' : 'key')}
              </button>
            </div>
          </article>
        ))}
      </div>

      {cosmetics.length > 0 && (
        <div className="bc__collection">
          <h4>{L(lang, 'Collection de titres cosmétiques', 'Cosmetic titles collection')}</h4>
          <div className="bc__badges">
            {cosmetics.map((c) => (
              <span key={c} className="bc__badge">
                {CHEST_COSMETICS[c]?.icon} {msg(lang, CHEST_COSMETICS[c]?.label ?? c)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
