import { useEffect, useRef } from 'react';
import { audio } from '../../audio';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { useGameStore } from '../../game/store';
import { evaluateFive, type Card } from '../../games/poker';
import { CARIBBEAN_STUD_RAISE_FACTOR, type CaribbeanStudSettlement } from '../../games/caribbeanStud';
import type { CasinoWarSettlement } from '../../games/casinoWar';
import {
  CERCLE_CHIPS,
  CERCLE_LIMITS,
  cercleAdvice,
  useCercleTableStore,
  type CercleGame,
} from '../../games/cercle/cercleTableStore';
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

function titleFor(game: CercleGame, _lang: 'fr' | 'en'): string {
  return game === 'caribbeanstud' ? 'Caribbean Stud Poker' : 'Casino War';
}

function cardText(card: Card | undefined): string {
  return card ? `${card.rank}${card.suit}` : '—';
}

/**
 * Étape 2 — Le Cercle : HUD 3D des tables Caribbean Stud Poker et Casino War.
 * La scène 3D reste visible derrière (caméra de dessus par défaut) : les cartes
 * sont posées sur le tapis, le croupier retourne ses cartes et paie ; les zones
 * de mise et les jetons sont cliquables sur le tapis projeté. La logique et les
 * soldes passent par les moteurs de l'étape 1 et la banque existante.
 */
