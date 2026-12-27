import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark } from 'lucide-react';
import type { CourseCategory, CourseItem } from '../types';
import { useApp } from '../context/AppContext';

const CATEGORIES: Array<'ALL' | CourseCategory> = ['ALL', 'Aqida', 'Coran', 'Fiqh', 'Sira', 'Éthique'];

export const CoursesPage: React.FC = () => {
  const { courses, navigate, isFavorited, toggleFavorite } = useApp();
  const [category, setCategory] = useState<'ALL' | CourseCategory>('ALL');
  const [activeCourse, setActiveCourse] = useState<CourseItem | null>(null);

  const published = useMemo(() => courses.filter((c) => c.status === 'published'), [courses]);
  const filtered = useMemo(
    () => (category === 'ALL' ? published : published.filter((c) => c.category === category)),
    [published, category],
  );

  if (activeCourse) {
    const fav = isFavorited('course', activeCourse.id);
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <button
            type="button"
            onClick={() => setActiveCourse(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tous les cours</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void toggleFavorite({
                kind: 'course',
                targetId: activeCourse.id,
                title: activeCourse.title,
                subtitle: `${activeCourse.category} · ${activeCourse.level} · ${activeCourse.duration}`,
                arabic: '',
                excerpt: activeCourse.summary,
              })
            }
            className="inline-flex items-center gap-2 px-3 py-1.5 border border-[var(--border-hairline)] text-sm font-medium cursor-pointer"
          >
            <Bookmark className={`w-4 h-4 ${fav ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]' : ''}`} />
            <span>{fav ? 'Enregistré' : 'Favori'}</span>
          </button>
        </div>

        <header className="space-y-3">
          <p className="text-xs text-[var(--text-muted)]">
            {activeCourse.category} · {activeCourse.level} · {activeCourse.duration}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[var(--text-primary)] leading-tight">
            {activeCourse.title}
          </h1>
          <p className="text-base text-[var(--text-secondary)] leading-relaxed">
            {activeCourse.summary}
          </p>
        </header>

        <div className="border-t border-[var(--border-hairline)] pt-8 space-y-5 text-base text-[var(--text-primary)] leading-[1.8] whitespace-pre-line">
          {activeCourse.body}
        </div>

        <footer className="border-t border-[var(--border-hairline)] pt-6 text-xs text-[var(--text-muted)]">
          Références : {activeCourse.sourceRef}
        </footer>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="space-y-4 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Bibliothèque éducative · Sources vérifiées
        </p>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
              Cours islamiques
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
              Des leçons structurées pour apprendre avec clarté les bases de la foi, du Coran, de la jurisprudence et de l’éthique.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('stories')}
              className="px-4 py-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium hover:border-[var(--brand-emerald)] cursor-pointer"
            >
              Histoires
            </button>
            <button
              type="button"
              onClick={() => navigate('guides')}
              className="px-4 py-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium hover:border-[var(--brand-emerald)] cursor-pointer"
            >
              Guides
            </button>
            <button
              type="button"
              onClick={() => navigate('quiz')}
              className="px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              Faire un quiz
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] w-fit">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              category === cat
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            {cat === 'ALL' ? 'Tous' : cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {filtered.map((course) => (
          <article
            key={course.id}
            className="border-t border-[var(--border-hairline)] pt-6 flex flex-col space-y-3"
          >
            <p className="text-xs text-[var(--text-muted)]">
              {course.category} · {course.level} · {course.duration}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              {course.title}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed flex-1">
              {course.summary}
            </p>
            <p className="text-xs text-[var(--text-muted)]">{course.sourceRef}</p>
            <button
              type="button"
              onClick={() => setActiveCourse(course)}
              className="pt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer self-start"
            >
              <span>Lire la leçon</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>
        ))}
      </div>
    </div>
  );
};
