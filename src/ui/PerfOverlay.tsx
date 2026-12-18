import { useEffect, useState } from 'react';
import { perf, type PerfSnapshot } from '../game/perf/perfMonitor';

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

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('fr-FR');
}

/** Panneau de diagnostic des performances (activé par ?perf=1 ou dans le menu Pause). */
export default function PerfOverlay() {
  const [snap, setSnap] = useState<PerfSnapshot | null>(null);

  useEffect(() => {
    const update = () => setSnap(perf.snapshot());
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, []);

  if (!snap) return null;

  return (
    <div style={box} aria-label="Diagnostic des performances">
      <div style={{ color: '#ffd77a', fontWeight: 700, marginBottom: 4 }}>PERF · {snap.quality}</div>
      <div>
        FPS {fmt(snap.fps)} · frame {fmt(snap.frameAvgMs)} ms (p95 {fmt(snap.frameP95Ms)} · max {fmt(snap.frameMaxMs)})
      </div>
      <div>
        Pics &gt;50 ms : {snap.spikes50} · &gt;100 ms : {snap.spikes100} · longtasks : {snap.longTasks}
      </div>
      <div>
        Draw calls {fmtInt(snap.calls)} · triangles {fmtInt(snap.triangles)}
      </div>
      <div>
        Géométries {fmtInt(snap.memoryGeometries)} · textures {fmtInt(snap.memoryTextures)} · programmes {snap.programs}
      </div>
      <div>Tas JS {snap.heapMB === null ? 'n/d' : `${fmt(snap.heapMB)} Mo`}</div>
      <div>
        MAJ scène {fmt(snap.updateMs, 2)} ms · rendu+post {fmt(snap.postMs, 2)} ms
      </div>
      <div>
        Salle : {snap.room} · {snap.meshesInRoom} maillages
      </div>
      {snap.roomStats.length > 0 && (
        <div style={{ marginTop: 4, color: '#bfc7d6' }}>
          {snap.roomStats
            .slice()
            .sort((a, b) => b.calls - a.calls)
            .slice(0, 12)
            .map((r) => `${r.room}: ${r.calls} calls / ${fmtInt(r.triangles)} tri / ${r.meshes} meshes`)
            .join('\n')}
        </div>
      )}
    </div>
  );
}
