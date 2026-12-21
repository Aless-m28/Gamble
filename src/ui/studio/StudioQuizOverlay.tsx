import { useEffect } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { QUIZ_ENTRY, QUIZ_JOKERS, QUIZ_JOKER_LABELS, quizOdds } from '../../games/studio/quiz';
import { currentQuestion } from '../../games/studio/quiz';
import { useQuizStore } from '../../games/studio/quizStore';

/** Phase 34 — Le Grand Quiz du Royal (overlay du Studio, chargé au clic). */
export default function StudioQuizOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        useQuizStore.getState().close();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const close = () => {
    useQuizStore.getState().close();
    onClose();
  };

  return (
    <div className="p34-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Le Grand Quiz du Royal', 'The Royal Grand Quiz')} data-testid="studio-quiz-overlay">
      <div className="p34-card p34-quiz-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'LE STUDIO · PLATEAU TÉLÉVISÉ · PHASE 34', 'THE STUDIO · TV SET · PHASE 34')}</p>
            <h2 className="p34-title">🎬 {L(lang, 'Le Grand Quiz du Royal', 'The Royal Grand Quiz')}</h2>
          </div>
          <button type="button" className="p34-btn p34-btn--ghost" onClick={close} data-testid="quiz-close">
            {L(lang, 'Quitter', 'Leave')}
          </button>
        </header>

        <div className="p34-quiz-meta">
          <span className="p34-pill p34-pill--gold">💰 {L(lang, 'Cagnotte', 'Jackpot')} : <strong>{formatChips(jackpot)} RC</strong></span>
          <span className="p34-pill">🎟️ {L(lang, 'Mise', 'Entry')} : {QUIZ_ENTRY} RC</span>
          <span className="p34-pill">📊 {L(lang, `RTP hors cagnotte ${(odds.rtpBase * 100).toFixed(1)} %`, `Base RTP ${(odds.rtpBase * 100).toFixed(1)}%`)}</span>
          <span className="p34-pill">🎯 {L(lang, `Sans-faute : 1 sur ${odds.oneInPerfect.toLocaleString('fr-FR')}`, `Perfect run: 1 in ${odds.oneInPerfect.toLocaleString('en-US')}`)}</span>
        </div>
        <p className="p34-sub">
          {L(lang,
            '10 questions tirées dans une banque de 120. Chaque bonne réponse paie 6 RC et verse 2 RC dans la cagnotte. 10/10 remporte la cagnotte entière. 3 jokers : 50/50, Public, Passer.',
            '10 questions drawn from a 120-question bank. Each correct answer pays 6 RC and adds 2 RC to the jackpot. 10/10 wins the whole jackpot. 3 jokers: 50/50, Audience, Skip.')}
          {' '}
          {L(lang, `Parties jouées : ${plays} · meilleur score : ${bestCorrect}/10.`, `Rounds played: ${plays} · best score: ${bestCorrect}/10.`)}
        </p>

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

        {notice && <p className="p34-notice" role="status">{notice}</p>}
        {!round && summary && (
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
        )}

        {!round && !summary && (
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
        )}

        {round && q && (
          <div className="p34-question" data-testid="quiz-question">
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
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
