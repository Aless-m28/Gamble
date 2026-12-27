import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useGameStore } from '../../game/store';
import { useBankBalance } from '../../economy/bank';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { activeHand, canDouble, canSplit, handValue } from '../../games/blackjack';
import { makeRouletteBetKey, totalRouletteBet, rouletteColor, type RouletteBetType } from '../../games/roulette';
import { canGoAllIn, evaluateBest, legalActions } from '../../games/poker';
import { crapsAtRisk } from '../../games/craps';
import type { BaccaratBets } from '../../games/baccarat';
import {
  BACCARAT_CHIPS,
  BLACKJACK_CHIPS,
  CRAPS_CHIPS,
  ROULETTE_CHIPS,
  tableLimitsFor,
  useTableStore,
  type TableGameKind,
} from '../../games/tableStore';
import { tableScreenPoint, type TableCameraKind, type TableCameraMood } from '../../game/camera/tableCamera';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import ShortcutBar from './ShortcutBar';
import { pokerHudAnchors } from './pokerHudLayout';

const CHIP_STYLES: Record<number, string> = {
  5: 'chip--red',
  10: 'chip--blue',
  20: 'chip--green',
  25: 'chip--blue',
  40: 'chip--green',
  50: 'chip--gold',
  100: 'chip--black',
  200: 'chip--gold',
  250: 'chip--black',
  500: 'chip--purple',
};

interface ScreenPoint {
  x: number;
  y: number;
}

const CAM_KIND: Record<TableGameKind, TableCameraKind> = {
  roulette: 'roulette',
  blackjack: 'blackjack',
  baccarat: 'baccarat',
  poker: 'poker',
  craps: 'craps',
};

const POKER_SEAT: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 0.66 },
  { x: -0.88, z: 0.36 },
  { x: -0.46, z: -0.78 },
  { x: 0.46, z: -0.78 },
  { x: 0.88, z: 0.36 },
];

type PlaceBetFn = (type: RouletteBetType, numbers: number[]) => void;

function colorClass(n: number): string {
  const c = rouletteColor(n);
  return c === 'green' ? 'is-green' : c === 'red' ? 'is-red' : 'is-black';
}

