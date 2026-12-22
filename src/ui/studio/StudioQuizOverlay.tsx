import { useEffect, useRef } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { QUIZ_ENTRY, QUIZ_JOKERS, QUIZ_JOKER_LABELS, quizOdds } from '../../games/studio/quiz';
import { currentQuestion } from '../../games/studio/quiz';
import { useQuizStore } from '../../games/studio/quizStore';
import SpecialHud, { useSpecialView } from '../table/SpecialHud';
import { Table2DQuickActions } from '../table/TableQuickHelp';

/** Phase 34 — Le Grand Quiz du Royal (3D par défaut depuis la Phase 40, fenêtre 2D en option). */
export default function StudioQuizOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const [viewMode, toggleView] = useSpecialView();
  const round = useQuizStore((s) => s.round);
  const summary = useQuizStore((s) => s.summary);
  const notice = useQuizStore((s) => s.notice);
  const jackpot = useQuizStore((s) => s.jackpot);
  const hostLine = useQuizStore((s) => s.hostLine);
  const audienceLine = useQuizStore((s) => s.audienceLine);
  const reactionToken = useQuizStore((s) => s.reactionToken);
  const plays = useQuizStore((s) => s.plays);
  const bestCorrect = useQuizStore((s) => s.bestCorrect);
  const odds = quizOdds();
  const q = round ? currentQuestion(round) : null;

  const close = () => {
    useQuizStore.getState().close();
    onClose();
  };

  // Raccourcis clavier : Espace = commencer / suivante / rejouer, 1–4 = réponse A–D.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // Phase 40 : l'aide rapide ouverte garde la main (Échap la referme sans quitter la table).
    if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      useQuizStore.getState().close();
      onClose();
      return;
    }
    const el = e.target as HTMLElement | null;
    if (el && typeof el.closest === 'function' && el.closest('button') && (k === ' ' || k === 'enter')) return;
    const store = useQuizStore.getState();
    const r = store.round;
    const cur = r ? currentQuestion(r) : null;
    if (k === ' ' || k === 'enter') {
      e.preventDefault();
      audio.unlock();
      if (!r && !store.summary) store.start();
      else if (r && r.selected !== null) store.next();
      else if (!r && store.summary) store.start();
      return;
    }
    if (viewMode === '3d' && r && cur && r.selected === null) {
      const n = Number(k);
      if (Number.isInteger(n) && n >= 1 && n <= cur.choices.length && !r.eliminated.includes(n - 1)) {
        e.preventDefault();
        audio.unlock();
        audio.click();
        store.pick(n - 1);
      }
    }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  const meta = (
    <>
      <span className="p34-pill p34-pill--gold">💰 {L(lang, 'Cagnotte', 'Jackpot')} : <strong>{formatChips(jackpot)} RC</strong></span>
      <span className="p34-pill">🎟️ {L(lang, 'Mise', 'Entry')} : {QUIZ_ENTRY} RC</span>
      <span className="p34-pill">📊 {L(lang, `RTP hors cagnotte ${(odds.rtpBase * 100).toFixed(1)} %`, `Base RTP ${(odds.rtpBase * 100).toFixed(1)}%`)}</span>
      <span className="p34-pill">🎯 {L(lang, `Sans-faute : 1 sur ${odds.oneInPerfect.toLocaleString('fr-FR')}`, `Perfect run: 1 in ${odds.oneInPerfect.toLocaleString('en-US')}`)}</span>
    </>
  );

  const stageBlock = (
    <div className="p34-stage" key={reactionToken}>
      <div className="p34-host">
        <span className="p34-avatar" aria-hidden="true">🎤</span>
        <p><strong>{L(lang, 'Léo, animateur :', 'Léo, host:')}</strong> {hostLine}</p>
      </div>
      <div className="p34-audience">
        <span aria-hidden="true">👥</span>
        <p>{audienceLine}</p>
      </div>
    </div>
  );

  const noticeBlock = notice ? <p className="p34-notice" role="status">{notice}</p> : null;

  const resultBlock = !round && summary && (
    <div className="p34-result" data-testid="quiz-result">
      <h3>{summary.perfect ? L(lang, '🏆 Sans-faute ! Cagnotte remportée !', '🏆 Perfect run! Jackpot won!') : L(lang, 'Fin de la manche', 'Round over')}</h3>
      <p>
        {L(lang, `Bonnes réponses : ${summary.correct}/${summary.total}`, `Correct answers: ${summary.correct}/${summary.total}`)}
        {' · '}{L(lang, `Gains : ${formatChips(summary.totalWon)} RC`, `Winnings: ${formatChips(summary.totalWon)} RC`)}
        {summary.jackpot > 0 ? ` (${L(lang, 'dont cagnotte', 'incl. jackpot')} ${formatChips(summary.jackpot)} RC)` : ''}
      </p>
      <button type="button" className="p34-btn p34-btn--gold" onClick={() => useQuizStore.getState().start()} data-testid="quiz-replay">
        {L(lang, `Rejouer (${QUIZ_ENTRY} RC)`, `Play again (${QUIZ_ENTRY} RC)`)}
      </button>
    </div>
  );

  const startBlock = !round && !summary && (
    <div className="p34-start">
      <button
        type="button"
        className="p34-btn p34-btn--gold p34-btn--big"
        onClick={() => { audio.unlock(); useQuizStore.getState().start(); }}
        data-testid="quiz-start"
      >
        {L(lang, `🎙️ Commencer le Grand Quiz (${QUIZ_ENTRY} RC)`, `🎙️ Start the Grand Quiz (${QUIZ_ENTRY} RC)`)}
      </button>
    </div>
  );

  const questionBlock = round && q && (
    <div className="p34-question t40-quiz-q" data-testid="quiz-question">
      <div className="p34-progress">
        <span>{L(lang, `Question ${round.index + 1}/${round.questions.length}`, `Question ${round.index + 1}/${round.questions.length}`)}</span>
        <span className="p34-cat">{q.category}</span>
        <span>{L(lang, `Bonnes réponses : ${round.correct}`, `Correct: ${round.correct}`)}</span>
        <span>{L(lang, 'Série', 'Streak')} : {round.streak} 🔥</span>
      </div>
      <div className="p34-bar" aria-hidden="true"><i style={{ width: `${(round.index / round.questions.length) * 100}%` }} /></div>
      <h3 className="p34-qtext">{q.question}</h3>
      <div className="p34-choices">
        {q.choices.map((choice, i) => {
          const eliminated = round.eliminated.includes(i);
          const picked = round.selected === i;
          const reveal = round.selected !== null;
          const isAnswer = i === q.answer;
          const cls = `p34-choice${picked ? ' is-picked' : ''}${reveal && isAnswer ? ' is-correct' : ''}${reveal && picked && !isAnswer ? ' is-wrong' : ''}${eliminated ? ' is-eliminated' : ''}`;
          return (
            <button
              key={`${q.id}-${i}`}
              type="button"
              className={cls}
              disabled={round.selected !== null || eliminated}
              onClick={() => useQuizStore.getState().pick(i)}
              data-testid={`quiz-choice-${i}`}
            >
              <span className="p34-choice-letter">{String.fromCharCode(65 + i)}</span>
              <span>{choice}</span>
            </button>
          );
        })}
      </div>
      <div className="p34-jokers">
        {QUIZ_JOKERS.map((j) => (
          <button
            key={j}
            type="button"
            className={`p34-joker${round.jokers[j] ? ' is-used' : ''}`}
            disabled={round.jokers[j] || round.selected !== null}
            onClick={() => useQuizStore.getState().joker(j)}
            data-testid={`quiz-joker-${j}`}
          >
            {QUIZ_JOKER_LABELS[j].icon} {L(lang, QUIZ_JOKER_LABELS[j].fr, QUIZ_JOKER_LABELS[j].en)}
          </button>
        ))}
        {round.selected !== null && (
          <button type="button" className="p34-btn p34-btn--gold" onClick={() => useQuizStore.getState().next()} data-testid="quiz-next">
            {round.index >= round.questions.length - 1 ? L(lang, 'Voir le résultat', 'See result') : L(lang, 'Question suivante →', 'Next question →')}
            <kbd className="t3d__kbd">Espace</kbd>
          </button>
        )}
      </div>
    </div>
  );

  // ---------------------------------------------------------------- VUE 3D (défaut)
  if (viewMode === '3d') {
    return (
      <SpecialHud
        id="quiz"
        camKind="quiz"
        testId="studio-quiz-overlay"
        title={L(lang, 'Le Grand Quiz du Royal', 'The Royal Grand Quiz')}
        titleEn={L(lang, 'Le Grand Quiz du Royal', 'The Royal Grand Quiz')}
        icon="🎬"
        eyebrow={L(lang, 'LE STUDIO · PLATEAU TÉLÉVISÉ · VUE 3D', 'THE STUDIO · TV SET · 3D VIEW')}
        meta={meta}
        onClose={close}
        onToggle2D={toggleView}
        dock={(
          <p className="t3d__total t3d__total--center">
            {L(lang, `Parties jouées : ${plays} · meilleur score : ${bestCorrect}/10.`, `Rounds played: ${plays} · best score: ${bestCorrect}/10.`)}
          </p>
        )}
      >
        <div className="t40-quiz">
          <div className="t40-panel t40-panel--stage">
            {stageBlock}
            {noticeBlock}
          </div>
          <div className="t40-panel t40-panel--quiz">
            {resultBlock}
            {startBlock}
            {questionBlock}
            {!round && !summary && (
              <p className="p34-sub t40-quiz-rules">
                {L(lang,
                  '10 questions tirées dans une banque de 120. Chaque bonne réponse paie 6 RC et verse 2 RC dans la cagnotte. 10/10 remporte la cagnotte entière. 3 jokers : 50/50, Public, Passer.',
                  '10 questions drawn from a 120-question bank. Each correct answer pays 6 RC and adds 2 RC to the jackpot. 10/10 wins the whole jackpot. 3 jokers: 50/50, Audience, Skip.')}
              </p>
            )}
          </div>
        </div>
      </SpecialHud>
    );
  }

  // ---------------------------------------------------------------- VUE 2D (option)
  return (
    <div className="p34-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Le Grand Quiz du Royal', 'The Royal Grand Quiz')} data-testid="studio-quiz-overlay">
      <div className="p34-card p34-quiz-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'LE STUDIO · PLATEAU TÉLÉVISÉ · PHASE 34', 'THE STUDIO · TV SET · PHASE 34')}</p>
            <h2 className="p34-title">🎬 {L(lang, 'Le Grand Quiz du Royal', 'The Royal Grand Quiz')}</h2>
          </div>
          <Table2DQuickActions id="quiz" onToggleView={toggleView} onClose={close} closeTestId="quiz-close" />
        </header>

        <div className="p34-quiz-meta">{meta}</div>
        <p className="p34-sub">
          {L(lang,
            '10 questions tirées dans une banque de 120. Chaque bonne réponse paie 6 RC et verse 2 RC dans la cagnotte. 10/10 remporte la cagnotte entière. 3 jokers : 50/50, Public, Passer.',
            '10 questions drawn from a 120-question bank. Each correct answer pays 6 RC and adds 2 RC to the jackpot. 10/10 wins the whole jackpot. 3 jokers: 50/50, Audience, Skip.')}
          {' '}
          {L(lang, `Parties jouées : ${plays} · meilleur score : ${bestCorrect}/10.`, `Rounds played: ${plays} · best score: ${bestCorrect}/10.`)}
        </p>

        {stageBlock}
        {noticeBlock}
        {resultBlock}
        {startBlock}
        {questionBlock}
      </div>
    </div>
  );
}
