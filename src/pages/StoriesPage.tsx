import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark } from 'lucide-react';
import type { StoryCategory, StoryItem } from '../types';
import { useApp } from '../context/AppContext';

const CATEGORIES: Array<'ALL' | StoryCategory> = ['ALL', 'Prophètes', 'Compagnons', 'Histoire'];

export const StoriesPage: React.FC = () => {
  const { stories, isFavorited, toggleFavorite } = useApp();
  const [category, setCategory] = useState<'ALL' | StoryCategory>('ALL');
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);

  const published = useMemo(() => stories.filter((s) => s.status === 'published'), [stories]);
  const filtered = useMemo(
    () => (category === 'ALL' ? published : published.filter((s) => s.category === category)),
    [published, category],
  );

  if (activeStory) {
    const fav = isFavorited('story', activeStory.id);
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <button
            type="button"
            onClick={() => setActiveStory(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Toutes les histoires</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void toggleFavorite({
                kind: 'story',
                targetId: activeStory.id,
                title: activeStory.title,
                subtitle: `${activeStory.category} · ${activeStory.readTime}`,
                arabic: '',
                excerpt: activeStory.summary,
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
            {activeStory.category} · Lecture {activeStory.readTime}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[var(--text-primary)] leading-tight">
            {activeStory.title}
          </h1>
          <p className="text-base text-[var(--text-secondary)] leading-relaxed">
            {activeStory.summary}
          </p>
        </header>

        <div className="border-t border-[var(--border-hairline)] pt-8 space-y-5 text-base text-[var(--text-primary)] leading-[1.85] whitespace-pre-line">
          {activeStory.body}
        </div>

        <div className="py-6 border-y border-[var(--border-hairline)] space-y-1">
          <p className="text-xs uppercase tracking-[0.15em] text-[var(--accent-gold)] font-medium">
            Enseignement à retenir
          </p>
          <p className="font-display text-2xl text-[var(--text-primary)] leading-snug">
            {activeStory.lesson}
          </p>
        </div>

        <p className="text-xs text-[var(--text-muted)]">Source : {activeStory.sourceRef}</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Récits coraniques et Sira authentique
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Histoires édifiantes
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
          Les récits des prophètes, des compagnons et des épisodes marquants de l’histoire islamique, accompagnés de leurs leçons et références.
        </p>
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
            {cat === 'ALL' ? 'Toutes' : cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {filtered.map((story) => (
          <article
            key={story.id}
            className="border-t border-[var(--border-hairline)] pt-6 flex flex-col space-y-3"
          >
            <p className="text-xs text-[var(--text-muted)]">
              {story.category} · {story.readTime}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              {story.title}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed flex-1">
              {story.summary}
            </p>
            <p className="text-xs text-[var(--text-muted)]">{story.sourceRef}</p>
            <button
              type="button"
              onClick={() => setActiveStory(story)}
              className="pt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer self-start"
            >
              <span>Lire le récit</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>
        ))}
      </div>
    </div>
  );
};
