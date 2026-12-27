import React, { useEffect, useMemo, useState } from 'react';
import {
  BookCheck,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { AyahItem, CachedSurah, MemorizationProgressItem, MemorizationStatus } from '../types';
import { useApp } from '../context/AppContext';
import { fetchSurahDetail } from '../lib/islamicApi';
import {
  deleteCloudMemorization,
  fetchCloudMemorization,
  loadLocalMemorization,
  saveLocalMemorization,
  upsertCloudMemorization,
} from '../lib/userPracticeApi';
import {
  buildMemorizationId,
  computeMemorizationStats,
  computeNextReviewDate,
  getStatusLabel,
  isDueForReview,
  normalizeAyahRange,
  toDateKey,
} from '../utils/memorizationUtils';

export const MemorizationPage: React.FC = () => {
  const { surahCatalog, user, playAyahQueue, setRepeatAyah, showToast } = useApp();

  const [items, setItems] = useState<MemorizationProgressItem[]>(() => loadLocalMemorization());
  const [selectedSurah, setSelectedSurah] = useState<number>(112); // Al-Ikhlas (short classic start)
  const [surahData, setSurahData] = useState<CachedSurah | null>(null);
  const [loadingSurah, setLoadingSurah] = useState<boolean>(false);
  const [surahError, setSurahError] = useState<string | null>(null);

  const [startAyah, setStartAyah] = useState<number>(1);
  const [endAyah, setEndAyah] = useState<number>(4);
  const [goalReps, setGoalReps] = useState<number>(10);
  const [hideText, setHideText] = useState<boolean>(false);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [noteInput, setNoteInput] = useState<string>('');
  const [tab, setTab] = useState<'practice' | 'calendar'>('practice');

  // Sync from Firestore when signed in
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    let active = true;
    void fetchCloudMemorization().then((cloud) => {
      if (!active || cloud.length === 0) return;
      setItems((prev) => {
        const map = new Map<string, MemorizationProgressItem>();
        for (const it of prev) map.set(it.id, it);
        for (const it of cloud) {
          const existing = map.get(it.id);
          if (!existing || it.updatedAt >= existing.updatedAt) {
            map.set(it.id, it);
          }
        }
        const merged = Array.from(map.values()).sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        );
        saveLocalMemorization(merged);
        return merged;
      });
    });
    return () => {
      active = false;
    };
  }, [user]);

  // Load selected surah verses
  useEffect(() => {
    let active = true;
    setLoadingSurah(true);
    setSurahError(null);
    setRevealedKeys(new Set());
    void fetchSurahDetail(selectedSurah)
      .then((detail) => {
        if (!active) return;
        setSurahData(detail);
        const maxEnd = Math.min(detail.numberOfAyahs, 7);
        setStartAyah(1);
        setEndAyah(maxEnd);
      })
      .catch(() => {
        if (!active) return;
        setSurahData(null);
        setSurahError(
          'Impossible de charger cette sourate. Vérifiez votre connexion ou choisissez une sourate déjà enregistrée hors ligne.',
        );
      })
      .finally(() => {
        if (active) setLoadingSurah(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSurah]);

  const maxAyahs = surahData?.numberOfAyahs ?? 7;
  const safeRange = useMemo(
    () => normalizeAyahRange(startAyah, endAyah, maxAyahs),
    [startAyah, endAyah, maxAyahs],
  );

  const rangeVerses: AyahItem[] = useMemo(() => {
    if (!surahData) return [];
    return surahData.ayahs.filter(
      (a) => a.numberInSurah >= safeRange.startAyah && a.numberInSurah <= safeRange.endAyah,
    );
  }, [surahData, safeRange]);

  const activeId = buildMemorizationId(selectedSurah, safeRange.startAyah, safeRange.endAyah);
  const currentEntry = useMemo(
    () => items.find((i) => i.id === activeId) ?? null,
    [items, activeId],
  );

  useEffect(() => {
    setNoteInput(currentEntry?.note ?? '');
    if (currentEntry?.goalReps) setGoalReps(currentEntry.goalReps);
  }, [currentEntry?.id, currentEntry?.note, currentEntry?.goalReps]);

  const persistItem = (entry: MemorizationProgressItem) => {
    setItems((prev) => {
      const next = [entry, ...prev.filter((i) => i.id !== entry.id)];
      saveLocalMemorization(next);
      return next;
    });
    void upsertCloudMemorization(entry);
  };

  const handleSaveStatus = (status: MemorizationStatus, extraReps = 0) => {
    const surahName =
      surahData?.englishName ??
      surahCatalog.find((s) => s.number === selectedSurah)?.englishName ??
      `Sourate ${selectedSurah}`;
    const entry: MemorizationProgressItem = {
      id: activeId,
      surahNumber: selectedSurah,
      surahName,
      startAyah: safeRange.startAyah,
      endAyah: safeRange.endAyah,
      status,
      repetitions: (currentEntry?.repetitions ?? 0) + extraReps,
      goalReps: Math.max(1, Math.min(1000, goalReps)),
      nextReviewDate: computeNextReviewDate(status),
      note: noteInput.trim().slice(0, 500),
      updatedAt: new Date().toISOString(),
    };
    persistItem(entry);
    showToast(
      extraReps > 0
        ? `Répétition enregistrée (${entry.repetitions}/${entry.goalReps}).`
        : `Plage marquée « ${getStatusLabel(status)} ».`,
    );
  };

  const handleDeleteEntry = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.id !== id);
      saveLocalMemorization(next);
      return next;
    });
    void deleteCloudMemorization(id);
    showToast('Objectif de mémorisation supprimé.');
  };

  const toggleRevealAyah = (key: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const today = toDateKey();
  const stats = useMemo(() => computeMemorizationStats(items, today), [items, today]);
  const sortedCalendar = useMemo(
    () => [...items].sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate)),
    [items],
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-24 space-y-8">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-5">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Apprentissage progressif · Révision espacée
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
              Mémorisation du Coran
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
              Sélectionnez une sourate et une plage de versets, écoutez en boucle, masquez le texte arabe pour tester votre mémoire et planifiez vos révisions.
            </p>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {user?.emailVerified
              ? 'Synchronisé avec votre compte.'
              : 'Sauvegardé hors connexion sur cet appareil.'}
          </p>
        </div>
      </header>

      {/* Stats Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Statistiques de mémorisation">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Versets appris</p>
          <p className="text-2xl font-semibold tabular-nums text-[var(--brand-emerald)] mt-1">
            {stats.totalAyahsLearned}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Plages suivies</p>
          <p className="text-2xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
            {stats.totalSegments}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-muted)]">À réviser aujourd’hui</p>
          <p className="text-2xl font-semibold tabular-nums text-[var(--accent-gold)] mt-1">
            {stats.dueForReviewCount}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Répétitions totales</p>
          <p className="text-2xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
            {stats.totalRepetitions}
          </p>
        </div>
      </section>

      {/* Mode Tabs */}
      <div className="inline-flex p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] gap-1">
        <button
          type="button"
          onClick={() => setTab('practice')}
          className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
            tab === 'practice'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
              : 'text-[var(--text-secondary)] border border-transparent'
          }`}
        >
          Session d’apprentissage
        </button>
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
            tab === 'calendar'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
              : 'text-[var(--text-secondary)] border border-transparent'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Calendrier de révision ({items.length})</span>
        </button>
      </div>

      {tab === 'practice' ? (
        <div className="space-y-6">
          {/* Range Picker & Controls */}
          <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="sm:col-span-2 block space-y-1 text-xs text-[var(--text-muted)]">
                <span>Sourate</span>
                <select
                  aria-label="Choisir une sourate à mémoriser"
                  value={selectedSurah}
                  onChange={(e) => setSelectedSurah(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
                >
                  {(surahCatalog.length > 0
                    ? surahCatalog
                    : Array.from({ length: 114 }, (_, i) => ({
                        number: i + 1,
                        englishName: `Sourate ${i + 1}`,
                        name: '',
                        numberOfAyahs: 0,
                      }))
                  ).map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.englishName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs text-[var(--text-muted)]">
                <span>Du verset</span>
                <input
                  type="number"
                  min={1}
                  max={maxAyahs}
                  value={startAyah}
                  onChange={(e) => setStartAyah(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>

              <label className="block space-y-1 text-xs text-[var(--text-muted)]">
                <span>Au verset (max {maxAyahs})</span>
                <input
                  type="number"
                  min={safeRange.startAyah}
                  max={maxAyahs}
                  value={endAyah}
                  onChange={(e) => setEndAyah(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                disabled={rangeVerses.length === 0}
                onClick={() => {
                  setRepeatAyah(true);
                  playAyahQueue(rangeVerses, 0);
                  showToast('Lecture en boucle lancée pour la mémorisation.');
                }}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Écouter en boucle</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHideText((v) => !v);
                  setRevealedKeys(new Set());
                }}
                aria-pressed={hideText}
                data-testid="toggle-hide-memory-text"
                className={`min-h-[40px] px-4 inline-flex items-center gap-2 border text-sm font-medium cursor-pointer transition-colors ${
                  hideText
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
                }`}
              >
                {hideText ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                <span>{hideText ? 'Afficher tout le texte' : 'Masquer le texte (test)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTranslation((v) => !v)}
                aria-pressed={showTranslation}
                className="min-h-[40px] px-3 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Traduction : {showTranslation ? 'Oui' : 'Non'}
              </button>

              <button
                type="button"
                onClick={() => handleSaveStatus(currentEntry?.status ?? 'learning', 1)}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[var(--brand-emerald)] text-[var(--brand-emerald)] bg-[var(--bg-canvas)] text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+1 récitation ({currentEntry?.repetitions ?? 0}/{goalReps})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">Statut :</span>
                {(
                  [
                    { id: 'learning', label: 'En cours' },
                    { id: 'review', label: 'À revoir' },
                    { id: 'learned', label: 'Appris' },
                  ] as const
                ).map((st) => {
                  const active = currentEntry?.status === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSaveStatus(st.id, 0)}
                      aria-pressed={active}
                      className={`px-3 py-1.5 text-xs font-medium border cursor-pointer transition-colors ${
                        active
                          ? st.id === 'learned'
                            ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                            : 'bg-[var(--accent-gold)] text-[#0B0D0C] border-[var(--accent-gold)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <span>Objectif répétitions :</span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={goalReps}
                  onChange={(e) => setGoalReps(Math.max(1, Number(e.target.value) || 10))}
                  className="w-16 px-2 py-1 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs tabular-nums text-[var(--text-primary)]"
                />
              </label>
            </div>

            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              onBlur={() => {
                if (currentEntry && noteInput !== currentEntry.note) {
                  persistItem({ ...currentEntry, note: noteInput.slice(0, 500), updatedAt: new Date().toISOString() });
                }
              }}
              placeholder="Note personnelle (ex. attention à la liaison entre les versets 2 et 3)…"
              aria-label="Note personnelle de mémorisation"
              className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)]"
            />
          </section>

          {/* Verses List with Memory Hide/Reveal */}
          {loadingSurah ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              Chargement des versets…
            </div>
          ) : surahError ? (
            <div className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)] text-center">
              {surahError}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              {rangeVerses.map((ayah, idx) => {
                const key = `${ayah.surahNumber}:${ayah.numberInSurah}`;
                const masked = hideText && !revealedKeys.has(key);
                return (
                  <article key={ayah.number} className="py-6 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium tabular-nums text-[var(--accent-gold)]">
                        {ayah.surahFrenchName} · {key}
                      </span>
                      <div className="flex items-center gap-2">
                        {hideText && (
                          <button
                            type="button"
                            onClick={() => toggleRevealAyah(key)}
                            className="px-2.5 py-1 border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {masked ? 'Révéler' : 'Masquer'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => playAyahQueue(rangeVerses, idx)}
                          aria-label={`Écouter le verset ${ayah.numberInSurah}`}
                          className="p-2 text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] cursor-pointer"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p
                      dir="rtl"
                      className={`font-arabic text-2xl sm:text-3xl leading-[2.2] transition-all duration-200 ${
                        masked
                          ? 'blur-md select-none opacity-35 cursor-pointer'
                          : 'text-[var(--text-primary)]'
                      }`}
                      onClick={() => {
                        if (masked) toggleRevealAyah(key);
                      }}
                      title={masked ? 'Touchez pour révéler le verset' : undefined}
                    >
                      {ayah.arabic}
                    </p>

                    {showTranslation && (
                      <p
                        className={`text-sm text-[var(--text-secondary)] leading-relaxed ${
                          masked ? 'blur-sm select-none opacity-30' : ''
                        }`}
                      >
                        {ayah.french}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Revision Calendar / History */
        <section className="space-y-4">
          {sortedCalendar.length === 0 ? (
            <div className="py-12 px-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center space-y-2">
              <BookCheck className="w-8 h-8 text-[var(--accent-gold)] mx-auto" />
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Aucun objectif enregistré pour l’instant.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Ouvrez « Session d’apprentissage » et marquez votre première plage de versets.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {sortedCalendar.map((item) => {
                const due = isDueForReview(item, today);
                return (
                  <div
                    key={item.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.surahNumber}. {item.surahName} ({item.startAyah}–{item.endAyah})
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 ${
                            item.status === 'learned'
                              ? 'bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                              : item.status === 'review'
                                ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {getStatusLabel(item.status)}
                        </span>
                        {due && (
                          <span className="text-[11px] font-semibold text-[var(--accent-gold)]">
                            · Révision prévue
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        Répétitions : {item.repetitions} / {item.goalReps} · Prochaine révision :{' '}
                        {item.nextReviewDate || 'À planifier'}
                      </p>
                      {item.note && (
                        <p className="text-xs text-[var(--text-secondary)] italic">{item.note}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSurah(item.surahNumber);
                          setStartAyah(item.startAyah);
                          setEndAyah(item.endAyah);
                          setTab('practice');
                        }}
                        className="px-3 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
                      >
                        Reprendre
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          persistItem({
                            ...item,
                            status: 'learned',
                            nextReviewDate: computeNextReviewDate('learned'),
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        aria-label={`Marquer ${item.surahName} appris`}
                        className="p-2 text-[var(--brand-emerald)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        title="Marquer appris"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          persistItem({
                            ...item,
                            status: 'review',
                            nextReviewDate: computeNextReviewDate('review'),
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        aria-label={`Marquer ${item.surahName} à revoir`}
                        className="p-2 text-[var(--accent-gold)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        title="Marquer à revoir demain"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(item.id)}
                        aria-label={`Supprimer ${item.surahName}`}
                        className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
