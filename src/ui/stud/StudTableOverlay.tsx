import { useEffect, useRef } from 'react';
import { audio } from '../../audio';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { useGameStore } from '../../game/store';
import { evaluateFive, type Card } from '../../games/poker';
import {
  anteBonusMultiplier,
  evaluateThreeCards,
  pairPlusMultiplier,
  THREE_CARD_CATEGORY_LABEL,
  type ThreeCardSettlement,
} from '../../games/threeCardPoker';
import type { LetItRideSettlement } from '../../games/letItRide';
import {
  STUD_CHIPS,
  STUD_LIMITS,
  studAdvice,
  useStudTableStore,
  type StudGame,
} from '../../games/stud/studTableStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import SpecialHud, { useSpecialView, useTablePoint } from '../table/SpecialHud';
import { Table2DQuickActions } from '../table/TableQuickHelp';
import type { TableCameraKind } from '../../game/camera/tableCamera';

const RED_SUITS = new Set(['♥', '♦']);
const CHIP_STYLES: Record<number, string> = {
  5: 'chip--red',
  10: 'chip--blue',
  25: 'chip--blue',
  50: 'chip--gold',
  100: 'chip--black',
};

/** Mini-carte HTML (affichée dans le bandeau de résultat et la vue 2D). */
function CardMini({ card }: { card: Card }) {
  const lang = usePolish((s) => s.lang);
  return (
    <span
      className={`p34-playing-card${RED_SUITS.has(card.suit) ? ' is-red' : ''}`}
      aria-label={L(lang, `carte ${card.rank}${card.suit}`, `card ${card.rank}${card.suit}`)}
    >
      {card.rank}
      {card.suit}
    </span>
  );
}

function titleFor(game: StudGame, lang: 'fr' | 'en'): string {
  return game === 'threecard'
    ? L(lang, 'Three Card Poker', 'Three Card Poker')
    : L(lang, 'Let It Ride', 'Let It Ride');
}

function outcomeText(game: StudGame, settled: ThreeCardSettlement | LetItRideSettlement | null, lang: 'fr' | 'en'): string {
  if (!settled) return '';
  if (game === 'threecard') {
    const s = settled as ThreeCardSettlement;
    if (s.result === 'fold') {
      return L(lang, `Vous vous couchez : ${s.net >= 0 ? '+' : ''}${s.net} RC nets.`, `You fold: ${s.net >= 0 ? '+' : ''}${s.net} net RC.`);
    }
    if (s.result === 'win') return L(lang, `Main gagnée : +${s.net} RC nets.`, `Hand won: +${s.net} net RC.`);
    if (s.result === 'push') return L(lang, 'Égalité : mises rendues.', 'Push: stakes returned.');
    return L(lang, `Main perdue : ${s.net} RC nets.`, `Hand lost: ${s.net} net RC.`);
  }
  const s = settled as LetItRideSettlement;
  if (s.multiplier > 0) {
    return L(lang, `Main payée ×${s.multiplier} : +${s.net} RC nets.`, `Winning hand ×${s.multiplier}: +${s.net} net RC.`);
  }
  return L(lang, `Main perdante : ${s.net} RC nets.`, `Losing hand: ${s.net} net RC.`);
}

/**
 * Phase 48 — Le Stud : HUD 3D des tables Three Card Poker et Let It Ride.
 * La scène 3D reste visible derrière (caméra de dessus par défaut) : les cartes
 * sont posées sur le tapis, le croupier distribue, retourne ses cartes et paie ;
 * les zones de mise et les jetons sont cliquables sur le tapis projeté.
 * La logique et les soldes passent par les moteurs de l'étape 1 et la banque existante.
 */