export default function CercleTableOverlay() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [viewMode, toggleView] = useSpecialView();
  const cercle = useGameStore((s) => s.cercle);
  const game: CercleGame = cercle?.game ?? 'caribbeanstud';
  const camKind: TableCameraKind = game;
  const { pt, cameraView } = useTablePoint(camKind);

  const chip = useCercleTableStore((s) => s.chip);
  const ante = useCercleTableStore((s) => s.ante);
  const tieBet = useCercleTableStore((s) => s.tieBet);
  const stage = useCercleTableStore((s) => s.stage);
  const playerCards = useCercleTableStore((s) => s.playerCards);
  const dealerCards = useCercleTableStore((s) => s.dealerCards);
  const dealerRevealed = useCercleTableStore((s) => s.dealerRevealed);
  const settled = useCercleTableStore((s) => s.settled);
  const notice = useCercleTableStore((s) => s.notice);
  const lastAnte = useCercleTableStore((s) => s.lastAnte);
  const lastTieBet = useCercleTableStore((s) => s.lastTieBet);

  const close = () => {
    useCercleTableStore.getState().leave();
    useGameStore.getState().closeCercle();
  };

  const pickChip = (value: number) => {
    audio.unlock();
    audio.click();
    useCercleTableStore.getState().setChip(value);
  };
  const addBet = (spot: 'ante' | 'tieBet') => {
    audio.unlock();
    audio.chip();
    useCercleTableStore.getState().addBet(spot);
  };
  const deal = () => {
    audio.unlock();
    const before = useCercleTableStore.getState().roundKey;
    useCercleTableStore.getState().deal();
    const st = useCercleTableStore.getState();
    if (st.roundKey !== before) {
      audio.cardDeal();
      if (st.stage === 'result' && st.settled && st.settled.net > 0) audio.winSmall();
    }
  };
  const raise = () => {
    audio.unlock();
    const before = useCercleTableStore.getState().stage;
    useCercleTableStore.getState().raise();
    const st = useCercleTableStore.getState();
    if (before === 'decision' && st.stage === 'result') {
      audio.cardDeal();
      if (st.settled && st.settled.net > 0) audio.winSmall();
      else audio.chip();
    }
  };
  const fold = () => {
    audio.unlock();
    const before = useCercleTableStore.getState().stage;
    useCercleTableStore.getState().fold();
    if (before === 'decision' && useCercleTableStore.getState().stage === 'result') audio.lose();
  };
  const surrender = () => {
    audio.unlock();
    const before = useCercleTableStore.getState().stage;
    useCercleTableStore.getState().surrender();
    if (before === 'tie' && useCercleTableStore.getState().stage === 'result') audio.chip();
  };
  const goToWar = () => {
    audio.unlock();
    const before = useCercleTableStore.getState().stage;
    useCercleTableStore.getState().goToWar();
    const st = useCercleTableStore.getState();
    if (before === 'tie' && st.stage === 'result') {
      audio.cardDeal();
      if (st.settled && st.settled.net > 0) audio.winSmall();
      else audio.lose();
    }
  };
  const nextHand = () => {
    audio.unlock();
    audio.click();
    useCercleTableStore.getState().nextHand();
  };

  const total = game === 'caribbeanstud' ? ante : ante + tieBet;
  const lastTotal = lastAnte + (game === 'casinowar' ? lastTieBet : 0);
  const repeatDisabled = stage !== 'betting' || lastTotal <= 0 || lastTotal > balance;
  const repeatLabel = lastTotal > 0
    ? L(lang, `Répéter · ${formatChips(lastTotal)} RC`, `Repeat · ${formatChips(lastTotal)} RC`)
    : L(lang, 'Répéter', 'Repeat');
  const repeat = () => {
    audio.unlock();
    useCercleTableStore.getState().repeatLastBets();
    const st = useCercleTableStore.getState();
    if (st.ante > 0 || st.tieBet > 0) audio.chip();
  };
  const raiseCost = ante * CARIBBEAN_STUD_RAISE_FACTOR;
  const advice = cercleAdvice({ game, stage, playerCards, dealerCards });

  // Action principale (Espace) selon l'étape.
  const primaryAction = () => {
    if (stage === 'betting') deal();
    else if (stage === 'decision') raise();
    else if (stage === 'tie') goToWar();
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
    if (k === 'f' && stage === 'decision' && game === 'caribbeanstud') {
      e.preventDefault();
      fold();
      return;
    }
    if (k === 'f' && stage === 'tie' && game === 'casinowar') {
      e.preventDefault();
      surrender();
      return;
    }
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= CERCLE_CHIPS.length) {
      const value = CERCLE_CHIPS[n - 1];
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

  // Valeurs de mains pour les étiquettes sur le tapis et le bandeau de résultat.
  const csPlayerValue = game === 'caribbeanstud' && playerCards.length === 5 ? evaluateFive(playerCards) : null;
  const csDealerValue = game === 'caribbeanstud' && dealerCards.length === 5 && stage === 'result' ? evaluateFive(dealerCards) : null;
  const playerHandLabel = csPlayerValue
    ? csPlayerValue.name
    : game === 'casinowar'
      ? playerCards.map(cardText).join(' ')
      : '—';
  const dealerHandLabel = csDealerValue
    ? csDealerValue.name
    : game === 'caribbeanstud'
      ? dealerCards[0]
        ? L(lang, `visible ${cardText(dealerCards[0])}`, `upcard ${cardText(dealerCards[0])}`)
        : '—'
      : dealerCards.map(cardText).join(' ');

  const cardRow = (cards: readonly Card[], hiddenFrom = Infinity) => (
    <div className="p34-cards-row">
      {cards.map((c, i) =>
        i >= hiddenFrom ? (
          <span key={i} className="p34-playing-card p34-playing-card--back" aria-label={L(lang, 'carte cachée', 'hidden card')}>🂠</span>
        ) : (
          <CardMini key={i} card={c} />
        ),
      )}
    </div>
  );

  const csSettled = game === 'caribbeanstud' && settled ? (settled as CaribbeanStudSettlement) : null;
  const warSettled = game === 'casinowar' && settled ? (settled as CasinoWarSettlement) : null;

  const winningHandText = csSettled
    ? csSettled.action === 'fold'
      ? L(lang, 'Aucune main (abandon)', 'No winning hand (fold)')
      : csSettled.result === 'win'
        ? L(lang, 'Vous', 'You')
        : csSettled.result === 'push'
          ? L(lang, 'Égalité', 'Tie')
          : L(lang, 'Croupier', 'Dealer')
    : warSettled
      ? warSettled.result === 'win'
        ? L(lang, 'Vous', 'You')
        : warSettled.result === 'surrender'
          ? L(lang, 'Aucune (abandon)', 'None (surrender)')
          : L(lang, 'Croupier', 'Dealer')
      : '—';

  const csOutcome = csSettled
    ? csSettled.action === 'fold'
      ? L(lang, `Abandon : Ante perdu (-${formatChips(csSettled.ante)} RC).`, `Fold: Ante lost (-${formatChips(csSettled.ante)} RC).`)
      : csSettled.result === 'win'
        ? L(lang, `Main gagnée : +${formatChips(csSettled.net)} RC nets.`, `Hand won: +${formatChips(csSettled.net)} net RC.`)
        : csSettled.result === 'push'
          ? L(lang, 'Égalité : Ante et relance rendus.', 'Push: Ante and raise returned.')
          : L(lang, `Main perdue : ${formatChips(csSettled.net)} RC nets.`, `Hand lost: ${formatChips(csSettled.net)} net RC.`)
    : null;

  const warOutcome = warSettled
    ? warSettled.path === 'surrender'
      ? L(lang, `Abandon : ${formatChips(warSettled.mainReturned)} RC rendus (moitié de la mise).`, `Surrender: ${formatChips(warSettled.mainReturned)} RC returned (half the bet).`)
      : warSettled.result === 'win'
        ? L(lang, `Manche gagnée : +${formatChips(warSettled.mainNet)} RC nets sur la mise principale.`, `Round won: +${formatChips(warSettled.mainNet)} net RC on the main bet.`)
        : L(lang, `Manche perdue : ${formatChips(warSettled.mainNet)} RC nets sur la mise principale.`, `Round lost: ${formatChips(warSettled.mainNet)} net RC on the main bet.`)
    : null;

  const resultBlock = stage === 'result' && settled && (
    <div className="p40-result-inner" data-testid="cercle-result">
      <div className="p34-hand">
        <div className="p34-hand-head">
          <strong>{L(lang, 'Votre main', 'Your hand')}</strong>
          <span>{game === 'caribbeanstud' ? (csPlayerValue?.name ?? '—') : playerCards.map(cardText).join(' ')}</span>
        </div>
        {cardRow(playerCards)}
      </div>
      <div className="p34-hand">
        <div className="p34-hand-head">
          <strong>{L(lang, 'Croupier', 'Dealer')}</strong>
          <span>
            {game === 'caribbeanstud'
              ? `${csDealerValue?.name ?? '—'} · ${csSettled?.qualified ? L(lang, 'qualifié', 'qualified') : L(lang, 'non qualifié', 'not qualified')}`
              : dealerCards.map(cardText).join(' ')}
          </span>
        </div>
        {cardRow(dealerCards)}
      </div>
      <p className="p35-royal-outcome">
        <strong>{L(lang, 'Main gagnante', 'Winning hand')} : {winningHandText}</strong>
        {' · '}{csOutcome ?? warOutcome}
        {' · '}{L(lang, 'Retour', 'Returned')} : {formatChips(settled.returned)} RC
      </p>
      {csSettled && (
        <div className="p35-payouts">
          <span className={`p34-pill${csSettled.anteOutcome === 'win' ? ' p34-pill--gold' : ''}`}>
            Ante : {csSettled.anteOutcome === 'win' ? `✅ +${formatChips(csSettled.ante)} RC` : csSettled.anteOutcome === 'push' ? `↩️ ${formatChips(csSettled.ante)} RC` : `❌ -${formatChips(csSettled.ante)} RC`}
          </span>
          <span className={`p34-pill${csSettled.raiseOutcome === 'win' ? ' p34-pill--gold' : ''}`}>
            {L(lang, 'Relance', 'Raise')} :{' '}
            {csSettled.raiseOutcome === 'win'
              ? `✅ ×${csSettled.raiseMultiplier} (+${formatChips(csSettled.raise * csSettled.raiseMultiplier)} RC)`
              : csSettled.raiseOutcome === 'push'
                ? `↩️ ${formatChips(csSettled.raise)} RC`
                : csSettled.raiseOutcome === 'none'
                  ? L(lang, 'non jouée', 'not played')
                  : `❌ -${formatChips(csSettled.raise)} RC`}
          </span>
        </div>
      )}
      {warSettled && (
        <div className="p35-payouts">
          <span className={`p34-pill${warSettled.result === 'win' ? ' p34-pill--gold' : ''}`}>
            {L(lang, 'Mise principale', 'Main bet')} : {warSettled.result === 'win' ? `✅ +${formatChips(warSettled.mainNet)} RC` : warSettled.result === 'surrender' ? `↩️ ${formatChips(warSettled.mainReturned)} RC` : `❌ ${formatChips(warSettled.mainNet)} RC`}
          </span>
          {warSettled.tieBet > 0 && (
            <span className={`p34-pill${warSettled.tieBetWon ? ' p34-pill--gold' : ''}`}>
              {L(lang, 'Pari d’égalité', 'Tie bet')} : {warSettled.tieBetWon ? `✅ +${formatChips(warSettled.tieBetNet)} RC` : `❌ -${formatChips(warSettled.tieBet)} RC`}
            </span>
          )}
        </div>
      )}
    </div>
  );

  // ---------------------------------------------------------------- Actions du dock
  const chipRow = (
    <div className="t3d__chips" role="group" aria-label={L(lang, 'Valeur du jeton', 'Chip value')}>
      {CERCLE_CHIPS.map((v, i) => (
        <button
          key={v}
          type="button"
          className={`chip-btn t3d__chip ${CHIP_STYLES[v] ?? 'chip--gold'}${chip === v ? ' is-active' : ''}`}
          aria-pressed={chip === v}
          title={`${i + 1}`}
          onClick={() => pickChip(v)}
          data-testid={`cercle-chip-${v}`}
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
            {L(lang, 'Conseil (stratégie simple) :', 'Advice (simple strategy):')}{' '}
            <strong>
              {advice === 'raise'
                ? L(lang, 'relancer', 'raise')
                : advice === 'fold'
                  ? L(lang, 'abandonner', 'fold')
                  : L(lang, 'aller à la bataille', 'go to war')}
            </strong>
          </p>
        )}
      </div>
      <div className="t3d__actions t3d__actions--center">
        {stage === 'betting' && (
          <>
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
            <button
              type="button"
              className="p34-btn"
              disabled={ante <= 0 && tieBet <= 0}
              onClick={() => { audio.unlock(); useCercleTableStore.getState().clearBets(); }}
              data-testid="cercle-clear"
            >
              {L(lang, 'Effacer les mises', 'Clear bets')}
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={deal} data-testid="cercle-deal">
              🃏 {L(lang, 'Distribuer', 'Deal')} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'decision' && game === 'caribbeanstud' && (
          <>
            <button type="button" className="p34-btn" onClick={fold} data-testid="cercle-fold">
              {L(lang, 'Abandon', 'Fold')} <kbd className="t3d__kbd">F</kbd>
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={raise} data-testid="cercle-raise">
              {L(lang, `Relancer 2× (${formatChips(raiseCost)} RC)`, `Raise 2× (${formatChips(raiseCost)} RC)`)} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'tie' && game === 'casinowar' && (
          <>
            <button type="button" className="p34-btn" onClick={surrender} data-testid="cercle-surrender">
              {L(lang, `Abandon (moitié : ${formatChips(Math.floor(ante / 2))} RC)`, `Surrender (half: ${formatChips(Math.floor(ante / 2))} RC)`)} <kbd className="t3d__kbd">F</kbd>
            </button>
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={goToWar} data-testid="cercle-war">
              {L(lang, `Bataille (mise +${formatChips(ante)} RC)`, `War (bet +${formatChips(ante)} RC)`)} <kbd className="t3d__kbd">Espace</kbd>
            </button>
          </>
        )}
        {stage === 'result' && (
          <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={nextHand} data-testid="cercle-next">
            {L(lang, 'Manche suivante', 'Next hand')} <kbd className="t3d__kbd">Espace</kbd>
          </button>
        )}
      </div>
    </>
  );

  const limits = CERCLE_LIMITS[game];
  const quickHelpId = game;
  const heading = `${titleFor(game, 'fr')} · Le Cercle`;

  // ---------------------------------------------------------------- VUE 3D (défaut)
  if (viewMode === '3d') {
    const zones = game === 'caribbeanstud'
      ? [{ key: 'ante' as const, fr: 'Ante', en: 'Ante', x: -0.52, zTop: 0.96, zSeat: 1.2, amount: ante, pays: '1:1' }]
      : [
          { key: 'ante' as const, fr: 'Mise', en: 'Bet', x: -0.52, zTop: 0.96, zSeat: 1.2, amount: ante, pays: '1:1' },
          { key: 'tieBet' as const, fr: 'Égalité', en: 'Tie', x: 0.52, zTop: 0.96, zSeat: 1.2, amount: tieBet, pays: '10:1' },
        ];
    return (
      <SpecialHud
        id={quickHelpId}
        camKind={camKind}
        testId="cercle-overlay"
        title={heading}
        titleEn={`${titleFor(game, 'en')} · Le Cercle`}
        icon={game === 'caribbeanstud' ? '♠' : '⚔️'}
        eyebrow={L(
          lang,
          `LE CERCLE · TABLE ${game === 'caribbeanstud' ? 'CARIBBEAN STUD' : 'CASINO WAR'} · VUE 3D`,
          `LE CERCLE · ${game === 'caribbeanstud' ? 'CARIBBEAN STUD' : 'CASINO WAR'} TABLE · 3D VIEW`,
        )}
        meta={
          <>
            <span className="p34-pill p34-pill--gold">
              💳 {L(lang, 'Limites', 'Limits')} : {limits.min}–{limits.max} RC
            </span>
            <span className="p34-pill">
              {game === 'caribbeanstud'
                ? L(lang, 'Ante · relance 2× ou abandon · croupier qualifié à As-Roi', 'Ante · raise 2× or fold · dealer qualifies with Ace-King')
                : L(lang, 'Une carte chacun · égalité : abandon ou bataille · pari d’égalité 10:1', 'One card each · tie: surrender or war · tie bet 10:1')}
            </span>
          </>
        }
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
            style={{ left: `${pt(0, cameraView === 'top' ? 0.86 : 1.14, 1.0).x * 100}%`, top: `${pt(0, cameraView === 'top' ? 0.86 : 1.14, 1.0).y * 100}%` }}
          >
            <span className="t3d__tag-title">{L(lang, 'Vous', 'You')}</span>
            <span className="t3d__tag-sub">{playerHandLabel}</span>
          </div>

          {stage === 'betting' && zones.map((z) => {
            const at = pt(z.x, cameraView === 'top' ? z.zTop : z.zSeat);
            return (
              <button
                key={z.key}
                type="button"
                className={`t3d__hot t3d__zone t40-zone${z.amount > 0 ? ' has-chip' : ''}`}
                style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
                title={L(lang, `Ajouter un jeton de ${chip} RC sur ${z.fr}`, `Add a ${chip} RC chip on ${z.en}`)}
                aria-label={L(lang, `Miser sur ${z.fr}`, `Bet on ${z.en}`)}
                onClick={() => addBet(z.key)}
                data-testid={`cercle-zone-${z.key}`}
              >
                <span className="t3d__zone-label">{L(lang, z.fr, z.en)}</span>
                <span className="t3d__zone-pay">{L(lang, `paie ${z.pays}`, `pays ${z.pays}`)}</span>
                {z.amount > 0 && <span className="t3d__amt">{formatChips(z.amount)}</span>}
              </button>
            );
          })}

          {stage === 'result' && (
            <div className="t40-result t40-result--cards" data-testid="cercle-result-3d">
              {resultBlock}
            </div>
          )}
        </div>
      </SpecialHud>
    );
  }

  // ---------------------------------------------------------------- VUE 2D (option)
  return (
    <div className="p34-overlay p35-overlay" role="dialog" aria-modal="true" aria-label={heading} data-testid="cercle-overlay">
      <div className="p34-card p35-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'LE CERCLE · CLUB PRIVÉ ANNÉES 20 · ÉTAPE 2', 'LE CERCLE · 1920s PRIVATE CLUB · STEP 2')}</p>
            <h2 className="p34-title">{game === 'caribbeanstud' ? '♠' : '⚔️'} {heading}</h2>
          </div>
          <Table2DQuickActions id={quickHelpId} onToggleView={toggleView} onClose={close} closeTestId="cercle-close" />
        </header>
        <p className="p34-sub">
          {game === 'caribbeanstud'
            ? L(
              lang,
              'Ante, 5 cartes pour vous et 5 pour le croupier dont une visible ; relance 2× l’Ante ou abandon ; le croupier se qualifie avec As-Roi ou mieux ; paiements de la relance : deux paires 2:1, brelan 3:1, suite 4:1, couleur 5:1, full 7:1, carré 20:1, quinte flush 50:1, royale 100:1.',
              'Ante, 5 cards for you and 5 for the dealer with one face up; raise 2× the Ante or fold; the dealer qualifies with Ace-King or better; raise payouts: two pair 2:1, three of a kind 3:1, straight 4:1, flush 5:1, full house 7:1, four of a kind 20:1, straight flush 50:1, royal 100:1.',
            )
            : L(
              lang,
              'Une carte au joueur, une au croupier, la plus haute paie 1:1 ; égalité : abandon (moitié rendue) ou bataille (mise égale, 3 cartes brûlées, seconde carte égale ou supérieure gagnante) ; pari d’égalité optionnel 10:1.',
              'One card to the player, one to the dealer, highest pays 1:1; tie: surrender (half returned) or war (equal bet, 3 cards burned, second card equal or higher wins); optional tie bet 10:1.',
            )}
        </p>

        <div className="p34-quiz-meta">
          <span className="p34-pill p34-pill--gold">💳 {L(lang, 'Solde', 'Balance')} : <strong>{formatChips(balance)} RC</strong></span>
          <span className="p34-pill">🎯 {L(lang, 'Mise totale', 'Total bet')} : <strong>{formatChips(total)} RC</strong></span>
        </div>

        {stage === 'betting' && (
          <div className="p19-actions">
            <button type="button" className="p34-btn" onClick={() => addBet('ante')} data-testid="cercle2-ante">
              + {chip} {game === 'caribbeanstud' ? 'Ante' : L(lang, 'Mise', 'Bet')} ({formatChips(ante)} RC)
            </button>
            {game === 'casinowar' && (
              <button type="button" className="p34-btn" onClick={() => addBet('tieBet')} data-testid="cercle2-tie">
                + {chip} {L(lang, 'Pari d’égalité', 'Tie bet')} ({formatChips(tieBet)} RC)
              </button>
            )}
            <button
              type="button"
              className="p34-btn"
              onClick={() => { audio.unlock(); useCercleTableStore.getState().clearBets(); }}
              data-testid="cercle2-clear"
            >
              {L(lang, 'Effacer les mises', 'Clear bets')}
            </button>
          </div>
        )}

        {(stage === 'decision' || stage === 'tie') && (
          <div className="p34-switch-table">
            <div className="p34-hand">
              <div className="p34-hand-head">
                <strong>{L(lang, 'Votre main', 'Your hand')}</strong>
                <span>{playerHandLabel}</span>
              </div>
              {cardRow(playerCards)}
            </div>
            <div className="p34-hand">
              <div className="p34-hand-head">
                <strong>{L(lang, 'Croupier', 'Dealer')}</strong>
                <span>{dealerHandLabel}</span>
              </div>
              {cardRow(dealerCards, dealerRevealed)}
            </div>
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
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={deal} data-testid="cercle2-deal">
                🃏 {L(lang, 'Distribuer', 'Deal')}
              </button>
            </>
          )}
          {stage === 'decision' && game === 'caribbeanstud' && (
            <>
              <button type="button" className="p34-btn" onClick={fold} data-testid="cercle2-fold">{L(lang, 'Abandon', 'Fold')}</button>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={raise} data-testid="cercle2-raise">
                {L(lang, `Relancer 2× (${formatChips(raiseCost)} RC)`, `Raise 2× (${formatChips(raiseCost)} RC)`)}
              </button>
            </>
          )}
          {stage === 'tie' && game === 'casinowar' && (
            <>
              <button type="button" className="p34-btn" onClick={surrender} data-testid="cercle2-surrender">
                {L(lang, `Abandon (moitié : ${formatChips(Math.floor(ante / 2))} RC)`, `Surrender (half: ${formatChips(Math.floor(ante / 2))} RC)`)}
              </button>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={goToWar} data-testid="cercle2-war">
                {L(lang, `Bataille (mise +${formatChips(ante)} RC)`, `War (bet +${formatChips(ante)} RC)`)}
              </button>
            </>
          )}
          {stage === 'result' && (
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={nextHand} data-testid="cercle2-next">
              {L(lang, 'Manche suivante', 'Next hand')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
