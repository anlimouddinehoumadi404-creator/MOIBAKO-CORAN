import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, History, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { TasbeehCounterItem, TasbeehSessionItem } from '../types';
import { useApp } from '../context/AppContext';
import {
  createCloudTasbeehSession,
  deleteCloudTasbeehCounter,
  fetchCloudTasbeehCounters,
  fetchCloudTasbeehSessions,
  loadLocalTasbeehCounters,
  loadLocalTasbeehSessions,
  saveLocalTasbeehCounters,
  saveLocalTasbeehSessions,
  upsertCloudTasbeehCounter,
} from '../lib/userPracticeApi';
import {
  buildCustomTasbeehId,
  computeGoalPercent,
  computeTodayTasbeehTotal,
  sanitizeTargetCount,
  validateCustomTasbeehInput,
} from '../utils/tasbeehUtils';

export const TasbeehPage: React.FC = () => {
  const { user, showToast } = useApp();

  const [counters, setCounters] = useState<TasbeehCounterItem[]>(() => loadLocalTasbeehCounters());
  const [sessions, setSessions] = useState<TasbeehSessionItem[]>(() => loadLocalTasbeehSessions());
  const [activeId, setActiveId] = useState<string>(() => counters[0]?.id ?? 'tasbeeh_subhanallah');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Add custom formula form
  const [showAddForm, setShowAddForm] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customArabic, setCustomArabic] = useState('');
  const [customMeaning, setCustomMeaning] = useState('');
  const [customTarget, setCustomTarget] = useState(33);
  const [formError, setFormError] = useState<string | null>(null);

  // Sync from Firestore when signed in
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    let active = true;
    void Promise.all([fetchCloudTasbeehCounters(), fetchCloudTasbeehSessions()]).then(
      ([cloudCounters, cloudSessions]) => {
        if (!active) return;
        if (cloudCounters.length > 0) {
          setCounters((prev) => {
            const map = new Map<string, TasbeehCounterItem>();
            for (const c of prev) map.set(c.id, c);
            for (const c of cloudCounters) {
              const ex = map.get(c.id);
              if (!ex || c.updatedAt >= ex.updatedAt) map.set(c.id, c);
            }
            const merged = Array.from(map.values());
            saveLocalTasbeehCounters(merged);
            return merged;
          });
        }
        if (cloudSessions.length > 0) {
          setSessions((prev) => {
            const map = new Map<string, TasbeehSessionItem>();
            for (const s of prev) map.set(s.id, s);
            for (const s of cloudSessions) map.set(s.id, s);
            const merged = Array.from(map.values())
              .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
              .slice(0, 120);
            saveLocalTasbeehSessions(merged);
            return merged;
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [user]);

  const activeCounter = useMemo(
    () => counters.find((c) => c.id === activeId) ?? counters[0],
    [counters, activeId],
  );

  const persistCounter = (nextItem: TasbeehCounterItem) => {
    setCounters((prev) => {
      const next = prev.map((c) => (c.id === nextItem.id ? nextItem : c));
      saveLocalTasbeehCounters(next);
      return next;
    });
    void upsertCloudTasbeehCounter(nextItem);
  };

  const recordSession = (counter: TasbeehCounterItem, count: number) => {
    if (count <= 0) return;
    const session: TasbeehSessionItem = {
      id: `sess_${Date.now()}`,
      counterId: counter.id,
      label: counter.label,
      count,
      targetCount: counter.targetCount,
      completedAt: new Date().toISOString(),
    };
    setSessions((prev) => {
      const next = [session, ...prev].slice(0, 120);
      saveLocalTasbeehSessions(next);
      return next;
    });
    void createCloudTasbeehSession(session);
  };

  const handleTap = () => {
    if (!activeCounter) return;
    const nextCount = activeCounter.currentCount + 1;
    const updated: TasbeehCounterItem = {
      ...activeCounter,
      currentCount: nextCount,
      totalLifetime: activeCounter.totalLifetime + 1,
      updatedAt: new Date().toISOString(),
    };
    persistCounter(updated);
    try {
      navigator.vibrate?.(12);
    } catch {
      // Optional haptic feedback
    }
    if (nextCount === activeCounter.targetCount) {
      recordSession(activeCounter, nextCount);
      showToast(`Objectif atteint : ${activeCounter.label} (${nextCount}x).`);
    }
  };

  const handleSaveCurrentSession = () => {
    if (!activeCounter || activeCounter.currentCount === 0) return;
    recordSession(activeCounter, activeCounter.currentCount);
    showToast(`Session enregistrée : ${activeCounter.label} (${activeCounter.currentCount}).`);
  };

  const handleConfirmReset = () => {
    if (!activeCounter) return;
    if (activeCounter.currentCount > 0 && activeCounter.currentCount !== activeCounter.targetCount) {
      recordSession(activeCounter, activeCounter.currentCount);
    }
    persistCounter({
      ...activeCounter,
      currentCount: 0,
      updatedAt: new Date().toISOString(),
    });
    setConfirmResetOpen(false);
    showToast(`Compteur « ${activeCounter.label} » réinitialisé.`);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCustomTasbeehInput({
      label: customLabel,
      targetCount: customTarget,
    });
    if (!check.ok) {
      setFormError(check.error ?? 'Formule invalide.');
      return;
    }
    setFormError(null);
    const created: TasbeehCounterItem = {
      id: buildCustomTasbeehId(customLabel),
      label: customLabel.trim().slice(0, 120),
      arabic: customArabic.trim().slice(0, 300),
      transliteration: customLabel.trim().slice(0, 300),
      meaning: customMeaning.trim().slice(0, 400),
      targetCount: sanitizeTargetCount(customTarget),
      currentCount: 0,
      totalLifetime: 0,
      isCustom: true,
      updatedAt: new Date().toISOString(),
    };
    setCounters((prev) => {
      const next = [...prev, created];
      saveLocalTasbeehCounters(next);
      return next;
    });
    void upsertCloudTasbeehCounter(created);
    setActiveId(created.id);
    setCustomLabel('');
    setCustomArabic('');
    setCustomMeaning('');
    setCustomTarget(33);
    setShowAddForm(false);
    showToast(`Formule « ${created.label} » ajoutée.`);
  };

  const handleDeleteCustom = (id: string) => {
    const target = counters.find((c) => c.id === id);
    if (!target || !target.isCustom) return;
    const remaining = counters.filter((c) => c.id !== id);
    setCounters(remaining);
    saveLocalTasbeehCounters(remaining);
    if (activeId === id && remaining[0]) setActiveId(remaining[0].id);
    void deleteCloudTasbeehCounter(id);
    showToast(`Formule « ${target.label} » supprimée.`);
  };

  const todayTotal = useMemo(() => computeTodayTasbeehTotal(sessions), [sessions]);
  const lifetimeAll = useMemo(
    () => counters.reduce((sum, c) => sum + c.totalLifetime, 0),
    [counters],
  );
  const progressPct = activeCounter
    ? computeGoalPercent(activeCounter.currentCount, activeCounter.targetCount)
    : 0;
  const goalReached = Boolean(
    activeCounter && activeCounter.currentCount >= activeCounter.targetCount,
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 pb-24 space-y-8">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-5">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Dhikr &amp; Souvenir d’Allah
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
              Compteur de Tasbeeh
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Formules authentiques, formules personnalisées, objectifs, confirmation de réinitialisation et historique de vos sessions.
            </p>
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums text-right">
            <p>Aujourd’hui (sessions) : <strong className="text-[var(--text-primary)]">{todayTotal}</strong></p>
            <p>Total cumulé : <strong className="text-[var(--brand-emerald)]">{lifetimeAll}</strong></p>
          </div>
        </div>
      </header>

      {/* Formula Selector */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)] font-medium">
            Choisir une formule
          </h2>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
            <span>Ajouter une formule</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {counters.map((c) => {
            const active = activeCounter?.id === c.id;
            return (
              <div key={c.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`px-3.5 py-2 text-xs font-medium border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
                  }`}
                >
                  {c.label} ({c.currentCount}/{c.targetCount})
                </button>
                {c.isCustom && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustom(c.id)}
                    aria-label={`Supprimer ${c.label}`}
                    className="p-2 border border-l-0 border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddCustom}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs text-[var(--text-muted)]">
                <span>Nom / translittération *</span>
                <input
                  type="text"
                  required
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Ex. Salat ala an-Nabi"
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs text-[var(--text-muted)]">
                <span>Objectif</span>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={customTarget}
                  onChange={(e) => setCustomTarget(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs text-[var(--text-muted)]">
                <span>Texte arabe (optionnel)</span>
                <input
                  type="text"
                  dir="rtl"
                  value={customArabic}
                  onChange={(e) => setCustomArabic(e.target.value)}
                  placeholder="اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ"
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm font-arabic text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs text-[var(--text-muted)]">
                <span>Sens / traduction (optionnel)</span>
                <input
                  type="text"
                  value={customMeaning}
                  onChange={(e) => setCustomMeaning(e.target.value)}
                  placeholder="Sens en français…"
                  className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
            {formError && <p className="text-xs text-red-600">{formError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Main Counter Stage */}
      {activeCounter && (
        <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 sm:p-10 text-center space-y-6">
          <div className="space-y-2">
            {activeCounter.arabic && (
              <p
                dir="rtl"
                className="font-arabic text-4xl sm:text-5xl text-[var(--brand-emerald)] leading-relaxed"
              >
                {activeCounter.arabic}
              </p>
            )}
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              {activeCounter.label}
            </h2>
            {activeCounter.meaning && (
              <p className="text-sm text-[var(--text-secondary)]">{activeCounter.meaning}</p>
            )}
          </div>

          {/* Progress Bar */}
          <div className="max-w-md mx-auto space-y-2">
            <div className="h-2 w-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  goalReached ? 'bg-[var(--accent-gold)]' : 'bg-[var(--brand-emerald)]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
              <span>{progressPct} %</span>
              <label className="flex items-center gap-1.5">
                <span>Objectif :</span>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  aria-label="Modifier l'objectif du Tasbeeh"
                  value={activeCounter.targetCount}
                  onChange={(e) =>
                    persistCounter({
                      ...activeCounter,
                      targetCount: sanitizeTargetCount(Number(e.target.value)),
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="w-16 px-1.5 py-0.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-center text-xs tabular-nums text-[var(--text-primary)]"
                />
              </label>
            </div>
          </div>

          {/* Large Touch-Friendly Count Button */}
          <div className="flex flex-col items-center gap-4 py-2">
            <button
              type="button"
              onClick={handleTap}
              data-testid="tasbeeh-count-button"
              aria-label={`Compter ${activeCounter.label}`}
              className={`w-48 h-48 sm:w-56 sm:h-56 rounded-full border-4 flex flex-col items-center justify-center gap-1 select-none active:scale-95 transition-transform cursor-pointer ${
                goalReached
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--brand-emerald)] bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)]'
              }`}
            >
              <span className="text-5xl sm:text-6xl font-bold tabular-nums leading-none">
                {activeCounter.currentCount}
              </span>
              <span className="text-xs uppercase tracking-[0.18em] opacity-85 mt-1">
                {goalReached ? 'Objectif atteint' : 'Appuyer'}
              </span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveCurrentSession}
                disabled={activeCounter.currentCount === 0}
                className="min-h-[40px] px-4 inline-flex items-center gap-1.5 border border-[var(--brand-emerald)] text-[var(--brand-emerald)] text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Enregistrer la session</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                data-testid="tasbeeh-reset-button"
                className="min-h-[40px] px-4 inline-flex items-center gap-1.5 border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Réinitialiser</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Session History */}
      <section className="space-y-3" data-testid="tasbeeh-history-section">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <History className="w-5 h-5 text-[var(--accent-gold)]" />
          <span>Historique des sessions</span>
        </h2>

        {sessions.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            Aucune session enregistrée pour l’instant. Atteignez un objectif ou cliquez sur « Enregistrer la session ».
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {sessions.slice(0, 20).map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">{s.label}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {new Date(s.completedAt).toLocaleString('fr-FR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
                <span className="tabular-nums font-semibold text-[var(--brand-emerald)]">
                  {s.count} / {s.targetCount}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reset Confirmation Modal (Never window.confirm) */}
      {confirmResetOpen && activeCounter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la réinitialisation du compteur"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Réinitialiser le compteur ?
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Le compteur « {activeCounter.label} » ({activeCounter.currentCount}) sera remis à zéro. Si une session est en cours, elle sera conservée dans l’historique.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 border border-[var(--border-hairline)] text-sm text-[var(--text-secondary)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                data-testid="tasbeeh-confirm-reset"
                className="px-4 py-2 bg-red-600 text-white text-sm font-medium cursor-pointer"
              >
                Oui, réinitialiser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
