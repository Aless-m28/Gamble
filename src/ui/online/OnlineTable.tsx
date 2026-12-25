import { useState } from 'react';
import { useGameStore } from '../../game/store';
import { useOnlineStore, type P2PGame, type TableState } from '../../net/onlineStore';
import { blindStructureLabel, buildHandHistoryText, buildSessionSummaryText, countSeatedPlayers, countTournamentSpectators, jt, joinShareLink } from '../../net/onlineLogic';
import { playTableSoundTest } from '../../net/p2p/sfx';
import { trainingStatsLine } from '../../net/p2p/trainingStats';
import { useTrainingStats } from '../../net/p2p/trainingStatsStore';
import { TABLE_NAME_MAX, TABLE_TOURNAMENT_SPEEDS, tournamentSpeedLabel } from '../../net/p2p/tableOptions';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, ChatBox, CopyFeedback, copyAnchor, copyToClipboard, hostLeftText, levelLabel, PrizeStructure, ShareCode, useCopyFeedback } from './parts';
import { ManualPanel } from './OnlineLobby';
import Poker3DTable from './Poker3DTable';
import Blackjack3DTable from './Blackjack3DTable';
import Roulette3DTable from './Roulette3DTable';

function PlayerTags({ seat, meId, hostId, lang }: { seat: { id?: string; isBot?: boolean; level?: string | null; connected?: boolean; sitOut?: boolean }; meId: string; hostId?: string | null; lang: Lang }) {
  return (
    <>
      {seat.id === hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
      {seat.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
      {seat.isBot && seat.level && <span className="online-seat__tag">{levelLabel(lang, seat.level)}</span>}
      {seat.isBot && <span className="online-seat__tag">{L(lang, 'bot', 'bot')}</span>}
      {seat.connected === false && <span className="online-seat__tag online-seat__tag--warn">{L(lang, 'hors ligne', 'offline')}</span>}
      {seat.sitOut && <span className="online-seat__tag online-seat__tag--away" data-testid="p2p-seat-away-tag">{L(lang, 'en pause', 'away')}</span>}
    </>
  );
}

export function tableStatusText(lang: Lang, table: TableState): string {
  // Lot 17 : le titre compte tous les joueurs assis (hôte, invités et bots), pas seulement les humains.
  const n = countSeatedPlayers(table);
  if (table.game === 'poker') {
    return L(lang, `Poker entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Poker with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
  }
  if (table.game === 'roulette') {
    return L(lang, `Roulette entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Roulette with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
  }
  return L(lang, `Blackjack entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Blackjack with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
}

/** Nom du jeu dans la langue active. */
export function gameName(lang: Lang, game: P2PGame): string {
  if (game === 'poker') return L(lang, 'Poker', 'Poker');
  if (game === 'roulette') return L(lang, 'Roulette', 'Roulette');
  return L(lang, 'Blackjack', 'Blackjack');
}

/** Lot 25 — résumé de session de la roulette : tours joués, total misé, gains et net. */
function RouletteSummaryBlock({ table, lang }: { table: TableState; lang: Lang }) {
  const r = table.roulette;
  const history = r?.history ?? [];
  let staked = 0;
  let won = 0;
  for (const h of history) {
    for (const p of h.players) {
      if (p.id === table.you) {
        staked += p.bet;
        won += p.returned;
      }
    }
  }
  const wins = history.filter((h) => h.result !== null).length;
  return (
    <div className="p2p-session-summary" data-testid="p2p-rl-summary">
      <h3 className="online-h3">{L(lang, 'Résumé de la session de roulette', 'Roulette session summary')}</h3>
      <dl className="p2p-session-summary__grid">
        <div><dt>{L(lang, 'Tours joués', 'Rounds played')}</dt><dd data-testid="p2p-rl-summary-rounds">{history.length}</dd></div>
        <div><dt>{L(lang, 'Tirages', 'Draws')}</dt><dd>{wins}</dd></div>
        <div><dt>{L(lang, 'Jetons', 'Chips')}</dt><dd data-testid="p2p-rl-summary-chips">{jt(table.seats.find((s) => s?.id === table.you)?.stack ?? 0)}</dd></div>
        {history.some((h) => h.players.some((p) => p.id === table.you)) && (
          <div>
            <dt>{L(lang, 'Misées / rendues', 'Staked / returned')}</dt>
            <dd>{jt(staked)} / {jt(won)}</dd>
          </div>
        )}
      </dl>
      {history.length > 0 && (
        <p className="online-muted" data-testid="p2p-rl-summary-history">
          {L(lang, 'Derniers tirages', 'Latest draws')} : {history.slice(0, 8).map((h) => h.result).join(' · ')}
        </p>
      )}
    </div>
  );
}

function StackCurve({ history, lang }: { history: number[]; lang: Lang }) {
  if (history.length < 2) return null;
  const w = 260;
  const h = 58;
  const pad = 5;
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(1, max - min);
  const points = history
    .map((v, i) => {
      const x = pad + (i * (w - pad * 2)) / Math.max(1, history.length - 1);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const first = history[0] ?? 0;
  const last = history[history.length - 1] ?? 0;
  return (
    <div className="p2p-stack-curve" data-testid="p2p-stack-curve">
      <h3 className="online-h3">{L(lang, 'Courbe de jetons', 'Chip curve')}</h3>
      <svg className="p2p-stack-curve__svg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={L(lang, 'Évolution de ton tapis main par main', 'Your stack hand by hand')}>
        <polyline className="p2p-stack-curve__line" data-testid="p2p-stack-curve-line" fill="none" stroke="#e7b64a" strokeWidth="2" points={points} />
      </svg>
      <div className="p2p-stack-curve__labels">
        <span>{L(lang, 'Départ', 'Start')} {jt(first)}</span>
        <span>{L(lang, 'Main', 'Hand')} {history.length - 1}</span>
        <span>{L(lang, 'Actuel', 'Now')} {jt(last)}</span>
      </div>
    </div>
  );
}

function SessionSummaryBlock({ table, lang }: { table: TableState; lang: Lang }) {
  const s = table.sessionSummary;
  return (
    <div className="p2p-session-summary" data-testid="p2p-session-summary">
      <h3 className="online-h3">{L(lang, 'Résumé de session', 'Session summary')}{s?.seatName ? ` · ${s.seatName}` : ''}</h3>
      <dl className="p2p-session-summary__grid">
        <div><dt>{L(lang, 'Mains jouées', 'Hands played')}</dt><dd data-testid="p2p-summary-hands">{s?.handsPlayed ?? 0}</dd></div>
        <div><dt>{L(lang, 'Mains gagnées', 'Hands won')}</dt><dd data-testid="p2p-summary-won">{s?.handsWon ?? 0}</dd></div>
        <div><dt>{L(lang, 'Plus gros pot gagné', 'Biggest pot won')}</dt><dd data-testid="p2p-summary-pot">{s && s.biggestPot > 0 ? jt(s.biggestPot) : '—'}</dd></div>
        <div><dt>{L(lang, 'Meilleure main', 'Best hand')}</dt><dd data-testid="p2p-summary-hand">{s?.bestHand || '—'}</dd></div>
        <div><dt>{L(lang, 'Jetons', 'Chips')}</dt><dd data-testid="p2p-summary-chips">{jt(s?.finalChips ?? 0)}</dd></div>
      </dl>
      {(table.buyIn != null || blindStructureLabel(table) !== '—') && (
        <p className="online-muted p2p-summary-structure" data-testid="p2p-summary-structure">
          {table.buyIn != null && <>{L(lang, 'Cave', 'Buy-in')} : {jt(table.buyIn)} · </>}
          {L(lang, 'Blindes', 'Blinds')} : {blindStructureLabel(table, lang)}
        </p>
      )}
      <StackCurve history={s?.stackHistory ?? []} lang={lang} />
    </div>
  );
}

export default function OnlineTable() {
  const lang = usePolish((s) => s.lang);
  const table = useOnlineStore((s) => s.table);
  const mode = useOnlineStore((s) => s.mode);
  const hostLeft = useOnlineStore((s) => s.hostLeft);
  const hostLeftReason = useOnlineStore((s) => s.hostLeftReason);
  const tableChat = useOnlineStore((s) => s.tableChat);
  const sendTableChat = useOnlineStore((s) => s.sendTableChat);
  const leaveTable = useOnlineStore((s) => s.leaveTable);
  const tableAction = useOnlineStore((s) => s.action);
  const clearHostLeft = useOnlineStore((s) => s.clearHostLeft);
  const p2pStatus = useOnlineStore((s) => s.p2pStatus);
  const resync = useOnlineStore((s) => s.resync);
  const catchUp = useOnlineStore((s) => s.catchUp);
  const linkLost = useOnlineStore((s) => s.mode === 'guest' && (s.linkLost || s.p2pStatus !== 'connected'));
  const roomCode = useOnlineStore((s) => s.roomCode);
  const reconnectGuest = useOnlineStore((s) => s.reconnectGuest);
  // Lot 21 — lien mort sans événement close : un rechargement propre avec ?join=CODE
  // rouvre une connexion PeerJS neuve et reprend le même siège (jeton conservé).
  const rejoinRoom = () => {
    if (mode === 'guest' && roomCode) {
      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('join', roomCode);
      url.searchParams.set('v', String(Date.now()));
      window.location.assign(url.toString());
      return;
    }
    void reconnectGuest();
  };
  const [shareOpen, setShareOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  // Lot 21 — panneau de réglages réservé à l'hôte en cours de partie.
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Lot 29 — paysage téléphone : le chat et les émotes s'ouvrent dans un tiroir.
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [settingsName, setSettingsName] = useState('');
  const [settingsSpeed, setSettingsSpeed] = useState('normal');
  const [settingsEmotes, setSettingsEmotes] = useState(true);
  const [settingsVolume, setSettingsVolume] = useState(70);
  // Lot 25 — roulette : temps de mise et annonce des mises par le croupier.
  const [settingsTimer, setSettingsTimer] = useState(30);
  const [settingsAnnounce, setSettingsAnnounce] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [summaryState, setSummaryState] = useState<'idle' | 'ok' | 'manual'>('idle');
  const [handsState, setHandsState] = useState<'idle' | 'ok' | 'manual'>('idle');
  const [soundTest, setSoundTest] = useState<'idle' | 'played' | 'blocked'>('idle');
  const [longCodeOpen, setLongCodeOpen] = useState(false);
  const copyFeedback = useCopyFeedback();
  if (!table) return null;
  const inviteLink =
    typeof window === 'undefined' || !table.code
      ? ''
      : joinShareLink(window.location.origin, window.location.pathname, table.code);
  const copyInviteLink = (el?: HTMLElement | null) => {
    if (!inviteLink) return;
    void copyFeedback.copy(inviteLink, 'link', copyAnchor(el));
  };
  const isTournament = table.game === 'poker' && !!table.tournament?.enabled;
  const mySeat = table.seats.find((s) => s?.id === table.you) ?? null;
  const game: P2PGame = table.game;
  const disconnected = mode === 'guest' && (p2pStatus !== 'connected' || linkLost);
  const finished = table.phase === 'finished';
  const occupied = table.seats.filter((s): s is NonNullable<typeof s> => !!s);
  const spectators = occupied.filter((s) => s.connected === false);
  const eliminatedSpectators = countTournamentSpectators(table);
  // Lot 24 — compteur unique : vrais spectateurs (?watch=CODE) + éliminés en tournoi.
  const spectatorCount = table.spectatorCount ?? eliminatedSpectators;
  const trainingStats = useTrainingStats((s) => s.stats);

  return (
    <div
      className={`online-table online-table--${game}`}
      role="dialog"
      aria-modal="true"
      aria-label={L(lang, `Table entre amis : ${game === 'poker' ? 'Poker' : game === 'roulette' ? 'Roulette' : 'Blackjack'} (entraînement)`, `Table with friends: ${game === 'poker' ? 'Poker' : game === 'roulette' ? 'Roulette' : 'Blackjack'} (practice)`)}
      data-p2p-table={game}
    >
      <div className="online-table__card">
        <div className="online-table__head">
          <div>
            <p className="online-eyebrow">{L(lang, 'Multi entre amis · sans serveur', 'Play with friends · serverless')}</p>
            <h2 className="online-title">
              {table.tableName ? `${table.tableName} · ` : ''}{tableStatusText(lang, table)}
            </h2>
            {!!table.tableName && <p className="p2p-table-name" data-testid="p2p-table-name">{table.tableName}</p>}
            <div className="online-table__meta">
              <span className="online-seat">{L(lang, 'Salle', 'Room')} <strong data-testid="p2p-table-code">{table.code}</strong></span>
              <span className="online-seat p2p-training-pill">🎲 {L(lang, 'Jetons d’entraînement', 'Practice chips')}</span>
              {isTournament && <span className="online-seat p2p-tournament-pill" data-testid="p2p-tournament-pill">🏆 {L(lang, 'Tournoi entre amis', 'Friends tournament')}</span>}
              {table.phase !== 'lobby' && (
                <span className="online-seat p2p-spectators-pill" data-testid="p2p-spectator-count" aria-label={L(lang, `Spectateurs : ${spectatorCount}`, `Spectators: ${spectatorCount}`)}>
                  👀 {spectatorCount} {L(lang, spectatorCount > 1 ? 'spectateurs' : 'spectateur', spectatorCount > 1 ? 'spectators' : 'spectator')}
                </span>
              )}
              {table.straddle && !isTournament && (
                <span className="online-seat p2p-straddle-pill" data-testid="p2p-straddle-pill">
                  {L(lang, 'Straddle 2 × BB', 'Straddle 2 × BB')}
                </span>
              )}
              <span className="online-table__balance" data-testid="p2p-my-stack">
                {L(lang, 'Ta cave', 'Your stack')} : {jt(mySeat?.stack ?? 0)}
              </span>
            </div>
          </div>
          <div className="online-actions">
            <button
              type="button"
              className="btn btn--gold btn--compact"
              data-testid="p2p-copy-link-top"
              disabled={!inviteLink}
              onClick={(e) => copyInviteLink(e.currentTarget)}
            >
              {copyFeedback.state.status === 'ok' ? L(lang, 'Lien copié ✓', 'Link copied ✓') : L(lang, 'Copier le lien', 'Copy link')}
            </button>
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-share-open" onClick={() => setShareOpen(true)}>
              {L(lang, 'Partager le code', 'Share code')}
            </button>
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-session-stats-open" onClick={() => setStatsOpen(true)}>
              {L(lang, 'Stats en direct', 'Live stats')}
            </button>
            {mode === 'host' && !finished && table.phase !== 'lobby' && (
              <button
                type="button"
                className="btn btn--ghost btn--compact"
                data-testid="p2p-table-settings-open"
                onClick={() => {
                  setSettingsName(table.tableName ?? '');
                  setSettingsSpeed(table.tournament?.speed ?? 'normal');
                  setSettingsEmotes(table.emotesEnabled !== false);
                  setSettingsVolume(table.soundVolume ?? 70);
                  setSettingsTimer(table.roulette?.countdownSec ?? 30);
                  setSettingsAnnounce(!!table.roulette?.announceBets);
                  setSettingsSaved(false);
                  setSoundTest('idle');
                  setSettingsOpen(true);
                }}
              >
                {L(lang, 'Réglages de table', 'Table settings')}
              </button>
            )}
            <button
              type="button"
              className="btn btn--gold btn--compact p2p-mobile-chat-open"
              data-testid="p2p-mobile-chat-open"
              aria-expanded={mobileChatOpen}
              onClick={() => setMobileChatOpen(true)}
            >
              💬 {L(lang, 'Chat', 'Chat')}
            </button>
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-leave-table" onClick={() => setSummaryOpen(true)}>
              {L(lang, 'Quitter la table', 'Leave table')}
            </button>
          </div>
        </div>
        <CopyFeedback
          state={copyFeedback.state}
          testId="p2p-copy-fallback-top"
          floating
          onCopied={() => copyFeedback.markOk('link', inviteLink, copyFeedback.state.anchor)}
          onClose={copyFeedback.dismiss}
        />
        <p className="online-muted p2p-table-note">
          {L(lang, 'Aucun RC réel en jeu : ces jetons d’entraînement sont remis au tapis de départ choisi à chaque nouvelle session et ton solde solo n’est jamais modifié.', 'No real RC at stake: these practice chips reset to the chosen starting stack each new session and your solo balance is never changed.')}
        </p>

        {mode === 'guest' && catchUp && !hostLeft && (
          <div className="p2p-resync-banner p2p-catchup-banner" role="status" data-testid="p2p-catchup-banner">
            <span>⏳ {L(lang, 'Rattrapage en cours…', 'Catching up…')}</span>
            <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-link-reconnect" onClick={() => rejoinRoom()}>
              {L(lang, 'Se reconnecter', 'Reconnect')}
            </button>
          </div>
        )}
        {mode === 'guest' && !catchUp && resync !== 'idle' && (
          <div className={`p2p-resync-banner${resync === 'failed' ? ' p2p-resync-banner--failed' : ''}`} role="status" data-testid="p2p-resync-banner">
            <span>
              {resync === 'syncing'
                ? L(lang, 'Rattrapage en cours…', 'Catching up…')
                : L(lang, 'La table a avancé, resynchronisation impossible.', 'The table moved on and could not be synced.')}
            </span>
            {resync === 'failed' && (
              <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-resync-button" onClick={() => rejoinRoom()}>
                {L(lang, 'Se remettre à jour', 'Refresh now')}
              </button>
            )}
          </div>
        )}
        {linkLost && !catchUp && !hostLeft && (
          <div className="p2p-link-lost-banner" role="alert" data-testid="p2p-link-lost-banner">
            <span>
              {L(lang, 'Lien avec l’hôte perdu. La table peut avancer sans toi.', 'Connection to the host lost. The table may move on without you.')}
            </span>
            <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-link-reconnect" onClick={() => rejoinRoom()}>
              {L(lang, 'Se reconnecter', 'Reconnect')}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--compact"
              data-testid="p2p-link-longcode"
              onClick={() => setLongCodeOpen((v) => !v)}
            >
              {L(lang, 'Code d’invitation long', 'Long invite code')}
            </button>
            {longCodeOpen && (
              <div className="p2p-link-lost-longcode" data-testid="p2p-link-longcode-panel">
                <ManualPanel role="guest" />
              </div>
            )}
          </div>
        )}
        {table.watching ? (
          <div className="p2p-spectating-banner" role="status" data-testid="p2p-watching-banner">
            {game === 'roulette'
              ? `👀 ${L(lang, 'Spectateur : tu regardes la roulette sans siège ni jetons. La bille, les mises des joueurs et l’historique des tirages sont visibles ; tu peux écrire dans le chat.', 'Spectator: you are watching roulette with no seat and no chips. The ball, players’ bets and draw history are visible; you can write in the chat.')}`
              : `👀 ${L(lang, 'Spectateur : tu regardes la table sans siège ni jetons. Cartes communes, pot, tapis et chat sont visibles ; les cartes cachées restent masquées.', 'Spectator: you are watching the table with no seat and no chips. Community cards, pot, stacks and chat are visible; hidden cards stay hidden.')}`}
          </div>
        ) : table.spectating ? (
          <div className="p2p-spectating-banner" role="status" data-testid="p2p-spectating-banner">
            👀 {L(lang, 'Spectateur · tu seras assis dès qu’un siège se libère.', 'Spectating · you will sit in when a seat frees up.')}
          </div>
        ) : null}

        <div className="online-table__body">
          <div className="online-table__game">
            {game === 'poker' && table.poker ? (
              <Poker3DTable table={table} poker={table.poker} meId={table.you ?? ''} chat={tableChat} />
            ) : game === 'blackjack' && table.blackjack ? (
              <Blackjack3DTable table={table} meId={table.you ?? ''} />
            ) : game === 'roulette' && table.roulette ? (
              <Roulette3DTable table={table} meId={table.you ?? ''} />
            ) : (
              <p className="online-muted">{L(lang, 'En attente de la partie…', 'Waiting for the game…')}</p>
            )}
          </div>
          <aside className={`online-table__side${mobileChatOpen ? ' p2p-mobile-open' : ''}`}>
            <button
              type="button"
              className="btn btn--ghost btn--compact p2p-mobile-chat-close"
              data-testid="p2p-mobile-chat-close"
              onClick={() => setMobileChatOpen(false)}
            >
              ✕ {L(lang, 'Fermer le chat', 'Close chat')}
            </button>
            <ChatBox
              title={L(lang, 'Chat de la table', 'Table chat')}
              messages={tableChat}
              disabled={disconnected}
              meId={table.you ?? ''}
              onSend={sendTableChat}
              emotesEnabled={table.emotesEnabled !== false}
            />
            <div className="p2p-table-players">
              {occupied.map((s) => (
                <span key={s.id ?? s.index} className={`online-seat${s.connected ? '' : ' online-seat--off'}${s.eliminated ? ' online-seat--eliminated' : ''}`} data-testid={s.eliminated ? 'p2p-seat-eliminated' : undefined}>
                  <AvatarBadge avatar={s.avatar} size={20} /> {s.name}
                  <PlayerTags seat={s} meId={table.you ?? ''} hostId={table.hostId} lang={lang} />
                  {isTournament && (s.stack ?? 0) <= 0 && (
                    <span className="online-seat__tag online-seat__tag--warn">{L(lang, 'éliminé', 'eliminated')}</span>
                  )}
                </span>
              ))}
            </div>
            {spectators.length > 0 && (
              <p className="online-muted p2p-spectators">
                {L(lang, 'Joueurs en déconnexion (spectateurs jusqu’à la prochaine main) :', 'Disconnected players (spectating until next hand):')}{' '}
                {spectators.map((s) => s.name).join(', ')}
              </p>
            )}
            {!mySeat && (
              <p className="online-muted p2p-spectators" data-testid="p2p-spectator-note">
                {L(lang, 'Tu es spectateur : tu regardes la table sans jouer.', 'You are spectating: you are watching the table without playing.')}
              </p>
            )}
          </aside>
        </div>
      </div>

      {shareOpen && (
        <div className="p2p-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Partager le code de la table', 'Share the table code')} data-testid="p2p-share-overlay" onClick={() => setShareOpen(false)}>
          <div className="p2p-overlay__card p2p-overlay__card--share" onClick={(e) => e.stopPropagation()}>
            <h2 className="online-title">{L(lang, 'Invite tes potes à la table', 'Invite your friends to the table')}</h2>
            <p className="online-muted">
              {L(lang, `Partie de ${game === 'poker' ? 'poker Hold’em' : game === 'roulette' ? 'roulette' : 'blackjack'} entre amis, sans compte ni serveur. Chacun ouvre le jeu dans son navigateur et rejoint la table.`, `Play ${game === 'poker' ? 'Hold’em poker' : game === 'roulette' ? 'roulette' : 'blackjack'} with friends, no account or server. Everyone opens the game in their browser and joins the table.`)}
            </p>
            <ShareCode code={table.code ?? ''} />
            <button type="button" className="btn btn--gold" data-testid="p2p-share-close" onClick={() => setShareOpen(false)}>
              {L(lang, 'Retour à la table', 'Back to the table')}
            </button>
          </div>
        </div>
      )}

      {hostLeft && (
        <div className="p2p-overlay" role="alertdialog" aria-modal="true" aria-label={L(lang, 'L’hôte a quitté la table', 'The host left the table')}>
          <div className="p2p-overlay__card">
            <h2 className="online-title">{L(lang, 'L’hôte a quitté la table', 'The host left the table')}</h2>
            <div className="p2p-link-lost-banner" role="alert" data-testid="p2p-link-lost-banner">
              <span>{L(lang, 'Lien avec l’hôte perdu. La table avance sans toi.', 'Connection to the host lost. The table moves on without you.')}</span>
            </div>
            <p className="online-text">{hostLeftText(lang, hostLeftReason || 'L’hôte a quitté la table.')}</p>
            <p className="online-muted">
              {L(lang, 'Sans serveur, la table vit dans le navigateur de l’hôte : quand il part ou ferme l’onglet, la partie s’arrête. Aucun solde solo n’a été touché.', 'With no server, the table lives in the host’s browser: when they leave or close the tab, the game stops. No solo balance was touched.')}
            </p>
            <div className="online-actions">
              <a className="btn btn--gold" data-testid="p2p-host-left-recreate" href={typeof window === 'undefined' ? '/' : `${window.location.origin}${window.location.pathname}`}>
                {L(lang, 'Créer une nouvelle table', 'Create a new table')}
              </a>
              <button type="button" className="btn btn--ghost" data-testid="p2p-host-left-close" onClick={() => clearHostLeft()}>
                {L(lang, 'Retour au salon', 'Back to the lobby')}
              </button>
            </div>
          </div>
        </div>
      )}

      {!hostLeft && statsOpen && (
        <div className="p2p-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Statistiques de session en direct', 'Live session stats')} data-testid="p2p-session-stats" onClick={() => setStatsOpen(false)}>
          <div className="p2p-overlay__card p2p-summary-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="online-title">{L(lang, 'Stats de session en direct', 'Live session stats')}</h2>
            {game === 'roulette' ? <RouletteSummaryBlock table={table} lang={lang} /> : <SessionSummaryBlock table={table} lang={lang} />}
            <div className="online-actions">
              <button type="button" className="btn btn--gold" data-testid="p2p-session-stats-close" onClick={() => setStatsOpen(false)}>
                {L(lang, 'Retour à la table', 'Back to the table')}
              </button>
            </div>
          </div>
        </div>
      )}

      {!hostLeft && mode === 'host' && !finished && settingsOpen && (
        <div className="p2p-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Réglages de table', 'Table settings')} data-testid="p2p-table-settings" onClick={() => setSettingsOpen(false)}>
          <div className="p2p-overlay__card p2p-summary-card p2p-table-settings" onClick={(e) => e.stopPropagation()}>
            <h2 className="online-title">{L(lang, 'Réglages de table', 'Table settings')}</h2>
            <p className="online-muted">{L(lang, 'Réservé à l’hôte. Les changements s’appliquent au début de la main suivante et sont visibles chez les invités.', 'Host only. Changes apply at the start of the next hand and are visible to guests.')}</p>
            <label className="online-field">
              <span>{L(lang, 'Nom de table', 'Table name')}</span>
              <input
                className="online-input"
                data-testid="p2p-table-settings-name"
                value={settingsName}
                maxLength={TABLE_NAME_MAX}
                onChange={(e) => setSettingsName(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </label>
            {isTournament && (
              <label className="online-field">
                <span>{L(lang, 'Vitesse des blindes', 'Blind speed')}</span>
                <select
                  className="online-input"
                  data-testid="p2p-table-settings-speed"
                  value={settingsSpeed}
                  onChange={(e) => setSettingsSpeed(e.target.value)}
                >
                  {TABLE_TOURNAMENT_SPEEDS.map((speed) => (
                    <option key={speed} value={speed}>{tournamentSpeedLabel(speed, lang)}</option>
                  ))}
                </select>
              </label>
            )}
            {game === 'roulette' && (
              <>
                <label className="online-field">
                  <span>{L(lang, 'Temps de mise', 'Betting time')}</span>
                  <select
                    className="online-input"
                    data-testid="p2p-table-settings-roulette-timer"
                    value={settingsTimer}
                    onChange={(e) => setSettingsTimer(Number(e.target.value))}
                  >
                    {[15, 30, 60].map((sec) => (
                      <option key={sec} value={sec}>{sec} s</option>
                    ))}
                  </select>
                </label>
                <label className="p2p-settings-toggle">
                  <input
                    type="checkbox"
                    data-testid="p2p-table-settings-announce"
                    checked={settingsAnnounce}
                    onChange={(e) => setSettingsAnnounce(e.target.checked)}
                  />
                  <span>{L(lang, 'Le croupier annonce les mises', 'Dealer calls the bets')}</span>
                </label>
              </>
            )}
            <label className="p2p-settings-toggle">
              <input
                type="checkbox"
                data-testid="p2p-table-settings-emotes"
                checked={settingsEmotes}
                onChange={(e) => setSettingsEmotes(e.target.checked)}
              />
              <span>{L(lang, 'Émotes et sons autorisés', 'Emotes and sounds allowed')}</span>
            </label>
            <div className="p2p-settings-volume-row">
              <label className="online-field p2p-settings-volume">
                <span>
                  {L(lang, 'Volume des sons d’action', 'Action sound volume')} :{' '}
                  <strong data-testid="p2p-table-settings-volume-value">{settingsVolume}%</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={settingsVolume}
                  data-testid="p2p-table-settings-volume"
                  aria-label={L(lang, 'Volume des sons d’action', 'Action sound volume')}
                  onChange={(e) => {
                    setSettingsVolume(Number(e.target.value));
                    setSoundTest('idle');
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn--ghost btn--compact p2p-sound-test-btn"
                data-testid="p2p-table-settings-sound-test"
                onClick={() => {
                  setSoundTest('idle');
                  void playTableSoundTest(settingsVolume).then((res) => setSoundTest(res));
                }}
              >
                {L(lang, 'Tester le son', 'Test sound')}
              </button>
            </div>
            {soundTest === 'played' && (
              <p className="online-muted" role="status" data-testid="p2p-table-settings-sound-test-result">
                🔊 {L(lang, `Son de test joué : carte distribuée, jetons poussés, gain (volume ${settingsVolume} %).`, `Test sound played: card dealt, chips pushed, win (volume ${settingsVolume}%).`)}
              </p>
            )}
            {soundTest === 'blocked' && (
              <p className="online-error" role="alert" data-testid="p2p-table-settings-sound-test-blocked">
                ⚠ {L(lang, 'Ton appareil bloque l’audio avant un clic : clique une fois dans la page puis réessaie.', 'Your device blocks audio before a click: click once on the page, then try again.')}
              </p>
            )}
            {settingsSaved && (
              <p className="online-muted" role="status" data-testid="p2p-table-settings-saved">
                ✓ {L(lang, 'Enregistré : appliqué au début de la main suivante.', 'Saved: applied at the start of the next hand.')}
              </p>
            )}
            <div className="online-actions">
              <button
                type="button"
                className="btn btn--gold"
                data-testid="p2p-table-settings-save"
                onClick={() => {
                  void tableAction('table:updateSettings', {
                    tableName: settingsName,
                    tournamentSpeed: settingsSpeed,
                    emotesEnabled: settingsEmotes,
                    soundVolume: settingsVolume,
                    ...(game === 'roulette' ? { rouletteTimer: settingsTimer, announceBets: settingsAnnounce } : {}),
                  }).then((res) => setSettingsSaved(res.ok));
                }}
              >
                {L(lang, 'Enregistrer', 'Save')}
              </button>
              <button type="button" className="btn btn--ghost" data-testid="p2p-table-settings-close" onClick={() => setSettingsOpen(false)}>
                {L(lang, 'Fermer', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {!hostLeft && !finished && summaryOpen && (
        <div className="p2p-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Résumé avant de quitter la table', 'Summary before leaving the table')} data-testid="p2p-leave-overlay" onClick={() => setSummaryOpen(false)}>
          <div className="p2p-overlay__card p2p-summary-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="online-title">{L(lang, 'Quitter la table ?', 'Leave the table?')}</h2>
            {game === 'roulette' ? <RouletteSummaryBlock table={table} lang={lang} /> : <SessionSummaryBlock table={table} lang={lang} />}
            <div className="online-actions">
              <button type="button" className="btn btn--gold" data-testid="p2p-leave-confirm" onClick={() => leaveTable()}>
                {L(lang, 'Quitter la table', 'Leave table')}
              </button>
              <button type="button" className="btn btn--ghost" data-testid="p2p-leave-cancel" onClick={() => setSummaryOpen(false)}>
                {L(lang, 'Rester à la table', 'Stay at the table')}
              </button>
            </div>
          </div>
        </div>
      )}

      {!hostLeft && finished && (
        <div className="p2p-overlay p2p-tournament-end" role="alertdialog" aria-modal="true" aria-label={L(lang, isTournament ? 'Tournoi terminé' : 'Session terminée', isTournament ? 'Tournament over' : 'Session over')} data-testid={isTournament ? 'p2p-tournament-end' : 'p2p-session-end'}>
          <div className="p2p-overlay__card p2p-summary-card">
            <h2 className="online-title">{isTournament ? `🏆 ${L(lang, 'Tournoi terminé', 'Tournament over')}` : L(lang, 'Session d’entraînement terminée', 'Practice session over')}</h2>
            {isTournament && table.tournament && (
              <>
                <p className="online-text">{L(lang, 'Classement final et podium de la table entre amis.', 'Final standings and podium for the friends table.')}</p>
                <ol className="p2p-podium" data-testid="p2p-tournament-podium">
                  {table.tournament.podium.map((p) => (
                    <li key={p.id} className={`p2p-podium__row p2p-podium__row--${p.place}`} data-testid={`p2p-podium-${p.place}`}>
                      <span className="p2p-podium__place">{p.place === 1 ? '🥇' : p.place === 2 ? '🥈' : '🥉'} {p.place}</span>
                      <span className="p2p-podium__name">{p.name}{p.isBot ? ` · ${L(lang, 'bot', 'bot')}` : ''}</span>
                      <span className="p2p-podium__chips">{jt(p.stack)}</span>
                    </li>
                  ))}
                </ol>
                <ol className="p2p-standings" data-testid="p2p-tournament-standings">
                  {table.tournament.standings.slice(3).map((p) => (
                    <li key={p.id}><span>{p.place}. {p.name}</span><span>{jt(p.stack)}</span></li>
                  ))}
                </ol>
                {table.buyIn != null && table.tournament.entrants >= 2 && (
                  <PrizeStructure buyIn={table.buyIn} players={table.tournament.entrants} />
                )}
                <SessionSummaryBlock table={table} lang={lang} />
                <p className="online-muted p2p-training-forever" data-testid="p2p-training-forever">
                  📈 {trainingStatsLine(trainingStats, lang)}
                </p>
                <div className="online-actions">
                  <button type="button" className="btn btn--gold" data-testid="p2p-tournament-replay" onClick={() => void tableAction('table:replay')}>
                    {L(lang, 'Revanche', 'Rematch')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    data-testid="p2p-copy-session-summary"
                    onClick={() => {
                      const text = buildSessionSummaryText(table);
                      void copyToClipboard(text).then((ok) => setSummaryState(ok ? 'ok' : 'manual'));
                    }}
                  >
                    {summaryState === 'ok'
                      ? L(lang, 'Résumé copié ✓', 'Summary copied ✓')
                      : L(lang, 'Copier le résumé de session', 'Copy session summary')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    data-testid="p2p-copy-hands-history"
                    onClick={() => {
                      const text = buildHandHistoryText(table);
                      void copyToClipboard(text).then((ok) => setHandsState(ok ? 'ok' : 'manual'));
                    }}
                  >
                    {handsState === 'ok'
                      ? L(lang, 'Historique copié ✓', 'History copied ✓')
                      : L(lang, 'Exporter l’historique des mains (texte)', 'Export hand history (text)')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    data-testid="p2p-new-table"
                    onClick={() => {
                      leaveTable();
                      useGameStore.getState().openPanel('online');
                    }}
                  >
                    {L(lang, 'Nouvelle table', 'New table')}
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={() => leaveTable()}>
                    {L(lang, 'Fermer la table', 'Close table')}
                  </button>
                </div>
                {summaryState === 'manual' && (
                  <label className="online-field" data-testid="p2p-copy-session-summary-fallback">
                    <span>{L(lang, 'Copie manuelle du résumé', 'Manual copy of the summary')}</span>
                    <textarea
                      className="online-input p2p-code-box"
                      readOnly
                      rows={8}
                      value={buildSessionSummaryText(table)}
                      data-testid="p2p-copy-session-summary-text"
                      onFocus={(e) => e.currentTarget.select()}
                      onClick={(e) => e.currentTarget.select()}
                    />
                  </label>
                )}
                {handsState === 'manual' && (
                  <label className="online-field" data-testid="p2p-copy-hands-history-fallback">
                    <span>{L(lang, 'Copie manuelle de l’historique des mains', 'Manual copy of the hand history')}</span>
                    <textarea
                      className="online-input p2p-code-box"
                      readOnly
                      rows={8}
                      value={buildHandHistoryText(table)}
                      data-testid="p2p-copy-hands-history-text"
                      onFocus={(e) => e.currentTarget.select()}
                      onClick={(e) => e.currentTarget.select()}
                    />
                  </label>
                )}
              </>
            )}
            {!isTournament && (
              <>
                <p className="online-text">
                  {L(lang, 'Il faut au moins deux joueurs avec des jetons pour continuer. Tes jetons d’entraînement seront remis au tapis de départ à la prochaine session.', 'At least two players with chips are needed to continue. Your practice chips will reset to the starting stack next session.')}
                </p>
                <SessionSummaryBlock table={table} lang={lang} />
                <button type="button" className="btn btn--gold" onClick={() => leaveTable()}>
                  {L(lang, 'Fermer la table', 'Close table')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
