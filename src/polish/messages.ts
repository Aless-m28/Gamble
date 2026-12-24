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
/** Lot 24 — erreurs et messages de la table entre amis (bascule FR/EN). */
const ONLINE_EN: Record<string, string> = {
  'Vous n’êtes pas assis à cette table.': 'You are not seated at this table.',
  'Ce n’est pas votre tour.': 'It is not your turn.',
  'Ce siège est déjà connecté.': 'That seat is already connected.',
  'Ce siège est déjà occupé.': 'That seat is already taken.',
  'Ce siège est déjà réservé.': 'That seat is already reserved.',
  'Siège invalide.': 'Invalid seat.',
  'Cette session est terminée.': 'This session is over.',
  'La session est terminée.': 'The session is over.',
  'La partie a déjà commencé.': 'The game has already started.',
  'Seul l’hôte peut lancer la partie.': 'Only the host can start the game.',
  'L’hôte n’a pas encore lancé la partie.': 'The host has not started the game yet.',
  'Aucune main en cours.': 'No hand in progress.',
  'Aucune table active.': 'No active table.',
  'Action inconnue.': 'Unknown action.',
  'Action refusée par les règles.': 'Action refused by the rules.',
  'Banque de temps vide.': 'Time bank empty.',
  'Banque de temps épuisée.': 'Time bank used up.',
  'Ce n’est pas le moment d’utiliser la banque de temps.': 'Not the right time to use the time bank.',
  'Changement de siège impossible.': 'Seat change impossible.',
  'Le changement de siège est possible entre deux mains.': 'Seat change is possible between two hands.',
  'Le changement de siège est possible entre deux manches.': 'Seat change is possible between two rounds.',
  'Le choix du siège n’est possible qu’en salle d’attente.': 'Seat choice is only possible in the lobby.',
  'Joueur absent du registre de la table.': 'Player missing from the table registry.',
  'La partie n’est pas en cours.': 'The game is not in progress.',
  'Aucun réglage à modifier.': 'No setting to change.',
  'Les mises sont fermées.': 'Betting is closed.',
  'Mise déjà placée pour cette manche.': 'Bet already placed for this round.',
  'Jetons d’entraînement insuffisants.': 'Not enough practice chips.',
  'Jetons d’entraînement insuffisants pour doubler.': 'Not enough practice chips to double.',
  'Main terminée.': 'Hand over.',
  'Ce n’est pas le moment d’agir.': 'Not the right time to act.',
  'Double impossible sur cette main.': 'Double not possible on this hand.',
  'La main n’est pas encore terminée.': 'The hand is not over yet.',
  'La manche n’est pas encore terminée.': 'The round is not over yet.',
  'La recharge d’entraînement est automatique.': 'Practice refill is automatic.',
  'Vous êtes en pause. Revenez pour jouer.': 'You are sitting out. Come back to play.',
  'Aucune action attendue.': 'No action expected.',
  'Montant de relance invalide.': 'Invalid raise amount.',
  'Impossible de rejoindre la table.': 'Unable to join the table.',
  'Action refusée.': 'Action refused.',
  'Connexion à l’hôte indisponible.': 'Connection to the host unavailable.',
  'Code d’invitation illisible.': 'Unreadable invite code.',
  'Code d’invitation incomplet.': 'Incomplete invite code.',
  'Code d’invitation invalide.': 'Invalid invite code.',
  'Code d’invitation corrompu ou incomplet.': 'Corrupted or incomplete invite code.',
  'Code de salle invalide : 6 caractères (sans I, O, 0 ni 1).': 'Invalid room code: 6 characters (no I, O, 0 or 1).',
};
const EN: Record<string, string> = { ...MESSAGES_GAME_EN, ...MESSAGES_CONTENT_EN, ...ONLINE_EN };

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
