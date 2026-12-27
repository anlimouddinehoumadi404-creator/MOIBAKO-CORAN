import React, { useState } from 'react';
import { DAILY_PRAYERS_SUMMARY, RITUAL_GUIDES, type GuideSection } from '../data/guidesData';

export const GuidesPage: React.FC = () => {
  const [activeId, setActiveId] = useState<GuideSection['id']>('wudu');
  const activeGuide = RITUAL_GUIDES.find((g) => g.id === activeId) ?? RITUAL_GUIDES[0];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-10">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Pratique rituelle · Étapes vérifiées
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Guides de prière et d’ablutions
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
          Apprenez les gestes et paroles authentiques de la purification (Wudu, Tayammum, Ghusl) et de la prière quotidienne (Salat).
        </p>
      </header>

      {/* Guide Selector Tabs */}
      <div className="inline-flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
        {RITUAL_GUIDES.map((g) => {
          const tabLabels: Record<GuideSection['id'], string> = {
            wudu: 'Ablutions (Wudu)',
            tayammum: 'Tayammum',
            ghusl: 'Ghusl',
            salat: 'Prière (Salat)',
          };
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveId(g.id)}
              className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeId === g.id
                  ? 'bg-[var(--brand-emerald)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tabLabels[g.id]}
            </button>
          );
        })}
      </div>

      {/* Active Guide */}
      <article className="space-y-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
              {activeGuide.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{activeGuide.subtitle}</p>
            <p className="mt-2 text-xs text-[var(--text-muted)]">Source : {activeGuide.sourceRef}</p>
          </div>
          <span className="font-arabic text-4xl text-[var(--brand-emerald)]">
            {activeGuide.arabicTitle}
          </span>
        </div>

        <ol className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {activeGuide.steps.map((step) => (
            <li key={step.number} className="py-6 flex gap-5">
              <span className="w-9 h-9 shrink-0 border border-[var(--accent-gold)] flex items-center justify-center text-sm font-semibold tabular-nums text-[var(--accent-gold)]">
                {step.number}
              </span>
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold text-[var(--text-primary)] font-sans">
                    {step.title}
                  </h3>
                  <span className="text-xs text-[var(--text-muted)]">{step.statusLabel}</span>
                </div>
                {step.arabic && (
                  <p className="font-arabic text-2xl text-[var(--brand-emerald)] pt-1">
                    {step.arabic}
                  </p>
                )}
                {step.transliteration && (
                  <p className="text-xs italic text-[var(--text-muted)]">{step.transliteration}</p>
                )}
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {activeGuide.notes.length > 0 && (
          <div className="p-6 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] font-sans">
              Rappels utiles
            </h3>
            <ul className="space-y-1.5 text-sm text-[var(--text-secondary)] list-disc list-inside leading-relaxed">
              {activeGuide.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </article>

      {/* Summary table of the 5 daily prayers */}
      <section className="space-y-4 pt-4">
        <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
          Récapitulatif des cinq prières obligatoires
        </h2>
        <div className="overflow-x-auto border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">Prière</th>
                <th className="py-3 px-4 font-medium">Arabe</th>
                <th className="py-3 px-4 font-medium">Unités</th>
                <th className="py-3 px-4 font-medium">Récitation</th>
                <th className="py-3 px-4 font-medium">Période</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {DAILY_PRAYERS_SUMMARY.map((p) => (
                <tr key={p.name}>
                  <td className="py-3.5 px-4 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                    {p.name}
                  </td>
                  <td className="py-3.5 px-4 font-arabic text-lg text-[var(--brand-emerald)] whitespace-nowrap">
                    {p.arabic}
                  </td>
                  <td className="py-3.5 px-4 tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                    {p.rakats}
                  </td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                    {p.reading}
                  </td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] min-w-[220px]">
                    {p.period}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
