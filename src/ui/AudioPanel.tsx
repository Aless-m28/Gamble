import { audio } from '../audio';
import { useAudioStore } from '../audio/audioStore';
import { DEFAULT_AUDIO_SETTINGS, type AudioSettings } from '../audio/settings';
import { useWallet } from '../economy/walletStore';

const ROWS: Array<{ key: keyof AudioSettings; label: string; icon: string }> = [
  { key: 'master', label: 'Volume général', icon: '🔊' },
  { key: 'music', label: 'Musique', icon: '🎵' },
  { key: 'effects', label: 'Effets', icon: '🎲' },
  { key: 'ambience', label: 'Ambiance des salles', icon: '🏛️' },
];

/** Réglages audio : coupure du son + quatre volumes séparés, persistés et appliqués en direct. */
export default function AudioPanel() {
  const settings = useAudioStore((s) => s.settings);
  const muted = useWallet((s) => s.muted);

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
          {muted ? '🔇 Son coupé' : '🔊 Son activé'}
        </button>
        <button type="button" className="btn btn--ghost audio-reset" onClick={reset}>
          Réinitialiser
        </button>
      </div>
      {ROWS.map((row) => (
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
        Le son démarre après votre première interaction (règle des navigateurs). Musique de machine à sous et ambiance de
        chaque salle sont synthétisées sur place : aucun fichier audio externe.
      </p>
    </div>
  );
}
