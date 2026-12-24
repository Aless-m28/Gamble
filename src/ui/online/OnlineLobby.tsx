import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../game/store';
import { useOnlineStore, type P2PGame } from '../../net/onlineStore';
import {
  TABLE_BLINDS,
  TABLE_BOT_COUNTS,
  TABLE_CARDBACKS,
  TABLE_FELTS,
  TABLE_NAME_MAX,
  TABLE_ROULETTE_TIMERS,
  TABLE_STARTING_STACKS,
  TABLE_TOURNAMENT_SPEEDS,
  TOURNAMENT_SPEED_MS,
  tournamentSpeedLabel,
} from '../../net/p2p/tableOptions';
import { shop39Item } from '../../games/phase39/shop39';
import { trainingStatsLine } from '../../net/p2p/trainingStats';
import { useTrainingStats } from '../../net/p2p/trainingStatsStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, AVATAR_EMOJI, AVATAR_LIST, CopyFeedback, copyAnchor, gameLabel, hostLeftText, PrizeStructure, ShareCode, useCopyFeedback } from './parts';

function CopyButton({ text, label, copiedLabel }: { text: string; label: string; copiedLabel: string }) {
  const feedback = useCopyFeedback();
  return (
    <div className="online-copy-inline">
      <button
        type="button"
        className="btn btn--ghost btn--compact"
        disabled={!text}
        data-testid="p2p-copy-manual-code"
        onClick={(e) => void feedback.copy(text, 'code', copyAnchor(e.currentTarget))}
      >
        {feedback.state.status === 'ok' ? copiedLabel : label}
      </button>
      <CopyFeedback
        state={feedback.state}
        testId="p2p-manual-copy-fallback"
        floating
        onCopied={() => feedback.markOk('code', text, feedback.state.anchor)}
        onClose={feedback.dismiss}
      />
    </div>
  );
}

