import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../game/store';
import { useOnlineStore, type P2PGame } from '../../net/onlineStore';
import { TABLE_BLINDS, TABLE_BOT_COUNTS, TABLE_STARTING_STACKS } from '../../net/p2p/tableOptions';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, AVATAR_EMOJI, AVATAR_LIST, gameLabel, hostLeftText, ShareCode } from './parts';

function copyText(text: string): void {
  try {
    void navigator.clipboard?.writeText(text);
  } catch {
    // presse-papiers indisponible : le code reste sélectionnable à l'écran
  }
}

function CopyButton({ text, label, copiedLabel }: { text: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--ghost btn--compact"
      disabled={!text}
      onClick={() => {
        copyText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? copiedLabel : label}
    </button>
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
function TableOptionsFields({ showBlinds }: { showBlinds: boolean }) {
  const lang = usePolish((s) => s.lang);
  const options = useOnlineStore((s) => s.tableOptions);
  const setTableOptions = useOnlineStore((s) => s.setTableOptions);
  return (
    <div className="p2p-options" data-testid="p2p-table-options">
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
                onClick={() => setTableOptions({ blinds: b.id })}
              >
                {b.id}
              </button>
            ))}
          </div>
        </div>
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

/** Repli obligatoire : offre/réponse WebRTC copiées-collées à la main. */
function ManualPanel({ role }: { role: 'host' | 'guest' }) {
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
  if (!table) return null;
  const isHost = mode === 'host';
  const humans = table.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot);
  const free = Math.max(0, table.maxSeats - table.seats.filter(Boolean).length);
  const botsPlanned = Math.min(tableOptions.bots, free);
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
            {!h.connected && <small className="online-muted">{L(lang, 'hors ligne', 'offline')}</small>}
          </li>
        ))}
      </ul>

      {isHost ? (
        <>
          <TableOptionsFields showBlinds={table.game === 'poker'} />
          <div className="online-actions">
            <button type="button" className="btn btn--gold p46-start-btn" data-testid="p2p-start" disabled={busy} onClick={() => void start()}>
              {busy
                ? L(lang, 'Lancement…', 'Starting…')
                : botsPlanned > 0
                  ? L(lang, `Lancer la partie (+${botsPlanned} bot${botsPlanned > 1 ? 's' : ''})`, `Start the game (+${botsPlanned} bot${botsPlanned > 1 ? 's' : ''})`)
                  : L(lang, 'Lancer la partie', 'Start the game')}
            </button>
          </div>
          {startError && <p className="online-error" role="alert">{msg(lang, startError)}</p>}
        </>
      ) : (
        <p className="online-room__wait" role="status">{L(lang, 'En attente que l’hôte lance la partie…', 'Waiting for the host to start the game…')}</p>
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
  useEffect(() => {
    if (autoJoinRef.current || typeof window === 'undefined') return;
    const raw = new URLSearchParams(window.location.search).get('join');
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
    void useOnlineStore
      .getState()
      .joinByCode(clean)
      .then((res) => {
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
          </div>
          <TableOptionsFields showBlinds={game === 'poker'} />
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
  const leaveTable = useOnlineStore((s) => s.leaveTable);
  return (
    <div className="p2p-connecting">
      <p className="online-eyebrow">{L(lang, 'Connexion', 'Connecting')}</p>
      <p className="online-text" role="status">
        {mode === 'guest' && p2pStatus === 'connecting' && !manual.active
          ? L(lang, `Connexion à la salle ${roomCode}…`, `Connecting to room ${roomCode}…`)
          : L(lang, 'Préparation de la connexion…', 'Preparing the connection…')}
      </p>
      {p2pError && (
        <p className="online-error" role="alert" data-testid="p2p-connect-error">
          {p2pError.startsWith('Salle introuvable')
            ? L(lang, 'Salle introuvable, vérifie le code (ou l’hôte a fermé la salle).', 'Room not found, check the code (or the host closed the room).')
            : msg(lang, p2pError)}
        </p>
      )}
      {manual.active && <ManualPanel role={manual.role ?? 'guest'} />}
      <div className="online-actions">
        <button type="button" className="btn btn--ghost btn--compact" onClick={() => leaveTable()}>
          {L(lang, 'Annuler', 'Cancel')}
        </button>
      </div>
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
            <button type="button" className="btn btn--gold btn--compact" onClick={() => clearHostLeft()}>
              {L(lang, 'Fermer', 'Close')}
            </button>
          </div>
        )}

        {!hostLeft && mode === 'idle' && <LobbyHome />}
        {!hostLeft && mode !== 'idle' && table && <RoomPanel />}
        {!hostLeft && mode !== 'idle' && !table && <ConnectingPanel />}
      </div>
    </div>
  );
}
