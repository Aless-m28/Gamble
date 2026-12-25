import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameStore } from '../../game/store';
import { useOnlineStore, type ChatMessage, type PokerSeatState, type PokerState, type TableState } from '../../net/onlineStore';
import type { Card, PokerHandHistoryEntry, PokerReplay, PokerReplayFrame } from '../../net/p2p/types';
import { tournamentSpeedLabel } from '../../net/p2p/tableOptions';
import { blindTags, buildHandText, jt } from '../../net/onlineLogic';
import { shop39Item } from '../../games/phase39/shop39';
import { setTableVolume, startTableAmbience, stopTableAmbience, tableActionSfx, tableSfx, unlockTableAudio } from '../../net/p2p/sfx';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { OnlinePokerScene, type PokerCameraView, type SeatAnchor } from '../../three/online/OnlinePokerScene';
import { slotForSeat } from '../../three/online/pokerTableLayout';
import { joinShareLink } from '../../net/onlineLogic';
import { CopyFeedback, copyAnchor, copyToClipboard, levelLabel, useCopyFeedback } from './parts';
import { useSeatLabelPositions } from './seatLabelLayout';
import { pausableNow } from '../../net/p2p/pausableClock';

function PokerTags({ seat, meId, hostId, lang, compact }: { seat: PokerSeatState; meId: string; hostId?: string | null; lang: Lang; compact?: boolean }) {
  return (
    <>
      {seat.id === hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
      {seat.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
      {!compact && seat.isBot && seat.level && <span className="online-seat__tag">{levelLabel(lang, seat.level)}</span>}
      {seat.isBot && !compact && <span className="online-seat__tag">{L(lang, 'bot', 'bot')}</span>}
      {!seat.isBot && seat.connected === false && <span className="online-seat__tag online-seat__tag--warn">{L(lang, 'hors ligne', 'offline')}</span>}
      {seat.sitOut && <span className="online-seat__tag online-seat__tag--away">{L(lang, 'en pause', 'away')}</span>}
    </>
  );
}

function useRemaining(table: TableState): number {
  const [clock, setClock] = useState<{ table: TableState | null; at: number; now: number }>({ table: null, at: 0, now: 0 });
  useEffect(() => {
    if (table.deadline === null) return;
    const id = window.setInterval(() => {
      const at = pausableNow();
      setClock((prev) => (prev.table === table ? { table, at: prev.at, now: at } : { table, at, now: at }));
    }, 250);
    return () => window.clearInterval(id);
  }, [table]);
  if (table.deadline === null) return 0;
  if (clock.table !== table || clock.at === 0) return Math.max(0, Math.ceil((table.deadline - table.now) / 1000));
  const elapsed = clock.now > clock.at ? clock.now - clock.at : 0;
  return Math.max(0, Math.ceil((table.deadline - (table.now + elapsed)) / 1000));
}

function pokerPhaseText(lang: Lang, poker: PokerState): string {
  if (poker.phase === 'complete') return L(lang, 'Main terminée', 'Hand over');
  if (poker.phase === 'waiting') return L(lang, 'En attente de la main…', 'Waiting for the hand…');
  return L(lang, 'Enchères en cours', 'Betting in progress');
}

/**
 * Table de poker 3D du multi « entre amis » : scène Three.js (salle, table, croupier,
 * adversaires assis, cartes, jetons) + HUD DOM (pot, sièges, actions au clic).
 * Aucune règle ici : l'hôte reste seul maître de l'état.
 */
export default function Poker3DTable({ table, poker: pokerProp, meId, chat = [] }: { table: TableState; poker: PokerState; meId: string; chat?: ChatMessage[] }) {
  const lang = usePolish((s) => s.lang);
  const low = useGameStore((s) => s.quality === 'low');
  const action = useOnlineStore((s) => s.action);

  const mountRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OnlinePokerScene | null>(null);
  const latest = useRef({ poker: pokerProp, meId });
  const [anchors, setAnchors] = useState<SeatAnchor[]>([]);
  const labelPositions = useSeatLabelPositions(anchors, mountRef, hudRef);
  const [floatResult, setFloatResult] = useState(false);
  const [cameraView, setCameraView] = useState<PokerCameraView>('top');
  // Lot 19/21 — replay de la dernière main ou d'une main choisie dans l'historique complet.
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [selectedReplay, setSelectedReplay] = useState<PokerReplay | null>(null);
  const [allHandsOpen, setAllHandsOpen] = useState(false);
  // Lot 23 — « Copier cette main » dans le panneau « Toutes les mains ».
  const [copiedHand, setCopiedHand] = useState<number | null>(null);
  const [handCopyFallback, setHandCopyFallback] = useState<string | null>(null);
  // Lot 21 — changement de siège entre deux mains, avec confirmation.
  const [seatChangeOpen, setSeatChangeOpen] = useState(false);
  const [seatChangeChoice, setSeatChangeChoice] = useState<number | null>(null);
  const lastReplay = table.replay ?? null;
  const replay = selectedReplay ?? lastReplay;
  // Lot 22 — sons d'action : dernier événement sonore joué (évite les répétitions).
  const sfxSeen = useRef<{ action: string; handOver: boolean }>({ action: '', handOver: false });
  const eliminated = !!table.eliminated;

  const copyFeedback = useCopyFeedback();
  const remaining = useRemaining(table);
  // Lot 18 : horloge locale pour les bulles de messages/émotes et le compte à rebours du tournoi.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    startTableAmbience('poker');
    const unlock = () => unlockTableAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopTableAmbience();
    };
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const cosmetics = table.cosmetics ?? { cardBack: 'cb-classique', felt: 'felt-classique' };
    const cardBackLook = shop39Item(cosmetics.cardBack)?.cardback ?? null;
    const feltLook = cosmetics.felt === 'felt-classique' ? '#0b5c3c' : shop39Item(cosmetics.felt)?.felt ?? '#0b5c3c';
    const scene = new OnlinePokerScene(el, {
      quality: low ? 'low' : 'high',
      felt: feltLook,
      cardBack: cardBackLook,
      onAnchors: (next) => setAnchors(next),
      onCameraView: (view) => setCameraView(view),
    });
    sceneRef.current = scene;
    scene.sync(latest.current.poker, latest.current.meId);
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [low]);

  const replayFrame: PokerReplayFrame | null =
    replay && replayIndex !== null && replay.frames.length > 0
      ? replay.frames[Math.max(0, Math.min(replayIndex, replay.frames.length - 1))] ?? null
      : null;
  const viewPoker: PokerState = useMemo(() => {
    if (!replayFrame || !replay) return pokerProp;
    const seats: PokerSeatState[] = replayFrame.seats.map((s) => {
      const base = pokerProp.seats.find((x) => x.id === s.id);
      const hole: Card[] = s.hole;
      return {
        id: s.id,
        name: s.name,
        seat: s.seat,
        stack: s.stack,
        bet: s.bet,
        folded: s.folded,
        allIn: s.allIn,
        hole,
        isBot: base?.isBot ?? false,
        level: base?.level ?? null,
        connected: true,
        shown: hole.length > 0,
        sitOut: false,
      };
    });
    return {
      handNo: replay.handNo,
      button: pokerProp.button,
      phase: replayFrame.street === 'result' ? 'complete' : 'betting',
      actor: null,
      community: replayFrame.board,
      pot: replayFrame.pot,
      currentBet: replayFrame.currentBet,
      minRaise: 0,
      seats,
      lastResult: replayFrame.street === 'result' ? pokerProp.lastResult : null,
      recentHands: pokerProp.recentHands,
      handHistory: pokerProp.handHistory,
    };
  }, [replayFrame, replay, pokerProp]);
  const poker = viewPoker;

  useEffect(() => {
    latest.current = { poker: viewPoker, meId };
    sceneRef.current?.sync(viewPoker, meId);
  }, [viewPoker, meId]);

  // Lot 22 — volume des sons de table et sons d'action (parole, mise, relance, tapis, victoire de pot).
  useEffect(() => {
    setTableVolume((table.soundVolume ?? 70) / 100);
  }, [table.soundVolume]);
  useEffect(() => {
    if (table.emotesEnabled === false) return;
    const last = pokerProp.lastAction ?? null;
    const actionKey = last ? `${pokerProp.handNo}:${last.id}:${last.type}` : '';
    const handOverNow = pokerProp.phase === 'complete';
    if (last && actionKey !== sfxSeen.current.action) {
      sfxSeen.current.action = actionKey;
      if (last.type === 'check') tableActionSfx('check');
      else if (last.type === 'call') tableActionSfx('bet');
      else if (last.type === 'raise') tableActionSfx('raise');
      else if (last.type === 'allin') tableActionSfx('allin');
    }
    if (handOverNow && !sfxSeen.current.handOver) {
      const result = pokerProp.lastResult;
      if (result) {
        if (meId && result.winners.includes(meId)) tableActionSfx('win');
        else tableSfx('pot');
      }
    }
    if (!handOverNow) sfxSeen.current.handOver = false;
    else sfxSeen.current.handOver = true;
  }, [pokerProp, table.emotesEnabled, meId]);

  // Lecture automatique du replay, une étape toutes les 900 ms.
  useEffect(() => {
    if (replayIndex === null || !replayPlaying || !replay) return;
    if (replayIndex >= replay.frames.length - 1) {
      setReplayPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      setReplayIndex((i) => {
        if (i === null) return i;
        if (i >= replay.frames.length - 1) {
          setReplayPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 900);
    return () => window.clearInterval(id);
  }, [replayIndex, replayPlaying, replay]);

  // Si la main change ou si le replay disparaît, on ferme le mode replay et l'historique.
  useEffect(() => {
    setSelectedReplay(null);
    setAllHandsOpen(false);
    setCopiedHand(null);
    setHandCopyFallback(null);
    setSeatChangeOpen(false);
    setSeatChangeChoice(null);
  }, [pokerProp.handNo]);
  useEffect(() => {
    if (!replay) {
      setReplayIndex(null);
      setReplayPlaying(false);
      setSelectedReplay(null);
    }
  }, [replay]);

  // Touche V : bascule vue du dessus / vue au siège (comme les autres tables).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'v' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      sceneRef.current?.toggleCameraView();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const replaying = replayIndex !== null && !!replayFrame;
  const myTableSeat = table.seats.find((s) => s?.id === meId);
  const mySitOut = !!myTableSeat?.sitOut;
  const pendingSeat = table.pendingSeat ?? null;
  const freeTableSeats = table.seats.map((s, i) => (s === null ? i : -1)).filter((i) => i >= 0);
  const myIndex = poker.seats.findIndex((s) => s.id === meId);
  const mine = myIndex >= 0 ? poker.seats[myIndex] : undefined;
  const myTurn = !replaying && poker.phase === 'betting' && poker.actor !== null && poker.actor === myIndex && !!mine && !mine.folded && !mine.allIn && !mySitOut;
  const toCall = mine ? Math.max(0, (poker.currentBet ?? 0) - mine.bet) : 0;
  const canCheck = toCall <= 0;
  const minRaiseTo = Math.max(poker.minRaise ?? 0, (poker.currentBet ?? 0) + 1);
  const maxRaiseTo = mine ? mine.bet + mine.stack : 0;
  const canRaise = !!mine && !mine.allIn && !mine.folded && maxRaiseTo > (poker.currentBet ?? 0) && maxRaiseTo >= minRaiseTo;
  const [raiseTo, setRaiseTo] = useState(minRaiseTo);
  // Borne la relance à [minRaiseTo, maxRaiseTo] à l'affichage : pas de setState dans un effet.
  const clampedRaiseTo = (() => {
    const next = Math.min(Math.max(raiseTo, minRaiseTo), Math.max(minRaiseTo, maxRaiseTo));
    return Number.isFinite(next) ? next : minRaiseTo;
  })();
  const actorSeat = poker.actor !== null ? poker.seats[poker.actor] : undefined;
  const result = replaying ? null : poker.lastResult;
  const canReplay = !replaying && !!result && (poker.phase === 'complete' || table.phase === 'handover');
  const hasReplay = !!replay && replay.frames.length > 1 && (selectedReplay !== null || table.phase === 'handover' || table.phase === 'finished');
  const recentHands = poker.recentHands ?? [];
  const handHistory = poker.handHistory ?? [];
  const winnerIds = new Set(result?.winners ?? []);
  const n = poker.seats.length;
  const inviteLink =
    typeof window === 'undefined' || !table.code
      ? ''
      : joinShareLink(window.location.origin, window.location.pathname, table.code);
  const copyInviteLink = (el?: HTMLElement | null) => {
    if (!inviteLink) return;
    void copyFeedback.copy(inviteLink, 'link', copyAnchor(el));
  };
  const tourney = table.tournament?.enabled ? table.tournament : null;
  const tourneyLeft = tourney && tourney.nextLevelAt > 0 ? Math.max(0, Math.ceil((tourney.nextLevelAt - Math.max(nowTick, table.now)) / 1000)) : 0;
  const bubbleFor = (seatId: string) => {
    for (let i = chat.length - 1; i >= 0; i--) {
      const m = chat[i]!;
      if (m.from.id !== seatId) continue;
      const age = nowTick - m.at;
      if (age <= 6500) return m;
      break;
    }
    return null;
  };

  const send = (act: string, payload: Record<string, unknown> = {}) => {
    void action(act, payload);
  };

  // Lot 20/21 — « Rejouer » et « Revoir la main » ouvrent tous deux le replay de la dernière main.
  const openReplay = () => {
    // Sans image de replay (cas limite), on relance simplement une main.
    if (!lastReplay || lastReplay.frames.length <= 1) {
      send('table:replay');
      return;
    }
    setSelectedReplay(null);
    setReplayIndex(0);
    setReplayPlaying(true);
  };

  // Lot 21 — clic sur une main de l'historique : lance le replay de cette main.
  const openHandReplay = (entry: PokerHandHistoryEntry) => {
    if (!entry.replay || entry.replay.frames.length <= 1) return;
    setAllHandsOpen(false);
    setSelectedReplay(entry.replay);
    setReplayIndex(0);
    setReplayPlaying(true);
  };

  return (
    <div className="p3d" data-p2p-game="poker" data-testid="p2p-poker-3d">
      <div className={`p3d__stage${result ? ' p3d__stage--result' : ''}`} ref={mountRef}>
        <div className={`p3d__hud${tourney && !tourney.finished ? ' p3d__hud--tourney' : ''}`} ref={hudRef}>
          <div className="p3d__hud-row p3d__hud-row--top">
            <span className="p3d__logo">♠ ROYALE POKER</span>
            <button
              type="button"
              className="p3d__toggle-result p3d__toggle-camera"
              data-testid="p2p-poker-camera"
              onClick={() => sceneRef.current?.toggleCameraView()}
              title={L(lang, 'Basculer la vue du dessus / au siège (V)', 'Switch top view / seat view (V)')}
            >
              {cameraView === 'top' ? L(lang, 'Vue au siège', 'Seat view') : L(lang, 'Vue de dessus', 'Top view')}
            </button>
            <button
              type="button"
              className="p3d__toggle-result"
              aria-pressed={floatResult}
              onClick={() => setFloatResult((v) => !v)}
              title={L(lang, 'Afficher / masquer le panneau des sièges', 'Show / hide seat panel')}
            >
              {L(lang, 'Sièges', 'Seats')}
            </button>
          </div>
          <div className="p3d__hud-row p3d__hud-row--info">
            <span className="online-game__status" data-testid="p2p-poker-status">
              {pokerPhaseText(lang, poker)} · {L(lang, 'Main', 'Hand')} #{poker.handNo} · {L(lang, 'Pot', 'Pot')} {jt(poker.pot)}
              {poker.phase === 'betting' && actorSeat && (
                <> · {actorSeat.id === meId ? `⚡ ${L(lang, 'À toi de jouer', 'Your turn')}` : `${L(lang, 'À', 'Turn:')} ${actorSeat.name}`}</>
              )}
              {poker.phase === 'betting' && remaining > 0 && (
                <span className="p3d__timer" data-testid="p2p-p3d-timer"> ⏱ {remaining} s</span>
              )}
              {poker.straddleSeat !== null && poker.straddleSeat !== undefined && poker.seats[poker.straddleSeat] && (
                <span className="p3d__straddle" data-testid="p2p-straddle-announce">
                  {' '}· {L(lang, 'Straddle', 'Straddle')} : {poker.seats[poker.straddleSeat]!.name} (2 × BB)
                </span>
              )}
            </span>
            {tourney && !tourney.finished && (
              <span className="p3d__tourney" data-testid="p2p-tournament-info">
                {L(
                  lang,
                  `T · ${tournamentSpeedLabel(tourney.speed, 'fr')} · Niv. ${tourney.level + 1} · ${tourney.smallBlind}/${tourney.bigBlind} · +${tourneyLeft} s`,
                  `T · ${tournamentSpeedLabel(tourney.speed, 'en')} · Niv. ${tourney.level + 1} · ${tourney.smallBlind}/${tourney.bigBlind} · +${tourneyLeft} s`,
                )}
              </span>
            )}
          </div>
        </div>

        {poker.seats.map((seat) => {
          const slot = slotForSeat(seat.seat, myIndex, n);
          const a = anchors.find((x) => x.slot === slot);
          const tag = blindTags(n, poker.button)[seat.seat] ?? null;
          if (!a) return null;
          const lp = labelPositions[slot] ?? a;
          const isTurn = poker.phase === 'betting' && poker.actor === seat.seat;
          const won = poker.phase === 'complete' && winnerIds.has(seat.id);
          const cls = [
            'p3d__seat',
            isTurn ? 'is-turn' : '',
            seat.folded ? 'is-folded' : '',
            seat.allIn ? 'is-allin' : '',
            seat.id === meId ? 'is-me' : '',
            won ? 'is-winner' : '',
            seat.sitOut ? 'has-away' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div
              key={seat.id}
              className={cls}
              style={{ left: `${lp.x}px`, top: `${lp.y}px` }}
              data-seat-label={slot}
              data-testid={`p2p-seat-${seat.seat}`}
              data-seat-id={seat.id}
              data-slot={slot}
            >
              {seat.sitOut && (
                <span className="p3d__seat-away" data-testid={`p2p-seat-away-${seat.seat}`}>{L(lang, 'en pause', 'away')}</span>
              )}
              <div className="p3d__seat-name">
                {seat.name}
                {tag && <span className={`p3d__seat-blind p3d__seat-blind--${tag.toLowerCase()}`}>{tag}</span>}
                {poker.straddleSeat === seat.seat && (
                  <span className="p3d__seat-blind p3d__seat-blind--straddle" data-testid={`p2p-straddle-seat-${seat.seat}`}>
                    STRADDLE
                  </span>
                )}
                <PokerTags seat={seat} meId={meId} hostId={table.hostId} lang={lang} compact />
              </div>
              <div className="p3d__seat-sub">
                <span className="online-poker-seat__stack" data-testid={`p2p-stack-${seat.name}`}>{jt(seat.stack)}</span>
                {seat.bet > 0 && <span className="p3d__seat-bet">{L(lang, 'Mise', 'Bet')} {jt(seat.bet)}</span>}
                {isTurn && remaining > 0 && <span className="p3d__seat-bet">⏱ {remaining} s</span>}
                {seat.folded && <span className="p3d__seat-bet">{L(lang, 'couché', 'folded')}</span>}
                {seat.allIn && <span className="p3d__seat-bet">{L(lang, 'tapis', 'all-in')}</span>}
                {seat.shown && (
                  <span className="p3d__seat-bet p3d__seat-shown" data-testid={`p2p-seat-shown-${seat.seat}`}>
                    {L(lang, 'cartes montrées', 'cards shown')}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {poker.seats.map((seat) => {
          const bubble = bubbleFor(seat.id);
          if (!bubble) return null;
          const slot = slotForSeat(seat.seat, myIndex, n);
          const lp = labelPositions[slot] ?? anchors.find((x) => x.slot === slot);
          if (!lp) return null;
          return (
            <div
              key={`bubble-${seat.id}`}
              className={`p3d__seat-bubble${bubble.kind === 'emote' ? ' p3d__seat-bubble--emote' : ''}`}
              style={{ left: `${lp.x}px`, top: `${lp.y - 34}px` }}
              data-testid={`p2p-seat-bubble-${seat.seat}`}
            >
              {bubble.text}
            </div>
          );
        })}

        {poker.seats.map((seat) => {
          const slot = slotForSeat(seat.seat, myIndex, n);
          const a = anchors.find((x) => x.slot === slot);
          if (!a || !a.betAmount || a.betX == null || a.betY == null) return null;
          return (
            <span
              key={`bet-${seat.id}`}
              className="p3d__bet-tag"
              style={{ left: `${a.betX}px`, top: `${a.betY - 22}px` }}
              data-testid={`p2p-bet-tag-${seat.seat}`}
            >
              {jt(a.betAmount)}
            </span>
          );
        })}

        {floatResult && (
          <div className="p3d__seat-panel" data-testid="p2p-seat-panel">
            {poker.seats.map((seat) => (
              <div key={`panel-${seat.id}`} className={`p3d__seat-panel-row${seat.folded ? ' is-folded' : ''}`}>
                <span className="p3d__seat-panel-name">
                  {seat.name}
                  <PokerTags seat={seat} meId={meId} hostId={table.hostId} lang={lang} />
                </span>
                <span className="p3d__seat-panel-cards">
                  {seat.folded
                    ? L(lang, 'couché', 'folded')
                    : seat.hole.length > 0
                      ? seat.hole.map((c, i) => (
                          <span key={i} className={`online-card${c.s === '♥' || c.s === '♦' ? ' online-card--red' : ''}`}>
                            {c.r}
                            {c.s}
                          </span>
                        ))
                      : L(lang, 'cartes cachées', 'hidden cards')}
                </span>
                <span className="online-poker-seat__stack">{jt(seat.stack)}</span>
                {seat.bet > 0 && <span className="p3d__seat-bet">{L(lang, 'Mise', 'Bet')} {jt(seat.bet)}</span>}
                {seat.shown && <span className="p3d__seat-bet p3d__seat-shown">{L(lang, 'cartes montrées', 'cards shown')}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {canReplay && result && (
        <div className="online-result-panel" data-testid="p2p-poker-result">
          <strong>
            {result.type === 'fold'
              ? L(lang, 'Victoire sans abattage', 'Win without showdown')
              : L(lang, 'Abattage', 'Showdown')}
            {' · '}
            {L(lang, 'Pot', 'Pot')} {jt(result.pot)}
          </strong>
          {result.winners.map((wid) => {
            const ws = poker.seats.find((s) => s.id === wid);
            return (
              <span key={wid}>
                🏆 {ws?.name ?? L(lang, 'Joueur', 'Player')} +{jt(result.payouts[wid] ?? 0)}
              </span>
            );
          })}
          {result.revealed.map((r) => {
            const rs = poker.seats.find((s) => s.id === r.id);
            return (
              <span key={`rev-${r.id}`} className="online-poker-result__hand">
                {rs?.name ?? L(lang, 'Joueur', 'Player')} : {r.hole.map((c) => `${c.r}${c.s}`).join(' ')} — {msg(lang, r.hand)}
              </span>
            );
          })}
          <span className="online-muted">{L(lang, 'Prochaine main dans quelques secondes, ou appuie sur Rejouer.', 'Next hand in a few seconds, or press Replay.')}</span>
        </div>
      )}

      {replaying && replay && replayFrame && (
        <div className="p3d__replay-bar" data-testid="p2p-replay-bar">
          <strong className="p3d__replay-title">
            {L(lang, `Relecture main #${replay.handNo}`, `Replay hand #${replay.handNo}`)} · {replayIndex! + 1}/{replay.frames.length}
          </strong>
          <span className="p3d__replay-step" data-testid="p2p-replay-frame">
            {replayFrame.street === 'deal'
              ? L(lang, 'Distribution', 'Deal')
              : replayFrame.street === 'showdown'
                ? L(lang, 'Abattage', 'Showdown')
                : replayFrame.street === 'result'
                  ? L(lang, 'Résultat', 'Result')
                  : replayFrame.street === 'flop'
                    ? 'Flop'
                    : replayFrame.street === 'turn'
                      ? 'Turn'
                      : replayFrame.street === 'river'
                        ? 'River'
                        : L(lang, 'Préflop', 'Preflop')}
            {replayFrame.actorId ? ` · ${replayFrame.seats.find((s) => s.id === replayFrame.actorId)?.name ?? ''}` : ''}
            {replayFrame.action ? ` : ${replayFrame.action}` : ''}
            {replayFrame.amount ? ` ${jt(replayFrame.amount)}` : ''}
          </span>
          <div className="online-actions p3d__replay-controls">
            <button
              type="button"
              className="btn btn--ghost btn--compact"
              data-testid="p2p-replay-prev"
              disabled={replayIndex === 0}
              onClick={() => {
                setReplayPlaying(false);
                setReplayIndex((i) => Math.max(0, (i ?? 0) - 1));
              }}
            >
              ◀
            </button>
            <button
              type="button"
              className="btn btn--gold btn--compact"
              data-testid="p2p-replay-toggle"
              onClick={() => {
                if (replayIndex! >= replay.frames.length - 1) setReplayIndex(0);
                setReplayPlaying((p) => !p);
              }}
            >
              {replayPlaying ? L(lang, 'Pause', 'Pause') : L(lang, 'Lecture', 'Play')}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--compact"
              data-testid="p2p-replay-next"
              disabled={replayIndex! >= replay.frames.length - 1}
              onClick={() => {
                setReplayPlaying(false);
                setReplayIndex((i) => Math.min(replay.frames.length - 1, (i ?? 0) + 1));
              }}
            >
              ▶
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--compact"
              data-testid="p2p-replay-exit"
              onClick={() => {
                setReplayPlaying(false);
                setReplayIndex(null);
                setSelectedReplay(null);
              }}
            >
              {L(lang, 'Quitter la relecture', 'Exit replay')}
            </button>
          </div>
        </div>
      )}

      {!replaying && table.phase === 'handover' && myTableSeat && (
        <div className="p2p-change-seat p2p-change-seat--dock" data-testid="p2p-change-seat-box">
          {pendingSeat !== null ? (
            <div className="p2p-change-seat__pending" data-testid="p2p-pending-seat">
              <span>{L(lang, `Changement prévu : Siège ${pendingSeat + 1} au début de la main suivante.`, `Seat change planned: Seat ${pendingSeat + 1} at the start of the next hand.`)}</span>
              <button
                type="button"
                className="btn btn--ghost btn--compact"
                data-testid="p2p-change-seat-cancel"
                onClick={() => send('table:changeSeat', { seat: null })}
              >
                {L(lang, 'Annuler', 'Cancel')}
              </button>
            </div>
          ) : !seatChangeOpen ? (
            <button
              type="button"
              className="btn btn--ghost btn--compact"
              data-testid="p2p-change-seat"
              onClick={() => {
                setSeatChangeChoice(null);
                setSeatChangeOpen(true);
              }}
            >
              {L(lang, 'Changer de siège', 'Change seat')}
            </button>
          ) : seatChangeChoice === null ? (
            <div className="p2p-change-seat__choices" role="group" aria-label={L(lang, 'Sièges libres', 'Free seats')}>
              <span>{L(lang, 'Choisis un siège libre :', 'Pick a free seat:')}</span>
              {freeTableSeats.length === 0 ? (
                <span className="online-muted">{L(lang, 'Aucun siège libre.', 'No free seat.')}</span>
              ) : (
                freeTableSeats.map((i) => (
                  <button
                    key={i}
                    type="button"
                    className="online-chip"
                    data-testid={`p2p-change-seat-${i}`}
                    onClick={() => setSeatChangeChoice(i)}
                  >
                    {L(lang, `Siège ${i + 1}`, `Seat ${i + 1}`)}
                  </button>
                ))
              )}
              <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-change-seat-cancel" onClick={() => setSeatChangeOpen(false)}>
                {L(lang, 'Annuler', 'Cancel')}
              </button>
            </div>
          ) : (
            <div className="p2p-change-seat__confirm" data-testid="p2p-change-seat-confirm-box">
              <span>{L(lang, `Passer au siège ${seatChangeChoice + 1} au début de la main suivante ?`, `Move to seat ${seatChangeChoice + 1} at the start of the next hand?`)}</span>
              <button
                type="button"
                className="btn btn--gold btn--compact"
                data-testid="p2p-change-seat-confirm"
                onClick={() => {
                  send('table:changeSeat', { seat: seatChangeChoice });
                  setSeatChangeOpen(false);
                  setSeatChangeChoice(null);
                }}
              >
                {L(lang, 'Confirmer', 'Confirm')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--compact"
                data-testid="p2p-change-seat-cancel"
                onClick={() => setSeatChangeChoice(null)}
              >
                {L(lang, 'Annuler', 'Cancel')}
              </button>
            </div>
          )}
        </div>
      )}
      {!replaying && eliminated && (
        <div className="online-poker-actions p3d__dock p2p-eliminated-dock" data-testid="p2p-eliminated-spectator">
          <p className="online-muted">
            👀 {L(lang, 'Tu es éliminé : tu restes à la table en spectateur. Cartes du gagnant visibles à l’abattage, chat et historique accessibles.', 'You are eliminated: you stay at the table as a spectator. Winner cards visible at showdown, chat and hand history available.')}
          </p>
          <button
            type="button"
            className="btn btn--ghost btn--compact"
            data-testid="p2p-eliminated-new-table"
            onClick={() => {
              useOnlineStore.getState().leaveTable();
              useGameStore.getState().openPanel('online');
            }}
          >
            {L(lang, 'Créer une nouvelle table', 'Create a new table')}
          </button>
        </div>
      )}
      {recentHands.length > 0 && (
        <section className="online-recent-hands" data-testid="p2p-recent-hands" aria-label={L(lang, 'Dernières mains', 'Recent hands')}>
          <div className="p2p-hands-head">
            <strong className="online-recent-hands__title">{L(lang, 'Dernières mains', 'Recent hands')}</strong>
            <button
              type="button"
              className="online-link p2p-all-hands-btn"
              data-testid="p2p-all-hands-open"
              onClick={() => setAllHandsOpen(true)}
            >
              {L(lang, `Toutes les mains (${handHistory.length})`, `All hands (${handHistory.length})`)}
            </button>
          </div>
          <ul className="online-recent-hands__list">
            {recentHands.map((h) => (
              <li key={h.handNo} className="online-recent-hands__row" data-testid={`p2p-recent-hand-${h.handNo}`}>
                <span className="online-recent-hands__no">#{h.handNo}</span>
                <span className="online-recent-hands__board">
                  {h.board.length > 0
                    ? h.board.map((c, i) => (
                        <span key={i} className={`online-card online-recent-hands__card${c.s === '♥' || c.s === '♦' ? ' online-card--red' : ''}`}>
                          {c.r}{c.s}
                        </span>
                      ))
                    : '—'}
                </span>
                <span className="online-recent-hands__win">
                  🏆 {h.winners.length > 0 ? h.winners.map((w) => `${w.name} +${jt(w.amount)}`).join(' · ') : L(lang, 'Sans gagnant', 'No winner')}
                </span>
                <span className="online-recent-hands__pot">{L(lang, 'Pot', 'Pot')} {jt(h.pot)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!replaying && !mine && myTableSeat && !eliminated && (
        <div className="online-poker-actions p3d__dock" data-testid="p2p-poker-actions-away">
          {table.phase !== 'finished' && (
            <div className="online-actions p2p-sitout-row">
              {mySitOut ? (
                <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-return" onClick={() => send('poker:return')}>
                  {L(lang, 'Je reviens', 'I’m back')}
                </button>
              ) : (
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-poker-sitout" onClick={() => send('poker:sitout')}>
                  {L(lang, 'Me mettre en pause', 'Sit out')}
                </button>
              )}
              {mySitOut && (
                <span className="online-muted p2p-sitout-note" data-testid="p2p-poker-away-note">
                  {L(lang, 'En pause : tu passes ton tour, aucune blinde prélevée. Reviens quand tu veux.', 'away: you sit out, no blinds taken. Come back anytime.')}
                </span>
              )}
              {canReplay && hasReplay && (
                <button
                  type="button"
                  className="btn btn--ghost btn--compact"
                  data-testid="p2p-poker-watch-replay"
                  onClick={openReplay}
                >
                  {L(lang, 'Revoir la main', 'Watch replay')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {!replaying && mine && (
        <div className="online-poker-actions p3d__dock" data-testid="p2p-poker-actions">
          {table.phase !== 'finished' && (
            <div className="online-actions p2p-sitout-row">
              {mySitOut ? (
                <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-return" onClick={() => send('poker:return')}>
                  {L(lang, 'Je reviens', 'I’m back')}
                </button>
              ) : (
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-poker-sitout" onClick={() => send('poker:sitout')}>
                  {L(lang, 'Me mettre en pause', 'Sit out')}
                </button>
              )}
              {mySitOut && (
                <span className="online-muted p2p-sitout-note" data-testid="p2p-poker-away-note">
                  {L(lang, 'En pause : tu passes ton tour, aucune blinde prélevée.', 'away: you sit out, no blinds taken.')}
                </span>
              )}
            </div>
          )}
          {canReplay && (
            <div className="online-actions p2p-replay-row">
              <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-replay" onClick={openReplay}>
                {L(lang, 'Rejouer', 'Replay')}
              </button>
              {hasReplay && (
                <button
                  type="button"
                  className="btn btn--ghost btn--compact"
                  data-testid="p2p-poker-watch-replay"
                  onClick={openReplay}
                >
                  {L(lang, 'Revoir la main', 'Watch replay')}
                </button>
              )}
              {mine.hole.length >= 2 && !mine.shown && (
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-poker-show" onClick={() => send('poker:show')}>
                  {L(lang, 'Montrer mes cartes', 'Show my cards')}
                </button>
              )}
              <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-poker-copy-link" onClick={(e) => copyInviteLink(e.currentTarget)}>
                {copyFeedback.state.status === 'ok' ? L(lang, 'Lien copié ✓', 'Link copied ✓') : L(lang, 'Copier le lien', 'Copy link')}
              </button>
            </div>
          )}
          {canReplay && mine.shown && (
            <p className="online-muted p2p-shown-note" data-testid="p2p-my-shown">
              {L(lang, '🃏 Tes cartes sont montrées aux autres joueurs.', '🃏 Your cards are shown to the other players.')}
            </p>
          )}
          {canReplay && (
            <CopyFeedback
              state={copyFeedback.state}
              testId="p2p-poker-copy-fallback"
              floating
              onCopied={() => copyFeedback.markOk('link', inviteLink, copyFeedback.state.anchor)}
              onClose={copyFeedback.dismiss}
            />
          )}
          {myTurn ? (
            <>
              <p className="online-game__status">
                {L(lang, 'À toi', 'Your move')} · {L(lang, 'à suivre', 'to call')} {jt(toCall)} · {L(lang, 'tapis', 'stack')} {jt(mine.stack)}
              </p>
              <div className="online-actions">
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-poker-fold" onClick={() => send('poker:fold')}>
                  {L(lang, 'Se coucher', 'Fold')}
                </button>
                {canCheck ? (
                  <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-check" onClick={() => send('poker:check')}>
                    {L(lang, 'Parole', 'Check')}
                  </button>
                ) : (
                  <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-call" onClick={() => send('poker:call')}>
                    {L(lang, 'Suivre', 'Call')} {jt(toCall)}
                  </button>
                )}
                <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-allin" disabled={mine.stack <= 0} onClick={() => send('poker:allin')}>
                  {L(lang, 'Tapis', 'All-in')} {jt(mine.stack)}
                </button>
                {(table.timeBankMs ?? 0) > 0 && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact p2p-timebank-btn"
                    data-testid="p2p-time-bank"
                    onClick={() => send('table:timebank')}
                    title={L(lang, 'Ajoute 30 s à ton tour de parole (une fois par session)', 'Add 30 s to your turn (once per session)')}
                  >
                    ⏱ {L(lang, 'Banque de temps 30 s', 'Time bank 30 s')}
                  </button>
                )}
              </div>
              {canRaise && (
                <div className="online-row p2p-raise-row">
                  <label className="online-field online-field--inline">
                    <span>{L(lang, 'Relancer à (JT)', 'Raise to (JT)')}</span>
                    <input
                      className="online-input online-input--num"
                      type="number"
                      data-testid="p2p-poker-raise-to"
                      min={minRaiseTo}
                      max={maxRaiseTo}
                      step={10}
                      value={clampedRaiseTo}
                      onChange={(e) => setRaiseTo(Math.trunc(Number(e.target.value) || minRaiseTo))}
                      onKeyDown={(e) => e.stopPropagation()}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn--gold btn--compact"
                    data-testid="p2p-poker-raise"
                    onClick={() => {
                      const to = clampedRaiseTo;
                      send('poker:raise', { amount: to });
                    }}
                  >
                    {L(lang, 'Relancer', 'Raise')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="online-muted" data-testid="p2p-poker-wait">
              {mine.folded
                ? L(lang, 'Tu es couché pour cette main. Attends la fin de la main.', 'You folded this hand. Wait for the hand to finish.')
                : mine.allIn
                  ? L(lang, 'Tu es à tapis : la suite se joue toute seule.', 'You are all-in: the rest plays out automatically.')
                  : poker.phase === 'betting' && actorSeat
                    ? L(lang, `En attente de ${actorSeat.name}…`, `Waiting for ${actorSeat.name}…`)
                    : L(lang, 'En attente de la prochaine action…', 'Waiting for the next action…')}
            </p>
          )}
        </div>
      )}
      {!replaying && !mine && !eliminated && myTableSeat && (() => {
        // Lot 29 — invité arrivé en cours de main : message net + décompte avant la main suivante.
        const raw = table.nextHandInMs ?? null;
        const elapsed = Math.max(0, nowTick - table.now);
        const left = raw != null ? Math.max(0, Math.ceil((raw - elapsed) / 1000)) : null;
        return (
          <div className="online-poker-actions p3d__dock p2p-next-hand" data-testid="p2p-next-hand-banner" role="status">
            <p className="p2p-next-hand__msg">
              ⏳ {L(lang, `La main est en cours : tu prends ton siège (Siège ${myTableSeat.index + 1}) à la main suivante.`, `The hand is in progress: you take your seat (Seat ${myTableSeat.index + 1}) on the next hand.`)}
            </p>
            {left != null && (
              <strong className="p2p-next-hand__count" data-testid="p2p-next-hand-countdown">
                {table.phase === 'handover'
                  ? L(lang, `Prochaine main dans ${left} s`, `Next hand in ${left} s`)
                  : L(lang, `Main en cours · prochaine étape dans ${left} s`, `Hand in progress · next step in ${left} s`)}
              </strong>
            )}
          </div>
        );
      })()}
      {!replaying && !mine && !eliminated && !myTableSeat && (
        <p className="online-muted" data-testid="p2p-poker-wait">
          {L(lang, 'Tu n’as pas de siège dans cette main : tu regardes la table.', 'You have no seat in this hand: you are watching the table.')}
        </p>
      )}

      {allHandsOpen && (
        <div
          className="p2p-overlay p2p-all-hands-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={L(lang, 'Toutes les mains de la session', 'All hands in this session')}
          data-testid="p2p-all-hands"
          onClick={() => setAllHandsOpen(false)}
        >
          <div className="p2p-overlay__card p2p-summary-card p2p-all-hands-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="online-title">{L(lang, 'Toutes les mains', 'All hands')} ({handHistory.length})</h2>
            <p className="online-muted">{L(lang, 'Clique sur une main pour lancer sa relecture.', 'Click a hand to play its replay.')}</p>
            <div className="p2p-all-hands-list" data-testid="p2p-all-hands-list">
              {handHistory.length === 0 && <p className="online-muted">{L(lang, 'Aucune main terminée.', 'No finished hand yet.')}</p>}
              {handHistory.map((entry) => {
                const h = entry.summary;
                return (
                  <div key={h.handNo} className="p2p-all-hands__row-wrap">
                    <button
                      type="button"
                      className="online-recent-hands__row p2p-all-hands__row"
                      data-testid={`p2p-all-hand-${h.handNo}`}
                      disabled={!entry.replay || entry.replay.frames.length <= 1}
                      onClick={() => openHandReplay(entry)}
                    >
                      <span className="online-recent-hands__no">#{h.handNo}</span>
                      <span className="online-recent-hands__board">
                        {h.board.length > 0
                          ? h.board.map((c, i) => (
                              <span key={i} className={`online-card online-recent-hands__card${c.s === '♥' || c.s === '♦' ? ' online-card--red' : ''}`}>
                                {c.r}{c.s}
                              </span>
                            ))
                          : '—'}
                      </span>
                      <span className="online-recent-hands__win">
                        🏆 {h.winners.length > 0 ? h.winners.map((w) => `${w.name} +${jt(w.amount)}`).join(' · ') : L(lang, 'Sans gagnant', 'No winner')}
                      </span>
                      <span className="online-recent-hands__pot">{L(lang, 'Pot', 'Pot')} {jt(h.pot)}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--compact p2p-copy-hand-btn"
                      data-testid={`p2p-copy-hand-${h.handNo}`}
                      onClick={() => {
                        const text = buildHandText(h);
                        void copyToClipboard(text).then((ok) => {
                          if (ok) {
                            setCopiedHand(h.handNo);
                            setHandCopyFallback(null);
                          } else {
                            setCopiedHand(null);
                            setHandCopyFallback(text);
                          }
                        });
                      }}
                    >
                      {copiedHand === h.handNo ? L(lang, 'Main copiée ✓', 'Hand copied ✓') : L(lang, 'Copier cette main', 'Copy this hand')}
                    </button>
                  </div>
                );
              })}
            </div>
            {handCopyFallback && (
              <label className="online-field" data-testid="p2p-copy-hand-fallback">
                <span>{L(lang, 'Copie manuelle de la main', 'Manual copy of the hand')}</span>
                <textarea
                  className="online-input p2p-code-box"
                  readOnly
                  rows={3}
                  value={handCopyFallback}
                  data-testid="p2p-copy-hand-fallback-text"
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.currentTarget.select()}
                />
              </label>
            )}
            <div className="online-actions">
              <button type="button" className="btn btn--gold" data-testid="p2p-all-hands-close" onClick={() => setAllHandsOpen(false)}>
                {L(lang, 'Retour à la table', 'Back to the table')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
