import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../../game/store';
import { useBankBalance } from '../../economy/bank';
import {
  CAREER_CHAPTERS,
  CAREER_STAFF,
  PRESTIGE_CHAPTERS_REQUIRED,
  PRESTIGE_LEVEL_REQUIRED,
  careerProgress,
  isPrestigeUnlocked,
} from '../../games/phase20/career';
import { CAREER_SEASONS, seasonForChapter } from '../../games/phase20/careerSeasons';
import { useCareerStore } from '../../games/phase20/careerStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/**
 * Phase 20 — Page Carrière : mode solo « Devenir un habitué ».
 * Lot 31 — sections repliables par saison (saison en cours ouverte, les autres
 * fermées avec un résumé d'une ligne), statistiques secondaires repliées et
 * pied d'actions fixe sous le corps défilant.
 */
export default function CareerPanel() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const metrics = useCareerStore((s) => s.metrics);
  const completed = useCareerStore((s) => s.completed);
  const activeIndex = useCareerStore((s) => s.activeIndex);
  const baseline = useCareerStore((s) => s.baseline);
  const replayId = useCareerStore((s) => s.replayId);
  const replayBaseline = useCareerStore((s) => s.replayBaseline);
  const replayDone = useCareerStore((s) => s.replayDone);
  const replays = useCareerStore((s) => s.replays);

  const level = metrics.level;
  const unlocked = isPrestigeUnlocked(level, completed.length);
  const totalRc = useMemo(() => CAREER_CHAPTERS.reduce((sum, c) => sum + c.reward.rc, 0), []);
  const totalItems = useMemo(() => CAREER_CHAPTERS.filter((c) => c.reward.itemId).length, []);
  const replayDef = replayId ? CAREER_CHAPTERS.find((c) => c.id === replayId) ?? null : null;
  const activeDef = CAREER_CHAPTERS[activeIndex] ?? CAREER_CHAPTERS[0]!;
  const activeIsReplay = replayId === activeDef.id;
  const activeTitle = lang === 'en' ? activeDef.titleEn : activeDef.titleFr;
  const activeSeason = seasonForChapter(activeDef.number);
  const [openSeasons, setOpenSeasons] = useState<Set<string>>(() => new Set([activeSeason.id]));

  useEffect(() => {
    setOpenSeasons((prev) => (prev.has(activeSeason.id) ? prev : new Set(prev).add(activeSeason.id)));
  }, [activeSeason.id]);

  const toggleSeason = (id: string) => {
    setOpenSeasons((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const continueToActive = () => {
    setOpenSeasons((prev) => (prev.has(activeSeason.id) ? prev : new Set(prev).add(activeSeason.id)));
    window.setTimeout(() => {
      document.querySelector('[data-p20-active="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  return (
    <div className="modal p20-modal" role="dialog" aria-modal="true" aria-labelledby="career-title">
      <div className="modal__card p19-card p20-card">
        <header className="p19-head p20-head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Carrière solo · Saisons 1 à 8', 'Solo career · Seasons 1 to 8')}</p>
            <h2 id="career-title" className="modal__title p20-title">
              {L(lang, 'Devenir une légende', 'Become a legend')}
            </h2>
            <p className="p19-sub">
              {L(lang,
                'Quatre-vingts chapitres en huit saisons : objectifs concrets, récompenses en Royal Chips virtuels et cosmétiques. Seule la saison en cours est ouverte ; touchez une autre saison pour la déplier.',
                'Eighty chapters across eight seasons: concrete goals, virtual Royal Chips rewards and cosmetics. Only the current season is open; tap another season to expand it.')}
            </p>
          </div>
          <div className="p20-head__right">
            <span className="p19-badge" title={L(lang, 'Solde Royal Chips (virtuel)', 'Royal Chips balance (virtual)')}>
              🪙 {balance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC
            </span>
            <span className="p19-badge">
              ⭐ {L(lang, 'Niveau', 'Level')} {level}
            </span>
            <button
              type="button"
              className="prog-close"
              aria-label={L(lang, 'Fermer', 'Close')}
              onClick={() => useGameStore.getState().closePanel()}
            >
              ✕
            </button>
          </div>
        </header>

        <div className="p19-body p20-body">
          <section className="p19-section p20-summary">
            <div className="p20-summary__stats">
              <div className="p20-stat">
                <span className="p20-stat__value">{completed.length}/{CAREER_CHAPTERS.length}</span>
                <span className="p20-stat__label">{L(lang, 'Chapitres terminés', 'Chapters completed')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{level}</span>
                <span className="p20-stat__label">{L(lang, 'Niveau', 'Level')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{metrics.gamesPlayed}</span>
                <span className="p20-stat__label">{L(lang, 'Manches jouées', 'Rounds played')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{metrics.visitedRooms.length}</span>
                <span className="p20-stat__label">{L(lang, 'Salles visitées', 'Rooms visited')}</span>
              </div>
            </div>

            <details className="p20-more" data-testid="career-more-stats">
              <summary>{L(lang, 'Statistiques détaillées', 'Detailed statistics')}</summary>
              <div className="p20-summary__stats p20-summary__stats--more">
                <div className="p20-stat">
                  <span className="p20-stat__value">{metrics.blackjackNetWon} RC</span>
                  <span className="p20-stat__label">{L(lang, 'Gains nets blackjack', 'Blackjack net winnings')}</span>
                </div>
                <div className="p20-stat">
                  <span className="p20-stat__value">{metrics.bestRouletteSessionProfit} RC</span>
                  <span className="p20-stat__label">{L(lang, 'Meilleure session roulette', 'Best roulette session')}</span>
                </div>
                <div className="p20-stat">
                  <span className="p20-stat__value">{metrics.prestigeRounds}</span>
                  <span className="p20-stat__label">{L(lang, 'Manches Prestige', 'Prestige rounds')}</span>
                </div>
                <div className="p20-stat">
                  <span className="p20-stat__value">{replays}</span>
                  <span className="p20-stat__label">{L(lang, 'Chapitres rejoués', 'Chapters replayed')}</span>
                </div>
                <div className="p20-stat">
                  <span className="p20-stat__value">{metrics.baccaratWins}</span>
                  <span className="p20-stat__label">{L(lang, 'Mains gagnées au baccara', 'Baccarat hands won')}</span>
                </div>
                <div className="p20-stat">
                  <span className="p20-stat__value">{metrics.crapsWins}</span>
                  <span className="p20-stat__label">{L(lang, 'Lancers gagnés au craps', 'Craps rolls won')}</span>
                </div>
                <div className="p20-stat">
                  <span className="p20-stat__value">{metrics.wheelSpins}</span>
                  <span className="p20-stat__label">{L(lang, 'Tours de la Roue de la Fortune', 'Wheel of Fortune spins')}</span>
                </div>
              </div>
            </details>

            <div className="p20-prestige">
              <div>
                <h4>
                  🔐 {L(lang, 'Salle Prestige', 'Prestige Room')} —{' '}
                  {unlocked
                    ? L(lang, 'déverrouillée', 'unlocked')
                    : L(lang, 'verrouillée', 'locked')}
                </h4>
                <p className="p19-sub">
                  {unlocked
                    ? L(lang,
                        'Accès ouvert : plan du casino → Salle Prestige, ou porte au sud de l’Avenue Royale.',
                        'Access open: casino map → Prestige Room, or the door on the south side of the Royal Avenue.')
                    : L(lang,
                        `Accès au niveau ${PRESTIGE_LEVEL_REQUIRED} ou après ${PRESTIGE_CHAPTERS_REQUIRED} chapitres de carrière (actuellement niveau ${level}, ${completed.length} chapitre${completed.length > 1 ? 's' : ''}).`,
                        `Access at level ${PRESTIGE_LEVEL_REQUIRED} or after ${PRESTIGE_CHAPTERS_REQUIRED} career chapters (currently level ${level}, ${completed.length} chapter${completed.length > 1 ? 's' : ''}).`)}
                </p>
              </div>
              <span className={`p20-lock${unlocked ? ' is-open' : ''}`}>
                {unlocked ? L(lang, 'Ouverte', 'Open') : L(lang, 'Niveau 5 · 2 chapitres', 'Level 5 · 2 chapters')}
              </span>
            </div>
            <p className="p19-sub">
              {L(lang,
                `Récompenses totales de carrière : ${totalRc.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC virtuels et ${totalItems} cosmétiques (dont titre, cadre et émotes de légende). Aucun achat réel.`,
                `Total career rewards: ${totalRc.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} virtual RC and ${totalItems} cosmetics (including legend title, frame and emotes). No real purchases.`)}
            </p>
            <div className="p20-continue-row">
              <button type="button" className="btn btn--gold p20-continue" data-testid="career-continue" onClick={continueToActive}>
                {activeIsReplay
                  ? L(lang, `Reprendre le rejeu · ${activeTitle}`, `Resume replay · ${activeTitle}`)
                  : L(lang, `Continuer · chapitre ${activeDef.number} : ${activeTitle}`, `Continue · chapter ${activeDef.number}: ${activeTitle}`)}
              </button>
            </div>
          </section>

          {replayDef && (
            <section className="p19-notice p20-replay-banner">
              <div>
                <strong>🔁 {L(lang, 'Chapitre en rejeu', 'Chapter replay')} : {lang === 'en' ? replayDef.titleEn : replayDef.titleFr}</strong>
                <p className="p19-sub">
                  {replayDone
                    ? L(lang, 'Objectif réussi une nouvelle fois — aucune récompense supplémentaire.', 'Goal achieved again — no extra reward.')
                    : L(lang, 'Réussissez à nouveau l’objectif pour valider le rejeu (sans nouvelle récompense).', 'Complete the goal again to validate the replay (no extra reward).')}
                </p>
              </div>
              <button type="button" className="btn btn--ghost" onClick={() => useCareerStore.getState().stopReplay()}>
                {L(lang, 'Arrêter le rejeu', 'Stop replay')}
              </button>
            </section>
          )}

          <div className="p20-seasons">
            {CAREER_SEASONS.map((season) => {
              const isOpen = openSeasons.has(season.id);
              const doneCount = season.chapters.filter((c) => completed.includes(c.id)).length;
              const activeHere = season.id === activeSeason.id;
              const nextChapter = season.chapters.find((c) => !completed.includes(c.id)) ?? null;
              const seasonTitle = lang === 'en' ? season.titleEn : season.titleFr;
              return (
                <section
                  key={season.id}
                  className={`p20-season${isOpen ? ' is-open' : ''}${activeHere ? ' is-active' : ''}`}
                  data-season={season.number}
                  data-open={isOpen ? 'true' : 'false'}
                >
                  <button
                    type="button"
                    className="p20-season__head"
                    aria-expanded={isOpen}
                    data-testid={`career-season-${season.number}`}
                    onClick={() => toggleSeason(season.id)}
                  >
                    <span className="p20-season__num">S{season.number}</span>
                    <span className="p20-season__title">{seasonTitle}</span>
                    <span className="p20-season__sum">
                      {doneCount}/{season.chapters.length}
                      {nextChapter
                        ? ` · ${L(lang, 'Ch.', 'Ch.')} ${nextChapter.number}`
                        : ` · ${L(lang, 'Terminé', 'Done')}`}
                    </span>
                    <span className="p20-season__chev" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                  </button>

                  {isOpen && (
                    <div className="p20-season__body">
                      <div className="p20-chapters">
                        {season.chapters.map((chapter) => {
                          const idx = CAREER_CHAPTERS.findIndex((c) => c.id === chapter.id);
                          const done = completed.includes(chapter.id);
                          const isActive = idx === activeIndex;
                          const isReplay = replayId === chapter.id;
                          const title = lang === 'en' ? chapter.titleEn : chapter.titleFr;
                          if (!isActive && !isReplay) {
                            return (
                              <div
                                key={chapter.id}
                                className={`p20-chapter-row${done ? ' is-done' : ' is-locked'}`}
                                data-chapter={chapter.number}
                              >
                                <span className="p20-chapter__num">{done ? '✓' : chapter.number}</span>
                                <span className="p20-chapter-row__title">{title}</span>
                                <span className={`p20-chapter__state${done ? ' is-done' : ''}`}>
                                  {done ? L(lang, 'Terminé', 'Completed') : L(lang, 'Verrouillé', 'Locked')}
                                </span>
                                {done && (
                                  <button
                                    type="button"
                                    className="btn btn--ghost p20-row-replay"
                                    onClick={() => useCareerStore.getState().replayChapter(chapter.id)}
                                  >
                                    ↻ {L(lang, 'Rejouer', 'Replay')}
                                  </button>
                                )}
                              </div>
                            );
                          }
                          const staff = CAREER_STAFF[chapter.speaker];
                          const progress = isReplay
                            ? careerProgress(chapter, metrics, replayBaseline, true)
                            : done
                              ? { value: chapter.objective.target, target: chapter.objective.target, ratio: 1, done: true }
                              : careerProgress(chapter, metrics, baseline, true);
                          const pct = Math.round(Math.min(1, progress.ratio) * 100);
                          const scene = lang === 'en' ? chapter.sceneEn : chapter.sceneFr;
                          const objective = lang === 'en' ? chapter.objective.en : chapter.objective.fr;
                          const staffLabel = lang === 'en' ? staff.en : staff.fr;
                          const stateClass = done ? 'is-done' : isActive ? 'is-active' : 'is-locked';
                          return (
                            <article
                              key={chapter.id}
                              data-p20-active={isActive ? 'true' : undefined}
                              data-chapter={chapter.number}
                              className={`p20-chapter ${stateClass}${isReplay ? ' is-replay' : ''}`}
                              style={{ ['--chapter-accent' as string]: chapter.accent }}
                            >
                              <div className="p20-chapter__head">
                                <span className="p20-chapter__num">{done ? '✓' : chapter.number}</span>
                                <div className="p20-chapter__titles">
                                  <h3>{title}</h3>
                                  <span className="p20-chapter__staff">{staffLabel}</span>
                                </div>
                                <span className={`p20-chapter__state${done ? ' is-done' : ''}`}>
                                  {done
                                    ? L(lang, 'Terminé', 'Completed')
                                    : isActive
                                      ? L(lang, 'En cours', 'In progress')
                                      : L(lang, 'Verrouillé', 'Locked')}
                                </span>
                              </div>
                              {(isActive || done || isReplay) && <p className="p20-chapter__scene">« {scene} »</p>}
                              <div className="p20-chapter__goal">
                                <span>{objective}</span>
                                <strong>{Math.min(progress.value, progress.target).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} / {progress.target.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')}</strong>
                              </div>
                              <div className="p20-bar" aria-hidden="true">
                                <span style={{ width: `${pct}%`, background: chapter.accent }} />
                              </div>
                              <div className="p20-chapter__foot">
                                <span className="p19-badge">
                                  🎁 +{chapter.reward.rc.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC
                                  {chapter.reward.itemId ? ` · ${L(lang, 'cosmétique', 'cosmetic')}` : ''}
                                </span>
                                {done && (
                                  <button
                                    type="button"
                                    className="btn btn--ghost p20-replay-btn"
                                    disabled={isReplay && !replayDone}
                                    onClick={() => useCareerStore.getState().replayChapter(chapter.id)}
                                  >
                                    {isReplay
                                      ? replayDone
                                        ? L(lang, 'Rejouer à nouveau', 'Replay again')
                                        : L(lang, 'Rejeu en cours…', 'Replay running…')
                                      : L(lang, 'Rejouer le chapitre', 'Replay chapter')}
                                  </button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <div className="p20-actions">
          <button type="button" className="btn btn--gold p46d-secondary" onClick={() => useGameStore.getState().openPanel('league')}>
            {L(lang, '🏆 Ligue hebdo', '🏆 Weekly League')}
          </button>
          <button type="button" className="btn btn--gold p46d-secondary" onClick={() => useGameStore.getState().openPanel('map')}>
            {L(lang, '🗺️ Plan du casino', '🗺️ Casino map')}
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => useGameStore.getState().closePanel()}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
