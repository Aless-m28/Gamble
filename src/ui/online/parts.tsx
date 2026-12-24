import { useEffect, useRef, useState } from 'react';
import { avatarAccent, jt, joinShareLink, prizeStructure, watchShareLink } from '../../net/onlineLogic';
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
export const QUICK_MESSAGES = ['Bonne chance !', 'Bien joué !', 'Quelle main !', 'Je tente ma chance.', 'La banque saute !', 'Bien joué, on remet ça ?', 'Bien reçu.', 'À toi de jouer.', 'Joli bluff !', 'Je me couche.', 'Une dernière main ?', 'Merci !'];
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

/** Copie un texte dans le presse-papiers, avec repli pour les navigateurs mobiles sans Clipboard API. */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  const hasClipboardApi = typeof navigator !== 'undefined' && !!navigator.clipboard?.writeText;
  if (hasClipboardApi) {
    try {
      // Lot 17 : si la permission est refusée ou reste bloquée, on passe au panneau
      // manuel (champ sélectionnable + Copier) au lieu de masquer l'échec.
      await Promise.race([
        navigator.clipboard!.writeText(text),
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('clipboard-timeout')), 1200)),
      ]);
      return true;
    } catch {
      return false;
    }
  }
  // Navigateur sans Clipboard API (http, ancien mobile) : dernier repli historique.
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export interface CopyAnchor {
  x: number;
  y: number;
}

/** Lot 18 — point d'ancrage sous le bouton cliqué (coordonnées écran). */
export function copyAnchor(el: Element | null | undefined): CopyAnchor | null {
  if (!el || typeof window === 'undefined') return null;
  const r = el.getBoundingClientRect();
  const panelW = Math.min(380, window.innerWidth - 12);
  return {
    x: Math.max(6, Math.min(r.left, window.innerWidth - panelW - 6)),
    y: Math.max(6, Math.min(r.bottom + 6, window.innerHeight - 56)),
  };
}

export interface CopyFeedbackState {
  status: 'idle' | 'ok' | 'manual';
  kind: 'link' | 'code';
  value: string;
  anchor?: CopyAnchor | null;
}

/**
 * Lot 16 — retour visuel de copie : « Lien copié ✓ » quand le presse-papiers
 * fonctionne, sinon champ sélectionnable + bouton « Copier » pour récupérer le
 * lien ou le code à la main (navigateur automatisé, iframe, http).
 * Lot 18 — le panneau manuel s'ancre sous le bouton, a une croix, se ferme
 * seul après 8 s, au clic ailleurs ou avec Échap.
 */
export function useCopyFeedback() {
  const [state, setState] = useState<CopyFeedbackState>({ status: 'idle', kind: 'link', value: '' });
  const timerRef = useRef<number | null>(null);
  const clear = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  useEffect(() => clear, []);
  const dismiss = () => {
    clear();
    setState((prev) => ({ ...prev, status: 'idle' }));
  };
  const markOk = (kind: 'link' | 'code' = 'link', value = '', anchor?: CopyAnchor | null) => {
    clear();
    setState({ status: 'ok', kind, value, anchor: anchor ?? null });
    // Lot 17 : le message de succès reste affiché au moins 3,5 s.
    timerRef.current = window.setTimeout(() => setState((prev) => (prev.status === 'ok' ? { ...prev, status: 'idle' } : prev)), 3500);
  };
  const markManual = (kind: 'link' | 'code' = 'link', value = '', anchor?: CopyAnchor | null) => {
    clear();
    setState({ status: 'manual', kind, value, anchor: anchor ?? null });
    // Lot 18 : fermeture automatique du panneau de secours après 8 s.
    timerRef.current = window.setTimeout(() => setState((prev) => (prev.status === 'manual' ? { ...prev, status: 'idle' } : prev)), 8000);
  };
  const copy = async (value: string, kind: 'link' | 'code' = 'link', anchor?: CopyAnchor | null) => {
    if (!value) return false;
    const ok = await copyToClipboard(value);
    if (ok) markOk(kind, value, anchor);
    else markManual(kind, value, anchor);
    return ok;
  };
  return { state, copy, markOk, markManual, dismiss };
}

