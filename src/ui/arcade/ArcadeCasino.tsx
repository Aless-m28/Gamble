import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useArcadeStore } from '../../games/arcadeStore';
import { KENO_PAYTABLE, kenoMultiplier } from '../../games/keno';
import { LOTTERY_PRICE, lotteryDrawId, lotteryDrawNumbers, lotteryNextDrawAt, LOTTERY_INTERVAL_MS } from '../../games/lottery';
import { BARSTOP_ZONES, TARGET_ZONES, oscillate } from '../../games/precision';
import { ChipRow } from './ArcadeGames';

// ============================================================ KENO

export function KenoGame() {
  const picks = useArcadeStore((s) => s.kenoPicks);
  const bet = useArcadeStore((s) => s.chip);
  const drawing = useArcadeStore((s) => s.kenoDrawing);
  const draw = useArcadeStore((s) => s.kenoDraw);
  const last = useArcadeStore((s) => s.kenoLast);
  const notice = useArcadeStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);
  const [payTable, setPayTable] = useState<number | null>(null);

  const spotsCount = picks.length || 1;
  const shownTable = payTable ?? (picks.length > 0 ? picks.length : 10);
  const row = KENO_PAYTABLE[shownTable] ?? [];
  const drawVisible = drawing ? (draw ?? []) : (last?.draw ?? draw ?? []);

  const toggle = (n: number) => {
    audio.unlock();
    useArcadeStore.getState().toggleKenoPick(n);
  };

  return (
    <div className="table-stage kn">
      <div className="kn__wrap">
        <div className="kn__left">
          <div className="kn__grid" role="group" aria-label="Grille de 80 numéros">
            {Array.from({ length: 80 }, (_, i) => i + 1).map((n) => {
              const picked = picks.includes(n) || (drawing && (last?.picks ?? []).includes(n));
              const drawn = drawVisible.includes(n);
              const hit = drawn && picked;
              return (
                <button
                  key={n}
                  type="button"
                  className={`kn__num${picked ? ' is-picked' : ''}${drawn ? ' is-drawn' : ''}${hit ? ' is-hit' : ''}`}
                  onClick={() => toggle(n)}
                  disabled={drawing}
                  aria-pressed={picked}
                  aria-label={`Numéro ${n}${picked ? ' coché' : ''}${drawn ? ' tiré' : ''}`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>

        <div className="kn__right">
          <div className="kn__draw">
            <span className="kn__draw-title">{drawing ? 'Tirage en cours…' : 'Dernier tirage'}</span>
            <div className="kn__balls" aria-live="polite">
              {drawVisible.length === 0 && <span className="kn__empty">Aucun tirage pour le moment.</span>}
              {drawVisible.map((n, i) => {
                const hit = last && !drawing && last.picks.includes(n);
                return (
                  <span key={`${n}-${i}`} className={`kn__ball${hit ? ' is-hit' : ''}`} style={{ animationDelay: `${drawing ? i * 0.1 : 0}s` }}>
                    {n}
                  </span>
                );
              })}
            </div>
            {last && !drawing && (
              <p className="kn__summary">
                {last.hits} numéro{last.hits > 1 ? 's' : ''} trouvé{last.hits > 1 ? 's' : ''} sur {last.picks.length} coché{last.picks.length > 1 ? 's' : ''} ·{' '}
                {last.returned > 0 ? `retour ${formatChips(last.returned)} RC` : 'aucun gain'}
              </p>
            )}
          </div>

          <div className="kn__pay">
            <div className="kn__pay-head">
              <span>Table des gains</span>
              <div className="kn__pay-tabs" role="tablist" aria-label="Nombre de numéros cochés">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => (
                  <button key={s} type="button" role="tab" aria-selected={shownTable === s} className={`kn__pay-tab${shownTable === s ? ' is-active' : ''}`} onClick={() => setPayTable(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <ul className="kn__pay-list">
              {row.map((mult, hits) => (
                <li key={hits} className={hits === 0 ? 'is-empty' : ''}>
                  <span>
                    {hits} trouvé{hits > 1 ? 's' : ''}
                  </span>
                  <strong>{mult > 0 ? `×${formatChips(mult)}` : '—'}</strong>
                </li>
              ))}
            </ul>
            <p className="kn__pay-note">
              Retour pour {spotsCount} numéro{spotsCount > 1 ? 's' : ''} coché{spotsCount > 1 ? 's' : ''} :{' '}
              {kenoMultiplier(spotsCount, spotsCount) > 0 ? `max ×${formatChips(kenoMultiplier(spotsCount, spotsCount))}` : '—'} · les multiplicateurs incluent la mise.
            </p>
          </div>
        </div>
      </div>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={drawing} />
          <p className="table-dock__total">
            {picks.length} / 10 numéro{picks.length > 1 ? 's' : ''} coché{picks.length > 1 ? 's' : ''} · Mise <strong>{formatChips(bet)} RC</strong>{' '}
            <span className="cr__balance">· Solde {formatChips(balance)} RC</span>
          </p>
          <div className="table-dock__actions">
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().clearKenoPicks(); }} disabled={drawing || picks.length === 0}>
              Effacer
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={() => { audio.unlock(); useArcadeStore.getState().playKeno(); }} disabled={drawing}>
              {drawing ? 'Tirage en cours…' : 'Lancer le tirage'}
            </button>
          </div>
        </div>
        {notice && <p className="table-dock__warn">{notice}</p>}
      </div>
    </div>
  );
}

// ============================================================ LOTERIE VIRTUELLE

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LotteryGame() {
  const tickets = useArcadeStore((s) => s.tickets);
  const pick = useArcadeStore((s) => s.lotteryPick);
  const now = useArcadeStore((s) => s.lotteryNow);
  const notice = useArcadeStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);

  useEffect(() => {
    useArcadeStore.getState().tickLottery();
    const id = window.setInterval(() => useArcadeStore.getState().tickLottery(), 1000);
    return () => window.clearInterval(id);
  }, []);

  const at = now || 0;
  const nextAt = lotteryNextDrawAt(at);
  const remaining = nextAt - at;
  const currentDrawId = lotteryDrawId(at);
  const lastDrawId = currentDrawId - 1;
  const lastDraw = lastDrawId >= 0 ? lotteryDrawNumbers(lastDrawId) : [];
  const pending = tickets.filter((t) => !t.resolved).sort((a, b) => a.drawId - b.drawId);
  const done = tickets.filter((t) => t.resolved).sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0));
  const progress = Math.round((1 - remaining / LOTTERY_INTERVAL_MS) * 100);

  const toggle = (n: number) => {
    audio.unlock();
    useArcadeStore.getState().toggleLotteryPick(n);
  };

  return (
    <div className="table-stage lt">
      <div className="lt__wrap">
        <div className="lt__left">
          <div className="lt__countdown">
            <div>
              <span className="lt__label">Prochain tirage · n°{currentDrawId + 1}</span>
              <strong className="lt__clock">{clock(remaining)}</strong>
            </div>
            <div className="lt__bar" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
            <p className="lt__hint">Tirage toutes les 5 minutes · 5 numéros sur 49 · billet {LOTTERY_PRICE} RC</p>
          </div>

          <div className="lt__last">
            <span className="lt__label">Dernier tirage{lastDrawId >= 0 ? ` · n°${lastDrawId + 1}` : ''}</span>
            <div className="lt__balls">
              {lastDraw.length > 0 ? lastDraw.map((n) => <span key={n} className="kn__ball is-hit">{n}</span>) : <span className="kn__empty">Le premier tirage arrive bientôt.</span>}
            </div>
          </div>

          <div className="lt__grid" role="group" aria-label="Choisir 5 numéros entre 1 et 49">
            {Array.from({ length: 49 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={`lt__num${pick.includes(n) ? ' is-picked' : ''}`} onClick={() => toggle(n)} aria-pressed={pick.includes(n)}>
                {n}
              </button>
            ))}
          </div>

          <div className="lt__actions">
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().clearLotteryPick(); }} disabled={pick.length === 0}>
              Effacer
            </button>
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().buyLotteryTicket(true); }}>
              Choix auto · {LOTTERY_PRICE} RC
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={() => { audio.unlock(); useArcadeStore.getState().buyLotteryTicket(false); }} disabled={pick.length !== 5}>
              Acheter {pick.length === 5 ? `(${pick.join(' ')})` : `(${pick.length}/5)`} · {LOTTERY_PRICE} RC
            </button>
          </div>
          {notice && <p className="table-dock__warn">{notice}</p>}
          <p className="table-dock__total">
            Solde <strong>{formatChips(balance)} RC</strong> · {pending.length} billet{pending.length > 1 ? 's' : ''} en attente
          </p>
        </div>

        <div className="lt__right">
          <h3 className="lt__h3">Mes billets en attente</h3>
          {pending.length === 0 ? (
            <p className="kn__empty">Aucun billet en attente. Choisissez 5 numéros ou utilisez le choix auto.</p>
          ) : (
            <ul className="lt__tickets">
              {pending.map((t) => (
                <li key={t.id} className="lt__ticket">
                  <div className="lt__ticket-nums">
                    {t.numbers.map((n) => (
                      <span key={n} className="lt__num-chip">{n}</span>
                    ))}
                  </div>
                  <span className="lt__ticket-meta">
                    Tirage n°{t.drawId + 1} · {t.auto ? 'auto' : 'manuel'} · {clock((t.drawId + 1) * LOTTERY_INTERVAL_MS - at)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="lt__h3">Historique des billets réglés</h3>
          {done.length === 0 ? (
            <p className="kn__empty">Aucun billet réglé pour le moment.</p>
          ) : (
            <ul className="lt__tickets lt__tickets--done">
              {done.slice(0, 12).map((t) => (
                <li key={t.id} className={`lt__ticket${t.prize > 0 ? ' is-win' : ''}`}>
                  <div className="lt__ticket-nums">
                    {t.numbers.map((n) => (
                      <span key={n} className={`lt__num-chip${(t.drawNumbers ?? []).includes(n) ? ' is-hit' : ''}`}>{n}</span>
                    ))}
                  </div>
                  <span className="lt__ticket-meta">
                    {t.hits} n° · {t.prize > 0 ? `+${formatChips(t.prize)} RC` : `−${formatChips(t.price)} RC`} · tirage {(t.drawNumbers ?? []).join(' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================ MINI-JEUX DE PRÉCISION

export function PrecisionGame() {
  const kind = useArcadeStore((s) => s.kind);
  const state = useArcadeStore((s) => s.precState);
  const startedAt = useArcadeStore((s) => s.precStartedAt);
  const speed = useArcadeStore((s) => s.precSpeed);
  const target = useArcadeStore((s) => s.precTarget);
  const outcome = useArcadeStore((s) => s.precOutcome);
  const best = useArcadeStore((s) => s.precBest);
  const notice = useArcadeStore((s) => s.notice);
  const chip = useArcadeStore((s) => s.chip);
  const balance = useWallet((s) => s.balance);
  const [cursor, setCursor] = useState(0.5);
  const mode = kind === 'target' ? 'target' : 'barstop';
  const zones = mode === 'target' ? TARGET_ZONES : BARSTOP_ZONES;

  useEffect(() => {
    if (state !== 'running') return;
    let raf = 0;
    const loop = () => {
      setCursor(oscillate(Date.now() - startedAt, speed));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state, startedAt, speed]);

  const start = () => {
    audio.unlock();
    useArcadeStore.getState().startPrecision();
  };
  const stop = () => {
    audio.unlock();
    useArcadeStore.getState().stopPrecision();
  };
  const bestDist = mode === 'target' ? best.target : best.barstop;

  return (
    <div className="table-stage pr">
      <div className="pr__card">
        <p className="pr__eyebrow">{mode === 'target' ? 'Lancer sur cible' : 'Arrêt parfait'}</p>
        <h3 className="pr__title">
          {state === 'running' ? 'Arrêtez le curseur au bon endroit !' : mode === 'target' ? 'Arrêtez le curseur sur la cible' : 'Arrêtez le curseur au centre'}
        </h3>

        <div className={`pr__arena pr__arena--${mode}${state === 'running' ? ' is-running' : ''}`} onClick={state === 'running' ? stop : undefined}>
          {mode === 'target' && (
            <span className="pr__target" style={{ left: `${(state === 'result' ? target : target) * 100}%` }} aria-hidden="true" />
          )}
          {mode === 'barstop' && (
            <>
              <span className="pr__zone pr__zone--good" />
              <span className="pr__zone pr__zone--great" />
              <span className="pr__zone pr__zone--perfect" />
            </>
          )}
          {(state === 'running' || state === 'result') && (
            <span className={`pr__marker${state === 'result' && outcome?.multiplier === 0 ? ' is-miss' : ''}`} style={{ left: `${(state === 'result' ? cursor : cursor) * 100}%` }} aria-hidden="true" />
          )}
        </div>

        <p className="pr__verdict" role="status" aria-live="polite">
          {state === 'idle' && 'Choisissez votre mise puis lancez la partie. Le curseur oscille : cliquez sur STOP au bon moment.'}
          {state === 'running' && 'Cliquez sur STOP (ou sur la barre) pour figer le curseur.'}
          {state === 'result' && outcome && (
            <>
              <strong>{outcome.zone}</strong> · écart {(outcome.distance * 100).toFixed(1)} % ·{' '}
              {outcome.multiplier > 0 ? `retour ×${outcome.multiplier} (${formatChips(outcome.returned)} RC)` : 'mise perdue'}
            </>
          )}
        </p>

        <div className="pr__legend">
          {zones.map((z) => (
            <span key={z.label} className="pr__legend-item">
              <i className={`pr__dot pr__dot--${z.label.toLowerCase()}`} /> {z.label} ×{z.multiplier}
            </span>
          ))}
          <span className="pr__legend-item">Meilleur écart : {bestDist === null ? '—' : `${(bestDist * 100).toFixed(1)} %`}</span>
        </div>

        <div className="pr__actions">
          {state === 'running' ? (
            <button type="button" className="table-btn table-btn--primary pr__stop" onClick={stop}>
              STOP !
            </button>
          ) : (
            <button type="button" className="table-btn table-btn--primary" onClick={start}>
              {state === 'result' ? 'Rejouer' : 'Lancer'} ({formatChips(chip)} RC)
            </button>
          )}
        </div>
      </div>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={state === 'running'} />
          <p className="table-dock__total">
            Mise : <strong>{formatChips(chip)} RC</strong> <span className="cr__balance">· Solde {formatChips(balance)} RC</span>
          </p>
        </div>
        {notice && <p className="table-dock__warn">{notice}</p>}
        {best.wins > 0 && <p className="pr__wins">Victoires enregistrées : {best.wins}</p>}
      </div>
    </div>
  );
}
