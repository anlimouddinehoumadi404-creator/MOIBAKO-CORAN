import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import type { QuizCategory } from '../types';
import { useApp } from '../context/AppContext';
import { computeQuizScore } from '../utils/quizEngine';

const CATEGORIES: Array<'ALL' | QuizCategory> = ['ALL', 'Coran', 'Piliers', 'Prophètes', 'Sira'];

export const QuizPage: React.FC = () => {
  const { quizQuestions, quizResults, recordQuizResult } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | QuizCategory>('ALL');
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const pool = useMemo(() => {
    const published = quizQuestions.filter((q) => q.status === 'published');
    return selectedCategory === 'ALL'
      ? published
      : published.filter((q) => q.category === selectedCategory);
  }, [quizQuestions, selectedCategory]);

  const currentQuestion = pool[currentIndex] ?? null;
  const chosenIndex = currentQuestion ? answers[currentQuestion.id] : undefined;
  const result = computeQuizScore(pool, answers);

  const startQuiz = () => {
    if (pool.length === 0) return;
    setAnswers({});
    setCurrentIndex(0);
    setFinished(false);
    setStarted(true);
  };

  const handleSelectOption = (idx: number) => {
    if (!currentQuestion || chosenIndex !== undefined) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: idx }));
  };

  const handleNext = () => {
    if (currentIndex + 1 < pool.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      const finalScore = computeQuizScore(pool, answers);
      void recordQuizResult(
        selectedCategory === 'ALL' ? 'Général' : selectedCategory,
        finalScore.score,
        finalScore.total,
      );
      setFinished(true);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-10">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Auto-évaluation sourcée
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Quiz éducatifs
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)]">
          Chaque question est accompagnée d’une explication et de sa référence religieuse vérifiée.
        </p>
      </header>

      {!started ? (
        <div className="space-y-8">
          <div className="space-y-3">
            <p className="text-sm font-medium text-[var(--text-primary)]">Choisissez une thématique</p>
            <div className="flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] w-fit">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {cat === 'ALL' ? 'Toutes' : cat}
                </button>
              ))}
            </div>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {pool.length} question{pool.length > 1 ? 's' : ''} disponible{pool.length > 1 ? 's' : ''}
            </p>
          </div>

          <button
            type="button"
            disabled={pool.length === 0}
            onClick={startQuiz}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-40 cursor-pointer"
          >
            <span>Commencer le quiz</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {quizResults.length > 0 && (
            <section className="space-y-3 pt-6 border-t border-[var(--border-hairline)]">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                Vos derniers résultats
              </h2>
              <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                {quizResults.slice(0, 5).map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between text-sm">
                    <span className="text-[var(--text-primary)] font-medium">{r.category}</span>
                    <span className="tabular-nums text-[var(--brand-emerald)] font-semibold">
                      {r.score} / {r.total}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : finished ? (
        <div className="p-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-6 text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--accent-gold)] font-medium">
            Résultat final
          </p>
          <p className="font-display text-5xl sm:text-6xl font-semibold tabular-nums text-[var(--text-primary)]">
            {result.score} / {result.total}
          </p>
          <p className="text-base text-[var(--text-secondary)]">
            {result.percentage >= 80
              ? 'Excellente maîtrise. Continuez à consolider votre savoir.'
              : result.percentage >= 50
                ? 'Bon parcours. N’hésitez pas à relire les explications et les cours.'
                : 'Un bon début pour apprendre. Reprenez la série pour mémoriser les références.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={startQuiz}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recommencer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStarted(false);
                setFinished(false);
              }}
              className="px-5 py-2.5 border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Changer de thème
            </button>
          </div>
        </div>
      ) : currentQuestion ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
            <span>
              Question {currentIndex + 1} sur {pool.length}
            </span>
            <span>
              {currentQuestion.category} · {currentQuestion.difficulty}
            </span>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] leading-snug">
            {currentQuestion.question}
          </h2>

          <div className="space-y-3">
            {currentQuestion.options.map((option, idx) => {
              const isSelected = chosenIndex === idx;
              const isCorrect = idx === currentQuestion.correctIndex;
              let style =
                'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]';
              if (chosenIndex !== undefined) {
                if (isCorrect) {
                  style = 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--text-primary)]';
                } else if (isSelected) {
                  style = 'border-red-600/60 bg-red-600/10 text-[var(--text-primary)]';
                }
              }

              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleSelectOption(idx)}
                  disabled={chosenIndex !== undefined}
                  className={`w-full px-5 py-4 border text-left text-sm sm:text-base flex items-center justify-between gap-4 transition-colors cursor-pointer disabled:cursor-default ${style}`}
                >
                  <span>{option}</span>
                  {chosenIndex !== undefined && isCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-[var(--brand-emerald)] shrink-0" />
                  )}
                  {chosenIndex !== undefined && isSelected && !isCorrect && (
                    <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {chosenIndex !== undefined && (
            <div className="p-5 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {chosenIndex === currentQuestion.correctIndex ? 'Bonne réponse' : 'À retenir'}
              </p>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {currentQuestion.explanation}
              </p>
              <p className="text-xs text-[var(--text-muted)]">Source : {currentQuestion.sourceRef}</p>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={chosenIndex === undefined}
              onClick={handleNext}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium disabled:opacity-40 cursor-pointer"
            >
              <span>{currentIndex + 1 < pool.length ? 'Question suivante' : 'Voir le résultat'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
