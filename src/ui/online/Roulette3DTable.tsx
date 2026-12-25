import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { useGameStore } from '../../game/store';
import { jt, joinShareLink } from '../../net/onlineLogic';
import { useOnlineStore, type TableState } from '../../net/onlineStore';
import { startTableAmbience, stopTableAmbience, tableSfx, unlockTableAudio } from '../../net/p2p/sfx';
import {
  makeRouletteBetKey,
  ROULETTE_PAYOUTS,
  rouletteBetLabel,
  rouletteBetNumbers,
  rouletteColor,
  type RouletteBet,
  type RouletteBetType,
} from '../../games/roulette';
import { realTableRows } from '../../games/phase19/announcedBets';
import { L, type Lang } from '../../polish/polish';
import { pausableNow } from '../../net/p2p/pausableClock';
import { usePolish } from '../../polish/polishStore';
import { OnlineRouletteScene, type RouletteBetLabel } from '../../three/online/OnlineRouletteScene';
import { CopyFeedback, useCopyFeedback } from './parts';

type MatMode = 'straight' | 'split' | 'street' | 'corner';

const MAT_MODES: Array<{ id: MatMode; fr: string; en: string }> = [
  { id: 'straight', fr: 'Plein', en: 'Straight' },
  { id: 'split', fr: 'Cheval', en: 'Split' },
  { id: 'street', fr: 'Transversale', en: 'Street' },
  { id: 'corner', fr: 'Carré', en: 'Corner' },
];

const SIMPLE_BETS: Array<{ type: RouletteBetType; fr: string; en: string; red?: boolean; dark?: boolean }> = [
  { type: 'low', fr: '1-18', en: '1-18' },
  { type: 'even', fr: 'PAIR', en: 'EVEN' },
  { type: 'red', fr: 'ROUGE', en: 'RED', red: true },
  { type: 'black', fr: 'NOIR', en: 'BLACK', dark: true },
  { type: 'odd', fr: 'IMPAIR', en: 'ODD' },
  { type: 'high', fr: '19-36', en: '19-36' },
];

const CHIPS = [5, 10, 20, 50, 100];

function numberBetForMode(mode: MatMode, n: number): { type: RouletteBetType; numbers: number[] } | null {
  if (mode === 'straight') return { type: 'straight', numbers: [n] };
  if (n === 0) return mode === 'split' ? { type: 'split', numbers: [0, 1] } : null;
  if (mode === 'split') {
    const col = Math.floor((n - 1) / 3);
    const partner = col < 11 ? n + 3 : n - 3;
    return { type: 'split', numbers: [n, partner] };
  }
  if (mode === 'street') {
    const start = Math.floor((n - 1) / 3) * 3 + 1;
    return { type: 'street', numbers: [start, start + 1, start + 2] };
  }
  let start = n % 3 === 0 ? n - 1 : n;
  if (start > 32) start -= 3;
  if (start <= 0 || start > 32 || (start - 1) % 3 === 2) return null;
  return { type: 'corner', numbers: [start, start + 1, start + 3, start + 4] };
}

function colorClass(n: number): string {
  const c = rouletteColor(n);
  return c === 'green' ? 'is-green' : c === 'red' ? 'is-red' : 'is-black';
}

function colorLabel(lang: Lang, n: number): string {
  const c = rouletteColor(n);
  return c === 'green' ? L(lang, 'Zéro vert', 'Green zero') : c === 'red' ? L(lang, 'Rouge', 'Red') : L(lang, 'Noir', 'Black');
}

/** Libellé bilingue d'une mise (les libellés stockés côté serveur sont en français). */
export function betLabelLang(lang: Lang, bet: Pick<RouletteBet, 'type' | 'numbers'>): string {
  if (lang === 'fr') return rouletteBetLabel(bet.type, bet.numbers);
  const sorted = [...bet.numbers].sort((a, b) => a - b);
  switch (bet.type) {
    case 'straight':
      return `Straight ${sorted[0]}`;
    case 'split':
      return `Split ${sorted.join('-')}`;
    case 'street':
      return `Street ${sorted.join('-')}`;
    case 'corner':
      return `Corner ${sorted.join('-')}`;
    case 'red':
      return 'Red';
    case 'black':
      return 'Black';
    case 'odd':
      return 'Odd';
    case 'even':
      return 'Even';
    case 'low':
      return 'Low (1-18)';
    case 'high':
      return 'High (19-36)';
    case 'dozen': {
      const start = Math.min(...sorted);
      return start <= 12 ? '1st dozen' : start <= 24 ? '2nd dozen' : '3rd dozen';
    }
    case 'column':
      return `Column ${((sorted[0] ?? 1) - 1) % 3 + 1}`;
  }
}

