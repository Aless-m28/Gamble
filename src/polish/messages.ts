import type { Lang } from './polish';
import { MESSAGES_GAME_EN, MESSAGE_PATTERNS_GAME_EN } from './messagesGame';
import { MESSAGES_CONTENT_EN, MESSAGE_PATTERNS_CONTENT_EN } from './messagesContent';

/**
 * Traductions anglaises des messages dynamiques émis par les stores et moteurs
 * (notices, bandeaux de résultat, consignes, libellés de chargement).
 * `msg(lang, texte)` renvoie le texte tel quel en français, et sa traduction
 * anglaise en anglais (repli sur le texte d'origine si inconnu).
 */
const specificContent = MESSAGE_PATTERNS_CONTENT_EN.filter(([re]) => re.source !== '^(.*) — (.*)$');
const EN: Record<string, string> = { ...MESSAGES_GAME_EN, ...MESSAGES_CONTENT_EN };

/** Règles pour les messages interpolés (variables dans le texte). */
const PATTERNS: Array<[RegExp, string]> = [...MESSAGE_PATTERNS_GAME_EN, ...specificContent];

export function translateMessage(lang: Lang, text: string): string {
  if (lang !== 'en' || !text) return text;
  const direct = EN[text];
  if (direct !== undefined) return direct;
  for (const [re, rep] of PATTERNS) {
    if (re.test(text)) return text.replace(re, rep);
  }
  return text;
}

export function hasMessageTranslation(text: string): boolean {
  return EN[text] !== undefined || PATTERNS.some(([re]) => re.test(text));
}