export function CopyFeedback({
  state,
  testId,
  onCopied,
  onClose,
  floating,
}: {
  state: CopyFeedbackState;
  testId?: string;
  onCopied?: () => void;
  onClose?: () => void;
  floating?: boolean;
}) {
  const lang = usePolish((s) => s.lang);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.status === 'manual' && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [state.status, state.value]);
  useEffect(() => {
    if (state.status !== 'manual' || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => window.addEventListener('pointerdown', onDown), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [state.status, onClose]);
  if (state.status === 'idle') return null;
  const okLabel = state.kind === 'code' ? L(lang, 'Code copié ✓', 'Code copied ✓') : L(lang, 'Lien copié ✓', 'Link copied ✓');
  const anchoredStyle = state.anchor
    ? ({ position: 'fixed', left: `${state.anchor.x}px`, top: `${state.anchor.y}px`, transform: 'none' } as const)
    : undefined;
  const closeBtn = onClose ? (
    <button
      type="button"
      className="online-copy-feedback__close"
      data-testid={testId ? `${testId}-close` : undefined}
      aria-label={L(lang, 'Fermer', 'Close')}
      onClick={onClose}
    >
      ✕
    </button>
  ) : null;
  const anchorClass = state.anchor ? ' online-copy-feedback--anchored' : '';
  if (state.status === 'ok') {
    return (
      <div
        ref={rootRef}
        className={`online-copy-feedback online-copy-feedback--ok${floating ? ' online-copy-feedback--floating' : ''}${anchorClass}`}
        style={anchoredStyle}
        role="status"
        aria-live="polite"
        data-testid={testId}
      >
        {okLabel}
        {closeBtn}
      </div>
    );
  }
  return (
    <div
      ref={rootRef}
      className={`online-copy-feedback online-copy-feedback--manual${floating ? ' online-copy-feedback--floating' : ''}${anchorClass}`}
      style={anchoredStyle}
      data-testid={testId}
    >
      <input
        ref={inputRef}
        className="online-input"
        readOnly
        value={state.value}
        aria-label={state.kind === 'code' ? L(lang, 'Code de la table', 'Table code') : L(lang, 'Lien de la table', 'Table link')}
        data-testid={testId ? `${testId}-field` : undefined}
        onClick={(e) => e.currentTarget.select()}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        className="btn btn--gold btn--compact"
        data-testid={testId ? `${testId}-copy` : undefined}
        onClick={() => {
          const input = inputRef.current;
          input?.focus();
          input?.select();
          void copyToClipboard(state.value).then((ok) => {
            if (ok) onCopied?.();
            else input?.select();
          });
        }}
      >
        {L(lang, 'Copier', 'Copy')}
      </button>
      {closeBtn}
    </div>
  );
}

/** Lot 23 — structure de dotation d'un tournoi entre amis (avant et après le tournoi). */
export function PrizeStructure({ buyIn, players, compact }: { buyIn: number; players: number; compact?: boolean }) {
  const lang = usePolish((s) => s.lang);
  const ps = prizeStructure(buyIn, players);
  if (!ps) return null;
  return (
    <div className={`p2p-prize-structure${compact ? ' p2p-prize-structure--compact' : ''}`} data-testid="p2p-prize-structure">
      <h3 className="online-h3">{L(lang, 'Dotation', 'Prize pool')}</h3>
      <p className="online-text" data-testid="p2p-prize-pool">
        {L(lang, 'Dotation totale', 'Total prize pool')} : {jt(ps.pool)}{' '}
        <span className="online-muted">({jt(ps.buyIn)} × {ps.players} {L(lang, ps.players > 1 ? 'joueurs' : 'joueur', ps.players > 1 ? 'players' : 'player')})</span>
      </p>
      {ps.winnerTakesAll ? (
        <p className="online-muted" data-testid="p2p-prize-winner-takes">
          {L(lang, 'Le gagnant rafle tout', 'Winner takes all')} : {jt(ps.pool)}
        </p>
      ) : null}
      <ul className="p2p-prize-list">
        {ps.slices.map((s) => (
          <li key={s.place} data-testid={`p2p-prize-place-${s.place}`}>
            <span>{s.place === 1 ? '🥇' : s.place === 2 ? '🥈' : '🥉'} {L(lang, s.place === 1 ? '1er' : `${s.place}e`, s.place === 1 ? '1st' : `${s.place}nd`)}</span>
            <span>{s.percent} %</span>
            <strong>{jt(s.amount)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Panneau de partage : code court, lien direct et copie en un clic. */
export function ShareCode({ code }: { code: string }) {
  const lang = usePolish((s) => s.lang);
  const feedback = useCopyFeedback();
  const link =
    typeof window === 'undefined' || !code ? '' : joinShareLink(window.location.origin, window.location.pathname, code);
  // Lot 24 — lien spectateur : rejoindre la table sans siège ni jetons.
  const watchLink =
    typeof window === 'undefined' || !code ? '' : watchShareLink(window.location.origin, window.location.pathname, code);
  const copy = (value: string, kind: 'code' | 'link', el?: HTMLElement | null) => {
    if (!value) return;
    void feedback.copy(value, kind, copyAnchor(el));
  };
  const ok = feedback.state.status === 'ok';
  return (
    <div className="p2p-share" data-testid="p2p-share">
      <span className="online-eyebrow">{L(lang, 'Code de la table', 'Table code')}</span>
      <strong className="online-room__code" data-testid="p2p-room-code">{code || '------'}</strong>
      <div className="p2p-share__actions">
        <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-copy-code" disabled={!code} onClick={(e) => copy(code, 'code', e.currentTarget)}>
          {ok && feedback.state.kind === 'code' ? L(lang, 'Code copié ✓', 'Code copied ✓') : L(lang, 'Copier le code', 'Copy code')}
        </button>
        <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-copy-link" disabled={!link} onClick={(e) => copy(link, 'link', e.currentTarget)}>
          {ok && feedback.state.kind === 'link' ? L(lang, 'Lien copié ✓', 'Link copied ✓') : L(lang, 'Copier le lien', 'Copy link')}
        </button>
      </div>
      <CopyFeedback
        state={feedback.state}
        testId="p2p-share-fallback"
        floating
        onCopied={() => feedback.markOk(feedback.state.kind, feedback.state.value, feedback.state.anchor)}
        onClose={feedback.dismiss}
      />
      <label className="p2p-share__link-field">
        <span>{L(lang, 'Lien à envoyer à tes potes', 'Link to send to your friends')}</span>
        <input className="online-input p2p-share__link" readOnly value={link} data-testid="p2p-share-link" aria-label={L(lang, 'Lien de la table', 'Table link')} onFocus={(e) => e.currentTarget.select()} />
      </label>
      <div className="p2p-share__watch">
        <a
          className="btn btn--ghost btn--compact"
          data-testid="p2p-watch-link"
          href={watchLink || undefined}
          target="_blank"
          rel="noreferrer"
        >
          👀 {L(lang, 'Regarder cette table', 'Watch this table')}
        </a>
        <span className="online-muted">
          {L(lang, 'Lien spectateur (sans siège ni jetons) :', 'Spectator link (no seat, no chips):')}{' '}
          <code data-testid="p2p-watch-url">{watchLink}</code>
        </span>
      </div>
      <p className="online-muted">
        {L(lang, 'Le code à 6 caractères se tape dans « Rejoindre une salle ». Le lien ouvre la table directement.', 'The 6-character code goes into “Join a room”. The link opens the table directly.')}
      </p>
    </div>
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
  /** Lot 21 — émotes autorisées par l'hôte (réglage modifiable en cours de partie). */
  emotesEnabled?: boolean;
}

export function ChatBox({ title, messages, disabled, onSend, meId, emotesEnabled = true }: ChatBoxProps) {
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

  const last = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div className="online-chat">
      <div className="online-chat__head">
        <span>{title}</span>
        <button type="button" className="online-link" data-testid="p2p-quick-toggle" onClick={() => setShowQuick((v) => !v)} disabled={disabled}>
          {L(lang, 'Messages rapides', 'Quick messages')}
        </button>
      </div>
      {last && (
        <p className="online-chat__latest" data-testid="p2p-chat-latest">
          <span className="online-chat__from" style={{ color: avatarAccent(last.from.avatar) }}>
            {last.from.pseudo}
          </span>
          <span>{last.kind === 'emote' ? last.text : msg(lang, last.text)}</span>
        </p>
      )}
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
            <button key={q} type="button" className="online-chip" data-testid={`p2p-quick-${i}`} onClick={() => onSend({ quick: QUICK_MESSAGES[i] ?? q })} disabled={disabled}>
              {q}
            </button>
          ))}
          {emotesEnabled ? (
            <span className="online-chat__emotes">
              {EMOTES.map((e, i) => (
                <button key={e} type="button" className="online-emote" data-testid={`p2p-emote-${i}`} onClick={() => onSend({ emote: e })} disabled={disabled} aria-label={L(lang, `Émote ${e}`, `Emote ${e}`)}>
                  {e}
                </button>
              ))}
            </span>
          ) : (
            <span className="online-chat__emotes-off" data-testid="p2p-emotes-off">
              {L(lang, 'Émotes coupées par l’hôte.', 'Emotes turned off by the host.')}
            </span>
          )}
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
