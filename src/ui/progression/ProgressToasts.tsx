import { useEffect } from 'react';
import { useProfile } from '../../progression/profileStore';

/** Notifications de progression (succès, niveau, mission, récompense) — disparition automatique. */
export default function ProgressToasts() {
  const toasts = useProfile((s) => s.toasts);
  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) => window.setTimeout(() => useProfile.getState().dismissToast(t.id), 4800));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [toasts]);
  if (toasts.length === 0) return null;
  return (
    <div className="prog-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" className={`prog-toast prog-toast--${t.kind}`} onClick={() => useProfile.getState().dismissToast(t.id)}>
          <span aria-hidden="true">{t.icon}</span>
          <span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
