import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { useActiveProfile } from '../../progression/profileStore';
import {
  cacheWeightLabel, FONT_SIZES, formatBytesMo, GAME_HELP, L, perfBudget, resolvePerfTier, TUTORIAL_STEPS, type FontSize, type Lang, type PerfMode,
} from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { getCacheInfo, getPwaState, promptInstall, subscribePwa, type CacheInfo } from '../../pwa/registerSW';
import { isDevMode } from '../../config/devMode';

type TabId = 'install' | 'lang' | 'tutorial' | 'help' | 'demo' | 'perf';

interface PolishHubProps {
  onClose: () => void;
  initialTab?: TabId;
}

/** Hub « Réglages & aide » : PWA, langue, accessibilité, tutoriel, aide par jeu, mode démo, perf mobile. */
export default function PolishHub({ onClose, initialTab = 'install' }: PolishHubProps) {
  const lang = usePolish((s) => s.lang);
  const dev = isDevMode();
  const fontSize = usePolish((s) => s.fontSize);
  const motion = usePolish((s) => s.motion);
  const perfMode = usePolish((s) => s.perfMode);
  const tutorial = usePolish((s) => s.tutorial);
  const demo = usePolish((s) => s.demo);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [pwa, setPwa] = useState(getPwaState());
  const [cache, setCache] = useState<CacheInfo | null>(null);
  const [installMsg, setInstallMsg] = useState<string | null>(null);
  const [helpId, setHelpId] = useState('roulette');
  const [fps, setFps] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const playerName = useActiveProfile().name || 'Joueur';
  const tier = resolvePerfTier(perfMode, { mobile: typeof window !== 'undefined' && window.innerWidth < 820, cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 8, memoryGb: typeof navigator !== 'undefined' ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) : 8 });

  const refreshCache = useCallback(() => { void getCacheInfo().then(setCache); }, []);
  useEffect(() => {
    const un = subscribePwa(() => setPwa(getPwaState()));
    refreshCache();
    return un;
  }, [refreshCache]);
  // Échap ferme le hub ; focus initial sur la carte (accessibilité clavier).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    cardRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Compteur FPS (onglet Perf uniquement).
  useEffect(() => {
    if (tab !== 'perf') return;
    let raf = 0; let frames = 0; let last = performance.now();
    const loop = (now: number) => {
      frames += 1;
      if (now - last >= 500) { setFps(Math.round((frames * 1000) / (now - last))); frames = 0; last = now; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tab]);

  const tabs: Array<[TabId, string]> = [
    ['install', L(lang, '📲 Installer', '📲 Install')],
    ['lang', L(lang, '🌍 Langue & accès', '🌍 Language & access')],
    ['tutorial', L(lang, '🎓 Tutoriel', '🎓 Tutorial')],
    ['help', L(lang, '📖 Aide jeux', '📖 Game help')],
    ['demo', L(lang, '🧪 Mode démo', '🧪 Demo mode')],
    ['perf', L(lang, '⚡ Perf mobile', '⚡ Mobile perf')],
  ];
  const onInstall = async () => {
    audio.click();
    const res = await promptInstall();
    if (res === 'unavailable') setInstallMsg(L(lang, 'Installation directe indisponible : utilisez le menu du navigateur (« Installer l’application » ou « Ajouter à l’écran d’accueil »). Le service worker et le cache hors ligne fonctionnent quand même.', 'Direct install is unavailable: use the browser menu (“Install app” or “Add to Home screen”). The service worker and offline cache still work.'));
    else if (res === 'accepted') setInstallMsg(L(lang, 'Application installée. Elle s’ouvre désormais comme une app autonome.', 'App installed. It now opens as a standalone app.'));
    else setInstallMsg(L(lang, 'Installation annulée.', 'Install cancelled.'));
  };
  const step = TUTORIAL_STEPS[Math.min(TUTORIAL_STEPS.length - 1, tutorial.step)]!;
  const help = GAME_HELP.find((g) => g.id === helpId) ?? GAME_HELP[0]!;
  const lastStep = tutorial.step >= TUTORIAL_STEPS.length - 1;

  return (
    <div className="modal modal--polish" role="dialog" aria-modal="true" aria-labelledby="polish-title">
      <div className="modal__card modal__card--wide polish-card" ref={cardRef} tabIndex={-1}>
        <p className="modal__eyebrow">{L(lang, 'Royale Casino · Réglages & aide', 'Royale Casino · Settings & help')}</p>
        <h2 id="polish-title" className="modal__title">{L(lang, 'Réglages & aide', 'Settings & help')}</h2>
        <div className="modal__rule" aria-hidden="true" />
        <div className="polish-tabs" role="tablist" aria-label={L(lang, 'Sections du hub', 'Hub sections')}>
          {tabs.map(([id, label]) => (
            <button key={id} id={`polish-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`polish-panel-${id}`}
              className={`bonus-tab${tab === id ? ' is-active' : ''}`} onClick={() => { audio.click(); setTab(id); }}>
              {label}
            </button>
          ))}
        </div>

        <div className="polish-panel" id={`polish-panel-${tab}`} role="tabpanel" aria-labelledby={`polish-tab-${tab}`}>
          {tab === 'install' && (
            <section aria-label={L(lang, 'Application installable', 'Installable app')}>
              <p>{L(lang, 'Royale Casino est une PWA installable : elle se lance en plein écran et fonctionne hors ligne grâce au service worker, qui met en cache l’application, les 40 modèles 3D (GLB) et les assets.', 'Royale Casino is an installable PWA: it launches full-screen and works offline through the service worker, which caches the app, the 40 3D models (GLB) and the assets.')}</p>
              <ul className="polish-status">
                <li>{L(lang, 'Service worker', 'Service worker')} : <strong>{pwa.swReady ? L(lang, 'enregistré', 'registered') : L(lang, 'pas encore actif (build de production requis)', 'not active yet (production build required)')}</strong></li>
                <li>{L(lang, 'Contrôle de la page', 'Page control')} : <strong>{pwa.swControlled ? L(lang, 'oui (hors ligne prêt)', 'yes (offline ready)') : L(lang, 'non', 'no')}</strong></li>
                <li>{L(lang, 'Cache hors ligne', 'Offline cache')} : <strong>{cache ? `${cache.entries} ${L(lang, 'entrées', 'entries')} · ${cacheWeightLabel(cache.bytes)}` : '…'}</strong></li>
                <li>{L(lang, 'Réseau', 'Network')} : <strong>{pwa.offline ? L(lang, 'hors ligne (cache utilisé)', 'offline (cache in use)') : L(lang, 'en ligne', 'online')}</strong></li>
              </ul>
              <div className="modal__actions">
                <button type="button" className="btn btn--gold" onClick={() => void onInstall()} disabled={!pwa.canInstall}>{L(lang, '📲 Installer l’app', '📲 Install app')}</button>
                <button type="button" className="btn btn--ghost" onClick={refreshCache}>{L(lang, 'Actualiser le cache', 'Refresh cache')}</button>
              </div>
              {!pwa.canInstall && !installMsg && <p className="polish-hint">{L(lang, 'Le bouton d’installation native apparaît quand le navigateur le propose (Chrome / Edge / Android). Sinon, menu du navigateur → « Installer l’application ».', 'The native install button appears when the browser offers it (Chrome / Edge / Android). Otherwise use the browser menu → “Install app”.')}</p>}
              {installMsg && <p className="polish-hint" role="status">{installMsg}</p>}
            </section>
          )}

          {tab === 'lang' && (
            <section aria-label={L(lang, 'Langue et accessibilité', 'Language and accessibility')}>
              <div className="polish-row">
                <span>{L(lang, 'Langue de l’interface', 'Interface language')}</span>
                <div role="group" aria-label={L(lang, 'Langue', 'Language')} className="polish-choice">
                  {(['fr', 'en'] as Lang[]).map((l) => (
                    <button key={l} type="button" className={`btn btn--small ${lang === l ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={lang === l} onClick={() => { audio.click(); usePolish.getState().setLang(l); }}>
                      {l === 'fr' ? '🇫🇷 Français' : '🇬🇧 English'}
                    </button>
                  ))}
                </div>
              </div>
              <p className="polish-hint">{L(lang, 'Le français est la langue par défaut ; votre choix FR/EN est enregistré sur cet appareil et s’applique partout.', 'French is the default language; your FR/EN choice is saved on this device and applies everywhere.')}</p>
              <div className="polish-row">
                <span>{L(lang, 'Taille de police', 'Font size')}</span>
                <div role="group" aria-label={L(lang, 'Taille de police', 'Font size')} className="polish-choice">
                  {FONT_SIZES.map((s: FontSize) => (
                    <button key={s} type="button" className={`btn btn--small ${fontSize === s ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={fontSize === s} onClick={() => { audio.click(); usePolish.getState().setFontSize(s); }}>
                      {s === 'normal' ? L(lang, 'Normale', 'Normal') : s === 'large' ? L(lang, 'Grande', 'Large') : L(lang, 'Très grande', 'Extra large')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="polish-row">
                <span>{L(lang, 'Animations', 'Animations')}</span>
                <div role="group" aria-label={L(lang, 'Animations', 'Animations')} className="polish-choice">
                  <button type="button" className={`btn btn--small ${motion === 'auto' ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={motion === 'auto'} onClick={() => usePolish.getState().setMotion('auto')}>{L(lang, 'Automatique', 'Automatic')}</button>
                  <button type="button" className={`btn btn--small ${motion === 'reduce' ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={motion === 'reduce'} onClick={() => usePolish.getState().setMotion('reduce')}>{L(lang, 'Réduire (prefers-reduced-motion)', 'Reduce (prefers-reduced-motion)')}</button>
                </div>
              </div>
              <div className="polish-row polish-row--col">
                <span>{L(lang, 'Commandes clavier', 'Keyboard controls')}</span>
                <ul className="polish-keys">
                  <li><kbd>Tab</kbd> · <kbd>{L(lang, 'Entrée', 'Enter')}</kbd> · <kbd>{L(lang, 'Échap', 'Esc')}</kbd> : {L(lang, 'naviguer, valider, fermer', 'move, confirm, close')}</li>
                  <li><kbd>Espace</kbd> : {L(lang, 'lancer la bille, tourner, jouer', 'spin the ball, spin, play')}</li>
                  <li><kbd>T</kbd> · <kbd>V</kbd> : {L(lang, 'voyage rapide · vue au siège / dessus', 'fast travel · seat / top view')}</li>
                  <li><kbd>F</kbd> · <kbd>C</kbd> · <kbd>R</kbd> · <kbd>A</kbd> : {L(lang, 'poker — se coucher, suivre, relancer, tapis', 'poker — fold, call, raise, all-in')}</li>
                </ul>
              </div>
              <p className="polish-hint">{L(lang, 'Accessibilité : navigation clavier complète (Tab, Entrée, Échap), focus visible, rôles ARIA sur les onglets et dialogues, contrastes renforcés, textes alternatifs sur les icônes.', 'Accessibility: full keyboard navigation (Tab, Enter, Esc), visible focus, ARIA roles on tabs and dialogs, stronger contrast, alternative text on icons.')}</p>
            </section>
          )}

          {tab === 'tutorial' && (
            <section aria-label={L(lang, 'Tutoriel guidé', 'Guided tutorial')}>
              <div className="polish-steps" role="list">
                {TUTORIAL_STEPS.map((s, i) => (
                  <button key={s.id} type="button" role="listitem" className={`polish-step${i === tutorial.step ? ' is-current' : ''}${i < tutorial.step ? ' is-done' : ''}`} aria-current={i === tutorial.step ? 'step' : undefined} onClick={() => usePolish.setState({ tutorial: { ...tutorial, step: i } })}>
                    <span aria-hidden="true">{s.icon}</span> {i + 1}. {s.title[lang]}
                  </button>
                ))}
              </div>
              <div className="polish-step-card" role="region" aria-live="polite">
                <h3><span aria-hidden="true">{step.icon}</span> {step.title[lang]}</h3>
                <p>{step.body[lang]}</p>
                <p className="polish-hint">{L(lang, 'Étape', 'Step')} {tutorial.step + 1}/{TUTORIAL_STEPS.length}{tutorial.done ? L(lang, ' · parcours terminé', ' · tour completed') : ''}</p>
                <div className="modal__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => usePolish.getState().tutorialPrev()} disabled={tutorial.step === 0}>{L(lang, '← Précédent', '← Previous')}</button>
                  <button type="button" className="btn btn--gold" onClick={() => { audio.click(); usePolish.getState().tutorialNext(); }}>{lastStep ? L(lang, 'Terminer', 'Finish') : L(lang, 'Suivant →', 'Next →')}</button>
                  <button type="button" className="btn btn--ghost" onClick={() => usePolish.getState().tutorialRestart()}>{L(lang, 'Relancer', 'Restart')}</button>
                  {!tutorial.done && <button type="button" className="btn btn--ghost" onClick={() => usePolish.getState().tutorialSkip()}>{L(lang, 'Passer', 'Skip')}</button>}
                </div>
              </div>
            </section>
          )}

          {tab === 'help' && (
            <section aria-label={L(lang, 'Aide par jeu', 'Game help')}>
              <div className="polish-help__list" role="tablist" aria-label={L(lang, 'Choisir un jeu', 'Choose a game')}>
                {GAME_HELP.map((g) => (
                  <button key={g.id} type="button" role="tab" aria-selected={helpId === g.id} className={`bonus-tab${helpId === g.id ? ' is-active' : ''}`} onClick={() => setHelpId(g.id)}><span aria-hidden="true">{g.icon}</span> {g.name[lang]}</button>
                ))}
              </div>
              <article className="polish-help__card" role="tabpanel">
                <h3><span aria-hidden="true">{help.icon}</span> {help.name[lang]}</h3>
                <p><strong>{L(lang, 'But', 'Goal')} :</strong> {help.goal[lang]}</p>
                <ol>{help.steps.map((s, i) => <li key={i}>{s[lang]}</li>)}</ol>
                <p className="polish-hint"><strong>{L(lang, 'Astuce', 'Tip')} :</strong> {help.tips[lang]}</p>
              </article>
            </section>
          )}

          {tab === 'demo' && (
            <section aria-label={L(lang, 'Mode démo', 'Demo mode')}>
              <p>{L(lang, 'Le mode démo (visiteur) laisse tout essayer sans compte, avec un solde de démonstration séparé de 5 000 RC. Ce solde n’a aucune valeur réelle et n’entre pas dans les classements.', 'Demo (guest) mode lets you try everything without an account, with a separate 5,000 demo RC balance. It has no real value and does not count in leaderboards.')}</p>
              <div className={`polish-demo${demo.active ? ' is-on' : ''}`} role="status" aria-live="polite">
                <p><strong>{demo.active ? L(lang, 'Mode démo ACTIF', 'Demo mode ACTIVE') : L(lang, 'Mode compte complet', 'Full account mode')}</strong> · {playerName}</p>
                <p>{L(lang, 'Solde de démo', 'Demo balance')} : <strong>{demo.balance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC</strong> · {demo.rounds} {L(lang, 'tours de démo', 'demo rounds')}</p>
              </div>
              <div className="modal__actions">
                {!demo.active
                  ? <button type="button" className="btn btn--gold" onClick={() => { audio.click(); usePolish.getState().enterDemo(); }}>{L(lang, '🧪 Essayer en mode démo', '🧪 Try demo mode')}</button>
                  : <button type="button" className="btn btn--gold" onClick={() => { audio.click(); usePolish.getState().leaveDemo(); }}>{L(lang, 'Passer en compte complet', 'Switch to full account')}</button>}
                <button type="button" className="btn btn--ghost" onClick={() => usePolish.getState().demoCredit(1000)} disabled={!demo.active}>{L(lang, '+1 000 RC démo', '+1,000 demo RC')}</button>
                <button type="button" className="btn btn--ghost" onClick={() => usePolish.getState().demoReset()} disabled={!demo.active}>{L(lang, 'Réinitialiser le solde démo', 'Reset demo balance')}</button>
              </div>
              <p className="polish-hint">{L(lang, 'En mode démo, un bandeau permanent rappelle le solde de démonstration et vos gains n’apparaissent pas dans les classements de salle.', 'In demo mode a permanent banner reminds you of the demo balance, and your wins stay out of room leaderboards.')}</p>
            </section>
          )}

          {tab === 'perf' && (
            <section aria-label={L(lang, 'Performances mobiles', 'Mobile performance')}>
              <div className="polish-row">
                <span>{L(lang, 'Mode faible', 'Low-end mode')}</span>
                <div role="group" aria-label={L(lang, 'Mode de performance', 'Performance mode')} className="polish-choice">
                  {(['auto', 'min', 'low'] as PerfMode[]).map((m) => (
                    <button key={m} type="button" className={`btn btn--small ${perfMode === m ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={perfMode === m} onClick={() => { audio.click(); usePolish.getState().setPerfMode(m); }}>
                      {m === 'auto' ? L(lang, 'Auto', 'Auto') : m === 'min' ? 'Min' : L(lang, 'Basse', 'Low')}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="polish-status">
                <li>{L(lang, 'Palier actif', 'Active tier')} : <strong>{tier}</strong> · DPR {perfBudget(tier).dpr} · {L(lang, 'ombres', 'shadows')} {perfBudget(tier).shadows ? L(lang, 'on', 'on') : L(lang, 'off', 'off')} · {L(lang, 'particules', 'particles')} ×{perfBudget(tier).particleScale}</li>
                {dev && (
                  <>
                    <li>FPS : <strong>{fps}</strong> · {L(lang, 'GLB chargés à la demande', 'GLBs lazy-loaded')} : {perfBudget(tier).lazyGlb ? L(lang, 'oui', 'yes') : L(lang, 'non', 'no')}</li>
                    <li>{L(lang, 'Statistiques détaillées : ajoutez', 'Detailed stats: add')} <code>?perf=1</code> {L(lang, 'à l’URL (FPS, draw calls, triangles, mémoire).', 'to the URL (FPS, draw calls, triangles, memory).')}</li>
                  </>
                )}
              </ul>
              <p className="polish-hint">{L(lang, 'Le mode faible allège le hub bonus et les UI (animations coupées, flous retirés), réduit la résolution 3D et charge les modèles à la demande. Optimisé pour téléphone en 390×844 (portrait) et 844×390 (paysage).', 'Low-end mode lightens the bonus hub and UI (animations off, blurs removed), lowers 3D resolution and loads models on demand. Optimised for phones at 390×844 (portrait) and 844×390 (landscape).')}</p>
              <p className="polish-hint">{L(lang, 'Poids du cache hors ligne', 'Offline cache weight')} : <strong>{cache ? `${cacheWeightLabel(cache.bytes)} (${formatBytesMo(cache.bytes)})` : '…'}</strong></p>
            </section>
          )}
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>{L(lang, 'Fermer', 'Close')}</button>
        </div>
      </div>
    </div>
  );
}
