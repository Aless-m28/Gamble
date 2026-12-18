import { useMemo, useState } from 'react';
import { SLOT_MACHINES } from '../data/hall';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { downloadObjectAsGLB } from '../three/utils/glbExport';

type ExportState = 'idle' | 'working' | 'done' | 'error';

export default function SlotInfoPanel() {
  const selectedId = useGameStore((s) => s.selectedMachineId);
  const def = useMemo(() => SLOT_MACHINES.find((m) => m.id === selectedId) ?? null, [selectedId]);
  const [exportState, setExportState] = useState<ExportState>('idle');

  const close = () => getCurrentGame()?.closePanelAndResume();

  const replay = () => {
    if (def) getCurrentGame()?.previewMachine(def.id);
  };

  const exportGlb = async () => {
    const machine = getCurrentGame()?.getMachineObject(def?.id ?? '');
    if (!machine || !def) return;
    setExportState('working');
    try {
      await downloadObjectAsGLB(machine, `royale-casino-${def.id}.glb`);
      setExportState('done');
    } catch (err) {
      console.error('Export GLB impossible', err);
      setExportState('error');
    }
  };

  if (!def) {
    return (
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal__card">
          <p className="modal__text">Machine introuvable.</p>
          <div className="modal__actions">
            <button type="button" className="btn btn--gold" onClick={close}>
              Fermer
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="slot-title">
      <div className="modal__card modal__card--wide">
        <p className="modal__eyebrow">Machine à sous · modèle 3D</p>
        <h2 id="slot-title" className="modal__title">
          {def.name}
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">
          Modèle 3D complet construit en meshes et matériaux PBR : armoire laquée, trois rouleaux cylindriques
          texturés, bandeau LED lumineux, pupitre à boutons, écran de crédits et levier chromé.
        </p>
        <p className="modal__note">
          Aperçu mécanique uniquement : les rouleaux tournent sans mise et sans gain. Le jeu complet (lignes de
          paiement, mises, gains, jackpots) sera ajouté à la phase suivante.
        </p>
        <div className="modal__actions modal__actions--row">
          <button type="button" className="btn btn--gold" onClick={replay}>
            Faire tourner les rouleaux
          </button>
          <button type="button" className="btn btn--ghost" onClick={exportGlb} disabled={exportState === 'working'}>
            {exportState === 'working'
              ? 'Export en cours…'
              : exportState === 'done'
                ? 'GLB téléchargé ✓'
                : 'Exporter en GLB'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={close}>
            Fermer
          </button>
        </div>
        {exportState === 'error' && (
          <p className="modal__error" role="alert">
            L’export GLB a échoué. Consultez la console du navigateur pour le détail.
          </p>
        )}
      </div>
    </div>
  );
}