/** Identité de table : simple pseudo + avatar, aucun compte, rien sur un serveur. */
function IdentityFields() {
  const lang = usePolish((s) => s.lang);
  const me = useOnlineStore((s) => s.me);
  const setIdentity = useOnlineStore((s) => s.setIdentity);
  const [name, setName] = useState(me.name);
  useEffect(() => {
    setName(me.name);
  }, [me.name]);
  return (
    <div className="p2p-identity">
      <label className="online-field">
        <span>{L(lang, 'Pseudo de table', 'Table nickname')}</span>
        <input
          className="online-input"
          value={name}
          maxLength={16}
          placeholder={L(lang, 'Ton prénom ou pseudo', 'Your name or nickname')}
          aria-label={L(lang, 'Pseudo de table', 'Table nickname')}
          onChange={(e) => {
            setName(e.target.value);
            setIdentity(e.target.value, me.avatar);
          }}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <small className="online-muted">{L(lang, 'Aucun compte, rien n’est envoyé à un serveur.', 'No account, nothing sent to a server.')}</small>
      </label>
      <div className="online-field">
        <span>{L(lang, 'Avatar', 'Avatar')}</span>
        <div className="online-avatars">
          {AVATAR_LIST.map((a) => (
            <button
              key={a}
              type="button"
              className={`online-avatar-btn${me.avatar === a ? ' online-avatar-btn--on' : ''}`}
              onClick={() => setIdentity(me.name, a)}
              aria-label={L(lang, `Avatar ${a}`, `Avatar ${a}`)}
              aria-pressed={me.avatar === a}
            >
              <AvatarBadge avatar={a} size={34} />
              <small>{AVATAR_EMOJI[a]}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function chipLabel(n: number): string {
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} JT`;
}

/** Lot 13 — options de table, mémorisées dans le navigateur entre deux sessions. */
function TableOptionsFields({ showBlinds, showRoulette = false }: { showBlinds: boolean; showRoulette?: boolean }) {
  const lang = usePolish((s) => s.lang);
  const options = useOnlineStore((s) => s.tableOptions);
  const setTableOptions = useOnlineStore((s) => s.setTableOptions);
  return (
    <div className="p2p-options" data-testid="p2p-table-options">
      <div className="p2p-options__row">
        <label className="p2p-options__label" htmlFor="p2p-opt-name">{L(lang, 'Nom de table', 'Table name')}</label>
        <input
          id="p2p-opt-name"
          className="online-input p2p-options__name"
          data-testid="p2p-opt-name"
          value={options.tableName}
          maxLength={TABLE_NAME_MAX}
          placeholder={L(lang, 'Salle du vendredi soir', 'Friday night room')}
          onChange={(e) => setTableOptions({ tableName: e.target.value })}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>
      <div className="p2p-options__row">
        <span className="p2p-options__label">{L(lang, 'Jetons de départ', 'Starting chips')}</span>
        <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Jetons de départ', 'Starting chips')}>
          {TABLE_STARTING_STACKS.map((v) => (
            <button
              key={v}
              type="button"
              className={`p2p-opt${options.startingStack === v ? ' p2p-opt--on' : ''}`}
              data-testid={`p2p-opt-stack-${v}`}
              aria-pressed={options.startingStack === v}
              onClick={() => setTableOptions({ startingStack: v })}
            >
              {chipLabel(v)}
            </button>
          ))}
        </div>
      </div>
      {showBlinds && (
        <>
          <div className="p2p-options__row">
            <span className="p2p-options__label">{L(lang, 'Blindes', 'Blinds')}</span>
            <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Blindes', 'Blinds')}>
              {TABLE_BLINDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`p2p-opt${options.blinds === b.id ? ' p2p-opt--on' : ''}`}
                  data-testid={`p2p-opt-blinds-${b.id.replace('/', '-')}`}
                  aria-pressed={options.blinds === b.id}
                  disabled={options.tournament}
                  onClick={() => setTableOptions({ blinds: b.id })}
                >
                  {b.id}
                </button>
              ))}
            </div>
          </div>
          <div className="p2p-options__row">
            <span className="p2p-options__label">{L(lang, 'Mode', 'Mode')}</span>
            <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Mode de partie', 'Game mode')}>
              <button
                type="button"
                className={`p2p-opt${!options.tournament ? ' p2p-opt--on' : ''}`}
                data-testid="p2p-opt-cash"
                aria-pressed={!options.tournament}
                onClick={() => setTableOptions({ tournament: false })}
              >
                {L(lang, 'Partie libre', 'Cash game')}
              </button>
              <button
                type="button"
                className={`p2p-opt${options.tournament ? ' p2p-opt--on' : ''}`}
                data-testid="p2p-opt-tournament"
                aria-pressed={options.tournament}
                onClick={() => setTableOptions({ tournament: true })}
              >
                🏆 {L(lang, 'Tournoi entre amis', 'Friends tournament')}
              </button>
            </div>
          </div>
          {options.tournament && (
            <>
              <div className="p2p-options__row">
                <span className="p2p-options__label">{L(lang, 'Structure', 'Speed')}</span>
                <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Structure de blindes', 'Blind structure')}>
                  {TABLE_TOURNAMENT_SPEEDS.map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      className={`p2p-opt${options.tournamentSpeed === speed ? ' p2p-opt--on' : ''}`}
                      data-testid={`p2p-opt-speed-${speed}`}
                      aria-pressed={options.tournamentSpeed === speed}
                      onClick={() => setTableOptions({ tournamentSpeed: speed })}
                    >
                      {tournamentSpeedLabel(speed, lang)} · {Math.round(TOURNAMENT_SPEED_MS[speed] / 1000)} s
                    </button>
                  ))}
                </div>
              </div>
              <p className="online-muted p2p-options__hint" data-testid="p2p-tournament-hint">
                {L(lang, `Blindes x2 toutes les ${Math.round(TOURNAMENT_SPEED_MS[options.tournamentSpeed] / 1000)} s (structure ${tournamentSpeedLabel(options.tournamentSpeed, lang).toLowerCase()}), joueurs éliminés à 0 jeton, classement et podium à la fin.`, `Blinds x2 every ${Math.round(TOURNAMENT_SPEED_MS[options.tournamentSpeed] / 1000)} s (${tournamentSpeedLabel(options.tournamentSpeed, lang).toLowerCase()} speed), players eliminated at 0 chips, final standings and podium.`)}
              </p>
            </>
          )}
          {!options.tournament && (
            <div className="p2p-options__row">
              <span className="p2p-options__label">{L(lang, 'Straddle', 'Straddle')}</span>
              <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Straddle en partie libre', 'Cash game straddle')}>
                <button
                  type="button"
                  className={`p2p-opt${!options.straddle ? ' p2p-opt--on' : ''}`}
                  data-testid="p2p-opt-straddle-off"
                  aria-pressed={!options.straddle}
                  onClick={() => setTableOptions({ straddle: false })}
                >
                  {L(lang, 'Sans straddle', 'No straddle')}
                </button>
                <button
                  type="button"
                  className={`p2p-opt${options.straddle ? ' p2p-opt--on' : ''}`}
                  data-testid="p2p-opt-straddle"
                  aria-pressed={options.straddle}
                  onClick={() => setTableOptions({ straddle: true })}
                >
                  {L(lang, 'Straddle (2 × BB)', 'Straddle (2 × BB)')}
                </button>
              </div>
            </div>
          )}
          {!options.tournament && options.straddle && (
            <p className="online-muted p2p-options__hint" data-testid="p2p-straddle-hint">
              {L(lang, 'En partie libre à 3 joueurs ou plus : le joueur à gauche de la grosse blinde mise 2 × BB avant la parole. Le straddle est annoncé sur le tapis.', 'Cash game with 3 or more players: the player left of the big blind posts 2 × BB before the action. The straddle is announced on the felt.')}
            </p>
          )}
          <div className="p2p-options__row">
            <span className="p2p-options__label">{L(lang, 'Dos de cartes', 'Card back')}</span>
            <div className="p2p-options__choices p2p-options__choices--swatches" role="group" aria-label={L(lang, 'Dos de cartes', 'Card back')}>
              {TABLE_CARDBACKS.map((id) => {
                const item = shop39Item(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`p2p-swatch${options.cardBack === id ? ' p2p-swatch--on' : ''}`}
                    data-testid={`p2p-opt-cardback-${id}`}
                    aria-pressed={options.cardBack === id}
                    aria-label={item?.name ?? id}
                    title={item?.name ?? id}
                    style={{ background: item?.preview ?? '#3a1220' }}
                    onClick={() => setTableOptions({ cardBack: id })}
                  >
                    <span aria-hidden="true">🂠</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="p2p-options__row">
            <span className="p2p-options__label">{L(lang, 'Tapis', 'Felt')}</span>
            <div className="p2p-options__choices p2p-options__choices--swatches" role="group" aria-label={L(lang, 'Couleur du tapis', 'Felt colour')}>
              {TABLE_FELTS.map((id) => {
                const item = shop39Item(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`p2p-swatch${options.felt === id ? ' p2p-swatch--on' : ''}`}
                    data-testid={`p2p-opt-felt-${id}`}
                    aria-pressed={options.felt === id}
                    aria-label={item?.name ?? id}
                    title={item?.name ?? id}
                    style={{ background: item?.preview ?? '#0b5c3c' }}
                    onClick={() => setTableOptions({ felt: id })}
                  ></button>
                );
              })}
            </div>
          </div>
        </>
      )}
      {showRoulette && (
        <>
          <div className="p2p-options__row">
            <span className="p2p-options__label">{L(lang, 'Temps de mise', 'Betting time')}</span>
            <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Temps de mise de la roulette', 'Roulette betting time')}>
              {TABLE_ROULETTE_TIMERS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`p2p-opt${options.rouletteTimer === sec ? ' p2p-opt--on' : ''}`}
                  data-testid={`p2p-opt-roulette-timer-${sec}`}
                  aria-pressed={options.rouletteTimer === sec}
                  onClick={() => setTableOptions({ rouletteTimer: sec })}
                >
                  {sec} s
                </button>
              ))}
            </div>
          </div>
          <div className="p2p-options__row">
            <span className="p2p-options__label">{L(lang, 'Croupier', 'Dealer')}</span>
            <div className="p2p-options__choices" role="group" aria-label={L(lang, 'Annonce des mises par le croupier', 'Dealer calls the bets')}>
              <button
                type="button"
                className={`p2p-opt${!options.announceBets ? ' p2p-opt--on' : ''}`}
                data-testid="p2p-opt-announce-off"
                aria-pressed={!options.announceBets}
                onClick={() => setTableOptions({ announceBets: false })}
              >
                {L(lang, 'Annonce discrète', 'Quiet calls')}
              </button>
              <button
                type="button"
                className={`p2p-opt${options.announceBets ? ' p2p-opt--on' : ''}`}
                data-testid="p2p-opt-announce"
                aria-pressed={options.announceBets}
                onClick={() => setTableOptions({ announceBets: true })}
              >
                📣 {L(lang, 'Le croupier annonce les mises', 'Dealer calls the bets')}
              </button>
            </div>
          </div>
          <p className="online-muted p2p-options__hint" data-testid="p2p-roulette-hint">
            {L(lang, 'De 2 à 6 joueurs : l’hôte est le croupier (son navigateur lance la bille et tire le numéro). Roulette européenne à 37 cases, 0 inclus ; jetons d’entraînement uniquement.', '2 to 6 players: the host is the dealer (their browser spins the ball and draws the number). European roulette, 37 pockets including 0; practice chips only.')}
          </p>
        </>
      )}
      <div className="p2p-options__row">
        <label className="p2p-options__label" htmlFor="p2p-opt-bots">{L(lang, 'Bots', 'Bots')}</label>
        <select
          id="p2p-opt-bots"
          className="online-input p2p-options__select"
          data-testid="p2p-opt-bots"
          value={options.bots}
          onChange={(e) => setTableOptions({ bots: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 })}
        >
          {TABLE_BOT_COUNTS.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      <p className="online-muted p2p-options__hint">
        {L(lang, 'Réglages mémorisés sur cet appareil (jetons d’entraînement uniquement).', 'Settings saved on this device (practice chips only).')}
      </p>
    </div>
  );
}

/** Lot 24 — statistiques d'entraînement mémorisées sur l'appareil (salon avant de créer/rejoindre). */
function TrainingStatsBlock() {
  const lang = usePolish((s) => s.lang);
  const stats = useTrainingStats((s) => s.stats);
  return (
    <div className="p2p-training-stats" data-testid="p2p-training-stats">
      <p className="online-text p2p-training-stats__line" data-testid="p2p-training-stats-line">
        📈 {trainingStatsLine(stats, lang)}
      </p>
      <button
        type="button"
        className="btn btn--ghost btn--compact"
        data-testid="p2p-training-stats-reset"
        onClick={() => useTrainingStats.getState().reset()}
      >
        {L(lang, 'Remettre à zéro', 'Reset stats')}
      </button>
    </div>
  );
}

/** Repli obligatoire : offre/réponse WebRTC copiées-collées à la main. */
export function ManualPanel({ role }: { role: 'host' | 'guest' }) {
  const lang = usePolish((s) => s.lang);
  const manual = useOnlineStore((s) => s.manual);
  const transportMode = useOnlineStore((s) => s.transportMode);
  const signaling = useOnlineStore((s) => s.signaling);
  const useManualHost = useOnlineStore((s) => s.useManualHost);
  const acceptManualAnswer = useOnlineStore((s) => s.acceptManualAnswer);
  const submitManualOffer = useOnlineStore((s) => s.submitManualOffer);
  const [offerInput, setOfferInput] = useState('');
  const [answerInput, setAnswerInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const startHost = async () => {
    setBusy(true);
    setLocalError(null);
    const res = await useManualHost();
    setBusy(false);
    if (!res.ok) setLocalError(res.error ?? 'Impossible de créer le code long.');
  };
  const validateAnswer = async () => {
    setBusy(true);
    setLocalError(null);
    const res = await acceptManualAnswer(answerInput);
    setBusy(false);
    if (!res.ok) setLocalError(res.error ?? 'Réponse invalide.');
  };
  const createAnswer = async () => {
    setBusy(true);
    setLocalError(null);
    const res = await submitManualOffer(offerInput);
    setBusy(false);
    if (!res.ok) setLocalError(res.error ?? 'Code d’invitation invalide.');
  };

  // Une nouvelle offre (ou l'état « connecté ») repart avec un champ de réponse vide.
  useEffect(() => {
    setAnswerInput('');
  }, [manual.localCode]);

  const error = localError ?? manual.error;
  const showHostOffer = role === 'host' && !!manual.localCode && manual.phase !== 'done' && manual.phase !== 'idle';
  const hostConnecting = role === 'host' && manual.phase === 'connecting' && !manual.localCode;
  const hostDone = role === 'host' && manual.phase === 'done' && !manual.localCode;

  return (
    <div className="p2p-manual" data-p2p-manual={role}>
      <h3 className="online-h3">{L(lang, 'Connexion sans code court (code d’invitation long)', 'Connection without short code (long invite code)')}</h3>
      <p className="online-text">
        {role === 'host'
          ? L(lang, 'Si le service de code court est injoignable : copie ce code dans Discord, ton pote le colle ici. Il te renvoie un code de réponse : colle-le ci-dessous.', 'If the short-code service is unreachable: copy this code into Discord, your friend pastes it here. They send back an answer code: paste it below.')
          : L(lang, 'Si le service de code court est injoignable : colle ici le code d’invitation long envoyé par l’hôte. Tu obtiens un code de réponse à lui renvoyer (Discord, SMS…).', 'If the short-code service is unreachable: paste the host’s long invite code here. You get an answer code to send back (Discord, SMS…).')}
      </p>

      {hostConnecting && (
        <p className="online-muted" role="status">{L(lang, 'Connexion WebRTC en cours…', 'WebRTC connection in progress…')}</p>
      )}

      {hostDone && (
        <p className="online-status" role="status" data-testid="p2p-manual-connected">
          {L(lang, 'Invité connecté ✓. Pour un autre pote, génère un nouveau code long.', 'Guest connected ✓. For another friend, generate a new long code.')}
        </p>
      )}

      {role === 'host' && !showHostOffer && !hostConnecting && (
        <div className="online-actions">
          <button type="button" className="btn btn--ghost btn--compact" disabled={busy} onClick={() => void startHost()}>
            {hostDone
              ? L(lang, 'Générer un nouveau code long (autre invité)', 'Generate a new long code (another friend)')
              : L(lang, 'Utiliser un code long à la place', 'Use a long code instead')}
          </button>
        </div>
      )}

      {showHostOffer && (
        <>
          <label className="online-field">
            <span>{L(lang, 'Code d’invitation long (à envoyer à ton pote)', 'Long invite code (send it to your friend)')}</span>
            <textarea
              className="online-input p2p-code-box"
              readOnly
              value={manual.localCode}
              data-testid="p2p-offer-code"
              rows={4}
              aria-label={L(lang, 'Code d’invitation long', 'Long invite code')}
            />
          </label>
          <div className="online-actions">
            <CopyButton
              text={manual.localCode}
              label={L(lang, 'Copier le code d’invitation', 'Copy invite code')}
              copiedLabel={L(lang, 'Code copié ✓', 'Code copied ✓')}
            />
          </div>
          {(
            <>
              <label className="online-field">
                <span>{L(lang, 'Code de réponse de ton pote (à coller ici)', 'Friend’s answer code (paste it here)')}</span>
                <textarea
                  className="online-input p2p-code-box"
                  value={answerInput}
                  data-testid="p2p-answer-input"
                  rows={4}
                  placeholder="ROYALE45-ANSWER:…"
                  onChange={(e) => setAnswerInput(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  aria-label={L(lang, 'Code de réponse de ton pote', 'Friend’s answer code')}
                />
              </label>
              <div className="online-actions">
                <button type="button" className="btn btn--gold btn--compact" disabled={busy || answerInput.trim().length < 20} onClick={() => void validateAnswer()}>
                  {L(lang, 'Valider la réponse', 'Validate answer')}
                </button>
              </div>
            </>
          )}
        </>
      )}

      {role === 'guest' && (
        <>
          {!manual.localCode || manual.phase === 'idle' ? (
            <>
              <label className="online-field">
                <span>{L(lang, 'Code d’invitation long de l’hôte (à coller ici)', 'Host’s long invite code (paste it here)')}</span>
                <textarea
                  className="online-input p2p-code-box"
                  value={offerInput}
                  data-testid="p2p-offer-input"
                  rows={4}
                  placeholder="ROYALE45-OFFER:…"
                  onChange={(e) => setOfferInput(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  aria-label={L(lang, 'Code d’invitation long de l’hôte', 'Host’s long invite code')}
                />
              </label>
              <div className="online-actions">
                <button type="button" className="btn btn--gold btn--compact" disabled={busy || offerInput.trim().length < 20} onClick={() => void createAnswer()}>
                  {L(lang, 'Créer ma réponse', 'Create my answer')}
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="online-field">
                <span>{L(lang, 'Code de réponse à renvoyer à l’hôte', 'Answer code to send back to the host')}</span>
                <textarea
                  className="online-input p2p-code-box"
                  readOnly
                  value={manual.localCode}
                  data-testid="p2p-answer-code"
                  rows={4}
                  aria-label={L(lang, 'Code de réponse à renvoyer', 'Answer code to send back')}
                />
              </label>
              <div className="online-actions">
                <CopyButton
                  text={manual.localCode}
                  label={L(lang, 'Copier le code de réponse', 'Copy answer code')}
                  copiedLabel={L(lang, 'Code copié ✓', 'Code copied ✓')}
                />
              </div>
              <p className="online-muted" role="status">
                {L(lang, 'Envoie ce code à l’hôte. La connexion s’ouvre dès qu’il l’a collé chez lui.', 'Send this code to the host. The connection opens as soon as they paste it.')}
              </p>
            </>
          )}
        </>
      )}

      {error && <p className="online-error" role="alert">{msg(lang, error)}</p>}
      {role === 'host' && signaling === 'peerjs' && transportMode === 'peerjs' && manual.active && (
        <p className="online-muted">{L(lang, 'Le code court reste essayé en parallèle.', 'The short code is still tried in parallel.')}</p>
      )}
    </div>
  );
}

/** Salle d'attente : l'hôte voit les présents et lance la partie. */
function RoomPanel() {
  const lang = usePolish((s) => s.lang);
  const table = useOnlineStore((s) => s.table);
  const mode = useOnlineStore((s) => s.mode);
  const p2pStatus = useOnlineStore((s) => s.p2pStatus);
  const p2pError = useOnlineStore((s) => s.p2pError);
  const tableOptions = useOnlineStore((s) => s.tableOptions);
  const startTable = useOnlineStore((s) => s.startTable);
  const leaveTable = useOnlineStore((s) => s.leaveTable);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [seatPicker, setSeatPicker] = useState(false);
  const tableAction = useOnlineStore((s) => s.action);
  if (!table) return null;
  const isHost = mode === 'host';
  const humans = table.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot);
  const free = Math.max(0, table.maxSeats - table.seats.filter(Boolean).length);
  const botsPlanned = Math.min(tableOptions.bots, free);
  // Lot 20 — sièges libres numérotés pour choisir sa place en salle d'attente.
  const freeSeats = table.seats.map((s, i) => (s === null ? i : -1)).filter((i) => i >= 0);
  const mySeatIndex = table.seats.findIndex((s) => s?.id === table.you);
  const mySeat = mySeatIndex >= 0 ? table.seats[mySeatIndex] : null;
  const myReady = !!mySeat?.ready;
  const guestsWaiting = humans.filter((h) => h.id !== table.hostId && !h.ready).length;
  const start = async () => {
    if (busy) return;
    setBusy(true);
    setStartError(null);
    const res = await startTable();
    setBusy(false);
    if (!res.ok) setStartError(res.error ?? 'Lancement impossible.');
  };
  return (
    <div className="p2p-room p46-room">
      <div className="p2p-room__head">
        <div>
          <p className="online-eyebrow">{L(lang, 'Salle d’entraînement', 'Practice room')} · {gameLabel(lang, table.game)}</p>
          <p className="p2p-room__status" role="status">
            {mode === 'host'
              ? p2pStatus === 'connected' || humans.length > 1
                ? L(lang, `${humans.length} joueur${humans.length > 1 ? 's' : ''} présent${humans.length > 1 ? 's' : ''}`, `${humans.length} player${humans.length > 1 ? 's' : ''} here`)
                : L(lang, 'En attente de tes potes…', 'Waiting for your friends…')
              : L(lang, 'Connecté à l’hôte', 'Connected to the host')}
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--compact" onClick={() => useGameStore.getState().closePanel()}>
          {L(lang, 'Réduire', 'Minimise')}
        </button>
      </div>

      <div className="p2p-code-card">
        {!!table.tableName && (
          <p className="p2p-table-name p2p-table-name--lobby" data-testid="p2p-table-name-lobby">{table.tableName}</p>
        )}
        <ShareCode code={table.code ?? ''} />
      </div>

      <h3 className="online-h3">{L(lang, 'Joueurs présents', 'Players here')} ({humans.length})</h3>
      <ul className="online-room__players">
        {humans.map((h) => (
          <li key={h.id ?? h.index}>
            <AvatarBadge avatar={h.avatar} size={26} />
            <span>{h.name}</span>
            {h.id === table.hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
            {h.id === table.you && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
            {h.id !== table.hostId && h.ready && <span className="online-seat__tag" data-testid={`p2p-ready-${h.index}`}>{L(lang, 'prêt', 'ready')}</span>}
            {!h.connected && <small className="online-muted">{L(lang, 'hors ligne', 'offline')}</small>}
          </li>
        ))}
      </ul>

      {table.phase === 'lobby' && freeSeats.length > 0 && (
        <div className="p2p-seat-picker-wrap">
          <button
            type="button"
            className="btn btn--ghost btn--compact"
            data-testid="p2p-choose-seat"
            aria-expanded={seatPicker}
            onClick={() => setSeatPicker((v) => !v)}
          >
            {L(lang, 'Choisir un siège', 'Choose a seat')}
          </button>
          {seatPicker && (
            <div className="p2p-seat-picker" data-testid="p2p-seat-picker" role="group" aria-label={L(lang, 'Sièges libres', 'Free seats')}>
              {freeSeats.map((i) => (
                <button
                  key={i}
                  type="button"
                  className={`online-chip${mySeatIndex === i ? ' online-chip--on' : ''}`}
                  data-testid={`p2p-seat-choice-${i}`}
                  onClick={() => {
                    void tableAction('table:chooseSeat', { seat: i });
                    setSeatPicker(false);
                  }}
                >
                  {L(lang, `Siège ${i + 1}`, `Seat ${i + 1}`)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

                {isHost ? (
        <>
          <TableOptionsFields showBlinds={table.game === 'poker'} showRoulette={table.game === 'roulette'} />
          {tableOptions.tournament && humans.length + botsPlanned >= 2 && (
            <PrizeStructure buyIn={tableOptions.startingStack} players={humans.length + botsPlanned} compact />
          )}
          <div className="online-actions">
            <button type="button" className="btn btn--gold p46-start-btn" data-testid="p2p-start" disabled={busy} onClick={() => void start()}>
              {busy
                ? L(lang, 'Lancement…', 'Starting…')
                : botsPlanned > 0
                  ? L(lang, `Lancer la partie (+${botsPlanned} bot${botsPlanned > 1 ? 's' : ''})`, `Start the game (+${botsPlanned} bot${botsPlanned > 1 ? 's' : ''})`)
                  : L(lang, 'Lancer la partie', 'Start the game')}
            </button>
          </div>
          {guestsWaiting > 0 && (
            <p className="online-muted p2p-wait-seat-choice" data-testid="p2p-wait-seat-choice" role="status">
              {L(lang, 'En attente du choix de siège de l’invité (ou de « Laisser faire »). Tu peux lancer quand tu veux.', 'Waiting for the guest to pick a seat (or “Let the host decide”). You can start anytime.')}
            </p>
          )}
          {startError && <p className="online-error" role="alert">{msg(lang, startError)}</p>}
        </>
      ) : (
        <div className="p2p-lobby-ready">
          {myReady ? (
            <p className="online-room__wait" role="status" data-testid="p2p-guest-ready">
              ✓ {L(lang, `Siège ${mySeatIndex + 1} validé. L’hôte peut lancer ; la partie démarre seule après 45 s.`, `Seat ${mySeatIndex + 1} confirmed. The host can start; the game starts on its own after 45 s.`)}
            </p>
          ) : (
            <>
              <p className="online-room__wait" role="status">
                {L(lang, 'Choisis ton siège (45 s max) ou laisse faire l’hôte. La partie ne démarre pas toute seule avant ta réponse.', 'Pick a seat (45 s max) or let the host decide. The game will not auto-start before your answer.')}
              </p>
              <div className="online-actions">
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-seat-ready" onClick={() => void tableAction('table:ready')}>
                  {L(lang, 'Laisser faire l’hôte', 'Let the host decide')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {p2pError && <p className="online-error" role="alert">{msg(lang, p2pError)}</p>}
      {isHost && (p2pStatus === 'starting' || p2pStatus === 'waiting') && <ManualPanel role="host" />}

      <div className="online-actions p2p-room__leave">
        <button type="button" className="btn btn--ghost btn--compact" onClick={() => leaveTable()}>
          {L(lang, 'Quitter la salle', 'Leave room')}
        </button>
      </div>
    </div>
  );
}

function LobbyHome() {
  const lang = usePolish((s) => s.lang);
  const hostGame = useOnlineStore((s) => s.hostGame);
  const joinByCode = useOnlineStore((s) => s.joinByCode);
  const [code, setCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('join') ?? '';
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });
  const [game, setGame] = useState<P2PGame>('poker');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoJoinRef = useRef(false);

  // Lot 13 — ?join=CODE lance la connexion dès l'ouverture du jeu, sans clic.
  // Lot 24 — ?watch=CODE rejoint la table en spectateur (aucun siège, aucun jeton).
  useEffect(() => {
    if (autoJoinRef.current || typeof window === 'undefined') return;
    const rawWatch = new URLSearchParams(window.location.search).get('watch');
    const raw = rawWatch ?? new URLSearchParams(window.location.search).get('join');
    if (!raw) return;
    autoJoinRef.current = true;
    if (useOnlineStore.getState().mode !== 'idle') return;
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Code de salle invalide dans le lien : 6 caractères attendus.');
      return;
    }
    setCode(clean);
    setBusy(true);
    setError(null);
    const store = useOnlineStore.getState();
    const connect = rawWatch ? store.watchByCode(clean) : store.joinByCode(clean);
    void connect.then((res) => {
      setBusy(false);
      if (!res.ok) setError(res.error ?? 'Connexion impossible.');
    });
  }, []);

  const create = async (game: P2PGame) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await hostGame(game, { autoStart: true });
    setBusy(false);
    if (!res.ok) setError(res.error ?? 'Création impossible.');
  };
  const join = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await joinByCode(code);
    setBusy(false);
    if (!res.ok) setError(res.error ?? 'Connexion impossible.');
  };

  return (
    <>
      <IdentityFields />

      <TrainingStatsBlock />

      <div className="p2p-home-grid p46-lobby__grid">
        <section className="p2p-card p46-card p46-card--create">
          <h3 className="online-h3">{L(lang, 'Créer une salle', 'Create a room')}</h3>
          <p className="online-muted">
            {L(lang, 'Tu héberges la table. De 2 à 6 joueurs, bots acceptés.', 'You host the table. 2 to 6 players, bots welcome.')}
          </p>
          <div className="p46-choice" role="group" aria-label={L(lang, 'Jeu de la salle', 'Room game')}>
            <button
              type="button"
              className={`p46-choice__btn${game === 'poker' ? ' p46-choice__btn--on' : ''}`}
              data-testid="p2p-create-poker"
              aria-pressed={game === 'poker'}
              disabled={busy}
              onClick={() => setGame('poker')}
            >
              ♠ {L(lang, 'Poker', 'Poker')}
            </button>
            <button
              type="button"
              className={`p46-choice__btn${game === 'blackjack' ? ' p46-choice__btn--on' : ''}`}
              data-testid="p2p-create-blackjack"
              aria-pressed={game === 'blackjack'}
              disabled={busy}
              onClick={() => setGame('blackjack')}
            >
              ♣ {L(lang, 'Blackjack', 'Blackjack')}
            </button>
            <button
              type="button"
              className={`p46-choice__btn${game === 'roulette' ? ' p46-choice__btn--on' : ''}`}
              data-testid="p2p-create-roulette"
              aria-pressed={game === 'roulette'}
              disabled={busy}
              onClick={() => setGame('roulette')}
            >
              🎡 {L(lang, 'Roulette', 'Roulette')}
            </button>
          </div>
          <TableOptionsFields showBlinds={game === 'poker'} showRoulette={game === 'roulette'} />
          <button type="button" className="btn btn--gold p46-cta" disabled={busy} onClick={() => void create(game)}>
            {busy ? L(lang, 'Création…', 'Creating…') : L(lang, 'Créer la salle', 'Create the room')}
          </button>
        </section>

        <section className="p2p-card p46-card">
          <h3 className="online-h3">{L(lang, 'Rejoindre une salle', 'Join a room')}</h3>
          <p className="online-muted">
            {L(lang, 'Entre le code à 6 caractères reçu de ton pote.', 'Enter the 6-character code from your friend.')}
          </p>
          <div className="online-row p46-join">
            <input
              className="online-input online-input--code"
              value={code}
              maxLength={6}
              data-testid="p2p-join-code"
              placeholder={L(lang, 'ABC234', 'ABC234')}
              aria-label={L(lang, 'Code de la salle (6 caractères)', 'Room code (6 characters)')}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && code.trim().length === 6 && !busy) void join();
                e.stopPropagation();
              }}
            />
            <button type="button" className="btn btn--ghost p46-join__btn" data-testid="p2p-join" disabled={busy || code.trim().length !== 6} onClick={() => void join()}>
              {L(lang, 'Rejoindre', 'Join')}
            </button>
          </div>
          <p className="online-muted">{L(lang, 'Aucun compte, aucun mot de passe.', 'No account, no password.')}</p>
        </section>
      </div>

      {error && <p className="online-error" role="alert">{msg(lang, error)}</p>}

      <details className="p2p-manual-details">
        <summary>{L(lang, 'Code court indisponible ? Utiliser un code d’invitation long', 'Short code not working? Use a long invite code')}</summary>
        <ManualPanel role="guest" />
      </details>

      <div className="p2p-help p46-help">
        <p className="p2p-training-note">
          🎲 {L(lang, 'Jetons d’entraînement uniquement : aucun Royal Chip (RC) réel n’est gagné ni perdu. Ton solde, tes succès, ta carrière et ton inventaire solo restent intacts.', 'Practice chips only: no real Royal Chips (RC) are won or lost. Your solo balance, achievements, career and inventory stay untouched.')}
        </p>
        <details>
          <summary>{L(lang, 'Comment ça marche ?', 'How does it work?')}</summary>
          <ol>
            <li>{L(lang, 'L’hôte crée une salle : un code court à 6 caractères s’affiche.', 'The host creates a room: a 6-character short code appears.')}</li>
            <li>{L(lang, 'Les potes saisissent ce code. La connexion se fait directement entre navigateurs (WebRTC, serveurs STUN publics gratuits).', 'Friends enter this code. The connection goes directly between browsers (WebRTC, free public STUN servers).')}</li>
            <li>{L(lang, 'Si le service de code court (PeerJS public) est injoignable, l’écran bascule sur le code d’invitation long : copie-le dans Discord, ton pote le colle ici, puis il te renvoie un code de réponse à coller.', 'If the short-code service (public PeerJS) is unreachable, the screen switches to a long invite code: copy it into Discord, your friend pastes it here, then sends back an answer code to paste.')}</li>
            <li>{L(lang, 'Le navigateur de l’hôte doit rester ouvert pendant toute la partie : sans lui, la table s’arrête.', 'The host’s browser must stay open during the whole game: without it, the table stops.')}</li>
          </ol>
          <p className="online-muted p2p-no-account">
            {L(lang, 'Sans serveur à héberger, sans compte, sans clé : le multi ne fonctionne qu’entre navigateurs ouverts au même moment.', 'No server to host, no account, no key: multiplayer only works between browsers open at the same time.')}
          </p>
        </details>
      </div>
    </>
  );
}

function ConnectingPanel() {
  const lang = usePolish((s) => s.lang);
  const mode = useOnlineStore((s) => s.mode);
  const roomCode = useOnlineStore((s) => s.roomCode);
  const p2pStatus = useOnlineStore((s) => s.p2pStatus);
  const p2pError = useOnlineStore((s) => s.p2pError);
  const manual = useOnlineStore((s) => s.manual);
  const attempt = useOnlineStore((s) => s.connectAttempt);
  const attempts = useOnlineStore((s) => s.connectAttempts);
  const joinByCode = useOnlineStore((s) => s.joinByCode);
  const leaveTable = useOnlineStore((s) => s.leaveTable);
  const [retrying, setRetrying] = useState(false);
  const connecting = mode === 'guest' && p2pStatus === 'connecting' && !manual.active;
  const retry = () => {
    if (retrying || !roomCode) return;
    setRetrying(true);
    void joinByCode(roomCode).finally(() => setRetrying(false));
  };
  return (
    <div className="p2p-connecting" data-testid="p2p-connecting">
      <p className="online-eyebrow">{L(lang, 'Connexion', 'Connecting')}</p>
      {mode === 'guest' ? (
        connecting ? (
          <p className="online-text" role="status" data-testid="p2p-connect-status">
            {L(
              lang,
              `Connexion à la salle ${roomCode}…${attempt > 1 ? ` nouvel essai ${attempt}/${attempts} (environ ${Math.round((attempts * 14 + (attempts - 1) * 1.5))} s au total)` : ' première tentative, patiente quelques secondes'}`,
              `Connecting to room ${roomCode}…${attempt > 1 ? ` retry ${attempt}/${attempts} (about ${Math.round((attempts * 14 + (attempts - 1) * 1.5))} s total)` : ' first try, please wait a few seconds'}`,
            )}
          </p>
        ) : (
          <p className="online-text" role="status" data-testid="p2p-connect-status">
            {L(lang, 'La connexion n’est pas encore établie.', 'The connection is not established yet.')}
          </p>
        )
      ) : (
        <p className="online-text" role="status">
          {L(lang, 'Préparation du salon…', 'Preparing the room…')}
        </p>
      )}
      {p2pError && (
        <p className="online-error" role="alert" data-testid="p2p-connect-error">
          {p2pError.startsWith('Salle introuvable')
            ? L(lang, 'Salle introuvable, vérifie le code (ou l’hôte a fermé la salle).', 'Room not found, check the code (or the host closed the room).')
            : msg(lang, p2pError)}
        </p>
      )}
      {mode === 'guest' && !manual.active && (
        <p className="online-muted p2p-connect-help" data-testid="p2p-connect-help">
          {p2pError && p2pError.startsWith('Salle introuvable')
            ? L(lang, 'Vérifie le code à 6 caractères avec ton pote, ou demande-lui de recréer une salle.', 'Check the 6-character code with your friend, or ask them to create a new room.')
            : L(
                lang,
                '3 essais automatiques sur environ 45 s. Vérifie que l’hôte a bien son lobby ouvert et connecté, puis appuie sur Réessayer. Tu peux aussi utiliser le code d’invitation long ci-dessous.',
                '3 automatic tries over about 45 s. Check that the host has their lobby open and connected, then press Retry. You can also use the long invite code below.',
              )}
        </p>
      )}
      {manual.active && <ManualPanel role={manual.role ?? 'guest'} />}
      <div className="online-actions">
        {mode === 'guest' && (
          <button
            type="button"
            className="btn btn--gold btn--compact"
            data-testid="p2p-retry"
            disabled={retrying || connecting || !roomCode}
            onClick={retry}
          >
            {retrying ? L(lang, 'Nouvel essai…', 'Retrying…') : L(lang, 'Réessayer', 'Retry')}
          </button>
        )}
        <button type="button" className="btn btn--ghost btn--compact" onClick={() => leaveTable()}>
          {L(lang, 'Annuler', 'Cancel')}
        </button>
      </div>
      <details className="p2p-manual-details" open={manual.active}>
        <summary>{L(lang, 'Code court indisponible ? Utiliser un code d’invitation long', 'Short code not working? Use a long invite code')}</summary>
        {!manual.active && <ManualPanel role="guest" />}
      </details>
    </div>
  );
}

export default function OnlineLobby() {
  const lang = usePolish((s) => s.lang);
  const mode = useOnlineStore((s) => s.mode);
  const table = useOnlineStore((s) => s.table);
  const hostLeft = useOnlineStore((s) => s.hostLeft);
  const hostLeftReason = useOnlineStore((s) => s.hostLeftReason);
  const clearHostLeft = useOnlineStore((s) => s.clearHostLeft);
  const close = () => useGameStore.getState().closePanel();

  // Dès que la partie démarre, on ferme le salon et on affiche la table.
  useEffect(() => {
    if (mode !== 'idle' && table && table.phase !== 'lobby') {
      const game = useGameStore.getState();
      if (game.screen === 'menu') game.enterGame();
      game.closePanel();
    }
  }, [mode, table]);

  return (
    <div className="modal online-modal" role="dialog" aria-modal="true" aria-label={L(lang, 'Multi entre amis', 'Play with friends')}>
      <div className="modal__card online-modal__card p2p-modal p46-lobby">
        <button type="button" className="online-close" onClick={close} aria-label={L(lang, 'Fermer le salon', 'Close lobby')}>✕</button>
        <div className="p2p-head p46-lobby__head">
          <p className="online-eyebrow">{L(lang, 'Entre amis', 'Play with friends')}</p>
          <h2 className="online-title">{L(lang, 'Salon d’entraînement', 'Practice lobby')}</h2>
          <p className="p2p-training-badge">🎲 {L(lang, 'Jetons d’entraînement uniquement — aucun RC réel en jeu', 'Practice chips only — no real RC at stake')}</p>
        </div>

        {hostLeft && (
          <div className="p2p-alert" role="alert">
            <p><strong>{L(lang, 'L’hôte a quitté la table.', 'The host left the table.')}</strong> {hostLeftText(lang, hostLeftReason || 'L’hôte a quitté la table.')}</p>
            <div className="online-actions">
              <a className="btn btn--gold btn--compact" data-testid="p2p-host-left-recreate-lobby" href={typeof window === 'undefined' ? '/' : `${window.location.origin}${window.location.pathname}`}>
                {L(lang, 'Créer une nouvelle table', 'Create a new table')}
              </a>
              <button type="button" className="btn btn--ghost btn--compact" onClick={() => clearHostLeft()}>
                {L(lang, 'Fermer', 'Close')}
              </button>
            </div>
          </div>
        )}

        {!hostLeft && mode === 'idle' && <LobbyHome />}
        {!hostLeft && mode !== 'idle' && table && <RoomPanel />}
        {!hostLeft && mode !== 'idle' && !table && <ConnectingPanel />}
      </div>
    </div>
  );
}
