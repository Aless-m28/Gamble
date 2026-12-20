import { useEffect, useState } from 'react';
import { perf, type PerfSnapshot } from '../game/perf/perfMonitor';
import { formatLoadProfile } from '../game/perf/loadProfile';
import { L, type Lang } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

const box: React.CSSProperties = {
  position: 'fixed',
  top: 72,
  left: 12,
  zIndex: 60,
  minWidth: 250,
  maxWidth: 330,
  padding: '10px 12px',
  borderRadius: 10,
  background: 'rgba(6, 8, 14, 0.86)',
  border: '1px solid rgba(212, 165, 58, 0.45)',
  color: '#f2ead6',
  fontFamily: "ui-monospace, 'Courier New', monospace",
  fontSize: 11,
  lineHeight: 1.45,
  pointerEvents: 'none',
  whiteSpace: 'pre-wrap',
};

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '—';
}

function fmtInt(n: number, lang: Lang): string {
  return Math.round(n).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR');
}

/** Panneau de diagnostic des performances (activé par ?perf=1 ou dans le menu Pause). */
export default function PerfOverlay() {
  const [snap, setSnap] = useState<PerfSnapshot | null>(null);
  const lang = usePolish((s) => s.lang);

  useEffect(() => {
    const update = () => setSnap(perf.snapshot());
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, []);

  if (!snap) return null;

  return (
    <div style={box} aria-label={L(lang, 'Diagnostic des performances', 'Performance diagnostics')}>
      <div style={{ color: '#ffd77a', fontWeight: 700, marginBottom: 4 }}>PERF · {snap.quality}</div>
      <div>
        FPS {fmt(snap.fps)} · frame {fmt(snap.frameAvgMs)} ms (p95 {fmt(snap.frameP95Ms)} · max {fmt(snap.frameMaxMs)})
      </div>
      <div>
        {L(lang, 'Pics', 'Spikes')} &gt;50 ms: {snap.spikes50} · &gt;100 ms: {snap.spikes100} · longtasks: {snap.longTasks}
      </div>
      <div>
        Draw calls {fmtInt(snap.calls, lang)} · triangles {fmtInt(snap.triangles, lang)}
      </div>
      <div>
        {L(lang, 'Géométries', 'Geometries')} {fmtInt(snap.memoryGeometries, lang)} · textures {fmtInt(snap.memoryTextures, lang)} · {L(lang, 'programmes', 'programs')} {snap.programs}
      </div>
      <div>{L(lang, 'Tas JS', 'JS heap')} {snap.heapMB === null ? 'n/a' : `${fmt(snap.heapMB)} ${L(lang, 'Mo', 'MB')}`}</div>
      <div>
        {L(lang, 'MAJ scène', 'Scene update')} {fmt(snap.updateMs, 2)} ms · {L(lang, 'rendu+post', 'render+post')} {fmt(snap.postMs, 2)} ms
      </div>
      <div>
        {L(lang, 'Salle', 'Room')}: {snap.room} · {snap.meshesInRoom} {L(lang, 'maillages', 'meshes')}
      </div>
      <div>{formatLoadProfile(snap.loadProfile)}</div>
      <div>
        {L(lang, 'Passage salle', 'Room switch')}: {fmt(snap.roomPrepMs, 2)} ms {L(lang, 'bloquant', 'blocking')} · {L(lang, 'fondu', 'fade')} {Math.round(snap.roomFadeMs)} ms ({snap.roomSwitchCount})
      </div>
      {snap.roomStats.length > 0 && (
        <div style={{ marginTop: 4, color: '#bfc7d6' }}>
          {snap.roomStats
            .slice()
            .sort((a, b) => b.calls - a.calls)
            .slice(0, 12)
            .map((r) => `${r.room}: ${r.calls} calls / ${fmtInt(r.triangles, lang)} tri / ${r.meshes} meshes`)
            .join('\n')}
        </div>
      )}
    </div>
  );
}