function useRemaining(table: TableState): number {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (table.deadline === null) {
      setRemaining(0);
      return;
    }
    // L'heure de l'hôte et celle du navigateur peuvent différer : on part de l'écart annoncé.
    const end = pausableNow() + Math.max(0, table.deadline - table.now);
    const tick = () => setRemaining(Math.max(0, Math.ceil((end - pausableNow()) / 1000)));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [table.deadline, table.now]);
  return remaining;
}

/** Table de roulette 3D « entre amis » : tapis cliquable, mises synchronisées, bille et gains. */
export default function Roulette3DTable({ table, meId }: { table: TableState; meId: string }) {
  const lang = usePolish((s) => s.lang);
  const low = useGameStore((s) => s.quality === 'low');
  const action = useOnlineStore((s) => s.action);
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OnlineRouletteScene | null>(null);
  const [labels, setLabels] = useState<RouletteBetLabel[]>([]);
  const [chip, setChip] = useState(10);
  const [mode, setMode] = useState<MatMode>('straight');
  const [notice, setNotice] = useState<string | null>(null);
  const copyFeedback = useCopyFeedback();
  const spinRoundRef = useRef(-1);
  const announcedRef = useRef('');
  const r = table.roulette;
  const remaining = useRemaining(table);
  const phase = r?.phase ?? table.phase;

  useEffect(() => {
    startTableAmbience('roulette');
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
    const scene = new OnlineRouletteScene(el, {
      quality: low ? 'low' : 'high',
      onLabels: (next) => setLabels(next),
    });
    sceneRef.current = scene;
    scene.sync(table);
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // La scène se remonte seulement au changement de qualité ; l'état est synchronisé à part.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [low]);

  useEffect(() => {
    sceneRef.current?.sync(table);
  }, [table]);

  // Lancer de bille : déclenché une fois par manche quand l'hôte passe en phase « spinning ».
  useEffect(() => {
    if (!r || r.phase !== 'spinning' || r.result === null) return;
    if (spinRoundRef.current === r.roundNo) return;
    spinRoundRef.current = r.roundNo;
    sceneRef.current?.spin(r.result, 5.6);
    tableSfx('chip');
  }, [r]);

  // Annonce du croupier (option « Le croupier annonce les mises ») : voix / signal court.
  useEffect(() => {
    if (!r) return;
    const key = `${r.roundNo}:${r.phase}`;
    if (announcedRef.current === key) return;
    announcedRef.current = key;
    if (!r.announceBets) return;
    try {
      if (r.phase === 'spinning') audio.announceDealer(L(lang, 'Les jeux sont faits. Rien ne va plus.', 'No more bets.'), lang);
      else if (r.phase === 'result' && r.result !== null) {
        audio.announceDealer(`${L(lang, 'Numéro', 'Number')} ${r.result}, ${colorLabel(lang, r.result)}`, lang);
      }
    } catch {
      // voix indisponible : le panneau écrit reste lisible
    }
  }, [r, lang]);

  if (!r) return null;

  const myBetList: RouletteBet[] = r.bets[meId] ?? [];
  const myTotal = r.totals[meId] ?? 0;
  const mySeat = table.seats.find((s) => s?.id === meId);
  const myStack = mySeat?.stack ?? 0;
  const canBet = phase === 'betting' && !table.watching && !table.spectating && !!mySeat;
  const isHost = table.you === table.hostId;
  const inviteLink = typeof window === 'undefined' || !table.code ? '' : joinShareLink(window.location.origin, window.location.pathname, table.code);
  const send = (act: string, payload: Record<string, unknown> = {}) => void action(act, payload);

  const amountOn = (type: RouletteBetType, numbers: number[]): number => {
    const key = makeRouletteBetKey(type, numbers);
    return myBetList.find((b) => b.key === key)?.amount ?? 0;
  };

  const place = (type: RouletteBetType, numbers: number[]) => {
    if (!canBet) return;
    if (myStack < chip) {
      setNotice(L(lang, 'Jetons d’entraînement insuffisants pour ce jeton.', 'Not enough practice chips for this chip.'));
      return;
    }
    setNotice(null);
    tableSfx('chip');
    send('roulette:bet', { type, numbers, amount: chip });
  };

  const onNumber = (n: number) => {
    if (!canBet) return;
    const bet = numberBetForMode(mode, n);
    if (!bet) {
      setNotice(
        mode === 'corner'
          ? L(lang, 'Choisis un numéro de 1 à 32 pour un carré.', 'Pick a number from 1 to 32 for a corner bet.')
          : L(lang, 'Choisis un numéro de 1 à 36.', 'Pick a number from 1 to 36.'),
      );
      return;
    }
    place(bet.type, bet.numbers);
  };

  const statusText =
    phase === 'betting'
      ? L(lang, `Placez vos jetons · les mises ferment dans ${remaining} s`, `Place your chips · betting closes in ${remaining} s`)
      : phase === 'spinning'
        ? L(lang, 'Les jeux sont faits · la bille tourne…', 'No more bets · the ball is spinning…')
        : phase === 'result'
          ? L(lang, 'Résultat du tour', 'Round result')
          : L(lang, 'Roulette entre amis', 'Roulette with friends');

  return (
    <div className="p3d p3d--rl" data-p2p-game="roulette" data-testid="p2p-rl-3d">
      <div className="p3d__stage p3d__stage--rl" ref={mountRef}>
        <div className="p3d__hud">
          <span className="p3d__logo">🎡 ROYALE ROULETTE</span>
          <span className="online-game__status" data-testid="p2p-rl-status">{statusText}</span>
          {r.result !== null && (
            <span className={`p2p-rl-lastnum ${colorClass(r.result)}`} data-testid="p2p-rl-last-number" title={L(lang, 'Dernier numéro tiré', 'Last drawn number')}>
              {r.result}
            </span>
          )}
          {phase === 'betting' && <span className="p3d__timer" data-testid="p2p-rl-timer">⏱ {remaining} s</span>}
        </div>

        <div className="p2p-rl-labels" aria-hidden="true">
          {labels.map((l) => (
            <span key={l.id} className="p3d__bet-tag p2p-rl-bet-tag" style={{ left: `${l.x}%`, top: `${l.y}%` }} data-testid={`p2p-rl-bet-tag-${l.id}`}>
              <i style={{ background: l.color }} /> {l.name} · {jt(l.total)}
            </span>
          ))}
        </div>

        {r.history.length > 0 && (
          <div className="p2p-rl-history" data-testid="p2p-rl-history" aria-label={L(lang, 'Historique des tirages', 'Draw history')}>
            {r.history.slice(0, 10).map((h) => (
              <span key={h.roundNo} className={`roulette__history-num ${colorClass(h.result)}`} title={`${L(lang, 'Tour', 'Round')} ${h.roundNo}`}>
                {h.result}
              </span>
            ))}
          </div>
        )}
      </div>

      {phase === 'result' && r.lastResult && r.result !== null && (
        <div className="online-result-panel p2p-rl-result" data-testid="p2p-rl-result">
          <strong>
            {L(lang, 'Numéro sorti', 'Winning number')} :{' '}
            <span className={`p2p-rl-result-ball ${colorClass(r.result)}`} data-testid="p2p-rl-result-number">{r.result}</span>{' '}
            {colorLabel(lang, r.result)}
          </strong>
          {r.totalByPlayer.length === 0 && <span className="online-muted">{L(lang, 'Aucune mise sur ce tour.', 'No bets this round.')}</span>}
          {r.totalByPlayer.map((p) => {
            const ret = r.lastResult?.returned[p.id] ?? 0;
            const net = ret - (r.lastResult?.bet[p.id] ?? 0);
            return (
              <span key={`res-${p.id}`} data-testid={`p2p-rl-result-${p.id}`}>
                {p.name} : {L(lang, 'misé', 'bet')} {jt(r.lastResult?.bet[p.id] ?? 0)} · {net >= 0 ? `+${jt(net)}` : jt(net)}
              </span>
            );
          })}
          <span className="online-muted">{L(lang, 'Nouveau tour de mise dans quelques secondes, ou appuie sur Rejouer.', 'Next betting round in a few seconds, or press Replay.')}</span>
        </div>
      )}

      {r.announceBets && (
        <div className="p2p-rl-announce" data-testid="p2p-rl-announce" role="status">
          <strong>📣 {L(lang, 'Le croupier annonce les mises', 'The dealer calls the bets')}</strong>
          {r.totalByPlayer.length === 0 ? (
            <span className="online-muted">{L(lang, 'Aucune mise pour l’instant.', 'No bets yet.')}</span>
          ) : (
            <ul>
              {r.totalByPlayer.map((p) => (
                <li key={`ann-${p.id}`} data-testid={`p2p-rl-announce-${p.id}`}>
                  <b>{p.name}</b> — {jt(p.total)} : {(r.bets[p.id] ?? []).map((b) => `${betLabelLang(lang, b)} (${jt(b.amount)})`).join(', ')}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="online-poker-actions p3d__dock p2p-rl-dock" data-testid="p2p-rl-actions-dock">
        <div className="p2p-rl-totals" data-testid="p2p-rl-totals">
          {r.totalByPlayer.length === 0 ? (
            <span className="online-muted">{L(lang, 'Mises du tour : aucune pour l’instant.', 'Round bets: none yet.')}</span>
          ) : (
            r.totalByPlayer.map((p) => (
              <span key={`tot-${p.id}`} className="p2p-rl-total-pill" data-testid={`p2p-rl-total-${p.id}`}>
                {p.name} · <b>{jt(p.total)}</b>
              </span>
            ))
          )}
        </div>

        <div className="online-actions p2p-replay-row">
          {phase === 'betting' && isHost && !table.watching && (
            <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-rl-spin" onClick={() => send('roulette:spin')}>
              {L(lang, 'Lancer la bille maintenant', 'Spin the ball now')}
            </button>
          )}
          {phase === 'result' && (
            <>
              <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-rl-replay" onClick={() => send('table:replay')}>
                {L(lang, 'Rejouer', 'Replay')}
              </button>
              <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-rl-copy-link" onClick={() => void copyFeedback.copy(inviteLink, 'link')}>
                {copyFeedback.state.status === 'ok' ? L(lang, 'Lien copié ✓', 'Link copied ✓') : L(lang, 'Copier le lien', 'Copy link')}
              </button>
            </>
          )}
        </div>
        {phase === 'result' && (
          <CopyFeedback state={copyFeedback.state} testId="p2p-rl-copy-fallback" onCopied={() => copyFeedback.markOk('link', inviteLink)} />
        )}

        {canBet && (
          <div className="p2p-rl-betpanel" data-testid="p2p-rl-bet-panel">
            <div className="p2p-rl-toolbar">
              <div className="online-chips" role="group" aria-label={L(lang, 'Valeur du jeton', 'Chip value')}>
                {CHIPS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`online-chip${chip === v ? ' online-chip--on' : ''}`}
                    data-testid={`p2p-rl-chip-${v}`}
                    disabled={v > myStack}
                    onClick={() => {
                      setChip(v);
                      setNotice(null);
                    }}
                  >
                    {jt(v)}
                  </button>
                ))}
              </div>
              <div className="p2p-rl-modes" role="group" aria-label={L(lang, 'Type de mise sur les numéros', 'Number bet type')}>
                {MAT_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`roulette__mode${mode === m.id ? ' is-active' : ''}`}
                    data-testid={`p2p-rl-mode-${m.id}`}
                    aria-pressed={mode === m.id}
                    onClick={() => {
                      setMode(m.id);
                      setNotice(null);
                    }}
                  >
                    {L(lang, m.fr, m.en)}
                  </button>
                ))}
              </div>
            </div>

            <div className="roulette__board-scroll p2p-rl-board-scroll">
              <div className="roulette__board p2p-rl-board">
                <button
                  type="button"
                  className={`rk rk--zero ${amountOn('straight', [0]) > 0 ? 'has-chip' : ''}`}
                  data-testid="p2p-rl-num-0"
                  onClick={() => onNumber(0)}
                  aria-label={L(lang, 'Numéro 0, plein 35 contre 1', 'Number 0, straight 35 to 1')}
                >
                  <span className="rk__num">0</span>
                  {amountOn('straight', [0]) > 0 && <span className="rk__chip">{jt(amountOn('straight', [0]))}</span>}
                </button>
                <div className="roulette__grid">
                  {realTableRows().flat().map((n) => {
                    const bet = numberBetForMode(mode, n);
                    const amount = bet ? amountOn(bet.type, bet.numbers) : 0;
                    return (
                      <button
                        key={n}
                        type="button"
                        className={`rk rk--num ${colorClass(n)}${amount > 0 ? ' has-chip' : ''}`}
                        data-testid={`p2p-rl-num-${n}`}
                        onClick={() => onNumber(n)}
                        aria-label={L(lang, `Numéro ${n} ${colorLabel(lang, n)}`, `Number ${n} ${colorLabel(lang, n)}`)}
                      >
                        <span className="rk__num">{n}</span>
                        {amount > 0 && <span className="rk__chip">{jt(amount)}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="roulette__cols">
                  {[1, 2, 3].map((c) => {
                    const nums = rouletteBetNumbers('column', c);
                    const amount = amountOn('column', nums);
                    return (
                      <button
                        key={c}
                        type="button"
                        className={`rk rk--outside rk--column${amount > 0 ? ' has-chip' : ''}`}
                        data-testid={`p2p-rl-col-${c}`}
                        onClick={() => place('column', nums)}
                        aria-label={L(lang, `Colonne ${c}, 2 contre 1`, `Column ${c}, 2 to 1`)}
                      >
                        <span className="rk__num">{L(lang, `Col. ${c}`, `Col. ${c}`)}</span>
                        <span className="rk__pay">2:1</span>
                        {amount > 0 && <span className="rk__chip">{jt(amount)}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="roulette__dozens">
                  {[1, 2, 3].map((d) => {
                    const nums = rouletteBetNumbers('dozen', d);
                    const amount = amountOn('dozen', nums);
                    return (
                      <button
                        key={d}
                        type="button"
                        className={`rk rk--outside rk--dozen${amount > 0 ? ' has-chip' : ''}`}
                        data-testid={`p2p-rl-dozen-${d}`}
                        onClick={() => place('dozen', nums)}
                        aria-label={L(lang, `${d === 1 ? '1re' : d === 2 ? '2e' : '3e'} douzaine, 2 contre 1`, `${d === 1 ? '1st' : d === 2 ? '2nd' : '3rd'} dozen, 2 to 1`)}
                      >
                        <span className="rk__num">{L(lang, `${d === 1 ? '1re' : d === 2 ? '2e' : '3e'} 12`, `${d === 1 ? '1st' : d === 2 ? '2nd' : '3rd'} 12`)}</span>
                        <span className="rk__pay">2:1</span>
                        {amount > 0 && <span className="rk__chip">{jt(amount)}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="roulette__simples">
                  {SIMPLE_BETS.map((s) => {
                    const nums = rouletteBetNumbers(s.type);
                    const amount = amountOn(s.type, nums);
                    return (
                      <button
                        key={s.type}
                        type="button"
                        className={`rk rk--outside rk--simple${s.red ? ' is-red' : ''}${s.dark ? ' is-black' : ''}${amount > 0 ? ' has-chip' : ''}`}
                        data-testid={`p2p-rl-${s.type}`}
                        onClick={() => place(s.type, nums)}
                        aria-label={L(lang, `${s.fr === '1-18' ? 'Manque' : s.fr === '19-36' ? 'Passe' : s.fr}, ${ROULETTE_PAYOUTS[s.type]} contre 1`, `${s.en === '1-18' ? 'Low' : s.en === '19-36' ? 'High' : s.en}, ${ROULETTE_PAYOUTS[s.type]} to 1`)}
                      >
                        <span className="rk__num">{L(lang, s.fr, s.en)}</span>
                        {amount > 0 && <span className="rk__chip">{jt(amount)}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p2p-rl-footer">
              <span className="p2p-rl-mybet" data-testid="p2p-rl-my-total">
                {L(lang, 'Ta mise', 'Your bet')} : <b>{jt(myTotal)}</b> · {L(lang, 'Jetons', 'Chips')} : {jt(myStack)}
              </span>
              <div className="online-actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--compact"
                  data-testid="p2p-rl-undo"
                  disabled={myBetList.length === 0}
                  onClick={() => send('roulette:undo')}
                >
                  {L(lang, 'Annuler', 'Undo')}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--compact"
                  data-testid="p2p-rl-clear"
                  disabled={myBetList.length === 0}
                  onClick={() => send('roulette:clear')}
                >
                  {L(lang, 'Effacer', 'Clear')}
                </button>
              </div>
            </div>
            {notice && <p className="online-error" role="alert" data-testid="p2p-rl-notice">{notice}</p>}
          </div>
        )}

        {phase === 'betting' && (table.watching || table.spectating) && (
          <p className="online-muted" data-testid="p2p-rl-watch-note">
            {L(lang, 'Spectateur : tu vois la bille, les mises et l’historique, sans poser de jetons.', 'Spectator: you see the ball, the bets and the history, without placing chips.')}
          </p>
        )}
        {phase !== 'betting' && r.totalByPlayer.length > 0 && !canBet && (
          <p className="online-muted" data-testid="p2p-rl-wait-note">
            {phase === 'result' && isHost
              ? L(lang, 'Appuie sur Rejouer ou attends le prochain tour de mise.', 'Press Replay or wait for the next betting round.')
              : L(lang, 'Prochain tour de mise dans quelques secondes…', 'Next betting round in a few seconds…')}
          </p>
        )}
      </div>
    </div>
  );
}
