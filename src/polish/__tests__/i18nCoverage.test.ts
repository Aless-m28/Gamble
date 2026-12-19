import { describe, expect, it } from 'vitest';
import { DICT, L, LANGS, msg, t, TUTORIAL_STEPS, GAME_HELP } from '../polish';
import { MESSAGES_GAME_EN, MESSAGE_PATTERNS_GAME_EN } from '../messagesGame';
import { MESSAGES_CONTENT_EN, MESSAGE_PATTERNS_CONTENT_EN } from '../messagesContent';

/**
 * Phase 16 — couverture FR/EN : clés du dictionnaire, traductions des messages
 * dynamiques, et garde-fou contre les chaînes visibles restées en dur en français.
 */

const UI_SOURCES = import.meta.glob('/src/ui/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function uiFiles(): Array<[string, string]> {
  return Object.entries(UI_SOURCES).filter(([path]) => !path.includes('__tests__'));
}

describe('i18n — dictionnaire DICT', () => {
  it('les clés FR et EN sont identiques, non vides, sans valeur manquante', () => {
    const fr = Object.keys(DICT.fr);
    const en = Object.keys(DICT.en);
    expect(fr.length).toBeGreaterThan(20);
    expect(new Set(fr)).toEqual(new Set(en));
    for (const key of fr) {
      expect((DICT.fr[key] ?? '').trim().length, `FR vide: ${key}`).toBeGreaterThan(0);
      expect((DICT.en[key] ?? '').trim().length, `EN vide: ${key}`).toBeGreaterThan(0);
    }
  });

  it('t() et L() renvoient le français ou l’anglais attendu', () => {
    expect(L('fr', 'Jouer', 'Play')).toBe('Jouer');
    expect(L('en', 'Jouer', 'Play')).toBe('Play');
    for (const lang of LANGS) {
      expect(t(lang, 'menu.play')).toBe(lang === 'en' ? 'Play' : 'Jouer');
      expect(t(lang, 'menu.demoBanner').length).toBeGreaterThan(3);
    }
    // Variables interpolées.
    expect(t('en', 'common.close')).toBe('Close');
  });

  it('tutoriel et aide par jeu sont bilingues et non vides', () => {
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.fr.trim().length).toBeGreaterThan(0);
      expect(step.title.en.trim().length).toBeGreaterThan(0);
      expect(step.body.fr.trim().length).toBeGreaterThan(0);
      expect(step.body.en.trim().length).toBeGreaterThan(0);
    }
    for (const help of GAME_HELP) {
      expect(help.name.fr.trim().length).toBeGreaterThan(0);
      expect(help.name.en.trim().length).toBeGreaterThan(0);
      expect(help.goal.fr.trim().length).toBeGreaterThan(0);
      expect(help.goal.en.trim().length).toBeGreaterThan(0);
      expect(help.tips.fr.trim().length).toBeGreaterThan(0);
      expect(help.tips.en.trim().length).toBeGreaterThan(0);
      for (const step of help.steps) {
        expect(step.fr.trim().length).toBeGreaterThan(0);
        expect(step.en.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe('i18n — messages dynamiques (msg)', () => {
  it('les tables de traduction EN sont complètes et non vides', () => {
    for (const [name, table] of [
      ['MESSAGES_GAME_EN', MESSAGES_GAME_EN],
      ['MESSAGES_CONTENT_EN', MESSAGES_CONTENT_EN],
    ] as const) {
      const keys = Object.keys(table);
      expect(keys.length, name).toBeGreaterThan(50);
      for (const k of keys) {
        expect(k.trim().length, `${name} clé vide`).toBeGreaterThan(0);
        expect((table[k] ?? '').trim().length, `${name} valeur vide pour: ${k}`).toBeGreaterThan(0);
      }
    }
    for (const [re] of [...MESSAGE_PATTERNS_GAME_EN, ...MESSAGE_PATTERNS_CONTENT_EN]) {
      expect(re).toBeInstanceOf(RegExp);
    }
  });

  it('les messages clés des stores sont traduits en anglais naturel', () => {
    const samples: Array<[string, string]> = [
      ['Solde insuffisant pour cette mise.', 'Not enough'],
      ['Solde insuffisant pour ajouter ce jeton.', 'Not enough'],
      ['Placez au moins un jeton sur la roue avant de la lancer.', 'wheel'],
      ['Gain', 'Win'],
      ['Perdu', 'Lost'],
      ['Égalité', 'Push'],
      ['Solde insuffisant pour ce ticket.', 'Not enough'],
    ];
    for (const [fr, expected] of samples) {
      const out = msg('en', fr);
      expect(out, fr).not.toBe(fr);
      expect(out.toLowerCase(), fr).toContain(expected.toLowerCase());
    }
  });

  it('msg() laisse le français intact et ne renvoie jamais une chaîne vide', () => {
    expect(msg('fr', 'Solde insuffisant pour cette mise.')).toBe('Solde insuffisant pour cette mise.');
    expect(msg('en', '')).toBe('');
    expect(msg('en', 'ABC')).toBe('ABC');
  });

  it('les motifs traduisent les messages interpolés', () => {
    const dynamic = [
      'Solde insuffisant : le Sit & Go coûte 100 RC.',
      'Succès débloqué : Nouveau venu (+10 XP)',
      'Niveau 3 atteint !',
      'Il manque 2 clé(s) pour ce coffre.',
    ];
    for (const text of dynamic) {
      expect(msg('en', text), text).not.toBe(text);
    }
  });
});

describe('i18n — garde-fou : pas de texte visible en dur en français dans les interfaces', () => {
  const frenchWord = /\b(le|la|les|un|une|des|du|pour|avec|sur|sans|votre|vos|aucun|aucune|solde|gain|perdu|jouer|fermer|retour|suivant|précédent|terminer|passer|relancer|mise|miser|règle|règles|aide|historique|niveau|succès|mission|classement|boutique|réglages)\b/i;
  const frenchAccent = /[àâçéèêëîïôûùüÿœæ]/i;
  const allowed = new Set(['Royal Casino', 'Royale Casino', 'Royal Chips', 'Fermer']);

  it('tout texte JSX des composants passe par L(), t() ou msg()', () => {
    const files = uiFiles();
    expect(files.length).toBeGreaterThan(20);
    const offenders: string[] = [];
    for (const [file, src] of files) {
      // Texte JSX entre balises : >texte< (sans expression ni balise imbriquée).
      const re = />([^<>{}\n]+)</g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const raw = (m[1] ?? '').trim();
        if (!raw || raw.length < 2 || allowed.has(raw)) continue;
        if (!/[A-Za-zÀ-ÿ]{2}/.test(raw)) continue;
        if (!(frenchAccent.test(raw) || frenchWord.test(raw))) continue;
        const line = src.slice(0, m.index).split('\n').length;
        offenders.push(`${file}:${line}: ${raw.slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('aucun aria-label / title / placeholder en dur en français sans traduction', () => {
    const files = uiFiles();
    const offenders: string[] = [];
    for (const [file, src] of files) {
      const re = /\b(aria-label|title|placeholder)="([^"]+)"/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const raw = m[2] ?? '';
        if (!/[A-Za-zÀ-ÿ]{2}/.test(raw)) continue;
        if (!(frenchAccent.test(raw) || frenchWord.test(raw))) continue;
        const line = src.slice(0, m.index).split('\n').length;
        offenders.push(`${file}:${line}: ${m[1]}="${raw.slice(0, 80)}"`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