function useAspect(): number {
  const [aspect, setAspect] = useState(() => window.innerWidth / Math.max(1, window.innerHeight));
  useEffect(() => {
    const onResize = () => setAspect(window.innerWidth / Math.max(1, window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return aspect;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

interface HotProps {
  at: ScreenPoint;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  label?: string;
  testId?: string;
}

/** Zone cliquable posée sur un point du tapis 3D projeté à l'écran. */
function Hot({ at, children, onClick, disabled, className, title, label, testId }: HotProps) {
  const style: CSSProperties = { left: `${(at.x * 100).toFixed(2)}%`, top: `${(at.y * 100).toFixed(2)}%` };
  if (!onClick) {
    return (
      <div className={`t3d__tag${className ? ` ${className}` : ''}`} style={style} aria-label={label} data-testid={testId}>
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`t3d__hot${className ? ` ${className}` : ''}`}
      style={style}
      disabled={disabled}
      data-testid={testId}
      title={title}
      aria-label={label ?? title}
      onClick={() => {
        audio.unlock();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

function Chips({
  values,
  active,
  onPick,
  disabled,
  label,
}: {
  values: readonly number[];
  active: number;
  onPick: (value: number) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="t3d__chips" role="group" aria-label={label}>
      {values.map((value, i) => (
        <button
          key={value}
          type="button"
          className={`chip-btn t3d__chip ${CHIP_STYLES[value] ?? 'chip--gold'}${active === value ? ' is-active' : ''}`}
          disabled={disabled}
          aria-pressed={active === value}
          title={`${i + 1}`}
          onClick={() => {
            audio.unlock();
            onPick(value);
          }}
        >
          {value}
        </button>
      ))}
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="t3d__kbd">{children}</kbd>;
}

/** Vue de table 3D (Phase 36) : la main se joue sur le tapis, HUD minimal et zones cliquables. */
export default function Table3DView({ kind }: { kind: TableGameKind }) {
  const lang = usePolish((s) => s.lang);
  const aspect = useAspect();
  const cam = CAM_KIND[kind];

  // --- État commun ---
  const notice = useTableStore((s) => s.notice);
  const chip = useTableStore((s) => s.chip);
  const cameraView = useTableStore((s) => s.cameraView);
  const tableId = useTableStore((s) => s.tableId);
  const balance = useBankBalance();

  // --- Roulette ---
  const ruPhase = useTableStore((s) => s.roulettePhase);
  const ruBets = useTableStore((s) => s.rouletteBets);
  const ruLast = useTableStore((s) => s.rouletteLastBets);
  const ruResult = useTableStore((s) => s.rouletteResult);
  // --- Blackjack ---
  const bjBet = useTableStore((s) => s.bjBet);
  const bjLastBet = useTableStore((s) => s.bjLastBet);
  const bjRound = useTableStore((s) => s.bjRound);
  const roundToken = useTableStore((s) => s.roundToken);
  // --- Baccara ---
  const baBetting = useTableStore((s) => s.baBetting);
  const baLast = useTableStore((s) => s.baLastBets);
  const baPhase = useTableStore((s) => s.baPhase);
  const baRound = useTableStore((s) => s.baRound);
  const baPayouts = useTableStore((s) => s.baPayouts);
  // --- Poker ---
  const pokerHand = useTableStore((s) => s.pokerHand);
  // --- Craps ---
  const crPhase = useTableStore((s) => s.crapsPhase);
  const crPoint = useTableStore((s) => s.crapsPoint);
  const crBets = useTableStore((s) => s.crapsBets);
  const crLast = useTableStore((s) => s.crapsLastBets);
  const crRoll = useTableStore((s) => s.crapsRoll);

  // Blackjack : laisse la donne 3D se poser avant d'ouvrir les actions.
  const [gate, setGate] = useState<{ token: number; ready: boolean }>({ token: -1, ready: false });
  useEffect(() => {
    if (kind !== 'blackjack' || !bjRound || roundToken === 0) return;
    setGate({ token: roundToken, ready: false });
    const id = window.setTimeout(() => setGate({ token: roundToken, ready: true }), 1250);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, roundToken]);

  const bjPhase = bjRound?.phase ?? 'idle';
  const bjGateOpen = bjPhase === 'idle' || bjPhase === 'settled' || (gate.token === roundToken && gate.ready);
  const bjActive = bjRound ? activeHand(bjRound) : null;
  const bjStake = bjActive?.bet ?? bjBet;
  const bjCanDouble = bjRound ? canDouble(bjRound) && balance >= bjStake : false;
  const bjCanSplit = bjRound ? canSplit(bjRound) && balance >= bjStake : false;

  // --- Plans de caméra (identiques à Game.ts) pour caler les zones sur le tapis 3D ---
  const pokerComplete = pokerHand?.phase === 'complete';
  // Phase 37 : après l'annonce du gagnant au poker, le plan « gagnant » revient au repos après 3 s (comme la caméra).
  const [winnerSettled, setWinnerSettled] = useState(false);
  useEffect(() => {
    if (kind !== 'poker' || !pokerComplete) {
      setWinnerSettled(false);
      return;
    }
    setWinnerSettled(false);
    const id = window.setTimeout(() => setWinnerSettled(true), 3000);
    return () => window.clearTimeout(id);
  }, [kind, pokerComplete, pokerHand?.handNumber]);
  const rawMood: TableCameraMood =
    kind === 'roulette'
      ? ruPhase === 'spinning'
        ? 'wheel'
        : 'none'
      : kind === 'craps'
        ? crPhase === 'rolling'
          ? 'dice'
          : 'none'
        : kind === 'blackjack'
          ? bjRound
            ? bjPhase === 'dealer'
              ? 'dealer'
              : 'center'
            : 'none'
          : kind === 'baccarat'
            ? baPhase === 'dealing'
              ? 'dealer'
              : baPhase === 'result'
                ? 'center'
                : 'none'
            : pokerHand
              ? pokerComplete
                ? 'winner'
                : 'center'
              : 'none';
  // En vue de dessus, « center » = repos à la verticale ; « winner » (poker) revient à la verticale après 3 s.
  const winnerDone = rawMood === 'winner' && winnerSettled;
  const mood: TableCameraMood =
    cameraView === 'top'
      ? rawMood === 'center' || winnerDone
        ? 'none'
        : rawMood
      : winnerDone
        ? 'none'
        : rawMood;
  const pt = (x: number, z: number, y = 0.93): ScreenPoint =>
    tableScreenPoint(cam, { x, y, z }, aspect, mood, cameraView, window.innerHeight);

  // --- Poker : actions légales ---
  const pkLegal =
    kind === 'poker' && pokerHand && pokerHand.phase === 'betting' && pokerHand.toAct === 0
      ? legalActions(pokerHand, 0)
      : null;
  // Tapis utile seulement s'il peut suivre (tapis < mise à suivre) ou relancer ; sinon le bouton est désactivé.
  const pkCanAllIn = !!pkLegal && canGoAllIn(pkLegal);
  const pkHuman = pokerHand?.players[0];
  // Phase 40 : clic sur ses propres cartes au poker (comme au blackjack) = action principale, sinon agrandit la main.
  const [pkPeek, setPkPeek] = useState(false);
  useEffect(() => {
    setPkPeek(false);
  }, [pokerHand?.handNumber, pokerHand?.street, pokerHand?.toAct]);
  const pkPot = pokerHand ? pokerHand.players.reduce((sum, p) => sum + p.totalBet, 0) : 0;
  const [raiseTo, setRaiseTo] = useState(0);
  useEffect(() => {
    setRaiseTo(0);
  }, [pokerHand?.handNumber, pokerHand?.street, pokerHand?.toAct]);
  const pkRaiseValue = pkLegal
    ? pkLegal.maxRaiseTo > pkLegal.minRaiseTo
      ? Math.min(pkLegal.maxRaiseTo, Math.max(pkLegal.minRaiseTo, raiseTo === 0 ? pkLegal.minRaiseTo : raiseTo))
      : 0
    : 0;
  const pkQuickRaise = (fraction: number) => {
    if (!pkLegal || !pokerHand) return;
    const potAfter = pkPot + pkLegal.callAmount;
    const target = pokerHand.currentBet + Math.max(pokerHand.minRaise, potAfter * fraction);
    const rounded = Math.round(target / 10) * 10;
    setRaiseTo(Math.min(pkLegal.maxRaiseTo, Math.max(pkLegal.minRaiseTo, rounded)));
    audio.click();
  };
  const myValue =
    pokerHand && pkHuman && !pkHuman.folded && pokerHand.community.length >= 3 && pokerHand.phase === 'betting'
      ? (() => {
          try {
            return evaluateBest([...pkHuman.cards, ...pokerHand.community]);
          } catch {
            return null;
          }
        })()
      : null;

  // --- Roulette ---
  const ruSpinning = ruPhase === 'spinning';
  const ruTotal = totalRouletteBet(ruBets);
  const ruAmountOn = (type: RouletteBetType, numbers: number[]): number => {
    const key = makeRouletteBetKey(type, numbers);
    return ruBets.find((b) => b.key === key)?.amount ?? 0;
  };
  const placeRu: PlaceBetFn = (type, numbers) => {
    useTableStore.getState().placeRouletteBet(type, numbers);
  };
  const ruCanSpin = !ruSpinning && ruTotal > 0 && ruTotal <= balance;

  // --- Baccara ---
  const baDealing = baPhase === 'dealing';
  const baTotal = baBetting.player + baBetting.banker + baBetting.tie;
  const baLastTotal = baLast.player + baLast.banker + baLast.tie;
  const baRemovable = (Object.keys(baBetting) as Array<keyof BaccaratBets>).find((side) => baBetting[side] > 0);
  const baCanDeal = !baDealing && baTotal > 0 && baTotal <= balance;

  // --- Craps ---
  const crRolling = crPhase === 'rolling';
  const crRisk = crapsAtRisk(crBets);

  // --- Lot 33 bis / 34 : répétition exacte de la dernière mise, aussi en vue 3D ---
  const ruLastTotal = totalRouletteBet(ruLast);
  const ruLimits = tableLimitsFor('roulette', Date.now(), tableId);
  const ruRepeatDisabled =
    ruSpinning || ruLast.length === 0 || ruLastTotal < ruLimits.min || ruLastTotal > ruLimits.max || ruLastTotal > balance;
  const ruRepeatTitle =
    ruLast.length === 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : ruLastTotal > balance
        ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
        : ruLastTotal < ruLimits.min || ruLastTotal > ruLimits.max
          ? L(lang, `Mise précédente hors limites de la table (${ruLimits.min} à ${ruLimits.max} RC)`, `Previous bet outside table limits (${ruLimits.min} to ${ruLimits.max} RC)`)
          : L(lang, `Répéter exactement la mise précédente · ${formatChips(ruLastTotal)} RC`, `Repeat the exact previous bet · ${formatChips(ruLastTotal)} RC`);

  const bjLimits = tableLimitsFor('blackjack', Date.now(), tableId);
  const bjRepeatDisabled =
    bjLastBet <= 0 ||
    bjLastBet > balance ||
    bjLastBet < bjLimits.min ||
    bjLastBet > bjLimits.max ||
    (bjRound !== null && bjPhase !== 'settled');
  const bjRepeatTitle =
    bjLastBet <= 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : bjLastBet > balance
        ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
        : bjLastBet < bjLimits.min || bjLastBet > bjLimits.max
          ? L(lang, `Mise précédente hors limites de la table (${bjLimits.min} à ${bjLimits.max} RC)`, `Previous bet outside table limits (${bjLimits.min} to ${bjLimits.max} RC)`)
          : L(lang, `Répéter exactement la mise précédente · ${formatChips(bjLastBet)} RC`, `Repeat the exact previous bet · ${formatChips(bjLastBet)} RC`);
  const bjReplay = () => {
    audio.unlock();
    const store = useTableStore.getState();
    store.bjRepeatBet();
    if (useTableStore.getState().notice) return;
    useTableStore.getState().bjClearRound();
    useTableStore.getState().dealBlackjack();
  };

  const baLimits = tableLimitsFor('baccarat', Date.now(), tableId);
  const baRepeatDisabled =
    baDealing || baLastTotal === 0 || baLastTotal > balance || baLastTotal < baLimits.min || baLastTotal > baLimits.max;
  const baRepeatTitle =
    baLastTotal === 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : baLastTotal > balance
        ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
        : baLastTotal < baLimits.min || baLastTotal > baLimits.max
          ? L(lang, `Mise précédente hors limites de la table (${baLimits.min} à ${baLimits.max} RC)`, `Previous bet outside table limits (${baLimits.min} to ${baLimits.max} RC)`)
          : L(lang, `Répéter exactement la mise précédente · ${formatChips(baLastTotal)} RC`, `Repeat the exact previous bet · ${formatChips(baLastTotal)} RC`);

  const crLastTotal = crapsAtRisk(crLast);
  const crLimits = tableLimitsFor('craps', Date.now(), tableId);
  const crRepeatDisabled =
    crRolling || crLastTotal <= 0 || crLastTotal > balance + crRisk || crLastTotal < crLimits.min || crLastTotal > crLimits.max;
  const crRepeatTitle =
    crLastTotal <= 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : crLastTotal > balance + crRisk
        ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
        : crLastTotal < crLimits.min || crLastTotal > crLimits.max
          ? L(lang, `Mise précédente hors limites de la table (${crLimits.min} à ${crLimits.max} RC)`, `Previous bet outside table limits (${crLimits.min} to ${crLimits.max} RC)`)
          : L(lang, `Rejouer exactement la mise précédente · ${formatChips(crLastTotal)} RC`, `Replay the exact previous bet · ${formatChips(crLastTotal)} RC`);

  // --- Raccourcis clavier ---
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    // Phase 37 : les raccourcis de table restent inactifs quand un panneau (voyage rapide, pause) est ouvert.
    if (useGameStore.getState().panel !== null) return;
    // Phase 40 : l'aide rapide ouverte garde la main (Échap la referme sans quitter la table).
    if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
    const key = e.key.toLowerCase();
    const store = useTableStore.getState();
    const primary = (fn: () => void) => {
      e.preventDefault();
      audio.unlock();
      fn();
    };
    // Phase 37 : bascule vue de dessus / vue au siège.
    if (key === 'v') {
      primary(() => store.toggleCameraView());
      return;
    }
    if (kind === 'blackjack') {
      if (key === 'h' && bjRound && bjPhase === 'player' && bjGateOpen) primary(() => store.bjHit());
      else if (key === 's' && bjRound && bjPhase === 'player' && bjGateOpen) primary(() => store.bjStand());
      else if (key === 'd' && bjRound && bjPhase === 'player' && bjGateOpen && bjCanDouble) primary(() => store.bjDouble());
      else if (key === 'p' && bjRound && bjPhase === 'player' && bjGateOpen && bjCanSplit) primary(() => store.bjSplit());
      else if ((key === ' ' || key === 'enter') && bjGateOpen && (bjPhase === 'idle' || bjPhase === 'settled') && balance >= bjBet) {
        primary(() => {
          if (bjPhase === 'settled') store.bjClearRound();
          store.dealBlackjack();
        });
      }
      return;
    }
    if (kind === 'roulette') {
      if (key === ' ' || key === 'enter') {
        if (ruCanSpin) primary(() => store.spinRoulette());
        return;
      }
      const n = Number(key);
      if (Number.isInteger(n) && n >= 1 && n <= ROULETTE_CHIPS.length && !ruSpinning) {
        const value = ROULETTE_CHIPS[n - 1];
        if (value) primary(() => store.setChip(value));
      }
      return;
    }
    if (kind === 'baccarat') {
      if (key === ' ' || key === 'enter') {
        if (baCanDeal) primary(() => store.dealBaccarat());
        return;
      }
      const n = Number(key);
      if (Number.isInteger(n) && n >= 1 && n <= BACCARAT_CHIPS.length && !baDealing) {
        const value = BACCARAT_CHIPS[n - 1];
        if (value) primary(() => store.setChip(value));
      }
      return;
    }
    if (kind === 'craps') {
      if (key === ' ' || key === 'enter') {
        if (!crRolling) primary(() => store.rollCraps());
        return;
      }
      const n = Number(key);
      if (Number.isInteger(n) && n >= 1 && n <= CRAPS_CHIPS.length && !crRolling) {
        const value = CRAPS_CHIPS[n - 1];
        if (value) primary(() => store.setChip(value));
      }
      return;
    }
    if (kind === 'poker' && pokerHand) {
      if (pokerComplete) {
        if (key === ' ' || key === 'enter') {
          primary(() => {
            if (store.startPokerHand()) setRaiseTo(0);
          });
        }
        return;
      }
      if (!pkLegal) return;
      if (key === 'f') primary(() => store.pokerAction({ type: 'fold' }));
      else if (key === 'c') primary(() => store.pokerAction(pkLegal.canCheck ? { type: 'check' } : { type: 'call' }));
      else if (key === 'r' && pkLegal.canRaise) primary(() => store.pokerAction({ type: 'raise', to: pkRaiseValue || pkLegal.minRaiseTo }));
      else if (key === 'a' && pkCanAllIn) primary(() => store.pokerAction({ type: 'allin' }));
    }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  // ============================================================ RENDU PAR JEU
  let board: ReactNode = null;

  if (kind === 'roulette') {
    const simple: Array<{ type: RouletteBetType; fr: string; en: string; nums: number[] }> = [
      { type: 'low', fr: '1-18', en: '1-18', nums: Array.from({ length: 18 }, (_, i) => i + 1) },
      { type: 'even', fr: 'PAIR', en: 'EVEN', nums: Array.from({ length: 18 }, (_, i) => (i + 1) * 2) },
      { type: 'red', fr: 'ROUGE', en: 'RED', nums: Array.from({ length: 37 }, (_, i) => i).filter((n) => rouletteColor(n) === 'red') },
      { type: 'black', fr: 'NOIR', en: 'BLACK', nums: Array.from({ length: 37 }, (_, i) => i).filter((n) => rouletteColor(n) === 'black') },
      { type: 'odd', fr: 'IMPAIR', en: 'ODD', nums: Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => n % 2 === 1) },
      { type: 'high', fr: '19-36', en: '19-36', nums: Array.from({ length: 18 }, (_, i) => i + 19) },
    ];
    const dozenNums = (d: number) => Array.from({ length: 12 }, (_, i) => (d - 1) * 12 + i + 1);
    const colNums = (c: number) => Array.from({ length: 12 }, (_, i) => i * 3 + c);
    return (
      <>
        <Hot at={pt(0.2, -0.55, 1.0)} className="t3d__tag--wheel" label={L(lang, 'Roue de la roulette', 'Roulette wheel')}>
          <span className="t3d__tag-title">{L(lang, 'Roue', 'Wheel')}</span>
          {ruSpinning ? (
            <span className="t3d__tag-sub">{L(lang, 'La bille tourne…', 'Ball spinning…')}</span>
          ) : ruResult ? (
            <span className="t3d__tag-sub">
              {L(lang, 'Dernier numéro', 'Last number')} <strong>{ruResult.result}</strong>
            </span>
          ) : (
            <span className="t3d__tag-sub">{L(lang, 'Prête', 'Ready')}</span>
          )}
        </Hot>

        <div className="t3d__mat" role="group" aria-label={L(lang, 'Tapis de mise de la roulette', 'Roulette betting layout')}>
          <div className="t3d__zero-row">
            <button
              type="button"
              className={`t3d__num is-green${ruAmountOn('straight', [0]) > 0 ? ' has-chip' : ''}`}
              disabled={ruSpinning}
              onClick={() => placeRu('straight', [0])}
              aria-label={L(lang, 'Miser sur le zéro', 'Bet on zero')}
            >
              0{ruAmountOn('straight', [0]) > 0 && <span className="t3d__amt">{ruAmountOn('straight', [0])}</span>}
            </button>
            <div className="t3d__dozens">
              {[1, 2, 3].map((d) => {
                const nums = dozenNums(d);
                const amt = ruAmountOn('dozen', nums);
                return (
                  <button
                    key={d}
                    type="button"
                    className={`t3d__outside${amt > 0 ? ' has-chip' : ''}`}
                    disabled={ruSpinning}
                    onClick={() => placeRu('dozen', nums)}
                  >
                    {L(lang, `Douzaine ${d}`, `Dozen ${d}`)} · 2:1{amt > 0 && <span className="t3d__amt">{amt}</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="t3d__numbers">
            {Array.from({ length: 12 }, (_, row) => row).map((row) =>
              [1, 2, 3].map((c) => {
                const n = row * 3 + c;
                const amt = ruAmountOn('straight', [n]);
                return (
                  <button
                    key={n}
                    type="button"
                    className={`t3d__num ${colorClass(n)}${amt > 0 ? ' has-chip' : ''}`}
                    disabled={ruSpinning}
                    onClick={() => placeRu('straight', [n])}
                    aria-label={L(lang, `Miser sur le ${n}`, `Bet on ${n}`)}
                  >
                    {n}
                    {amt > 0 && <span className="t3d__amt">{amt}</span>}
                  </button>
                );
              }),
            )}
          </div>
          <div className="t3d__simple">
            {simple.map((s) => {
              const amt = ruAmountOn(s.type, s.nums);
              return (
                <button
                  key={s.type}
                  type="button"
                  className={`t3d__outside${s.type === 'red' ? ' is-red-bet' : ''}${s.type === 'black' ? ' is-black-bet' : ''}${amt > 0 ? ' has-chip' : ''}`}
                  disabled={ruSpinning}
                  onClick={() => placeRu(s.type, s.nums)}
                >
                  {L(lang, s.fr, s.en)}
                  {amt > 0 && <span className="t3d__amt">{amt}</span>}
                </button>
              );
            })}
          </div>
          <div className="t3d__dozens">
            {[1, 2, 3].map((c) => {
              const nums = colNums(c);
              const amt = ruAmountOn('column', nums);
              return (
                <button
                  key={c}
                  type="button"
                  className={`t3d__outside${amt > 0 ? ' has-chip' : ''}`}
                  disabled={ruSpinning}
                  onClick={() => placeRu('column', nums)}
                  aria-label={L(lang, `Colonne ${c}, 2 contre 1`, `Column ${c}, 2 to 1`)}
                >
                  {L(lang, `Col. ${c}`, `Col. ${c}`)} · 2:1{amt > 0 && <span className="t3d__amt">{amt}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <footer className="t3d__dock">
          <ShortcutBar id={kind} />
          {notice && <p className="t3d__notice">{msg(lang, notice)}</p>}
          <div className="t3d__row">
            <Chips
              values={ROULETTE_CHIPS}
              active={chip}
              onPick={(v) => useTableStore.getState().setChip(v)}
              disabled={ruSpinning}
              label={L(lang, 'Valeur du jeton', 'Chip value')}
            />
            <p className="t3d__total">
              {L(lang, 'Mise totale :', 'Total bet:')} <strong>{formatChips(ruTotal)} RC</strong>
              {ruTotal > balance && <span className="t3d__warn"> · {L(lang, 'solde insuffisant', 'insufficient balance')}</span>}
            </p>
          </div>
          <div className="t3d__actions">
            <button type="button" className="table-btn" disabled={ruSpinning || ruBets.length === 0} onClick={() => useTableStore.getState().undoRouletteBet()}>
              {L(lang, 'Annuler', 'Undo')}
            </button>
            <button type="button" className="table-btn" disabled={ruSpinning || ruBets.length === 0} onClick={() => useTableStore.getState().clearRouletteBets()}>
              {L(lang, 'Effacer', 'Clear')}
            </button>
            <button type="button" className="table-btn" disabled={ruSpinning} onClick={() => useTableStore.getState().maxRouletteChip()}>
              {L(lang, 'Mise max', 'Max bet')}
            </button>
            <button
              type="button"
              className="table-btn lot33-repeat"
              data-testid="repeat-roulette-3d"
              disabled={ruRepeatDisabled}
              title={ruRepeatTitle}
              onClick={() => useTableStore.getState().repeatRouletteBets()}
            >
              {ruLastTotal > 0
                ? L(lang, `Répéter · ${formatChips(ruLastTotal)} RC`, `Repeat · ${formatChips(ruLastTotal)} RC`)
                : L(lang, 'Répéter', 'Repeat')}
            </button>
            <button
              type="button"
              className="table-btn table-btn--primary"
              disabled={!ruCanSpin}
              title={L(lang, 'Espace', 'Space')}
              onClick={() => {
                audio.unlock();
                useTableStore.getState().spinRoulette();
              }}
            >
              {ruSpinning ? L(lang, 'La bille tourne…', 'Ball spinning…') : L(lang, `Lancer la bille · ${formatChips(ruTotal)} RC`, `Spin · ${formatChips(ruTotal)} RC`)}
              {' '}<Kbd>Espace</Kbd>
            </button>
          </div>
        </footer>
      </>
    );
  }

  if (kind === 'blackjack') {
    const dealerPt = pt(0, -1.05);
    const handPt = pt(0, 0.95);
    const waiting = bjPhase === 'player' && bjGateOpen && !!bjRound;
    return (
      <>
        <Hot at={dealerPt} className="t3d__tag--dealer" label={L(lang, 'Main du croupier', 'Dealer hand')}>
          <span className="t3d__tag-title">{L(lang, 'Croupier', 'Dealer')}</span>
          <span className="t3d__tag-sub">
            {bjRound
              ? bjRound.holeHidden
                ? '?'
                : handValue(bjRound.dealer).total + (handValue(bjRound.dealer).soft ? L(lang, ' souple', ' soft') : '')
              : '—'}
          </span>
        </Hot>

        {bjRound && (
          <Hot
            at={handPt}
            className={`t3d__cards-hot${waiting ? ' is-live' : ''}`}
            disabled={!waiting}
            title={waiting ? L(lang, 'Tirer une carte (H)', 'Hit (H)') : undefined}
            label={L(lang, 'Vos cartes', 'Your cards')}
            onClick={() => waiting && useTableStore.getState().bjHit()}
          >
            <span className="t3d__cards-label">
              {bjRound.hands.map((hand, h) => {
                const v = handValue(hand.cards);
                return (
                  <span key={h} className={h === bjRound.active && waiting ? 'is-active' : ''}>
                    {L(lang, 'Main', 'Hand')} {h + 1} : <strong>{v.total}</strong>
                    {v.soft ? L(lang, ' souple', ' soft') : ''}
                    {hand.result === 'blackjack'
                      ? ' · BJ 3:2'
                      : hand.result === 'win'
                        ? L(lang, ' · gagné', ' · win')
                        : hand.result === 'push'
                          ? L(lang, ' · égalité', ' · push')
                          : hand.result === 'lose' || hand.result === 'bust'
                            ? L(lang, ' · perdu', ' · lost')
                            : ''}
                  </span>
                );
              })}
              {waiting && <span className="t3d__hint">{L(lang, 'Touchez vos cartes = Tirer', 'Tap your cards = Hit')}</span>}
            </span>
          </Hot>
        )}

        <Hot at={pt(0.55, 0.95)} className="t3d__tag--bet" label={L(lang, 'Votre mise', 'Your bet')}>
          <span className="t3d__tag-title">{L(lang, 'Mise', 'Bet')}</span>
          <span className="t3d__tag-sub">
            {formatChips(bjRound ? bjRound.totalStaked : bjBet)} RC
            {bjRound?.insuranceBet ? ` · ${L(lang, 'assurance', 'insurance')} ${formatChips(bjRound.insuranceBet)}` : ''}
          </span>
        </Hot>

        <footer className="t3d__dock">
          <ShortcutBar id={kind} />
          {notice && <p className="t3d__notice">{msg(lang, notice)}</p>}
          {bjPhase === 'insurance' && bjRound && bjGateOpen ? (
            <div className="t3d__actions t3d__actions--center">
              <p className="t3d__total">
                {L(
                  lang,
                  `Le croupier montre un As. Assurance (${formatChips(bjRound.initialBet / 2)} RC, payée 2:1) ?`,
                  `Dealer shows an Ace. Insurance (${formatChips(bjRound.initialBet / 2)} RC, pays 2:1)?`,
                )}
              </p>
              <button
                type="button"
                className="table-btn table-btn--primary"
                disabled={balance < bjRound.initialBet / 2}
                onClick={() => useTableStore.getState().takeInsurance(true)}
              >
                {L(lang, 'Prendre l’assurance', 'Take insurance')}
              </button>
              <button type="button" className="table-btn" onClick={() => useTableStore.getState().takeInsurance(false)}>
                {L(lang, 'Non merci', 'No thanks')}
              </button>
            </div>
          ) : waiting && bjActive ? (
            <div className="t3d__actions t3d__actions--center">
              <p className="t3d__total">
                {L(lang, 'Mise', 'Bet')} <strong>{formatChips(bjActive.bet)} RC</strong>
                {bjRound && bjRound.hands.length > 1
                  ? ` · ${L(lang, `Main ${bjRound.active + 1}/${bjRound.hands.length}`, `Hand ${bjRound.active + 1}/${bjRound.hands.length}`)}`
                  : ''}
              </p>
              <button type="button" className="table-btn table-btn--primary" title="H" onClick={() => useTableStore.getState().bjHit()}>
                {L(lang, 'Tirer', 'Hit')} <Kbd>H</Kbd>
              </button>
              <button type="button" className="table-btn" title="S" onClick={() => useTableStore.getState().bjStand()}>
                {L(lang, 'Rester', 'Stand')} <Kbd>S</Kbd>
              </button>
              <button type="button" className="table-btn" disabled={!bjCanDouble} title="D" onClick={() => useTableStore.getState().bjDouble()}>
                {L(lang, 'Doubler', 'Double')} <Kbd>D</Kbd>
              </button>
              <button type="button" className="table-btn" disabled={!bjCanSplit} title="P" onClick={() => useTableStore.getState().bjSplit()}>
                {L(lang, 'Séparer', 'Split')} <Kbd>P</Kbd>
              </button>
            </div>
          ) : (bjPhase as string) === 'dealer' || (bjRound && !bjGateOpen) ? (
            <p className="t3d__total t3d__total--center">
              {bjPhase === 'dealer'
                ? L(lang, 'Le croupier retourne sa carte cachée et tire…', 'The dealer reveals the hole card and draws…')
                : L(lang, 'Distribution des cartes…', 'Dealing cards…')}
            </p>
          ) : (
            <>
              {bjPhase === 'settled' && bjRound && (
                <p className="t3d__total t3d__total--center">
                  {L(
                    lang,
                    `Main terminée · Misé ${formatChips(bjRound.totalStaked)} RC · Rendu ${formatChips(bjRound.totalReturned)} RC`,
                    `Hand over · Bet ${formatChips(bjRound.totalStaked)} RC · Returned ${formatChips(bjRound.totalReturned)} RC`,
                  )}
                </p>
              )}
              <div className="t3d__row">
                <Chips
                  values={BLACKJACK_CHIPS}
                  active={bjBet}
                  onPick={(v) => useTableStore.getState().setBjBet(v)}
                  label={L(lang, 'Valeur du jeton', 'Chip value')}
                />
                <p className="t3d__total">
                  {L(lang, 'Mise', 'Bet')} <strong>{formatChips(bjBet)} RC</strong>
                </p>
              </div>
              <div className="t3d__actions">
                {bjPhase === 'settled' ? (
                  <>
                    <button
                      type="button"
                      className="table-btn table-btn--primary lot33-repeat"
                      data-testid="repeat-blackjack-3d"
                      disabled={bjRepeatDisabled}
                      title={bjRepeatTitle}
                      onClick={bjReplay}
                    >
                      {bjLastBet > 0
                        ? L(lang, `Répéter · ${formatChips(bjLastBet)} RC`, `Repeat · ${formatChips(bjLastBet)} RC`)
                        : L(lang, 'Répéter', 'Repeat')}
                    </button>
                    <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjClearRound()}>
                      {L(lang, 'Changer la mise', 'Change bet')}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="table-btn lot33-repeat"
                      data-testid="repeat-blackjack-3d"
                      disabled={bjRepeatDisabled}
                      title={bjRepeatTitle}
                      onClick={() => useTableStore.getState().bjRepeatBet()}
                    >
                      {bjLastBet > 0
                        ? L(lang, `Répéter · ${formatChips(bjLastBet)} RC`, `Repeat · ${formatChips(bjLastBet)} RC`)
                        : L(lang, 'Répéter', 'Repeat')}
                    </button>
                    <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjMaxBet()}>
                      {L(lang, 'Mise max', 'Max bet')}
                    </button>
                    <button
                      type="button"
                      className="table-btn table-btn--primary"
                      disabled={bjBet > balance}
                      title={L(lang, 'Espace', 'Space')}
                      onClick={() => {
                        audio.unlock();
                        useTableStore.getState().dealBlackjack();
                      }}
                    >
                      {L(lang, `Distribuer · ${formatChips(bjBet)} RC`, `Deal · ${formatChips(bjBet)} RC`)} <Kbd>Espace</Kbd>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </footer>
      </>
    );
  }

  if (kind === 'baccarat') {
    const zones: Array<{ side: keyof BaccaratBets; fr: string; en: string; pay: string; x: number; z: number; cls: string }> = [
      { side: 'player', fr: 'Joueur', en: 'Player', pay: '1:1', x: cameraView === 'top' ? 0.62 : 0.55, z: cameraView === 'top' ? 0.74 : 1.02, cls: 'is-player' },
      { side: 'banker', fr: 'Banque', en: 'Banker', pay: '0,95:1', x: 0.6, z: -0.82, cls: 'is-banker' },
      { side: 'tie', fr: 'Égalité', en: 'Tie', pay: '8:1', x: 0.62, z: 0.38, cls: 'is-tie' },
    ];
    return (
      <>
        <Hot at={pt(0, -1.08)} className="t3d__tag--dealer" label={L(lang, 'Banque', 'Banker')}>
          <span className="t3d__tag-title">{L(lang, 'Banque', 'Banker')}</span>
          <span className="t3d__tag-sub">{baRound ? baRound.bankerTotal : '—'}</span>
        </Hot>
        <Hot at={pt(0, cameraView === 'top' ? 0.84 : 1.15)} className="t3d__tag--bet" label={L(lang, 'Joueur', 'Player')}>
          <span className="t3d__tag-title">{L(lang, 'Joueur', 'Player')}</span>
          <span className="t3d__tag-sub">{baRound ? baRound.playerTotal : '—'}</span>
        </Hot>
        {zones.map((z) => {
          const amount = baBetting[z.side];
          const line = baPayouts?.lines.find((l) => l.bet === z.side);
          const earned = baPhase === 'result' && baRound?.outcome === z.side && line ? line.returned : 0;
          return (
            <Hot
              key={z.side}
              at={pt(z.x, z.z)}
              className={`t3d__zone ${z.cls}${amount > 0 ? ' has-chip' : ''}${earned > 0 ? ' is-winner' : ''}`}
              disabled={baDealing}
              title={L(lang, `Miser sur ${z.fr} (${z.pay})`, `Bet on ${z.en} (${z.pay})`)}
              onClick={() => useTableStore.getState().placeBaccaratBet(z.side)}
            >
              <span className="t3d__zone-label">{L(lang, z.fr, z.en)}</span>
              <span className="t3d__zone-pay">{L(lang, `paie ${z.pay}`, `pays ${z.pay}`)}</span>
              {amount > 0 && <span className="t3d__amt">{formatChips(amount)}</span>}
              {earned > 0 && <span className="t3d__zone-win">+{formatChips(earned)}</span>}
            </Hot>
          );
        })}

        <footer className="t3d__dock">
          <ShortcutBar id={kind} />
          {notice && <p className="t3d__notice">{msg(lang, notice)}</p>}
          <div className="t3d__row">
            <Chips
              values={BACCARAT_CHIPS}
              active={chip}
              onPick={(v) => useTableStore.getState().setChip(v)}
              disabled={baDealing}
              label={L(lang, 'Valeur du jeton', 'Chip value')}
            />
            <p className="t3d__total">
              {L(lang, 'Mise totale :', 'Total bet:')} <strong>{formatChips(baTotal)} RC</strong>
              {baTotal > balance && <span className="t3d__warn"> · {L(lang, 'solde insuffisant', 'insufficient balance')}</span>}
            </p>
          </div>
          <div className="t3d__actions">
            <button
              type="button"
              className="table-btn"
              disabled={baDealing || !baRemovable}
              onClick={() => baRemovable && useTableStore.getState().undoBaccaratBet(baRemovable)}
            >
              {L(lang, 'Retirer', 'Remove')}
            </button>
            <button type="button" className="table-btn" disabled={baDealing || baTotal === 0} onClick={() => useTableStore.getState().clearBaccaratBets()}>
              {L(lang, 'Effacer', 'Clear')}
            </button>
            <button type="button" className="table-btn" disabled={baDealing} onClick={() => useTableStore.getState().baMaxBet('player')}>
              {L(lang, 'Mise max', 'Max bet')}
            </button>
            <button
              type="button"
              className="table-btn lot33-repeat"
              data-testid="repeat-baccarat-3d"
              disabled={baRepeatDisabled}
              title={baRepeatTitle}
              onClick={() => useTableStore.getState().repeatBaccaratBets()}
            >
              {baLastTotal > 0
                ? L(lang, `Répéter · ${formatChips(baLastTotal)} RC`, `Repeat · ${formatChips(baLastTotal)} RC`)
                : L(lang, 'Répéter', 'Repeat')}
            </button>
            <button
              type="button"
              className="table-btn table-btn--primary"
              disabled={!baCanDeal}
              title={L(lang, 'Espace', 'Space')}
              onClick={() => {
                audio.unlock();
                useTableStore.getState().dealBaccarat();
              }}
            >
              {baDealing ? L(lang, 'Distribution…', 'Dealing…') : L(lang, `Distribuer · ${formatChips(baTotal)} RC`, `Deal · ${formatChips(baTotal)} RC`)}
              {' '}<Kbd>Espace</Kbd>
            </button>
          </div>
        </footer>
      </>
    );
  }

  if (kind === 'craps') {
    const spots: Array<{ kind: 'pass' | 'dontPass' | 'come' | 'dontCome' | 'oddsPass' | 'oddsDont' | 'place6' | 'place8'; fr: string; en: string; pay: string; x: number; z: number; cls: string }> = [
      { kind: 'pass', fr: 'Pass Line', en: 'Pass Line', pay: '1:1', x: 0.15, z: 0.58, cls: 'is-pass' },
      { kind: 'dontPass', fr: 'Don’t Pass', en: 'Don’t Pass', pay: '1:1 · 12 annule', x: 0.15, z: -0.58, cls: 'is-dont' },
      { kind: 'come', fr: 'Come', en: 'Come', pay: '1:1', x: -0.35, z: 0.36, cls: 'is-come' },
      { kind: 'dontCome', fr: 'Don’t Come', en: 'Don’t Come', pay: '1:1', x: -0.35, z: -0.36, cls: 'is-dont' },
      { kind: 'oddsPass', fr: 'Odds Pass', en: 'Odds Pass', pay: '2:1 · 3:2 · 6:5', x: 0.62, z: 0.42, cls: 'is-odds' },
      { kind: 'oddsDont', fr: 'Odds Don’t', en: 'Odds Don’t', pay: '1:2 · 2:3 · 5:6', x: 0.62, z: -0.42, cls: 'is-odds' },
      { kind: 'place6', fr: 'Place 6', en: 'Place 6', pay: '7:6', x: -0.62, z: 0.16, cls: 'is-place' },
      { kind: 'place8', fr: 'Place 8', en: 'Place 8', pay: '7:6', x: -0.62, z: -0.16, cls: 'is-place' },
    ];
    return (
      <>
        <Hot at={pt(0.75, -0.15, 1.02)} className="t3d__tag--dice" label={L(lang, 'Dés', 'Dice')}>
          <span className="t3d__tag-title">
            {!crPoint ? L(lang, 'Come-out', 'Come-out') : L(lang, `Point ${crPoint}`, `Point ${crPoint}`)}
          </span>
          <span className="t3d__tag-sub">
            {crRolling
              ? L(lang, 'Les dés roulent…', 'Dice rolling…')
              : crRoll
                ? `${crRoll.dice[0]} + ${crRoll.dice[1]} = ${crRoll.total}`
                : L(lang, 'Prêts', 'Ready')}
          </span>
        </Hot>
        {spots.map((s) => {
          const amount =
            s.kind === 'come'
              ? crBets.come + crBets.comePoints.reduce((sum, p) => sum + p.amount, 0)
              : s.kind === 'dontCome'
                ? crBets.dontCome + crBets.dontComePoints.reduce((sum, p) => sum + p.amount, 0)
                : crBets[s.kind];
          return (
            <Hot
              key={s.kind}
              at={pt(s.x, s.z)}
              className={`t3d__zone t3d__zone--small ${s.cls}${amount > 0 ? ' has-chip' : ''}`}
              disabled={crRolling}
              title={L(lang, `${s.fr} · paie ${s.pay}`, `${s.en} · pays ${s.pay}`)}
              onClick={() => useTableStore.getState().placeCrapsBet(s.kind)}
            >
              <span className="t3d__zone-label">{L(lang, s.fr, s.en)}</span>
              <span className="t3d__zone-pay">{L(lang, s.pay, s.pay)}</span>
              {amount > 0 && <span className="t3d__amt">{formatChips(amount)}</span>}
            </Hot>
          );
        })}

        <footer className="t3d__dock">
          <ShortcutBar id={kind} />
          {notice && <p className="t3d__notice">{msg(lang, notice)}</p>}
          <div className="t3d__row">
            <Chips
              values={CRAPS_CHIPS}
              active={chip}
              onPick={(v) => useTableStore.getState().setChip(v)}
              disabled={crRolling}
              label={L(lang, 'Jetons', 'Chips')}
            />
            <p className="t3d__total">
              {L(lang, 'En jeu :', 'At stake:')} <strong>{formatChips(crRisk)} RC</strong>
            </p>
          </div>
          <div className="t3d__actions">
            <button
              type="button"
              className="table-btn lot33-repeat"
              data-testid="repeat-craps-3d"
              disabled={crRepeatDisabled}
              title={crRepeatTitle}
              onClick={() => useTableStore.getState().repeatCrapsBets()}
            >
              {crLastTotal > 0
                ? L(lang, `Répéter · ${formatChips(crLastTotal)} RC`, `Repeat · ${formatChips(crLastTotal)} RC`)
                : L(lang, 'Répéter', 'Repeat')}
            </button>
            <button type="button" className="table-btn" disabled={crRolling || crRisk === 0} onClick={() => useTableStore.getState().clearCrapsBets()}>
              {L(lang, 'Effacer', 'Clear')}
            </button>
            <button
              type="button"
              className="table-btn table-btn--primary"
              disabled={crRolling}
              title={L(lang, 'Espace', 'Space')}
              onClick={() => {
                audio.unlock();
                useTableStore.getState().rollCraps();
              }}
            >
              {crRolling ? L(lang, 'Lancer en cours…', 'Rolling…') : L(lang, 'Lancer les dés', 'Roll the dice')} <Kbd>Espace</Kbd>
            </button>
          </div>
        </footer>
      </>
    );
  }

  // ---------------------------------------------------------------- POKER
  if (kind === 'poker' && pokerHand) {
    const seats = pokerHand.players.slice(1);
    // Lot 11 : panneau de main et bandeau de résultat hors des cartes (les deux vues, bureau et mobile).
    const pkHud = pokerHudAnchors(cameraView, aspect);
    board = (
      <>
        {seats.map((p) => {
          const pos = POKER_SEAT[p.index] ?? POKER_SEAT[0]!;
          // Phase 37 / étape 8 : les étiquettes sont reculées vers l'extérieur pour laisser voir les cartes
          // (une seule carte par adversaire, tableau centré) dans les deux vues.
          const sideSeat = Math.abs(pos.x) > 0.6;
          // En vue au siège, les adversaires du fond ont leur carte devant eux : leur étiquette
          // est reculée derrière la chaise pour ne pas masquer cette carte.
          const seatK = cameraView === 'top' ? (sideSeat ? 1.8 : 1.55) : sideSeat ? 1.32 : 1.75;
          const projected = pt(pos.x * seatK, pos.z * seatK);
          // Écran étroit : les sièges latéraux sont ramenés dans le cadre pour qu'aucun texte ne soit coupé.
          const narrowTop = cameraView === 'top' && aspect < 0.68;
          // Vue au siège : les étiquettes des deux adversaires du fond sont placées de part et
          // d'autre de leur carte pour ne jamais la masquer.
          const seatTopLabel = cameraView === 'seat' && !sideSeat;
          const at = seatTopLabel
            ? { x: pos.x < 0 ? 0.335 : 0.665, y: 0.43 }
            : narrowTop
              ? {
                  x: pos.x < -0.1 ? 0.16 : pos.x > 0.1 ? 0.84 : 0.5,
                  y: Math.abs(pos.x) > 0.6 ? Math.min(0.66, projected.y + 0.05) : projected.y,
                }
              : projected;
          const style: CSSProperties = { left: `${(at.x * 100).toFixed(2)}%`, top: `${(at.y * 100).toFixed(2)}%` };
          const won = (pokerHand.outcome?.winnings[p.index] ?? 0) > 0;
          return (
            <div
              key={p.id}
              className={`t3d__seat${pokerHand.toAct === p.index ? ' is-turn' : ''}${p.folded || p.out ? ' is-folded' : ''}${won ? ' is-winner' : ''}`}
              style={style}
            >
              <span className="t3d__seat-name">
                {p.name}
                {pokerHand.button === p.index && <span className="t3d__btn-dealer">D</span>}
              </span>
              <span className="t3d__seat-stack">
                {p.out ? L(lang, 'Éliminé', 'Out') : `${formatChips(p.stack)} ${L(lang, 'jetons', 'chips')}`}
              </span>
              {p.bet > 0 && <span className="t3d__seat-bet">{L(lang, 'Mise', 'Bet')} {formatChips(p.bet)}</span>}
              {p.lastAction && pokerHand.phase !== 'complete' && <span className="t3d__seat-action">{msg(lang, p.lastAction)}</span>}
              {won && <span className="t3d__seat-win">+{formatChips(pokerHand.outcome?.winnings[p.index] ?? 0)}</span>}
            </div>
          );
        })}

        <Hot at={pt(0, cameraView === 'top' ? -0.62 : -1.42)} className="t3d__tag--pot" label={L(lang, 'Pot', 'Pot')}>
          <span className="t3d__tag-title">
            {L(lang, 'Pot', 'Pot')} <strong>{formatChips(pkPot)}</strong>
          </span>
          <span className="t3d__tag-sub">
            {L(lang, `Main #${pokerHand.handNumber} · blindes ${pokerHand.smallBlind}/${pokerHand.bigBlind}`, `Hand #${pokerHand.handNumber} · blinds ${pokerHand.smallBlind}/${pokerHand.bigBlind}`)}
          </span>
        </Hot>

        {pkHuman && !pkHuman.out && (() => {
          const narrow = pkHud.compact;
          return (
          <Hot
            at={pkHud.panel}
            className={`t3d__cards-hot t3d__cards-hot--self is-${cameraView}${narrow ? ' is-compact' : ''}${pkLegal ? ' is-live' : ''}${pkPeek ? ' is-peek' : ''}`}
            label={pkLegal ? L(lang, 'Vos cartes — touchez pour parler ou suivre', 'Your cards — tap to check or call') : L(lang, 'Votre main — touchez pour agrandir', 'Your hand — tap to enlarge')}
            title={pkLegal ? L(lang, 'Touchez vos cartes = Parler / Suivre (C)', 'Tap your cards = Check / Call (C)') : L(lang, 'Agrandir vos cartes', 'Enlarge your cards')}
            testId="poker-cards-self"
            onClick={() => {
              if (pkLegal) {
                useTableStore.getState().pokerAction(pkLegal.canCheck ? { type: 'check' } : { type: 'call' });
              } else {
                setPkPeek((v) => !v);
              }
            }}
          >
            <span className="t3d__cards-label">
              {myValue ? <strong>{msg(lang, myValue.name)}</strong> : null}
              <span className="t3d__hole-row" data-testid="poker-cards-self-faces">
                {pkHuman.cards.map((c, i) => (
                  <span key={`${pokerHand.handNumber}-${i}`} className={`t3d__hole${c.suit === '♥' || c.suit === '♦' ? ' is-red' : ''}`}>{c.rank}{c.suit}</span>
                ))}
              </span>
              <span>
                {L(lang, 'Vous', 'You')} · {formatChips(pokerHand.players[0]?.stack ?? 0)} {L(lang, 'jetons', 'chips')}
              </span>
              {pkLegal && <span className="t3d__hint">{L(lang, 'Touchez vos cartes = Parler / Suivre', 'Tap your cards = Check / Call')}</span>}
            </span>
          </Hot>
          );
        })()}

        {pokerComplete && pokerHand.outcome && (
          <Hot at={pkHud.result} className="t3d__result" testId="poker-result" label={L(lang, 'Résultat de la main', 'Hand result')}>
            {pokerHand.outcome.showdown
              ? Object.entries(pokerHand.outcome.winnings)
                  .filter(([, amount]) => amount > 0)
                  .map(([idx]) => {
                    const p = pokerHand.players[Number(idx)];
                    const hv = pokerHand.outcome?.hands[Number(idx)];
                    return (
                      <span key={idx}>
                        {L(
                          lang,
                          `${p?.name} remporte ${formatChips(pokerHand.outcome?.winnings[Number(idx)] ?? 0)} avec ${msg(lang, hv?.name ?? '') || L(lang, 'la meilleure main', 'the best hand')}`,
                          `${p?.name} wins ${formatChips(pokerHand.outcome?.winnings[Number(idx)] ?? 0)} with ${msg(lang, hv?.name ?? '') || 'the best hand'}`,
                        )}
                      </span>
                    );
                  })
              : (() => {
                  const winnerIdx = Number(Object.keys(pokerHand.outcome.winnings)[0] ?? -1);
                  const w = pokerHand.players[winnerIdx];
                  return (
                    <span>
                      {L(
                        lang,
                        `${w?.name} remporte le pot de ${formatChips(pkPot)} jetons`,
                        `${w?.name} wins the ${formatChips(pkPot)}-chip pot`,
                      )}
                    </span>
                  );
                })()}
          </Hot>
        )}

        <footer className="t3d__dock pk3d">
          <ShortcutBar id={kind} />
          {notice && <p className="t3d__notice">{msg(lang, notice)}</p>}
          <div className="t3d__row">
            <p className="t3d__total">
              {L(lang, 'Vous', 'You')} : <strong>{formatChips(pokerHand.players[0]?.stack ?? 0)}</strong> {L(lang, 'jetons', 'chips')}
              {pkHuman && pkHuman.bet > 0 && ` · ${L(lang, 'mise', 'bet')} ${formatChips(pkHuman.bet)}`}
              {pokerHand.toAct > 0 && pokerHand.players[pokerHand.toAct] && (
                <span className="t3d__turn"> · {L(lang, `Au tour de ${pokerHand.players[pokerHand.toAct]?.name}…`, `${pokerHand.players[pokerHand.toAct]?.name}’s turn…`)}</span>
              )}
              {pkLegal && <span className="t3d__turn"> · {L(lang, 'À vous de jouer', 'Your turn')}</span>}
            </p>
          </div>

          {pkLegal && pokerHand.phase === 'betting' && (
            <>
              <div className="t3d__actions t3d__actions--center">
                <button type="button" className="table-btn" title="F" data-testid="poker-fold" onClick={() => useTableStore.getState().pokerAction({ type: 'fold' })}>
                  {L(lang, 'Se coucher', 'Fold')} <Kbd>F</Kbd>
                </button>
                <button
                  type="button"
                  className="table-btn table-btn--primary"
                  title="C"
                  data-testid="poker-call"
                  onClick={() => useTableStore.getState().pokerAction(pkLegal.canCheck ? { type: 'check' } : { type: 'call' })}
                >
                  {pkLegal.canCheck
                    ? L(lang, 'Parler', 'Check')
                    : L(lang, `Suivre ${formatChips(pkLegal.callAmount)}`, `Call ${formatChips(pkLegal.callAmount)}`)}{' '}
                  <Kbd>C</Kbd>
                </button>
                <button
                  type="button"
                  className="table-btn"
                  disabled={!pkLegal.canRaise}
                  title="R"
                  data-testid="poker-raise"
                  onClick={() => useTableStore.getState().pokerAction({ type: 'raise', to: pkRaiseValue || pkLegal.minRaiseTo })}
                >
                  {pkLegal.canRaise
                    ? L(lang, `Relancer à ${formatChips(pkRaiseValue || pkLegal.minRaiseTo)}`, `Raise to ${formatChips(pkRaiseValue || pkLegal.minRaiseTo)}`)
                    : L(lang, 'Relancer', 'Raise')}{' '}
                  <Kbd>R</Kbd>
                </button>
                <button
                  type="button"
                  className="table-btn"
                  disabled={!pkCanAllIn}
                  data-testid="poker-allin"
                  title={L(lang, 'Tout le tapis', 'All-in')}
                  onClick={() => useTableStore.getState().pokerAction({ type: 'allin' })}
                >
                  {L(lang, 'Tapis', 'All-in')} <Kbd>A</Kbd>
                </button>
              </div>
              {pkLegal.canRaise && pkLegal.maxRaiseTo > pkLegal.minRaiseTo && (
                <div className="t3d__raise">
                  <input
                    type="range"
                    className="pk__slider"
                    min={pkLegal.minRaiseTo}
                    max={pkLegal.maxRaiseTo}
                    step={Math.max(5, Math.min(20, Math.round(pokerHand.bigBlind / 2)))}
                    value={pkRaiseValue}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                    aria-label={L(lang, 'Montant de la relance', 'Raise amount')}
                  />
                  <button type="button" className="table-btn table-btn--small" onClick={() => pkQuickRaise(0.5)}>
                    {L(lang, '½ pot', '½ pot')}
                  </button>
                  <button type="button" className="table-btn table-btn--small" onClick={() => pkQuickRaise(1)}>
                    {L(lang, 'Pot', 'Pot')}
                  </button>
                  <button type="button" className="table-btn table-btn--small" onClick={() => setRaiseTo(pkLegal.maxRaiseTo)}>
                    {L(lang, 'Tapis', 'All-in')}
                  </button>
                </div>
              )}
            </>
          )}

          {pokerComplete && (
            <div className="t3d__actions t3d__actions--center">
              <button
                type="button"
                className="table-btn table-btn--primary"
                title={L(lang, 'Espace', 'Space')}
                data-testid="poker-next-hand"
                onClick={() => {
                  audio.unlock();
                  if (useTableStore.getState().startPokerHand()) setRaiseTo(0);
                }}
              >
                {L(lang, 'Main suivante', 'Next hand')} <Kbd>Espace</Kbd>
              </button>
            </div>
          )}
        </footer>
      </>
    );
    return board;
  }

  return <>{board}</>;
}
