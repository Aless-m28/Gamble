import { useState } from 'react';
import { audio } from '../audio';
import { useAudioStore } from '../audio/audioStore';
import { DEFAULT_AUDIO_SETTINGS, type AudioChannel, type AudioSettings } from '../audio/settings';
import { useWallet } from '../economy/walletStore';
import { L, type Lang } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { hapticsSupported, useHapticsStore } from '../haptics';

type AudioRow = {
  key: keyof AudioSettings;
  label: string;
  icon: string;
  /** Catégorie testable par le bouton « Tester » (le volume général n'a pas de son propre). */
  test: Exclude<AudioChannel, 'master'> | null;
};

/**
 * Lot 25 — réglages audio : muet global + volumes séparés (général, ambiance /
 * musique, effets des tables, voix / croupier, effets du casino), chacun avec
 * un bouton « Tester », persistés sur l'appareil et appliqués partout.
 */
export function audioPanelRows(lang: Lang): AudioRow[] {
  return [
    { key: 'master', label: L(lang, 'Volume général', 'Master volume'), icon: '🔊', test: null },
    { key: 'music', label: L(lang, 'Musique d’ambiance', 'Ambience music'), icon: '🎵', test: 'music' },
    { key: 'ambience', label: L(lang, 'Ambiance des salles', 'Room ambience'), icon: '🏛️', test: 'ambience' },
    { key: 'tables', label: L(lang, 'Effets des tables (cartes, jetons, bille)', 'Table effects (cards, chips, ball)'), icon: '🃏', test: 'tables' },
    { key: 'voice', label: L(lang, 'Voix / croupier', 'Voice / dealer'), icon: '🗣️', test: 'voice' },
    { key: 'effects', label: L(lang, 'Effets du casino', 'Casino effects'), icon: '🎲', test: 'effects' },
  ];
}

const TEST_LABELS: Record<Exclude<AudioChannel, 'master'>, { fr: string; en: string }> = {
  music: { fr: 'musique d’ambiance', en: 'ambience music' },
  ambience: { fr: 'ambiance de salle', en: 'room ambience' },
  tables: { fr: 'carte distribuée, jeton, bille de roulette', en: 'card dealt, chip, roulette ball' },
  voice: { fr: 'annonce du croupier', en: 'dealer announcement' },
  effects: { fr: 'effets du casino', en: 'casino effects' },
};

