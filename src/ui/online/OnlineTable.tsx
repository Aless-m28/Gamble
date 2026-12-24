import { useState } from 'react';
import { useOnlineStore, type P2PGame, type TableState } from '../../net/onlineStore';
import { countSeatedPlayers, jt, joinShareLink } from '../../net/onlineLogic';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, ChatBox, CopyFeedback, hostLeftText, levelLabel, ShareCode, useCopyFeedback } from './parts';
import Poker3DTable from './Poker3DTable';
import Blackjack3DTable from './Blackjack3DTable';

function PlayerTags({ seat, meId, hostId, lang }: { seat: { id?: string; isBot?: boolean; level?: string | null; connected?: boolean }; meId: string; hostId?: string | null; lang: Lang }) {
  return (
    <>
      {seat.id === hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
      {seat.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
      {seat.isBot && seat.level && <span className="online-seat__tag">{levelLabel(lang, seat.level)}</span>}
      {seat.isBot && <span className="online-seat__tag">{L(lang, 'bot', 'bot')}</span>}
      {seat.connected === false && <span className="online-seat__tag online-seat__tag--warn">{L(lang, 'hors ligne', 'offline')}</span>}
    </>
  );
}

export function tableStatusText(lang: Lang, table: TableState): string {
  // Lot 17 : le titre compte tous les joueurs assis (hôte, invités et bots), pas seulement les humains.
  const n = countSeatedPlayers(table);
  if (table.game === 'poker') {
    return L(lang, `Poker entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Poker with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
  }
  return L(lang, `Blackjack entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Blackjack with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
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
  const clearHostLeft = useOnlineStore((s) => s.clearHostLeft);
  const p2pStatus = useOnlineStore((s) => s.p2pStatus);
  const [shareOpen, setShareOpen] = useState(false);
  const copyFeedback = useCopyFeedback();
  if (!table) return null;
  const inviteLink =
    typeof window === 'undefined' || !table.code
      ? ''
      : joinShareLink(window.location.origin, window.location.pathname, table.code);
  const copyInviteLink = () => {
    if (!inviteLink) return;
    void copyFeedback.copy(inviteLink, 'link');
  };
  const mySeat = table.seats.find((s) => s?.id === table.you) ?? null;
  const game: P2PGame = table.game;
  const disconnected = mode === 'guest' && p2pStatus !== 'connected';
  const finished = table.phase === 'finished';
  const occupied = table.seats.filter((s): s is NonNullable<typeof s> => !!s);
  const spectators = occupied.filter((s) => s.connected === false);

  return (
    <div
      className={`online-table online-table--${game}`}
      role="dialog"
      aria-modal="true"
      aria-label={L(lang, `Table entre amis : ${game === 'poker' ? 'Poker' : 'Blackjack'} (entraînement)`, `Table with friends: ${game === 'poker' ? 'Poker' : 'Blackjack'} (practice)`)}
      data-p2p-table={game}
    >
      <div className="online-table__card">
        <div className="online-table__head">
          <div>
            <p className="online-eyebrow">{L(lang, 'Multi entre amis · sans serveur', 'Play with friends · serverless')}</p>
            <h2 className="online-title">{tableStatusText(lang, table)}</h2>
            <div className="online-table__meta">
              <span className="online-seat">{L(lang, 'Salle', 'Room')} <strong data-testid="p2p-table-code">{table.code}</strong></span>
              <span className="online-seat p2p-training-pill">🎲 {L(lang, 'Jetons d’entraînement', 'Practice chips')}</span>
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
              onClick={copyInviteLink}
            >
              {copyFeedback.state.status === 'ok' ? L(lang, 'Lien copié ✓', 'Link copied ✓') : L(lang, 'Copier le lien', 'Copy link')}
            </button>
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-share-open" onClick={() => setShareOpen(true)}>
              {L(lang, 'Partager le code', 'Share code')}
            </button>
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-leave-table" onClick={() => leaveTable()}>
              {L(lang, 'Quitter la table', 'Leave table')}
            </button>
          </div>
        </div>
        <CopyFeedback
          state={copyFeedback.state}
          testId="p2p-copy-fallback-top"
          floating
          onCopied={() => copyFeedback.markOk('link', inviteLink)}
        />
        <p className="online-muted p2p-table-note">
          {L(lang, 'Aucun RC réel en jeu : ces jetons d’entraînement sont remis au tapis de départ choisi à chaque nouvelle session et ton solde solo n’est jamais modifié.', 'No real RC at stake: these practice chips reset to the chosen starting stack each new session and your solo balance is never changed.')}
        </p>

        <div className="online-table__body">
          <div className="online-table__game">
            {game === 'poker' && table.poker ? (
              <Poker3DTable table={table} poker={table.poker} meId={table.you ?? ''} />
            ) : game === 'blackjack' && table.blackjack ? (
              <Blackjack3DTable table={table} meId={table.you ?? ''} />
            ) : (
              <p className="online-muted">{L(lang, 'En attente de la partie…', 'Waiting for the game…')}</p>
            )}
          </div>
          <aside className="online-table__side">
            <ChatBox
              title={L(lang, 'Chat de la table', 'Table chat')}
              messages={tableChat}
              disabled={disconnected}
              meId={table.you ?? ''}
              onSend={sendTableChat}
            />
            <div className="p2p-table-players">
              {occupied.map((s) => (
                <span key={s.id ?? s.index} className={`online-seat${s.connected ? '' : ' online-seat--off'}`}>
                  <AvatarBadge avatar={s.avatar} size={20} /> {s.name}
                  <PlayerTags seat={s} meId={table.you ?? ''} hostId={table.hostId} lang={lang} />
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
              {L(lang, `Partie de ${game === 'poker' ? 'poker Hold’em' : 'blackjack'} entre amis, sans compte ni serveur. Chacun ouvre le jeu dans son navigateur et rejoint la table.`, `Play ${game === 'poker' ? 'Hold’em poker' : 'blackjack'} with friends, no account or server. Everyone opens the game in their browser and joins the table.`)}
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
            <p className="online-text">{hostLeftText(lang, hostLeftReason || 'L’hôte a quitté la table.')}</p>
            <p className="online-muted">
              {L(lang, 'Sans serveur, la table vit dans le navigateur de l’hôte : quand il part ou ferme l’onglet, la partie s’arrête. Aucun solde solo n’a été touché.', 'With no server, the table lives in the host’s browser: when they leave or close the tab, the game stops. No solo balance was touched.')}
            </p>
            <button type="button" className="btn btn--gold" data-testid="p2p-host-left-close" onClick={() => clearHostLeft()}>
              {L(lang, 'Retour au salon', 'Back to the lobby')}
            </button>
          </div>
        </div>
      )}

      {!hostLeft && finished && (
        <div className="p2p-overlay" role="alertdialog" aria-modal="true" aria-label={L(lang, 'Session terminée', 'Session over')}>
          <div className="p2p-overlay__card">
            <h2 className="online-title">{L(lang, 'Session d’entraînement terminée', 'Practice session over')}</h2>
            <p className="online-text">
              {L(lang, 'Il faut au moins deux joueurs avec des jetons pour continuer. Tes jetons d’entraînement seront remis au tapis de départ à la prochaine session.', 'At least two players with chips are needed to continue. Your practice chips will reset to the starting stack next session.')}
            </p>
            <button type="button" className="btn btn--gold" onClick={() => leaveTable()}>
              {L(lang, 'Fermer la table', 'Close table')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
