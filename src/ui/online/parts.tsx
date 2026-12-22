import { useEffect, useRef, useState } from 'react';
import { avatarAccent } from '../../net/onlineLogic';
import { useOnlineStore, type Card, type ChatMessage } from '../../net/onlineStore';

import { AVATAR_EMOJI, FREE_AVATARS } from '../../progression/catalog';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
export { AVATAR_EMOJI };
export const AVATAR_LIST = FREE_AVATARS;
export const GAME_LABEL: Record<string, string> = {
  roulette: 'Roulette', blackjack: 'Blackjack', poker: 'Poker Texas Hold’em', baccarat: 'Baccarat', craps: 'Craps',
};
export const LEVEL_LABEL: Record<string, string> = {
  debutant: 'Débutant', intermediaire: 'Intermédiaire', avance: 'Avancé', expert: 'Expert',
};
export function gameLabel(lang: Lang, game: string): string {
  return msg(lang, GAME_LABEL[game] ?? game);
}
export function levelLabel(lang: Lang, level: string): string {
  switch (level) {
    case 'debutant': return L(lang, 'Débutant', 'Beginner');
    case 'intermediaire': return L(lang, 'Intermédiaire', 'Intermediate');
    case 'avance': return L(lang, 'Avancé', 'Advanced');
    case 'expert': return L(lang, 'Expert', 'Expert');
    default: return msg(lang, level);
  }
}
export const QUICK_MESSAGES = ['Bonne chance !', 'Bien joué !', 'Quelle main !', 'Je tente ma chance.', 'La banque saute !', 'Bien joué, on remet ça ?'];
export function quickMessages(lang: Lang): string[] {
  return QUICK_MESSAGES.map((q) => msg(lang, q));
}
export const EMOTES = ['😀', '😂', '😮', '😎', '🤑', '😭', '👏', '🔥', '🍀', '🎲', '♠️', '♥️'];

export function AvatarBadge({ avatar, size = 34 }: { avatar: string; size?: number }) {
  return (
    <span
      className="online-avatar"
      style={{ width: size, height: size, fontSize: size * 0.55, borderColor: avatarAccent(avatar), background: `${avatarAccent(avatar)}22` }}
      aria-hidden="true"
    >
      {AVATAR_EMOJI[avatar] ?? '🎲'}
    </span>
  );
}

/** Traduit les raisons de fin de session (message d'hôte, fermeture, coupure). */
export function hostLeftText(lang: Lang, reason: string): string {
  switch (reason) {
    case 'L’hôte a quitté la table.':
      return L(lang, 'L’hôte a quitté la table.', 'The host left the table.');
    case 'Session fermée.':
      return L(lang, 'Session fermée.', 'Session closed.');
    case 'La connexion avec l’hôte a été interrompue.':
      return L(lang, 'La connexion avec l’hôte a été interrompue.', 'The connection to the host was interrupted.');
    default:
      return msg(lang, reason);
  }
}

export function CardView({ card, hidden }: { card?: Card; hidden?: boolean }) {
  if (hidden || !card) return <span className="online-card online-card--back">🂠</span>;
  const red = card.s === '♥' || card.s === '♦';
  return (
    <span className={`online-card${red ? ' online-card--red' : ''}`}>
      {card.r}
      {card.s}
    </span>
  );
}

/** Toast global : erreurs d'action, déconnexions, messages de table. */
export function NoticeToast() {
  const lang = usePolish((s) => s.lang);
  const notice = useOnlineStore((s) => s.notice);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => useOnlineStore.getState().clearNotice(), 4800);
    return () => window.clearTimeout(id);
  }, [notice]);
  if (!notice) return null;
  return (
    <div className={`online-toast online-toast--${notice.tone}`} role="status" aria-live="polite">
      {msg(lang, notice.text)}
    </div>
  );
}

interface ChatBoxProps {
  title: string;
  messages: ChatMessage[];
  disabled?: boolean;
  onSend: (payload: { text?: string; quick?: string; emote?: string }) => void;
  meId?: string;
}

export function ChatBox({ title, messages, disabled, onSend, meId }: ChatBoxProps) {
  const lang = usePolish((s) => s.lang);
  const [text, setText] = useState('');
  const [showQuick, setShowQuick] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend({ text: trimmed });
    setText('');
  };

  return (
    <div className="online-chat">
      <div className="online-chat__head">
        <span>{title}</span>
        <button type="button" className="online-link" onClick={() => setShowQuick((v) => !v)} disabled={disabled}>
          {L(lang, 'Messages rapides', 'Quick messages')}
        </button>
      </div>
      <div className="online-chat__list" ref={listRef}>
        {messages.length === 0 && <p className="online-muted">{L(lang, 'Aucun message pour l’instant.', 'No messages yet.')}</p>}
        {messages.map((m) => (
          <p key={m.id} className={`online-chat__msg${m.from.id === meId ? ' online-chat__msg--me' : ''}${m.kind === 'emote' ? ' online-chat__msg--emote' : ''}`}>
            <span className="online-chat__from" style={{ color: avatarAccent(m.from.avatar) }}>
              {m.from.pseudo}
            </span>
            <span>{msg(lang, m.text)}</span>
          </p>
        ))}
      </div>
      {showQuick && (
        <div className="online-chat__quick">
          {quickMessages(lang).map((q, i) => (
            <button key={q} type="button" className="online-chip" onClick={() => onSend({ quick: QUICK_MESSAGES[i] ?? q })} disabled={disabled}>
              {q}
            </button>
          ))}
          <span className="online-chat__emotes">
            {EMOTES.map((e) => (
              <button key={e} type="button" className="online-emote" onClick={() => onSend({ emote: e })} disabled={disabled} aria-label={L(lang, `Émote ${e}`, `Emote ${e}`)}>
                {e}
              </button>
            ))}
          </span>
        </div>
      )}
      <div className="online-chat__row">
        <input
          className="online-input"
          value={text}
          maxLength={140}
          placeholder={disabled ? L(lang, 'Rejoins une salle pour discuter', 'Join a room to chat') : L(lang, 'Écrire un message…', 'Type a message…')}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
            e.stopPropagation();
          }}
        />
        <button type="button" className="btn btn--gold btn--compact" onClick={submit} disabled={disabled || !text.trim()}>
          {L(lang, 'Envoyer', 'Send')}
        </button>
      </div>
    </div>
  );
}
