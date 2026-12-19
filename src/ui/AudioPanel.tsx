import { audio } from '../audio';
import { useAudioStore } from '../audio/audioStore';
import { DEFAULT_AUDIO_SETTINGS, type AudioSettings } from '../audio/settings';
import { useWallet } from '../economy/walletStore';
import { L, type Lang } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

function audioRows(lang: Lang): Array<{ key: keyof AudioSettings; label: string; icon: string }> {
  return [
    { key: 'master', label: L(lang, 'Volume général', 'Master volume'), icon: '🔊' },
    { key: 'music', label: L(lang, 'Musique', 'Music'), icon: '🎵' },
    { key: 'effects', label: L(lang, 'Effets', 'Effects'), icon: '🎲' },
    { key: 'ambience', label: L(lang, 'Ambiance des salles', 'Room ambience'), icon: '🏛️' },
  ];
}

/** Réglages audio : coupure du son + quatre volumes séparés, persistés et appliqués en direct. */
export default function AudioPanel() {
  const settings = useAudioStore((s) => s.settings);
  const muted = useWallet((s) => s.muted);
  const lang = usePolish((s) => s.lang);
  const rows = audioRows(lang);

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
    audio.click();
  };

  return (
    <div className="audio-panel">
      <div className="audio-panel__head">
        <button
          type="button"
          className={`btn audio-mute${muted ? ' is-muted' : ''}`}
          aria-pressed={muted}
          onClick={toggleMute}
        >
          {muted ? L(lang, '🔇 Son coupé', '🔇 Sound off') : L(lang, '🔊 Son activé', '🔊 Sound on')}
        </button>
        <button type="button" className="btn btn--ghost audio-reset" onClick={reset}>
          {L(lang, 'Réinitialiser', 'Reset')}
        </button>
      </div>
      {rows.map((row) => (
        <label key={row.key} className={`audio-row${muted ? ' is-disabled' : ''}`}>
          <span className="audio-row__icon" aria-hidden="true">{row.icon}</span>
          <span className="audio-row__label">{row.label}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round((settings[row.key] ?? DEFAULT_AUDIO_SETTINGS[row.key]) * 100)}
            aria-label={row.label}
            onChange={(e) => change(row.key, Number(e.target.value))}
            onPointerDown={wake}
          />
          <span className="audio-row__value">{Math.round((settings[row.key] ?? 0) * 100)} %</span>
        </label>
      ))}
      <p className="audio-panel__hint">
        {L(lang,
          'Le son démarre après votre première interaction (règle des navigateurs). Musique de machine à sous et ambiance de chaque salle sont synthétisées sur place : aucun fichier audio externe.',
          'Sound starts after your first interaction (browser rule). Slot music and each room’s ambience are synthesized on the fly: no external audio files.')}
      </p>
    </div>
  );
}