export default function StudTableOverlay() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [viewMode, toggleView] = useSpecialView();
  const stud = useGameStore((s) => s.stud);
  const game = stud?.game ?? 'threecard';
  const camKind: TableCameraKind = game;
  const { pt, cameraView } = useTablePoint(camKind);

  const chip = useStudTableStore((s) => s.chip);
  const ante = useStudTableStore((s) => s.ante);
  const pairPlus = useStudTableStore((s) => s.pairPlus);
  const stage = useStudTableStore((s) => s.stage);
  const playerCards = useStudTableStore((s) => s.playerCards);
  const dealerCards = useStudTableStore((s) => s.dealerCards);
  const dealerRevealed = useStudTableStore((s) => s.dealerRevealed);
  const settled = useStudTableStore((s) => s.settled);
  const notice = useStudTableStore((s) => s.notice);
  const lastAnte = useStudTableStore((s) => s.lastAnte);
  const lastPairPlus = useStudTableStore((s) => s.lastPairPlus);

  const close = () => {
    useStudTableStore.getState().leave();
    useGameStore.getState().closeStud();
  };

  const pickChip = (value: number) => {
    audio.unlock();
    audio.click();
    useStudTableStore.getState().setChip(value);
  };
  const addBet = (spot: 'ante' | 'pairPlus') => {
    audio.unlock();
    audio.chip();
    useStudTableStore.getState().addBet(spot);
  };
  const deal = () => {
    audio.unlock();
    const before = useStudTableStore.getState().roundKey;
    useStudTableStore.getState().deal();
    if (useStudTableStore.getState().roundKey !== before) audio.cardDeal();
  };
  const playThreeCard = () => {
    audio.unlock();
    const before = useStudTableStore.getState().stage;
    useStudTableStore.getState().playThreeCard();
    if (before === 'decision' && useStudTableStore.getState().stage === 'result') {
      audio.cardDeal();
      const net = useStudTableStore.getState().settled?.net ?? 0;
      if (net > 0) audio.winSmall();
      else audio.chip();
    }
  };
  const foldThreeCard = () => {
    audio.unlock();
    useStudTableStore.getState().foldThreeCard();
    audio.lose();
  };
  const keepSecondBet = (keep: boolean) => {
    audio.unlock();
    useStudTableStore.getState().keepSecondBet(keep);
    if (keep) audio.chip();
  };
  const keepThirdBet = (keep: boolean) => {
    audio.unlock();
    useStudTableStore.getState().keepThirdBet(keep);
    const net = useStudTableStore.getState().settled?.net ?? 0;
    if (keep && net > 0) audio.winSmall();
    else audio.chip();
  };
  const nextHand = () => {
    audio.unlock();
    audio.click();
    useStudTableStore.getState().nextHand();
  };

  const total = game === 'threecard' ? ante + pairPlus : ante * 3;
  const lastTotal = game === 'threecard' ? lastAnte + lastPairPlus : lastAnte * 3;
  const repeatDisabled = stage !== 'betting' || lastTotal <= 0 || lastTotal > balance;
  const repeatLabel = lastTotal > 0
    ? L(lang, `Répéter · ${formatChips(lastTotal)} RC`, `Repeat · ${formatChips(lastTotal)} RC`)
    : L(lang, 'Répéter', 'Repeat');
  const repeat = () => {
    audio.unlock();
    useStudTableStore.getState().repeatLastBets();
    const st = useStudTableStore.getState();
    if (st.ante > 0 || st.pairPlus > 0) audio.chip();
  };
  const advice = studAdvice({ game, stage, playerCards, dealerCards });

  // Action principale (Espace) selon l'étape.
  const primaryAction = () => {
    if (stage === 'betting') deal();
    else if (stage === 'decision') {
      if (game === 'threecard') playThreeCard();
      else keepSecondBet(true);
    } else if (stage === 'decision2') keepThirdBet(true);
    else nextHand();
  };

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      close();
      return;
    }
    if (k === ' ' || k === 'enter') {
      if (el && typeof el.closest === 'function' && el.closest('button')) return;
      e.preventDefault();
      primaryAction();
      return;
    }
    if (k === 'f' && game === 'threecard' && stage === 'decision') {
      e.preventDefault();
      foldThreeCard();
      return;
    }
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= STUD_CHIPS.length) {
      const value = STUD_CHIPS[n - 1];
      if (value) {
        e.preventDefault();
        pickChip(value);
      }
    }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  // Valeurs de mains pour les étiquettes sur le tapis.
  const threeValue = game === 'threecard' && playerCards.length === 3 ? evaluateThreeCards(playerCards) : null;
  const fiveValue = game === 'letitride' && playerCards.length === 3 && dealerCards.length === 2
    ? evaluateFive([...playerCards, ...dealerCards])
    : null;
  const playerHandLabel = threeValue
    ? threeValue.name
    : fiveValue && stage === 'result'
      ? fiveValue.name
      : '—';
  const dealerHandLabel = threeValue && stage === 'result'
    ? evaluateThreeCards(dealerCards).name
    : '—';

  const pairPlusInfo = (() => {
    if (game !== 'threecard') return '';
    if (!threeValue || stage === 'betting') return '';
    const pp = pairPlusMultiplier(threeValue);
    const bonus = anteBonusMultiplier(threeValue);
    return pp > 0 || bonus > 0
      ? L(lang, `Votre main : ${pairPlusInfo0(threeValue, pp, bonus)}`, `Your hand: ${pairPlusInfo0(threeValue, pp, bonus)}`)
      : '';
  })();

  const cardRow = (cards: readonly Card[], hiddenFrom = Infinity) => (
    <div className="p34-cards-row">
      {cards.map((c, i) => (
        i >= hiddenFrom
          ? <span key={i} className="p34-playing-card p34-playing-card--back" aria-label={L(lang, 'carte cachée', 'hidden card')}>🂠</span>
          : <CardMini key={i} card={c} />
      ))}
    </div>
  );

  const resultBlock = stage === 'result' && settled && (
    <div className="p40-result-inner" data-testid="stud-result">
      <div className="p34-hand">
        <div className="p34-hand-head">
          <strong>{L(lang, 'Votre main', 'Your hand')}</strong>
          <span>{threeValue ? threeValue.name : fiveValue ? fiveValue.name : ''}</span>
        </div>
        {cardRow(game === 'threecard' ? playerCards : [...playerCards, ...dealerCards])}
      </div>
      {game === 'threecard' && (
        <div className="p34-hand">
          <div className="p34-hand-head">
            <strong>{L(lang, 'Croupier', 'Dealer')}</strong>
            <span>{(settled as ThreeCardSettlement).qualified ? L(lang, 'qualifié', 'qualified') : L(lang, 'non qualifié', 'not qualified')}</span>
          </div>
          {cardRow(dealerCards)}
        </div>
      )}
      <p className="p35-royal-outcome">
        <strong>{outcomeText(game, settled, lang)}</strong>
        {' · '}{L(lang, 'Retour', 'Returned')} : {formatChips(settled.returned)} RC
      </p>
      {game === 'threecard' && (() => {
        const s = settled as ThreeCardSettlement;
        return (
          <div className="p35-payouts">
            <span className={`p34-pill${s.anteBonus > 0 ? ' p34-pill--gold' : ''}`}>
              {L(lang, 'Ante', 'Ante')} : {s.anteOutcome === 'win' ? `✅ +${formatChips(anteProfit(s, ante))} RC` : s.anteOutcome === 'push' ? `↩️ ${formatChips(ante)} RC` : s.anteOutcome === 'fold' ? `❌ -${formatChips(ante)} RC` : `❌ -${formatChips(ante)} RC`}
            </span>
            {s.anteBonusMultiplier > 0 && (
              <span className="p34-pill p34-pill--gold">{L(lang, 'Bonus Ante', 'Ante bonus')} ×{s.anteBonusMultiplier} : +{formatChips(s.anteBonus)} RC</span>
            )}
            {pairPlus > 0 && (
              <span className={`p34-pill${s.pairPlusProfit > 0 ? ' p34-pill--gold' : ''}`}>
                Pair Plus : {s.pairPlusReturn > 0 ? `✅ +${formatChips(s.pairPlusProfit)} RC` : `❌ -${formatChips(pairPlus)} RC`}
              </span>
            )}
          </div>
        );
      })()}
    </div>
  );

  // ---------------------------------------------------------------- Actions du dock
  const chipRow = (
    <div className="t3d__chips" role="group" aria-label={L(lang, 'Valeur du jeton', 'Chip value')}>
      {STUD_CHIPS.map((v, i) => (
        <button
          key={v}
          type="button"
          className={`chip-btn t3d__chip ${CHIP_STYLES[v] ?? 'chip--gold'}${chip === v ? ' is-active' : ''}`}
          aria-pressed={chip === v}
          title={`${i + 1}`}
          onClick={() => pickChip(v)}
          data-testid={`stud-chip-${v}`}
          disabled={stage !== 'betting'}
        >
          {formatChips(v)}
        </button>
      ))}
    </div>
  );

  const dock = (
    <>
      {notice && <p className="t3d__notice" role="status">{notice}</p>}
      <div className="t3d__row">
        {chipRow}
        {stage === 'betting' && (
          <p className="t3d__total">
            {L(lang, 'Mise totale :', 'Total bet:')} <strong>{formatChips(total)} RC</strong>
            {total > balance && <span className="t3d__warn"> · {L(lang, 'solde insuffisant', 'insufficient balance')}</span>}
          </p>
        )}
        {stage !== 'betting' && advice && (
          <p className="t3d__total">
            {L(lang, 'Conseil (stratégie optimale) :', 'Advice (optimal strategy):')}{' '}
            <strong>
              {advice === 'play'
                ? L(lang, 'jouer (Play)', 'play')
                : advice === 'fold'
                  ? L(lang, 'se coucher', 'fold')
                  : advice === 'keep2'
                    ? L(lang, 'garder la mise 2', 'keep bet 2')
                    : advice === 'withdraw2'
                      ? L(lang, 'retirer la mise 2', 'withdraw bet 2')
                      : advice === 'keep3'
                        ? L(lang, 'garder la mise 3', 'keep bet 3')
                        : L(lang, 'retirer la mise 3', 'withdraw bet 3')}
            </strong>
          </p>
        )}
      </div>
      <div className="t3d__actions t3d__actions--center">
        {stage === 'betting' && (
          <>
            <button
              type="button"
              className="p34-btn"
              disabled={ante <= 0 && pairPlus <= 0}
              onClick={() => { audio.unlock(); useStudTableStore.getState().clearBets(); }}
              data-testid="stud-clear"
            >
              {L(lang, 'Effacer les mises', 'Clear bets')}
            </button>
            <button
              type="button"
              className="p34-btn lot33-repeat"
              disabled={repeatDisabled}
              title={lastTotal <= 0 ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat') : undefined}
              onClick={repeat}
              data-testid={`repeat-${game}-3d`}
            >
              {repeatLabel}
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={deal} data-testid="stud-deal">
              🃏 {L(lang, 'Distribuer la main', 'Deal the hand')} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'decision' && game === 'threecard' && (
          <>
            <button type="button" className="p34-btn" onClick={foldThreeCard} data-testid="stud-fold">
              {L(lang, 'Se coucher (Fold)', 'Fold')} <kbd className="t3d__kbd">F</kbd>
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={playThreeCard} data-testid="stud-play">
              {L(lang, `Jouer (Play = ${formatChips(ante)} RC)`, `Play (Play = ${formatChips(ante)} RC)`)} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'decision' && game === 'letitride' && (
          <>
            <button type="button" className="p34-btn" onClick={() => keepSecondBet(false)} data-testid="stud-withdraw-2">
              {L(lang, `Retirer la mise 2 (${formatChips(ante)} RC)`, `Withdraw bet 2 (${formatChips(ante)} RC)`)}
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={() => keepSecondBet(true)} data-testid="stud-keep-2">
              {L(lang, `Garder la mise 2 (${formatChips(ante)} RC)`, `Keep bet 2 (${formatChips(ante)} RC)`)} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'decision2' && (
          <>
            <button type="button" className="p34-btn" onClick={() => keepThirdBet(false)} data-testid="stud-withdraw-3">
              {L(lang, `Retirer la mise 3 (${formatChips(ante)} RC)`, `Withdraw bet 3 (${formatChips(ante)} RC)`)}
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={() => keepThirdBet(true)} data-testid="stud-keep-3">
              {L(lang, `Garder la mise 3 (${formatChips(ante)} RC)`, `Keep bet 3 (${formatChips(ante)} RC)`)} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'result' && (
          <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={nextHand} data-testid="stud-next">
            {L(lang, 'Main suivante', 'Next hand')} <kbd className="t3d__kbd">Espace</kbd>
          </button>
        )}
      </div>
    </>
  );

  const limits = STUD_LIMITS[game];
  const quickHelpId = game === 'threecard' ? 'threecard' : 'letitride';

  // ---------------------------------------------------------------- VUE 3D (défaut)
  if (viewMode === '3d') {
    const zones = game === 'threecard'
      ? [
          { key: 'ante' as const, fr: 'Ante', en: 'Ante', x: -0.55, zTop: 0.96, zSeat: 1.2, amount: ante, pays: '1:1' },
          { key: 'pairPlus' as const, fr: 'Pair Plus', en: 'Pair Plus', x: 0.55, zTop: 0.96, zSeat: 1.2, amount: pairPlus, pays: '40:1 max' },
        ]
      : [
          { key: 'ante' as const, fr: 'Mise 1', en: 'Bet 1', x: -0.62, zTop: 0.99, zSeat: 1.22, amount: ante, pays: '1000:1 max' },
          { key: 'ante' as const, fr: 'Mise 2', en: 'Bet 2', x: 0, zTop: 0.99, zSeat: 1.22, amount: ante, pays: 'égale' },
          { key: 'ante' as const, fr: 'Mise 3', en: 'Bet 3', x: 0.62, zTop: 0.99, zSeat: 1.22, amount: ante, pays: 'égale' },
        ];
    return (
      <SpecialHud
        id={quickHelpId}
        camKind={camKind}
        testId="stud-overlay"
        title={`${titleFor(game, 'fr')} · Le Stud`}
        titleEn={`${titleFor(game, 'en')} · Le Stud`}
        icon={game === 'threecard' ? '♠' : '🃏'}
        eyebrow={L(
          lang,
          `LE STUD · TABLE ${game === 'threecard' ? 'THREE CARD POKER' : 'LET IT RIDE'} · VUE 3D`,
          `LE STUD · ${game === 'threecard' ? 'THREE CARD POKER' : 'LET IT RIDE'} TABLE · 3D VIEW`,
        )}
        meta={(
          <>
            <span className="p34-pill p34-pill--gold">
              💳 {L(lang, 'Limites', 'Limits')} : {limits.min}–{limits.max} RC
            </span>
            <span className="p34-pill">
              {game === 'threecard'
                ? L(lang, 'Ante + Play · Pair Plus · bonus Ante 5-4-1', 'Ante + Play · Pair Plus · 5-4-1 ante bonus')
                : L(lang, '3 mises égales · 2 retraits', '3 equal bets · 2 withdrawals')}
            </span>
            {pairPlusInfo && <span className="p34-pill">{pairPlusInfo}</span>}
          </>
        )}
        onClose={close}
        onToggle2D={toggleView}
        dock={dock}
      >
        <div className="t40-stage" data-p40-view={cameraView}>
          <div
            className="t40-tag"
            style={{ left: `${pt(0, cameraView === 'top' ? -1.05 : -1.1, 1.0).x * 100}%`, top: `${pt(0, cameraView === 'top' ? -1.05 : -1.1, 1.0).y * 100}%` }}
          >
            <span className="t3d__tag-title">{L(lang, 'Croupier', 'Dealer')}</span>
            <span className="t3d__tag-sub">{dealerHandLabel}</span>
          </div>
          <div
            className="t40-tag"
            style={{ left: `${pt(0, cameraView === 'top' ? 0.86 : 1.14).x * 100}%`, top: `${pt(0, cameraView === 'top' ? 0.86 : 1.14).y * 100}%` }}
          >
            <span className="t3d__tag-title">{L(lang, 'Vous', 'You')}</span>
            <span className="t3d__tag-sub">{playerHandLabel}</span>
          </div>

          {stage === 'betting' && zones.map((z, i) => {
            const at = pt(z.x, cameraView === 'top' ? z.zTop : z.zSeat);
            return (
              <button
                key={i}
                type="button"
                className={`t3d__hot t3d__zone t40-zone${game === 'threecard' && z.key === 'pairPlus' ? ' is-pair' : ''}${z.amount > 0 ? ' has-chip' : ''}`}
                style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
                title={L(lang, `Ajouter un jeton de ${chip} RC sur ${z.fr}`, `Add a ${chip} RC chip on ${z.en}`)}
                aria-label={L(lang, `Miser sur ${z.fr}`, `Bet on ${z.en}`)}
                onClick={() => addBet(z.key)}
                data-testid={`stud-zone-${game === 'threecard' ? z.key : `lir-${i + 1}`}`}
              >
                <span className="t3d__zone-label">{L(lang, z.fr, z.en)}</span>
                <span className="t3d__zone-pay">{L(lang, `paie ${z.pays}`, `pays ${z.pays}`)}</span>
                {z.amount > 0 && <span className="t3d__amt">{formatChips(z.amount)}</span>}
              </button>
            );
          })}

          {stage === 'result' && (
            <div className="t40-result t40-result--cards" data-testid="stud-result">
              {resultBlock}
            </div>
          )}
        </div>
      </SpecialHud>
    );
  }

  // ---------------------------------------------------------------- VUE 2D (option)
  return (
    <div className="p34-overlay p35-overlay" role="dialog" aria-modal="true" aria-label={`${titleFor(game, 'fr')} · Le Stud`} data-testid="stud-overlay">
      <div className="p34-card p35-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'LE STUD · TABLE ART DÉCO · PHASE 48', 'LE STUD · ART DECO TABLE · PHASE 48')}</p>
            <h2 className="p34-title">{game === 'threecard' ? '♠' : '🃏'} {titleFor(game, 'fr')} · Le Stud</h2>
          </div>
          <Table2DQuickActions id={quickHelpId} onToggleView={toggleView} onClose={close} closeTestId="stud-close" />
        </header>
        <p className="p34-sub">
          {game === 'threecard'
            ? L(
              lang,
              'Ante + Play (mise Play = Ante), le croupier se qualifie avec Dame ou mieux ; Pair Plus optionnel : paire 1:1, couleur 4:1, suite 6:1, brelan 30:1, quinte flush 40:1 ; bonus Ante 5-4-1.',
              'Ante + Play (Play bet = Ante), the dealer qualifies with Queen or better; optional Pair Plus: pair 1:1, flush 4:1, straight 6:1, three of a kind 30:1, straight flush 40:1; 5-4-1 ante bonus.',
            )
            : L(
              lang,
              'Trois mises égales, deux retraits (après les 3 premières cartes puis après la 4e) ; le croupier reçoit 2 cartes partagées ; paire de 10 ou mieux 1:1, deux paires 2:1, brelan 3:1, suite 5:1, couleur 8:1, full 11:1, carré 50:1, quinte flush 200:1, quinte flush royale 1000:1.',
              'Three equal bets, two withdrawals (after the first 3 cards, then after the 4th); the dealer gets 2 shared cards; pair of tens or better 1:1, two pair 2:1, three of a kind 3:1, straight 5:1, flush 8:1, full house 11:1, four of a kind 50:1, straight flush 200:1, royal flush 1000:1.',
            )}
        </p>

        <div className="p34-quiz-meta">
          <span className="p34-pill p34-pill--gold">💳 {L(lang, 'Solde', 'Balance')} : <strong>{formatChips(balance)} RC</strong></span>
          <span className="p34-pill">🎯 {L(lang, 'Mise totale', 'Total bet')} : <strong>{formatChips(total)} RC</strong></span>
        </div>

        {stage === 'betting' && (
          <div className="p19-actions">
            {game === 'threecard' ? (
              <>
                <button type="button" className="p34-btn" onClick={() => addBet('ante')} data-testid="stud2-ante">
                  + {chip} {L(lang, 'Ante', 'Ante')} ({formatChips(ante)} RC)
                </button>
                <button type="button" className="p34-btn" onClick={() => addBet('pairPlus')} data-testid="stud2-pairplus">
                  + {chip} Pair Plus ({formatChips(pairPlus)} RC)
                </button>
              </>
            ) : (
              <button type="button" className="p34-btn" onClick={() => addBet('ante')} data-testid="stud2-bet">
                + {chip} {L(lang, 'aux trois mises', 'to all three bets')} ({formatChips(ante)} RC × 3)
              </button>
            )}
            <button type="button" className="p34-btn" onClick={() => { audio.unlock(); useStudTableStore.getState().clearBets(); }} data-testid="stud2-clear">
              {L(lang, 'Effacer les mises', 'Clear bets')}
            </button>
          </div>
        )}

        {(stage === 'decision' || stage === 'decision2') && (
          <div className="p34-switch-table">
            <div className="p34-hand">
              <div className="p34-hand-head">
                <strong>{L(lang, 'Votre main', 'Your hand')}</strong>
                <span>{threeValue ? threeValue.name : '—'}</span>
              </div>
              {cardRow(playerCards)}
            </div>
            {game === 'threecard' && (
              <div className="p34-hand">
                <div className="p34-hand-head">
                  <strong>{L(lang, 'Croupier', 'Dealer')}</strong>
                  <span>{L(lang, 'cartes cachées', 'hidden cards')}</span>
                </div>
                {cardRow(dealerCards)}
              </div>
            )}
            {game === 'letitride' && (
              <div className="p34-hand">
                <div className="p34-hand-head">
                  <strong>{L(lang, 'Croupier', 'Dealer')}</strong>
                  <span>{dealerRevealed}/{dealerCards.length} {L(lang, 'retournée(s)', 'revealed')}</span>
                </div>
                {cardRow(dealerCards, dealerRevealed)}
              </div>
            )}
          </div>
        )}

        {resultBlock}

        {/* Le résultat est déjà dans le bandeau ci-dessus : pas de doublon. */}
        {notice && stage !== 'result' && <p className="p34-notice" role="status">{notice}</p>}

        <div className="p19-actions">
          {stage === 'betting' && (
            <>
              <button
                type="button"
                className="p34-btn lot33-repeat"
                disabled={repeatDisabled}
                title={lastTotal <= 0 ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat') : undefined}
                onClick={repeat}
                data-testid={`repeat-${game}`}
              >
                {repeatLabel}
              </button>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={deal} data-testid="stud2-deal">
                🃏 {L(lang, 'Distribuer la main', 'Deal the hand')}
              </button>
            </>
          )}
          {stage === 'decision' && game === 'threecard' && (
            <>
              <button type="button" className="p34-btn" onClick={foldThreeCard} data-testid="stud2-fold">{L(lang, 'Se coucher (Fold)', 'Fold')}</button>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={playThreeCard} data-testid="stud2-play">
                {L(lang, `Jouer (Play = ${formatChips(ante)} RC)`, `Play (Play = ${formatChips(ante)} RC)`)}
              </button>
            </>
          )}
          {stage === 'decision' && game === 'letitride' && (
            <>
              <button type="button" className="p34-btn" onClick={() => keepSecondBet(false)} data-testid="stud2-withdraw-2">
                {L(lang, `Retirer la mise 2 (${formatChips(ante)} RC)`, `Withdraw bet 2 (${formatChips(ante)} RC)`)}
              </button>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={() => keepSecondBet(true)} data-testid="stud2-keep-2">
                {L(lang, `Garder la mise 2 (${formatChips(ante)} RC)`, `Keep bet 2 (${formatChips(ante)} RC)`)}
              </button>
            </>
          )}
          {stage === 'decision2' && (
            <>
              <button type="button" className="p34-btn" onClick={() => keepThirdBet(false)} data-testid="stud2-withdraw-3">
                {L(lang, `Retirer la mise 3 (${formatChips(ante)} RC)`, `Withdraw bet 3 (${formatChips(ante)} RC)`)}
              </button>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={() => keepThirdBet(true)} data-testid="stud2-keep-3">
                {L(lang, `Garder la mise 3 (${formatChips(ante)} RC)`, `Keep bet 3 (${formatChips(ante)} RC)`)}
              </button>
            </>
          )}
          {stage === 'result' && (
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={nextHand} data-testid="stud2-next">
              {L(lang, 'Main suivante', 'Next hand')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Détail lisible de la main du joueur (Pair Plus et bonus Ante éventuels). */
function pairPlusInfo0(
  value: ReturnType<typeof evaluateThreeCards>,
  pp: number,
  bonus: number,
): string {
  const parts: string[] = [THREE_CARD_CATEGORY_LABEL[value.category]];
  if (pp > 0) parts.push(`Pair Plus ×${pp}`);
  if (bonus > 0) parts.push(`Bonus Ante ×${bonus}`);
  return parts.join(' · ');
}

function anteProfit(s: ThreeCardSettlement, ante: number): number {
  if (s.anteOutcome === 'win') return ante;
  if (s.anteBonusMultiplier > 0) return s.anteBonus;
  return 0;
}
