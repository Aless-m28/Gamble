import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../game/store';
import { useOnlineStore, type BjHand, type Card, type TableState } from '../../net/onlineStore';
import { jt } from '../../net/onlineLogic';
import { startTableAmbience, stopTableAmbience, unlockTableAudio } from '../../net/p2p/sfx';
import { L, type Lang } from '../../polish/polish';
import { pausableNow } from '../../net/p2p/pausableClock';
import { usePolish } from '../../polish/polishStore';
import { OnlineBlackjackScene, type BjAnchor, type BjCameraView } from '../../three/online/OnlineBlackjackScene';
import { slotForSeat } from '../../three/online/pokerTableLayout';
import { joinShareLink } from '../../net/onlineLogic';
import { AvatarBadge, CopyFeedback, levelLabel, useCopyFeedback } from './parts';
import { useSeatLabelPositions } from './seatLabelLayout';

function handTotal(cards: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') {
      aces++;
      total += 11;
    } else if (c.r === 'K' || c.r === 'Q' || c.r === 'J' || c.r === '10') total += 10;
    else total += Number(c.r) || 0;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

function bjOutcomeLabel(lang: Lang, hand: BjHand): string {
  switch (hand.outcome) {
    case 'blackjack': return L(lang, 'Blackjack !', 'Blackjack!');
    case 'win': return L(lang, 'Gagné', 'Won');
    case 'push': return L(lang, 'Égalité', 'Push');
    case 'lose': return L(lang, 'Perdu', 'Lost');
    default: return hand.done ? L(lang, 'Terminé', 'Done') : L(lang, 'En jeu', 'Playing');
  }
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

/** Table de blackjack 3D « entre amis » : croupier, cartes visibles, jetons d'entraînement. */
export default function Blackjack3DTable({ table, meId }: { table: TableState; meId: string }) {
  const lang = usePolish((s) => s.lang);
  const low = useGameStore((s) => s.quality === 'low');
  const action = useOnlineStore((s) => s.action);
  const mountRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OnlineBlackjackScene | null>(null);
  const [anchors, setAnchors] = useState<BjAnchor[]>([]);
  const labelPositions = useSeatLabelPositions(anchors, mountRef, hudRef);
  const [cameraView, setCameraView] = useState<BjCameraView>('top');
  const [bet, setBet] = useState(50);
  // Lot 24 — changement de siège en blackjack entre deux manches.
  const [seatChangeOpen, setSeatChangeOpen] = useState(false);
  const [seatChangeChoice, setSeatChangeChoice] = useState<number | null>(null);
  const copyFeedback = useCopyFeedback();
  const remaining = useRemaining(table);
  const bj = table.blackjack;

  useEffect(() => {
    startTableAmbience('blackjack');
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
    const scene = new OnlineBlackjackScene(el, {
      quality: low ? 'low' : 'high',
      onAnchors: (next) => setAnchors(next),
      onCameraView: (view) => setCameraView(view),
    });
    sceneRef.current = scene;
    scene.sync(table, meId);
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // La scène se remonte seulement au changement de qualité ; l'état est synchronisé à part.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [low]);

  useEffect(() => {
    sceneRef.current?.sync(table, meId);
  }, [table, meId]);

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

  if (!bj) return null;

  const occupied = table.seats
    .map((seat, idx) => ({ seat, idx }))
    .filter((x): x is { seat: NonNullable<TableState['seats'][number]>; idx: number } => !!x.seat);
  const myPos = occupied.findIndex((x) => x.seat.id === meId || x.seat.id === table.you);
  const myIndex = myPos >= 0 ? myPos : 0;
  const occupiedCount = occupied.length;

  const humans = occupied.filter((x) => !x.seat.isBot);
  const mySeat = table.seats.find((s) => s?.id === meId) ?? null;
  const myStack = mySeat?.stack ?? 0;
  const freeTableSeats = table.seats.map((s, i) => (s === null ? i : -1)).filter((i) => i >= 0);
  const myHand = bj.hands[meId] ?? (table.you ? bj.hands[table.you] : undefined);
  const myActive = bj.phase === 'player' && (bj.actor === meId || (!!table.you && bj.actor === table.you));
  const phase = bj.phase;
  const dealerTotal = handTotal(bj.dealer);
  const hideHole = phase === 'player' || phase === 'betting';
  const clampBet = (n: number) => Math.max(table.minBet, Math.min(table.maxBet, Math.min(Math.max(0, myStack), Math.round(n) || 0)));
  const canBet = phase === 'betting' && !myHand && myStack >= table.minBet;
  const inviteLink =
    typeof window === 'undefined' || !table.code
      ? ''
      : joinShareLink(window.location.origin, window.location.pathname, table.code);
  const copyInviteLink = () => {
    if (!inviteLink) return;
    void copyFeedback.copy(inviteLink, 'link');
  };
  const send = (act: string, payload: Record<string, unknown> = {}) => void action(act, payload);

  const statusText =
    phase === 'betting'
      ? L(lang, 'Place ta mise d’entraînement', 'Place your practice bet')
      : phase === 'player'
        ? bj.actor
          ? `${L(lang, 'Au tour de', 'Turn:')} ${table.seats.find((s) => s?.id === bj.actor)?.name ?? '…'}`
          : L(lang, 'Distribution…', 'Dealing…')
        : phase === 'dealer'
          ? L(lang, 'La banque joue…', 'Dealer plays…')
          : phase === 'result'
            ? L(lang, 'Résultats de la manche', 'Round results')
            : L(lang, 'Manche terminée', 'Round over');

  return (
    <div className="p3d p3d--bj" data-p2p-game="blackjack" data-testid="p2p-bj-3d">
      <div className={`p3d__stage${phase === 'result' ? ' p3d__stage--result' : ''}`} ref={mountRef}>
        <div className="p3d__hud" ref={hudRef}>
          <span className="p3d__logo">♣ ROYALE BLACKJACK</span>
          <span className="online-game__status" data-testid="p2p-bj-status">
            {statusText}
          </span>
          <span className="p3d__dealer-total" data-testid="p2p-bj-dealer-total" title={L(lang, 'Total de la banque', 'Dealer total')}>
            {L(lang, 'Banque', 'Dealer')} {bj.dealer.length === 0 ? '—' : hideHole ? `${handTotal(bj.dealer.slice(0, 1))} + ?` : dealerTotal}
          </span>
          {phase !== 'result' && phase !== 'betting' && remaining > 0 && (
            <span className="p3d__timer" data-testid="p2p-p3d-timer">⏱ {remaining} s</span>
          )}
          <button
            type="button"
            className="p3d__toggle-result p3d__toggle-camera"
            data-testid="p2p-bj-camera"
            onClick={() => sceneRef.current?.toggleCameraView()}
            title={L(lang, 'Basculer la vue du dessus / au siège (V)', 'Switch top view / seat view (V)')}
          >
            {cameraView === 'top' ? L(lang, 'Vue au siège', 'Seat view') : L(lang, 'Vue de dessus', 'Top view')}
          </button>
        </div>

        {occupied.map(({ seat }, pos) => {
          const slot = slotForSeat(pos, myIndex, occupiedCount);
          const a = anchors.find((x) => x.slot === slot);
          if (!a) return null;
          const lp = labelPositions[slot] ?? a;
          const hand = seat.id ? bj.hands[seat.id] : undefined;
          const isTurn = bj.phase === 'player' && bj.actor === seat.id;
          const won = bj.phase === 'result' && !!hand && (hand.outcome === 'win' || hand.outcome === 'blackjack');
          const cls = [
            'p3d__seat',
            isTurn ? 'is-turn' : '',
            seat.id === meId ? 'is-me' : '',
            won ? 'is-winner' : '',
            hand?.outcome === 'lose' ? 'is-folded' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={seat.id ?? seat.index} className={cls} style={{ left: `${lp.x}px`, top: `${lp.y}px` }} data-seat-label={slot} data-testid={`p2p-bj-seat-${seat.name}`}>
              <div className="p3d__seat-name">
                <AvatarBadge avatar={seat.avatar} size={18} />
                {seat.name}
                {seat.id === table.hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
                {seat.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
                {seat.isBot && seat.level && <span className="online-seat__tag">{levelLabel(lang, seat.level)}</span>}
                {seat.connected === false && <span className="online-seat__tag online-seat__tag--warn">{L(lang, 'hors ligne', 'offline')}</span>}
              </div>
              <div className="p3d__seat-sub">
                <span className="online-poker-seat__stack" data-testid={`p2p-bj-stack-${seat.name}`}>{jt(seat.stack ?? 0)}</span>
                {hand && hand.bet > 0 && <span className="p3d__seat-bet">{L(lang, 'Mise', 'Bet')} {jt(hand.bet)}</span>}
                {hand && hand.cards.length > 0 && <span className="p3d__seat-bet">{handTotal(hand.cards)}</span>}
                {isTurn && remaining > 0 && <span className="p3d__seat-bet">⏱ {remaining} s</span>}
              </div>
            </div>
          );
        })}

      </div>

      {phase === 'result' && (
        <div className="online-result-panel" data-testid="p2p-bj-result">
          <strong>
            {L(lang, 'Banque', 'Dealer')} : {dealerTotal}
            {dealerTotal > 21 ? ` — ${L(lang, 'la banque saute !', 'dealer busts!')}` : ''}
          </strong>
          {humans.map(({ seat }) => {
            const hand = seat.id ? bj.hands[seat.id] : undefined;
            if (!hand) return null;
            return (
              <span key={`res-${seat.id ?? seat.index}`}>
                {seat.name} : {handTotal(hand.cards)} — {bjOutcomeLabel(lang, hand)}
                {hand.returned > 0 ? ` (+${jt(hand.returned)})` : ''}
              </span>
            );
          })}
          <span className="online-muted">{L(lang, 'Nouvelle manche dans quelques secondes, ou appuie sur Rejouer.', 'Next round in a few seconds, or press Replay.')}</span>
        </div>
      )}

      <div className="online-poker-actions p3d__dock" data-testid="p2p-bj-actions-dock">
        {phase === 'result' && (
          <div className="online-actions p2p-replay-row">
            <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-bj-replay" onClick={() => send('table:replay')}>
              {L(lang, 'Rejouer', 'Replay')}
            </button>
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-bj-copy-link" onClick={copyInviteLink}>
              {copyFeedback.state.status === 'ok' ? L(lang, 'Lien copié ✓', 'Link copied ✓') : L(lang, 'Copier le lien', 'Copy link')}
            </button>
          </div>
        )}
        {phase === 'result' && (
          <CopyFeedback
            state={copyFeedback.state}
            testId="p2p-bj-copy-fallback"
            onCopied={() => copyFeedback.markOk('link', inviteLink)}
          />
        )}
        {myHand && myHand.cards.length > 0 && (
          <p className="online-muted" data-testid="p2p-bj-my-hand">
            {L(lang, 'Ta main', 'Your hand')} : {myHand.cards.map((c) => `${c.r}${c.s}`).join(' ')} · {handTotal(myHand.cards)}
            {myHand.returned > 0 ? ` · +${jt(myHand.returned)}` : ''}
          </p>
        )}

        {phase === 'betting' && (
          <div data-testid="p2p-bj-bet-panel">
            {myHand ? (
              <p className="online-game__status" data-testid="p2p-bj-bet-placed">
                {L(lang, `Mise placée : ${jt(myHand.bet)} — en attente des autres joueurs ou de la distribution…`, `Bet placed: ${jt(myHand.bet)} — waiting for other players or the deal…`)}
              </p>
            ) : canBet ? (
              <>
                <div className="online-chips">
                  {[10, 50, 100, 250].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`online-chip${bet === v ? ' online-chip--on' : ''}`}
                      disabled={v > myStack}
                      onClick={() => setBet(clampBet(v))}
                    >
                      {jt(v)}
                    </button>
                  ))}
                </div>
                <div className="online-row">
                  <label className="online-field online-field--inline">
                    <span>{L(lang, 'Mise (jetons d’entraînement)', 'Bet (practice chips)')}</span>
                    <input
                      className="online-input online-input--num"
                      type="number"
                      data-testid="p2p-bj-bet-input"
                      min={table.minBet}
                      max={Math.min(table.maxBet, myStack)}
                      step={10}
                      value={bet}
                      onChange={(e) => setBet(clampBet(Number(e.target.value)))}
                      onKeyDown={(e) => e.stopPropagation()}
                    />
                  </label>
                  <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-bj-bet" onClick={() => send('bj:bet', { amount: clampBet(bet) })}>
                    {L(lang, `Miser ${jt(clampBet(bet))}`, `Bet ${jt(clampBet(bet))}`)}
                  </button>
                </div>
                <p className="online-muted">
                  {L(lang, `Mise de ${table.minBet} à ${table.maxBet} JT. Le temps de mise est limité, la manche se lance ensuite automatiquement.`, `Bet from ${table.minBet} to ${table.maxBet} JT. Betting time is limited, then the round starts automatically.`)}
                </p>
              </>
            ) : (
              <p className="online-muted">{L(lang, 'Jetons d’entraînement en cours de recharge…', 'Practice chips are being refilled…')}</p>
            )}
          </div>
        )}

        {phase === 'player' && myHand && (
          <div data-testid="p2p-bj-actions">
            {myActive ? (
              <div className="online-actions">
                <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-bj-hit" onClick={() => send('bj:hit')}>
                  {L(lang, 'Tirer', 'Hit')}
                </button>
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-bj-stand" onClick={() => send('bj:stand')}>
                  {L(lang, 'Rester', 'Stand')}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--compact"
                  data-testid="p2p-bj-double"
                  disabled={myHand.cards.length !== 2 || myHand.doubled || myStack < myHand.bet}
                  onClick={() => send('bj:double')}
                >
                  {L(lang, 'Doubler', 'Double')}
                </button>
                {(table.timeBankMs ?? 0) > 0 && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact p2p-timebank-btn"
                    data-testid="p2p-bj-time-bank"
                    onClick={() => send('table:timebank')}
                    title={L(lang, 'Ajoute 30 s à ton tour (une fois par session)', 'Add 30 s to your turn (once per session)')}
                  >
                    ⏱ {L(lang, 'Banque de temps 30 s', 'Time bank 30 s')}
                  </button>
                )}
              </div>
            ) : (
              <p className="online-muted" data-testid="p2p-bj-wait">
                {myHand.done
                  ? L(lang, 'Ta main est terminée. En attente des autres joueurs…', 'Your hand is done. Waiting for the other players…')
                  : L(lang, 'En attente de ton tour…', 'Waiting for your turn…')}
              </p>
            )}
          </div>
        )}

        {phase === 'dealer' && <p className="online-muted">{L(lang, 'La banque tire ses cartes…', 'The dealer draws…')}</p>}
      </div>

      {mySeat && !table.watching && !table.eliminated && (phase === 'betting' || phase === 'result') && table.phase !== 'finished' && (
        <div className="p2p-change-seat p2p-change-seat--dock" data-testid="p2p-bj-change-seat-box">
          {!seatChangeOpen ? (
            <button
              type="button"
              className="btn btn--ghost btn--compact"
              data-testid="p2p-bj-change-seat"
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
                    data-testid={`p2p-bj-change-seat-${i}`}
                    onClick={() => setSeatChangeChoice(i)}
                  >
                    {L(lang, `Siège ${i + 1}`, `Seat ${i + 1}`)}
                  </button>
                ))
              )}
              <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-bj-change-seat-cancel" onClick={() => setSeatChangeOpen(false)}>
                {L(lang, 'Annuler', 'Cancel')}
              </button>
            </div>
          ) : (
            <div className="p2p-change-seat__confirm" data-testid="p2p-bj-change-seat-confirm-box">
              <span>{L(lang, `Passer au siège ${seatChangeChoice + 1} maintenant ?`, `Move to seat ${seatChangeChoice + 1} now?`)}</span>
              <button
                type="button"
                className="btn btn--gold btn--compact"
                data-testid="p2p-bj-change-seat-confirm"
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
                data-testid="p2p-bj-change-seat-cancel"
                onClick={() => setSeatChangeChoice(null)}
              >
                {L(lang, 'Annuler', 'Cancel')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