export default function AudioPanel() {
  const settings = useAudioStore((s) => s.settings);
  const muted = useWallet((s) => s.muted);
  const lang = usePolish((s) => s.lang);
  const hapticsOn = useHapticsStore((s) => s.enabled);
  const hapticsAvailable = hapticsSupported();
  const rows = audioPanelRows(lang);
  const [testStatus, setTestStatus] = useState<{ channel: Exclude<AudioChannel, 'master'>; result: 'played' | 'blocked' | 'muted' } | null>(null);

  const wake = () => audio.unlock();
  const toggleMute = () => {
    wake();
    const next = !muted;
    useWallet.getState().setMuted(next);
    if (!next && settings.master > 0) audio.click();
  };
  const change = (key: keyof AudioSettings, value: number) => {
    wake();
    useAudioStore.getState().setVolume(key, value / 100);
  };
  const reset = () => {
    wake();
    useAudioStore.getState().resetSettings();
    setTestStatus(null);
    audio.click();
  };
  const test = (channel: Exclude<AudioChannel, 'master'>) => {
    wake();
    const result = audio.testChannel(channel, lang);
    setTestStatus({ channel, result });
  };

  const statusText = () => {
    if (!testStatus) return '';
    const name = TEST_LABELS[testStatus.channel];
    const label = lang === 'fr' ? name.fr : name.en;
    if (testStatus.result === 'played') {
      return L(lang, `🔊 Test joué : ${label}.`, `🔊 Test played: ${label}.`);
    }
    if (testStatus.result === 'muted') {
      return L(lang, '🔇 Son coupé ou volume à zéro : remonte le curseur ou réactive le son.', '🔇 Sound is off or volume is zero: raise the slider or turn sound on.');
    }
    return L(lang, '⚠️ Le navigateur bloque l’audio : clique une fois dans la page puis réessaie.', '⚠️ The browser blocks audio: click once in the page, then try again.');
  };

  return (
    <div className="audio-panel" data-testid="audio-panel">
      <div className="audio-panel__head">
        <button
          type="button"
          className={`btn audio-mute${muted ? ' is-muted' : ''}`}
          aria-pressed={muted}
          data-testid="audio-mute"
          onClick={toggleMute}
        >
          {muted ? L(lang, '🔇 Son coupé', '🔇 Sound off') : L(lang, '🔊 Son activé', '🔊 Sound on')}
        </button>
        <button type="button" className="btn btn--ghost audio-reset" data-testid="audio-reset" onClick={reset}>
          {L(lang, 'Réinitialiser', 'Reset')}
        </button>
      </div>
      {rows.map((row) => (
        <div key={row.key} className={`audio-row audio-row--${row.key}${muted ? ' is-disabled' : ''}`} data-testid={`audio-row-${row.key}`}>
          <span className="audio-row__icon" aria-hidden="true">{row.icon}</span>
          <span className="audio-row__label" id={`audio-label-${row.key}`}>{row.label}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round((settings[row.key] ?? DEFAULT_AUDIO_SETTINGS[row.key]) * 100)}
            aria-label={row.label}
            data-testid={`audio-slider-${row.key}`}
            onChange={(e) => change(row.key, Number(e.target.value))}
            onPointerDown={wake}
          />
          <span className="audio-row__value">{Math.round((settings[row.key] ?? 0) * 100)} %</span>
          {row.test ? (
            <button
              type="button"
              className="btn btn--ghost audio-row__test"
              data-testid={`audio-test-${row.key}`}
              aria-label={L(lang, `Tester : ${row.label}`, `Test: ${row.label}`)}
              onClick={() => test(row.test!)}
            >
              ▶
            </button>
          ) : (
            <span className="audio-row__test-spacer" aria-hidden="true" />
          )}
        </div>
      ))}
      <button
        type="button"
        className={`btn audio-panel__haptics${hapticsOn ? ' is-on' : ''}`}
        data-testid="haptics-toggle"
        aria-pressed={hapticsOn}
        onClick={() => useHapticsStore.getState().toggle()}
      >
        {hapticsOn
          ? L(lang, '📳 Retour haptique : activé', '📳 Haptic feedback: on')
          : L(lang, '📳 Retour haptique : désactivé', '📳 Haptic feedback: off')}
      </button>
      <p className="audio-panel__haptics-hint">
        {hapticsAvailable
          ? L(lang, 'Vibrations courtes du téléphone : mise (20 ms), cartes (30 ms), gain (2 impulsions), jackpot (motif long).', 'Short phone vibrations: bet (20 ms), cards (30 ms), win (2 pulses), jackpot (long pattern).')
          : L(lang, 'Cet appareil ne propose pas de retour haptique (navigator.vibrate absent).', 'This device has no haptic feedback (navigator.vibrate missing).')}
      </p>
      <p className="audio-panel__status" role="status" data-testid="audio-test-status">
        {statusText()}
      </p>
      <p className="audio-panel__hint">
        {L(lang,
          'Le son démarre après votre première interaction (règle des navigateurs). Les volumes sont mémorisés sur cet appareil et s’appliquent au hall, aux salles, aux tables solo et aux tables entre amis. Tous les sons sont synthétisés sur place : aucun fichier audio externe.',
          'Sound starts after your first interaction (browser rule). Volumes are saved on this device and apply to the hall, rooms, solo tables and friends tables. All sounds are synthesized on the fly: no external audio files.')}
      </p>
    </div>
  );
}
