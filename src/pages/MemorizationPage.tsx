import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookCheck,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Mic,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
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
  buildMaskedArabicTokens,
  buildMemorizationId,
  computeDetailedMemorizationSummary,
  computeMemorizationStats,
  computeNextReviewDate,
  getStatusLabel,
  isDueForReview,
  normalizeAyahRange,
  toDateKey,
  TOTAL_QURAN_VERSES,
  type MemoryHideLevel,
} from '../utils/memorizationUtils';
import { VoiceRecorderPanel } from '../components/VoiceRecorderPanel';

type MemoryTab = 'practice' | 'progress' | 'recording';

export const MemorizationPage: React.FC = () => {
  const { surahCatalog, user, playAyahQueue, setRepeatAyah, navigate, showToast } = useApp();

  const [items, setItems] = useState<MemorizationProgressItem[]>(() => loadLocalMemorization());
  const [selectedSurah, setSelectedSurah] = useState<number>(112); // Al-Ikhlas (short classic start)
  const [surahData, setSurahData] = useState<CachedSurah | null>(null);
  const [loadingSurah, setLoadingSurah] = useState<boolean>(false);
  const [surahError, setSurahError] = useState<string | null>(null);

  const [startAyah, setStartAyah] = useState<number>(1);
  const [endAyah, setEndAyah] = useState<number>(4);
  const [goalReps, setGoalReps] = useState<number>(10);
  const [hideLevel, setHideLevel] = useState<MemoryHideLevel>('visible');
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [noteInput, setNoteInput] = useState<string>('');
  const [tab, setTab] = useState<MemoryTab>('practice');

  const ownerId = user?.uid ?? 'local';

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

  const surahName =
    surahData?.englishName ??
    surahCatalog.find((s) => s.number === selectedSurah)?.englishName ??
    `Sourate ${selectedSurah}`;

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

  const getSingleAyahEntry = (ayahNumber: number): MemorizationProgressItem | null => {
    const id = buildMemorizationId(selectedSurah, ayahNumber, ayahNumber);
    return items.find((i) => i.id === id) ?? null;
  };

  const isAyahMarkedLearned = (ayahNumber: number): boolean => {
    return items.some(
      (i) =>
        i.surahNumber === selectedSurah &&
        i.status === 'learned' &&
        ayahNumber >= i.startAyah &&
        ayahNumber <= i.endAyah,
    );
  };

  const handleToggleSingleAyahLearned = (ayahNumber: number) => {
    const singleId = buildMemorizationId(selectedSurah, ayahNumber, ayahNumber);
    const existingSingle = getSingleAyahEntry(ayahNumber);
    if (existingSingle?.status === 'learned') {
      handleDeleteEntry(singleId);
      return;
    }
    const entry: MemorizationProgressItem = {
      id: singleId,
      surahNumber: selectedSurah,
      surahName,
      startAyah: ayahNumber,
      endAyah: ayahNumber,
      status: 'learned',
      repetitions: (existingSingle?.repetitions ?? 0) + 1,
      goalReps: Math.max(1, Math.min(1000, goalReps)),
      nextReviewDate: computeNextReviewDate('learned'),
      note: '',
      updatedAt: new Date().toISOString(),
    };
    persistItem(entry);
    showToast(`Verset ${selectedSurah}:${ayahNumber} marqué comme mémorisé.`);
  };

  const handleDeleteEntry = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.id !== id);
      saveLocalMemorization(next);
      return next;
    });
    void deleteCloudMemorization(id);
    showToast('Marquage retiré.');
  };

  const toggleRevealAyah = (key: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const cycleHideLevel = () => {
    setRevealedKeys(new Set());
    setHideLevel((prev) =>
      prev === 'visible' ? 'partial' : prev === 'partial' ? 'hidden' : 'visible',
    );
  };

  const handleQuickMarkToggle = () => {
    if (currentEntry?.status === 'learned') {
      handleDeleteEntry(activeId);
    } else {
      handleSaveStatus('learned', 0);
    }
  };

  const handlePlayLoop = () => {
    if (rangeVerses.length === 0) return;
    setRepeatAyah(true);
    playAyahQueue(rangeVerses, 0);
    showToast('Lecture en boucle lancée pour la mémorisation.');
  };

  const today = toDateKey();
  const stats = useMemo(() => computeMemorizationStats(items, today), [items, today]);
  const summary = useMemo(
    () => computeDetailedMemorizationSummary(items, surahCatalog),
    [items, surahCatalog],
  );
  const sortedCalendar = useMemo(
    () => [...items].sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate)),
    [items],
  );

  const hideLevelLabel =
    hideLevel === 'visible'
      ? 'Texte complet'
      : hideLevel === 'partial'
        ? 'Mots masqués (indices)'
        : 'Versets masqués (test)';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-36 space-y-8">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-5">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Apprentissage progressif · Révision espacée · Voix privée
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
              Mémorisation du Coran
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
              Lisez, écoutez en boucle, masquez progressivement les mots ou les versets, marquez votre avancée et enregistrez votre récitation en toute confidentialité.
            </p>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {user?.emailVerified
              ? 'Progression synchronisée avec votre compte Firebase.'
              : 'Sauvegardé hors connexion sur cet appareil.'}
          </p>
        </div>
      </header>

      {/* Stats Strip */}
      <section className="space-y-3" aria-label="Statistiques de mémorisation">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Versets mémorisés</p>
            <p className="text-2xl font-semibold tabular-nums text-[var(--brand-emerald)] mt-1">
              {summary.learnedAyahsUnique}
            </p>
          </div>
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Progression Coran</p>
            <p className="text-2xl font-semibold tabular-nums text-[var(--accent-gold)] mt-1">
              {summary.quranPercent}%
            </p>
          </div>
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Sourates commencées</p>
            <p className="text-2xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
              {summary.startedSurahsCount}
            </p>
          </div>
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Sourates terminées</p>
            <p className="text-2xl font-semibold tabular-nums text-[var(--brand-emerald)] mt-1">
              {summary.completedSurahsCount}
            </p>
          </div>
        </div>
        <div className="w-full h-2 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] overflow-hidden">
          <div
            className="h-full bg-[var(--brand-emerald)] transition-all duration-300"
            style={{ width: `${Math.max(summary.quranPercent > 0 ? 1 : 0, summary.quranPercent)}%` }}
          />
        </div>
      </section>

      {tab === 'practice' && (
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
                onClick={handlePlayLoop}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Écouter en boucle</span>
              </button>

              <div className="inline-flex border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                {(
                  [
                    { id: 'visible', label: 'Visible' },
                    { id: 'partial', label: 'Indices' },
                    { id: 'hidden', label: 'Masqué' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      setHideLevel(lvl.id);
                      setRevealedKeys(new Set());
                    }}
                    aria-pressed={hideLevel === lvl.id}
                    data-testid={`memory-hide-${lvl.id}`}
                    className={`px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      hideLevel === lvl.id
                        ? 'bg-[var(--accent-gold)] text-[#0B0D0C]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>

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
                <span className="text-xs text-[var(--text-muted)]">Statut de la plage :</span>
                {(
                  [
                    { id: 'learning', label: 'En cours' },
                    { id: 'review', label: 'À revoir' },
                    { id: 'learned', label: 'Mémorisé' },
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
                <span className="text-[11px] text-[var(--text-muted)]">· Mode : {hideLevelLabel}</span>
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

          {/* Verses List with Progressive Word Masking & Per-Verse Marking */}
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
                const isRevealed = revealedKeys.has(key);
                const effectiveLevel: MemoryHideLevel = isRevealed ? 'visible' : hideLevel;
                const tokens = buildMaskedArabicTokens(ayah.arabic, effectiveLevel);
                const ayahLearned = isAyahMarkedLearned(ayah.numberInSurah);

                return (
                  <article key={ayah.number} className="py-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium tabular-nums text-[var(--accent-gold)]">
                        {ayah.surahFrenchName} · {key}
                        {ayahLearned ? ' · Mémorisé' : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleSingleAyahLearned(ayah.numberInSurah)}
                          aria-pressed={ayahLearned}
                          className={`px-2.5 py-1 border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                            ayahLearned
                              ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                              : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--brand-emerald)]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{ayahLearned ? 'Retirer' : 'Mémorisé'}</span>
                        </button>
                        {hideLevel !== 'visible' && (
                          <button
                            type="button"
                            onClick={() => toggleRevealAyah(key)}
                            className="px-2.5 py-1 border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{isRevealed ? 'Masquer' : 'Révéler'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRepeatAyah(true);
                            playAyahQueue([ayah], 0);
                          }}
                          aria-label={`Répéter le verset ${ayah.numberInSurah}`}
                          className="p-2 text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] cursor-pointer"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p
                      dir="rtl"
                      onClick={() => {
                        if (hideLevel !== 'visible') toggleRevealAyah(key);
                      }}
                      title={hideLevel !== 'visible' ? 'Touchez pour révéler ou masquer le verset' : undefined}
                      className={`font-arabic text-2xl sm:text-3xl leading-[2.35] text-[var(--text-primary)] ${
                        hideLevel !== 'visible' ? 'cursor-pointer' : ''
                      }`}
                    >
                      {effectiveLevel === 'visible'
                        ? ayah.arabic
                        : tokens.map((tok, tIdx) => (
                            <span
                              key={`${key}_${tIdx}`}
                              className={
                                tok.masked
                                  ? 'inline-block mx-1 px-1 bg-[var(--bg-subtle)] text-transparent select-none border-b border-[var(--accent-gold)]/60 rounded-sm'
                                  : 'inline-block mx-0.5'
                              }
                            >
                              {tok.word}
                            </span>
                          ))}
                    </p>

                    {showTranslation && (
                      <p
                        className={`text-sm text-[var(--text-secondary)] leading-relaxed ${
                          effectiveLevel === 'hidden' ? 'blur-sm select-none opacity-30' : ''
                        }`}
                      >
                        {ayah.french}
                      </p>
                    )}
                    {idx === rangeVerses.length - 1 && null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'progress' && (
        <section className="space-y-5">
          <div className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2 text-xs text-[var(--text-secondary)]">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Bilan global de mémorisation
            </p>
            <p>
              <strong>{summary.learnedAyahsUnique}</strong> versets uniques mémorisés sur <strong>{TOTAL_QURAN_VERSES}</strong> ({summary.quranPercent}%) · <strong>{stats.dueForReviewCount}</strong> révision(s) prévue(s) aujourd’hui · <strong>{stats.totalRepetitions}</strong> répétitions enregistrées.
            </p>
            <p>
              Sourates terminées ({summary.completedSurahsCount}) :{' '}
              {summary.completedSurahNumbers.length > 0
                ? summary.completedSurahNumbers.join(', ')
                : 'Aucune pour le moment'}
              .
            </p>
          </div>

          {sortedCalendar.length === 0 ? (
            <div className="py-12 px-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center space-y-2">
              <BookCheck className="w-8 h-8 text-[var(--accent-gold)] mx-auto" />
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Aucun objectif enregistré pour l’instant.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Ouvrez « Apprendre » et marquez votre premier verset ou votre première plage.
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
                        Réviser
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
                        title="Marquer mémorisé"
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

      {tab === 'recording' && (
        <VoiceRecorderPanel
          ownerId={ownerId}
          surahNumber={selectedSurah}
          surahName={surahName}
          startAyah={safeRange.startAyah}
          endAyah={safeRange.endAyah}
          onToast={showToast}
        />
      )}

      {/* Fixed Bottom Navigation Bar — Emerald, White & Gold */}
      <nav
        aria-label="Commandes de mémorisation du Coran"
        data-testid="memorization-bottom-bar"
        className="fixed bottom-0 inset-x-0 z-40 bg-[var(--brand-emerald)] text-white border-t-2 border-[var(--accent-gold)] shadow-2xl"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-6">
          <button
            type="button"
            onClick={handlePlayLoop}
            className="py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-medium hover:bg-white/10 cursor-pointer"
          >
            <Play className="w-4 h-4 text-[var(--accent-gold)]" />
            <span>Jouer</span>
          </button>

          <button
            type="button"
            onClick={handleQuickMarkToggle}
            className="py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-medium hover:bg-white/10 cursor-pointer"
          >
            <CheckCircle2
              className={`w-4 h-4 ${currentEntry?.status === 'learned' ? 'text-[var(--accent-gold)]' : 'text-white'}`}
            />
            <span>Marquer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (tab === 'practice') {
                cycleHideLevel();
              } else {
                setTab('practice');
              }
            }}
            aria-current={tab === 'practice' ? 'page' : undefined}
            className={`py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-medium cursor-pointer ${
              tab === 'practice' ? 'bg-white/15 text-[var(--accent-gold)]' : 'hover:bg-white/10'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Apprendre</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('progress')}
            aria-current={tab === 'progress' ? 'page' : undefined}
            className={`py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-medium cursor-pointer ${
              tab === 'progress' ? 'bg-white/15 text-[var(--accent-gold)]' : 'hover:bg-white/10'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Progression</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('recording')}
            aria-current={tab === 'recording' ? 'page' : undefined}
            className={`py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-medium cursor-pointer ${
              tab === 'recording' ? 'bg-white/15 text-[var(--accent-gold)]' : 'hover:bg-white/10'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>Enreg.</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('quran')}
            aria-label="Fermer le module de mémorisation"
            className="py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-medium hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4 text-white/90" />
            <span>Fermer</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
