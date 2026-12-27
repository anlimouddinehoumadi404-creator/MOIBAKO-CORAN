import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Heart, X } from 'lucide-react';
import type { QuranEditionDefinition } from '../types';
import { EDITION_COVERS, QURAN_CALLIGRAPHIES } from '../data/quranLibraryCatalog';
import { fetchEditionPreviewVerse } from '../lib/quranLibraryApi';
import { TajweedArabicText } from './TajweedArabicText';

interface QuranEditionPreviewModalProps {
  edition: QuranEditionDefinition | null;
  isSelected: boolean;
  isFavorite: boolean;
  isDarkApp: boolean;
  onClose: () => void;
  onSelect: (edition: QuranEditionDefinition) => void;
  onToggleFavorite: (edition: QuranEditionDefinition) => void;
  onReadNow: (edition: QuranEditionDefinition) => void;
}

export const QuranEditionPreviewModal: React.FC<QuranEditionPreviewModalProps> = ({
  edition,
  isSelected,
  isFavorite,
  isDarkApp,
  onClose,
  onSelect,
  onToggleFavorite,
  onReadNow,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    surahNumber: number;
    surahName: string;
    surahArabicName: string;
    ayahNumber: number;
    pageNumber: number;
    arabic: string;
    tajweedRaw?: string;
    translation?: string;
    translationLabel?: string;
  } | null>(null);

  useEffect(() => {
    if (!edition) return;
    let active = true;
    setLoading(true);
    setError(null);
    setPreview(null);
    fetchEditionPreviewVerse(edition)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        if (active) {
          setError('Aperçu indisponible hors connexion pour le moment.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [edition]);

  if (!edition) return null;

  const calligraphy = QURAN_CALLIGRAPHIES.find((c) => c.id === edition.defaultCalligraphy);
  const fontClass =
    calligraphy?.fontFamily === 'scheherazade'
      ? 'font-arabic-medina'
      : calligraphy?.fontFamily === 'noto_naskh'
        ? 'font-arabic-naskh'
        : 'font-arabic';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label={`Aperçu : ${edition.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 sticky top-0 bg-[var(--bg-surface)] z-10">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--accent-gold)] font-medium">
              Prévisualisation de l’édition
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] leading-tight">
              {edition.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la prévisualisation"
            className="w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-6">
            <div className="aspect-[3/4] w-40 sm:w-full mx-auto overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-subtle)] shrink-0">
              <img
                src={EDITION_COVERS[edition.coverKey]}
                alt={`Couverture ${edition.title}`}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-[var(--text-secondary)] leading-relaxed">{edition.description}</p>
              <dl className="grid grid-cols-1 gap-2 pt-2 border-t border-[var(--border-hairline)] text-xs">
                <div>
                  <dt className="text-[var(--text-muted)]">Provenance</dt>
                  <dd className="text-[var(--text-primary)] font-medium">{edition.origin}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Source vérifiée</dt>
                  <dd className="text-[var(--text-primary)] font-medium">{edition.sourceName}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Calligraphie par défaut</dt>
                  <dd className="text-[var(--text-primary)] font-medium">{calligraphy?.label ?? 'Uthmani'}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Disponibilité &amp; droits</dt>
                  <dd className="text-[var(--text-primary)]">
                    {edition.digitalAvailability === 'complete_online_offline'
                      ? 'Texte numérique complet (en ligne et hors ligne par sourate).'
                      : 'Texte numérique complet en ligne.'}{' '}
                    {edition.licenseNote}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Authentic Live Verse Preview */}
          <div className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="uppercase tracking-[0.14em] text-[var(--accent-gold)] font-medium">
                Extrait authentique en direct
              </span>
              {preview && (
                <span className="tabular-nums">
                  Sourate {preview.surahNumber} · {preview.surahName} ({preview.surahNumber}:{preview.ayahNumber}) · Page {preview.pageNumber}
                </span>
              )}
            </div>

            {loading ? (
              <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                Chargement de l’extrait vérifié…
              </p>
            ) : error ? (
              <p className="py-4 text-center text-sm text-[var(--text-muted)]">{error}</p>
            ) : preview ? (
              <div className="space-y-4">
                {preview.tajweedRaw ? (
                  <TajweedArabicText
                    raw={preview.tajweedRaw}
                    isDarkSurface={isDarkApp}
                    className={`${fontClass} text-3xl leading-[2.25] text-[var(--text-primary)]`}
                  />
                ) : (
                  <p className={`${fontClass} text-3xl leading-[2.25] text-[var(--text-primary)]`} dir="rtl">
                    {preview.arabic}
                  </p>
                )}

                {preview.translation && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-1">
                    <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      Traduction ({preview.translationLabel})
                    </p>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {preview.translation}
                    </p>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => onReadNow(edition)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Lire maintenant</span>
            </button>
            <button
              type="button"
              onClick={() => onSelect(edition)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 border text-sm font-medium cursor-pointer ${
                isSelected
                  ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
              }`}
            >
              {isSelected && <Check className="w-4 h-4" />}
              <span>{isSelected ? 'Édition choisie' : 'Choisir cette édition'}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(edition)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 border text-sm font-medium cursor-pointer ${
                isFavorite
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--accent-gold)]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'Dans mes favoris' : 'Ajouter à mes favoris'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
