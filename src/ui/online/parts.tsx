import { useEffect, useRef, useState } from 'react';
import { avatarAccent } from '../../net/onlineLogic';
import { useOnlineStore, type Card, type ChatMessage, type OnlineState } from '../../net/onlineStore';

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
export const QUICK_MESSAGES = ['Bonne chance !', 'Bien joué !', 'Quelle main !', 'Je tente ma chance.', 'La banque saute !', 'Rendez-vous au bar ?'];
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

/** Toast global : messages du serveur (erreurs, gains, jackpots), effacé automatiquement. */
export function NoticeToast() {
  const lang = usePolish((s) => s.lang);
  const notice = useOnlineStoreNotice();
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => useOnlineStoreActions.clearNotice(), 4800);
    return () => window.clearTimeout(id);
  }, [notice]);
  if (!notice) return null;
  return (
    <div className={`online-toast online-toast--${notice.tone}`} role="status" aria-live="polite">
      {msg(lang, notice.text)}
    </div>
  );
}

// Petits accesseurs pour éviter de recréer des sélecteurs dans plusieurs composants.
function useOnlineStoreNotice() {
  return useOnlineStore((s) => s.notice);
}
const useOnlineStoreActions = {
  clearNotice: () => useOnlineStore.getState().clearNotice(),
};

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
          placeholder={disabled ? L(lang, 'Connectez-vous pour discuter', 'Sign in to chat') : L(lang, 'Écrire un message…', 'Type a message…')}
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

export function OnlineHeader({ profile, onClose }: { profile: OnlineState['profile']; onClose?: () => void }) {
  const lang = usePolish((s) => s.lang);
  return (
    <div className="online-head">
      <div className="online-head__me">
        {profile && <AvatarBadge avatar={profile.avatar} size={40} />}
        <div>
          <p className="online-head__name">{profile ? profile.pseudo : L(lang, 'Non connecté', 'Not signed in')}</p>
          <p className="online-head__meta">
            {profile ? L(lang, `Niveau ${profile.level} · ${Math.round(profile.balance)} RC`, `Level ${profile.level} · ${Math.round(profile.balance)} RC`) : L(lang, 'Mode solo disponible', 'Solo mode available')}
          </p>
        </div>
      </div>
      {onClose && (
        <button type="button" className="btn btn--ghost btn--compact" onClick={onClose}>
          {L(lang, 'Fermer', 'Close')}
        </button>
      )}
    </div>
  );
}
