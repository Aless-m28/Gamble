/** Chat : messages libres filtrés, messages rapides et émotes. */

export const QUICK_MESSAGES = [
  'Bonne chance !',
  'Bien joué !',
  'Quelle main !',
  'Je tente ma chance.',
  'La banque saute !',
  'Rendez-vous au bar ?',
];

export const EMOTES = ['😀', '😂', '😮', '😎', '🤑', '😭', '👏', '🔥', '🍀', '🎲', '♠️', '♥️'];

export const CHAT_MAX_LENGTH = 140;
export const CHAT_MIN_INTERVAL_MS = 800;
export const CHAT_DUPLICATE_WINDOW_MS = 10000;

const INSULTS = [
  'connard', 'connasse', 'salaud', 'salope', 'pute', 'putain', 'merde', 'encule', 'enculé',
  'abruti', 'debile', 'débile', 'idiot', 'imbecile', 'imbécile', 'cretin', 'crétin', 'con',
  'fuck', 'shit', 'bitch', 'asshole', 'idiot', 'stupid', 'bastard', 'dick',
];

const INSULT_RE = new RegExp(`(^|[^a-zà-ÿ])(?:${INSULTS.join('|')})(?=$|[^a-zà-ÿ])`, 'i');
const CONTROL_RE = /[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g;
const URL_RE = /(https?:\/\/|www\.|\.com|\.fr|\.net|\.io)/i;

/**
 * Filtre un message texte. Renvoie { ok, text } ou { ok: false, error }.
 * Le message est tronqué à CHAT_MAX_LENGTH après nettoyage, jamais accepté vide.
 */
export function filterText(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Message invalide.' };
  const text = raw.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
  if (text.length === 0) return { ok: false, error: 'Message vide.' };
  if (text.length > CHAT_MAX_LENGTH) return { ok: false, error: `Message trop long (${CHAT_MAX_LENGTH} caractères maximum).` };
  if (URL_RE.test(text)) return { ok: false, error: 'Les liens ne sont pas autorisés dans le chat.' };
  if (INSULT_RE.test(text)) return { ok: false, error: 'Message refusé : restez courtois.' };
  return { ok: true, text };
}

/** Valide un message rapide ou une émote (listes fermées). */
export function filterQuick(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Message invalide.' };
  const text = raw.trim();
  if (QUICK_MESSAGES.includes(text) || EMOTES.includes(text)) return { ok: true, text, kind: EMOTES.includes(text) ? 'emote' : 'quick' };
  return { ok: false, error: 'Message rapide inconnu.' };
}

/** Anti-spam par joueur : délai minimal et doublons. */
export class ChatLimiter {
  constructor() {
    this.last = new Map();
  }
  /** Renvoie null si autorisé, sinon un message d'erreur. */
  check(playerId, text, now) {
    const prev = this.last.get(playerId);
    if (prev) {
      if (now - prev.at < CHAT_MIN_INTERVAL_MS) return 'Trop vite : patientez un instant avant de réécrire.';
      if (prev.text === text && now - prev.at < CHAT_DUPLICATE_WINDOW_MS) return 'Ne répétez pas le même message.';
    }
    this.last.set(playerId, { at: now, text });
    return null;
  }
  forget(playerId) {
    this.last.delete(playerId);
  }
}
