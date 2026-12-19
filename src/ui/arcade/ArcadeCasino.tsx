import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { useArcadeStore } from '../../games/arcadeStore';
import { KENO_PAYTABLE, kenoMultiplier, kenoRtp } from '../../games/keno';
import { LOTTERY_PRICE, lotteryDrawId, lotteryDrawNumbers, lotteryNextDrawAt, LOTTERY_INTERVAL_MS } from '../../games/lottery';
import { BARSTOP_ZONES, TARGET_ZONES, oscillate } from '../../games/precision';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { ChipRow } from './ArcadeGames';

// ============================================================ KENO

export function KenoGame() {
  const lang = usePolish((s) => s.lang);
  const picks = useArcadeStore((s) => s.kenoPicks);
  const bet = useArcadeStore((s) => s.chip);
  const drawing = useArcadeStore((s) => s.kenoDrawing);
  const draw = useArcadeStore((s) => s.kenoDraw);
  const last = useArcadeStore((s) => s.kenoLast);
  const notice = useArcadeStore((s) => s.notice);
  const balance = useBankBalance();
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
          <div className="kn__grid" role="group" aria-label={L(lang, 'Grille de 80 numéros', '80-number grid')}>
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
                  aria-label={L(
                    lang,
                    `Numéro ${n}${picked ? ' coché' : ''}${drawn ? ' tiré' : ''}`,
                    `Number ${n}${picked ? ' picked' : ''}${drawn ? ' drawn' : ''}`,
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>

        <div className="kn__right">
          <div className="kn__draw">
            <span className="kn__draw-title">{drawing ? L(lang, 'Tirage en cours…', 'Drawing…') : L(lang, 'Dernier tirage', 'Last draw')}</span>
            <div className="kn__balls" aria-live="polite">
              {drawVisible.length === 0 && <span className="kn__empty">{L(lang, 'Aucun tirage pour le moment.', 'No draws yet.')}</span>}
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
                {L(
                  lang,
                  `${last.hits} numéro${last.hits > 1 ? 's' : ''} trouvé${last.hits > 1 ? 's' : ''} sur ${last.picks.length} coché${last.picks.length > 1 ? 's' : ''} · `,
                  `${last.hits} of ${last.picks.length} picked number${last.picks.length > 1 ? 's' : ''} matched · `,
                )}
                {last.returned > 0
                  ? L(lang, `retour ${formatChips(last.returned)} RC`, `returned ${formatChips(last.returned)} RC`)
                  : L(lang, 'aucun gain', 'no win')}
              </p>
            )}
          </div>

          <div className="kn__pay">
            <div className="kn__pay-head">
              <span>{L(lang, 'Table des gains', 'Payout table')}</span>
              <div className="kn__pay-tabs" role="tablist" aria-label={L(lang, 'Nombre de numéros cochés', 'Number of picks')}>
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
                    {L(lang, `${hits} trouvé${hits > 1 ? 's' : ''}`, `${hits} match${hits > 1 ? 'es' : ''}`)}
                  </span>
                  <strong>{mult > 0 ? `×${formatChips(mult)}` : '—'}</strong>
                </li>
              ))}
            </ul>
            <p className="kn__pay-note">
              {L(
                lang,
                `Retour pour ${spotsCount} numéro${spotsCount > 1 ? 's' : ''} coché${spotsCount > 1 ? 's' : ''} : `,
                `Return for ${spotsCount} pick${spotsCount > 1 ? 's' : ''}: `,
              )}
              {kenoMultiplier(spotsCount, spotsCount) > 0 ? `max ×${formatChips(kenoMultiplier(spotsCount, spotsCount))}` : '—'} ·{' '}
              {L(lang, 'les multiplicateurs incluent la mise.', 'multipliers include the stake.')}
            </p>
            <p className="kn__rtp">
              {L(lang, 'RTP théorique exact', 'Exact theoretical RTP')} : <strong>{(kenoRtp(spotsCount) * 100).toFixed(2)} %</strong> ({spotsCount} {L(lang, spotsCount > 1 ? 'numéros cochés' : 'numéro coché', spotsCount > 1 ? 'picks' : 'pick')})
            </p>
            <p className="kn__rtp">
              {L(lang, 'RTP mesuré sur 100 000 tickets (3 numéros) : 92,2 % · (5 numéros) : 81,2 % · (10 numéros) : 63,6 %. Chaque ticket est un tirage équiprobable de 20 numéros sur 80.', 'RTP measured over 100,000 tickets (3 picks): 92.2% · (5 picks): 81.2% · (10 picks): 63.6%. Every ticket is a fair draw of 20 numbers out of 80.')}
            </p>
          </div>
        </div>
      </div>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={drawing} />
          <p className="table-dock__total">
            {L(
              lang,
              `${picks.length} / 10 numéro${picks.length > 1 ? 's' : ''} coché${picks.length > 1 ? 's' : ''} · Mise `,
              `${picks.length} / 10 number${picks.length > 1 ? 's' : ''} picked · Bet `,
            )}{' '}
            <strong>{formatChips(bet)} RC</strong>{' '}
            <span className="cr__balance">· {L(lang, 'Solde', 'Balance')} {formatChips(balance)} RC</span>
          </p>
          <div className="table-dock__actions">
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().clearKenoPicks(); }} disabled={drawing || picks.length === 0}>
              {L(lang, 'Effacer', 'Clear')}
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={() => { audio.unlock(); useArcadeStore.getState().playKeno(); }} disabled={drawing}>
              {drawing ? L(lang, 'Tirage en cours…', 'Drawing…') : L(lang, 'Lancer le tirage', 'Start draw')}
            </button>
          </div>
        </div>
        {notice && <p className="table-dock__warn">{msg(lang, notice)}</p>}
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
  const lang = usePolish((s) => s.lang);
  const tickets = useArcadeStore((s) => s.tickets);
  const pick = useArcadeStore((s) => s.lotteryPick);
  const now = useArcadeStore((s) => s.lotteryNow);
  const notice = useArcadeStore((s) => s.notice);
  const balance = useBankBalance();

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
              <span className="lt__label">{L(lang, `Prochain tirage · n°${currentDrawId + 1}`, `Next draw · #${currentDrawId + 1}`)}</span>
              <strong className="lt__clock">{clock(remaining)}</strong>
            </div>
            <div className="lt__bar" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
            <p className="lt__hint">
              {L(
                lang,
                `Tirage toutes les 5 minutes · 5 numéros sur 49 · billet ${LOTTERY_PRICE} RC`,
                `Draw every 5 minutes · 5 numbers out of 49 · ticket ${LOTTERY_PRICE} RC`,
              )}
            </p>
          </div>

          <div className="lt__last">
            <span className="lt__label">
              {L(lang, 'Dernier tirage', 'Last draw')}
              {lastDrawId >= 0 ? L(lang, ` · n°${lastDrawId + 1}`, ` · #${lastDrawId + 1}`) : ''}
            </span>
            <div className="lt__balls">
              {lastDraw.length > 0 ? (
                lastDraw.map((n) => (
                  <span key={n} className="kn__ball is-hit">
                    {n}
                  </span>
                ))
              ) : (
                <span className="kn__empty">{L(lang, 'Le premier tirage arrive bientôt.', 'The first draw is coming soon.')}</span>
              )}
            </div>
          </div>

          <div className="lt__grid" role="group" aria-label={L(lang, 'Choisir 5 numéros entre 1 et 49', 'Pick 5 numbers from 1 to 49')}>
            {Array.from({ length: 49 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={`lt__num${pick.includes(n) ? ' is-picked' : ''}`} onClick={() => toggle(n)} aria-pressed={pick.includes(n)}>
                {n}
              </button>
            ))}
          </div>

          <div className="lt__actions">
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().clearLotteryPick(); }} disabled={pick.length === 0}>
              {L(lang, 'Effacer', 'Clear')}
            </button>
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().buyLotteryTicket(true); }}>
              {L(lang, `Choix auto · ${LOTTERY_PRICE} RC`, `Quick pick · ${LOTTERY_PRICE} RC`)}
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={() => { audio.unlock(); useArcadeStore.getState().buyLotteryTicket(false); }} disabled={pick.length !== 5}>
              {L(lang, 'Acheter', 'Buy')} {pick.length === 5 ? `(${pick.join(' ')})` : `(${pick.length}/5)`} · {LOTTERY_PRICE} RC
            </button>
          </div>
          {notice && <p className="table-dock__warn">{msg(lang, notice)}</p>}
          <p className="table-dock__total">
            {L(lang, 'Solde', 'Balance')} <strong>{formatChips(balance)} RC</strong> · {pending.length} {L(lang, `billet${pending.length > 1 ? 's' : ''} en attente`, `pending ticket${pending.length > 1 ? 's' : ''}`)}
          </p>
        </div>

        <div className="lt__right">
          <h3 className="lt__h3">{L(lang, 'Mes billets en attente', 'My pending tickets')}</h3>
          {pending.length === 0 ? (
            <p className="kn__empty">
              {L(lang, 'Aucun billet en attente. Choisissez 5 numéros ou utilisez le choix auto.', 'No pending tickets. Pick 5 numbers or use quick pick.')}
            </p>
          ) : (
            <ul className="lt__tickets">
              {pending.map((t) => (
                <li key={t.id} className="lt__ticket">
                  <div className="lt__ticket-nums">
                    {t.numbers.map((n) => (
                      <span key={n} className="lt__num-chip">
                        {n}
                      </span>
                    ))}
                  </div>
                  <span className="lt__ticket-meta">
                    {L(lang, `Tirage n°${t.drawId + 1}`, `Draw #${t.drawId + 1}`)} · {t.auto ? L(lang, 'auto', 'auto') : L(lang, 'manuel', 'manual')} ·{' '}
                    {clock((t.drawId + 1) * LOTTERY_INTERVAL_MS - at)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="lt__h3">{L(lang, 'Historique des billets réglés', 'Settled ticket history')}</h3>
          {done.length === 0 ? (
            <p className="kn__empty">{L(lang, 'Aucun billet réglé pour le moment.', 'No settled tickets yet.')}</p>
          ) : (
            <ul className="lt__tickets lt__tickets--done">
              {done.slice(0, 12).map((t) => (
                <li key={t.id} className={`lt__ticket${t.prize > 0 ? ' is-win' : ''}`}>
                  <div className="lt__ticket-nums">
                    {t.numbers.map((n) => (
                      <span key={n} className={`lt__num-chip${(t.drawNumbers ?? []).includes(n) ? ' is-hit' : ''}`}>
                        {n}
                      </span>
                    ))}
                  </div>
                  <span className="lt__ticket-meta">
                    {t.hits} {L(lang, 'n°', 'no.')} · {t.prize > 0 ? `+${formatChips(t.prize)} RC` : `−${formatChips(t.price)} RC`} · {L(lang, 'tirage', 'draw')}{' '}
                    {(t.drawNumbers ?? []).join(' ')}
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
  const lang = usePolish((s) => s.lang);
  const kind = useArcadeStore((s) => s.kind);
  const state = useArcadeStore((s) => s.precState);
  const startedAt = useArcadeStore((s) => s.precStartedAt);
  const speed = useArcadeStore((s) => s.precSpeed);
  const target = useArcadeStore((s) => s.precTarget);
  const outcome = useArcadeStore((s) => s.precOutcome);
  const best = useArcadeStore((s) => s.precBest);
  const notice = useArcadeStore((s) => s.notice);
  const chip = useArcadeStore((s) => s.chip);
  const balance = useBankBalance();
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
        <p className="pr__eyebrow">{mode === 'target' ? L(lang, 'Lancer sur cible', 'Target throw') : L(lang, 'Arrêt parfait', 'Perfect stop')}</p>
        <h3 className="pr__title">
          {state === 'running'
            ? L(lang, 'Arrêtez le curseur au bon endroit !', 'Stop the cursor in the right place!')
            : mode === 'target'
              ? L(lang, 'Arrêtez le curseur sur la cible', 'Stop the cursor on the target')
              : L(lang, 'Arrêtez le curseur au centre', 'Stop the cursor on the centre')}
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
          {state === 'idle' && L(lang, 'Choisissez votre mise puis lancez la partie. Le curseur oscille : cliquez sur STOP au bon moment.', 'Choose your bet and start the game. The cursor moves back and forth: click STOP at the right moment.')}
          {state === 'running' && L(lang, 'Cliquez sur STOP (ou sur la barre) pour figer le curseur.', 'Click STOP (or the bar) to freeze the cursor.')}
          {state === 'result' && outcome && (
            <>
              <strong>{msg(lang, outcome.zone)}</strong> · {L(lang, 'écart', 'offset')} {(outcome.distance * 100).toFixed(1)} % ·{' '}
              {outcome.multiplier > 0
                ? L(lang, `retour ×${outcome.multiplier} (${formatChips(outcome.returned)} RC)`, `return ×${outcome.multiplier} (${formatChips(outcome.returned)} RC)`)
                : L(lang, 'mise perdue', 'stake lost')}
            </>
          )}
        </p>

        <div className="pr__legend">
          {zones.map((z) => (
            <span key={z.label} className="pr__legend-item">
              <i className={`pr__dot pr__dot--${z.label.toLowerCase()}`} /> {msg(lang, z.label)} ×{z.multiplier}
            </span>
          ))}
          <span className="pr__legend-item">
            {L(lang, 'Meilleur écart :', 'Best offset:')} {bestDist === null ? '—' : `${(bestDist * 100).toFixed(1)} %`}
          </span>
        </div>

        <div className="pr__actions">
          {state === 'running' ? (
            <button type="button" className="table-btn table-btn--primary pr__stop" onClick={stop}>
              STOP !
            </button>
          ) : (
            <button type="button" className="table-btn table-btn--primary" onClick={start}>
              {state === 'result' ? L(lang, 'Rejouer', 'Play again') : L(lang, 'Lancer', 'Start')} ({formatChips(chip)} RC)
            </button>
          )}
        </div>
      </div>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={state === 'running'} />
          <p className="table-dock__total">
            {L(lang, 'Mise :', 'Bet:')} <strong>{formatChips(chip)} RC</strong> <span className="cr__balance">· {L(lang, 'Solde', 'Balance')} {formatChips(balance)} RC</span>
          </p>
        </div>
        {notice && <p className="table-dock__warn">{msg(lang, notice)}</p>}
        {best.wins > 0 && <p className="pr__wins">{L(lang, `Victoires enregistrées : ${best.wins}`, `Recorded wins: ${best.wins}`)}</p>}
      </div>
    </div>
  );
}
