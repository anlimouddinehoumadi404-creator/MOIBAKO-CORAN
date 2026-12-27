import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Clock,
  Compass,
  Download,
  GraduationCap,
  Headphones,
  HelpCircle,
  Library,
  Play,
  RefreshCw,
  ScrollText,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { AyahItem, PrayerDayData } from '../types';
import { useApp } from '../context/AppContext';
import { DAILY_AYAH_REFERENCES } from '../data/authenticContent';
import { fetchDailyAyah, fetchPrayerTimes } from '../lib/islamicApi';
import { findNextPrayer, formatCountdown } from '../utils/prayerUtils';
import { PWAInstallButton } from '../components/PWAInstallButton';

const HERO_IMG = '/src/assets/images/hero_moibako_mosque_1797795556889.jpg';
const QURAN_IMG = '/src/assets/images/quran_manuscript_still_1797795555823.jpg';
const ARCH_IMG = '/src/assets/images/islamic_geometry_arch_1797795555996.jpg';
const LANTERN_IMG = '/src/assets/images/prayer_lantern_still_1797795555116.jpg';

interface HomePageProps {
  onOpenApkModal?: () => void;
  apkVersion?: string | null;
}

export const HomePage: React.FC<HomePageProps> = ({ onOpenApkModal, apkVersion }) => {
  const {
    navigate,
    prefs,
    lastRead,
    isFavorited,
    toggleFavorite,
    playAyahQueue,
    cachedSurahNumbers,
  } = useApp();

  const [dailyAyah, setDailyAyah] = useState<AyahItem | null>(null);
  const [ayahError, setAyahError] = useState<string | null>(null);
  const [prayerData, setPrayerData] = useState<PrayerDayData | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const dayIndex = new Date().getDate() % DAILY_AYAH_REFERENCES.length;
    const ref = DAILY_AYAH_REFERENCES[dayIndex];
    let active = true;
    fetchDailyAyah(ref)
      .then((a) => {
        if (active) {
          setDailyAyah(a);
          setAyahError(null);
        }
      })
      .catch(() => {
        if (active) {
          setAyahError('Verset du jour indisponible hors connexion.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchPrayerTimes(prefs.latitude, prefs.longitude, prefs.prayerMethod, prefs.asrSchool)
      .then((d) => {
        if (active) setPrayerData(d);
      })
      .catch(() => {
        // Silent fallback when offline
      });
    return () => {
      active = false;
    };
  }, [prefs.latitude, prefs.longitude, prefs.prayerMethod, prefs.asrSchool]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const nextPrayer = prayerData ? findNextPrayer(prayerData.timings, now) : null;
  const ayahTargetId = dailyAyah ? `${dailyAyah.surahNumber}:${dailyAyah.numberInSurah}` : '';

  return (
    <div className="space-y-16 lg:space-y-24 pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-[#0B0D0C]">
        <img
          src={HERO_IMG}
          alt="Architecture intérieure de mosquée en marbre vert islamique, pierre noire et dorures géométriques"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/35"
          aria-hidden="true"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-28 lg:py-32">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs sm:text-sm tracking-[0.2em] uppercase text-[#D4AF5F] font-medium">
              Sources authentiques · Accès libre sans inscription
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#FAF9F6] leading-[1.08] text-balance">
              Lire, écouter et comprendre le Saint Coran
            </h1>
            <p className="text-base sm:text-lg text-[#E5E2D9] leading-relaxed max-w-xl">
              Une bibliothèque islamique sobre et complète : texte arabe Uthmani, traduction française Hamidullah, récitations audio, horaires de prière, boussole Qibla, guides pratiques et mode hors connexion.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate('quran', { surahNumber: lastRead?.surahNumber ?? 1 })}
                className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#0F4C3A] text-white text-sm font-medium border border-[#D4AF5F]/50 hover:bg-[#14614A] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4 text-[#D4AF5F]" aria-hidden="true" />
                <span>{lastRead ? `Reprendre · ${lastRead.surahName}` : 'Ouvrir le Coran'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('prayer')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 text-[#FAF9F6] text-sm font-medium border border-white/25 hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-4 h-4" aria-hidden="true" />
                <span>Horaires de prière</span>
              </button>
              {onOpenApkModal && (
                <button
                  type="button"
                  onClick={onOpenApkModal}
                  data-testid="hero-apk-button"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-[#0B0D0C]/80 text-[#FAF9F6] text-sm font-medium border border-[#D4AF5F]/65 hover:border-[#D4AF5F] hover:bg-[#0F4C3A]/85 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 text-[#D4AF5F]" aria-hidden="true" />
                  <span>{apkVersion ? `Télécharger l’APK · v${apkVersion}` : 'Télécharger l’APK'}</span>
                </button>
              )}
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      </section>

      {/* Operational Utility Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 lg:-mt-12 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)] divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => navigate('prayer')}
            className="p-6 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <p className="text-xs text-[var(--text-muted)]">Prochaine prière · {prefs.cityLabel}</p>
            <div className="mt-2 flex items-baseline justify-between gap-4">
              <span className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                {nextPrayer ? nextPrayer.label : 'Horaires'}
              </span>
              <span className="text-xl font-semibold tabular-nums text-[var(--brand-emerald)]">
                {nextPrayer ? nextPrayer.time : '—'}
              </span>
            </div>
            <p className="mt-1 text-xs tabular-nums text-[var(--accent-gold)]">
              {nextPrayer
                ? `Dans ${formatCountdown(nextPrayer.secondsRemaining)}${nextPrayer.isTomorrow ? ' (demain)' : ''}`
                : 'Ouvrir pour charger les horaires'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('qibla')}
            className="p-6 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <p className="text-xs text-[var(--text-muted)]">Calendrier hégirien · Direction</p>
            <div className="mt-2 flex items-baseline justify-between gap-4">
              <span className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                Boussole Qibla
              </span>
              <Compass className="w-5 h-5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {prayerData ? `${prayerData.hijriDate}` : 'Calcul sphérique exact vers La Mecque'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('favorites')}
            className="p-6 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <p className="text-xs text-[var(--text-muted)]">Disponibilité hors connexion</p>
            <div className="mt-2 flex items-baseline justify-between gap-4">
              <span className="font-sans text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                {cachedSurahNumbers.length} / 114
              </span>
              <span className="text-xs text-[var(--brand-emerald)] font-medium">Sourates enregistrées</span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Gérer vos favoris et sourates locales
            </p>
          </button>
        </div>
      </section>

      {/* Verified Daily Verse */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Verset du jour
        </p>

        {dailyAyah ? (
          <div className="space-y-6 py-8 border-y border-[var(--border-hairline)]">
            <p className="font-arabic text-3xl sm:text-4xl text-[var(--text-primary)] leading-[2.2] px-2">
              {dailyAyah.arabic}
            </p>
            <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl mx-auto">
              « {dailyAyah.french} »
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Sourate {dailyAyah.surahFrenchName} · Verset {dailyAyah.numberInSurah} · Traduction Muhammad Hamidullah (Al-Quran Cloud)
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => playAyahQueue([dailyAyah], 0)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Écouter</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void toggleFavorite({
                    kind: 'ayah',
                    targetId: ayahTargetId,
                    title: `${dailyAyah.surahFrenchName} (${ayahTargetId})`,
                    subtitle: 'Verset coranique · Hamidullah',
                    arabic: dailyAyah.arabic,
                    excerpt: dailyAyah.french,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)] transition-colors cursor-pointer"
              >
                <Bookmark
                  className={`w-4 h-4 ${isFavorited('ayah', ayahTargetId) ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]' : ''}`}
                  aria-hidden="true"
                />
                <span>{isFavorited('ayah', ayahTargetId) ? 'Enregistré' : 'Favori'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('quran', { surahNumber: dailyAyah.surahNumber })}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer"
              >
                <span>Lire la sourate</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <div className="py-10 border-y border-[var(--border-hairline)] text-sm text-[var(--text-muted)]">
            {ayahError ?? 'Chargement du verset authentique depuis Al-Quran Cloud…'}
          </div>
        )}
      </section>

      {/* Editorial 3-Tier Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            Piliers d’étude et de pratique
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Textes vérifiés et références explicites
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <article className="flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              <img
                src={QURAN_IMG}
                alt="Livre relié vert islamique doré posé sur un pupitre en bois noir"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
              />
            </div>
            <p className="mt-4 text-xs text-[var(--text-muted)]">Coran & Audio · 114 sourates</p>
            <h3 className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              Lecture & Récitations
            </h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed flex-1">
              Texte arabe Uthmani, phonétique et traduction française de Muhammad Hamidullah, avec 15 récitateurs verset par verset et une bibliothèque mondiale audio hors ligne.
            </p>
            <button
              type="button"
              onClick={() => navigate('quran')}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer self-start"
            >
              <span>Accéder au lecteur</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>

          <article className="flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              <img
                src={ARCH_IMG}
                alt="Arches architecturales islamiques en marbre vert, granite noir et filets dorés"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
              />
            </div>
            <p className="mt-4 text-xs text-[var(--text-muted)]">Enseignement · Sources citées</p>
            <h3 className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              Cours, Histoires & Quiz
            </h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed flex-1">
              Parcours clairs sur les fondements de la foi, la Sira et les récits prophétiques, complétés par des quiz explicatifs sourcés.
            </p>
            <button
              type="button"
              onClick={() => navigate('courses')}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer self-start"
            >
              <span>Explorer les cours</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>

          <article className="flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              <img
                src={LANTERN_IMG}
                alt="Lanterne dorée géométrique auprès d'un tapis de prière vert émeraude"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
              />
            </div>
            <p className="mt-4 text-xs text-[var(--text-muted)]">Quotidien · Hisn al-Muslim</p>
            <h3 className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              Invocations & Guides
            </h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed flex-1">
              Douas authentiques du matin et du soir avec compteur de dhikr, ainsi que les guides pas à pas du Wudu, du Ghusl, du Tayammum et de la Salat.
            </p>
            <button
              type="button"
              onClick={() => navigate('invocations')}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer self-start"
            >
              <span>Ouvrir les invocations</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>
        </div>
      </section>

      {/* Complete Modules Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Tous les outils du quotidien
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2">
          {[
            { route: 'library' as const, title: 'Bibliothèque de Corans', desc: 'Médine, Uthmani, Indo-Pak, Tajwid, Tafsir & multilingue', icon: Library },
            { route: 'reciters' as const, title: 'Récitateurs du monde', desc: 'Plus de 240 récitateurs & Riwayat authentiques', icon: Headphones },
            { route: 'compass' as const, title: 'Boussole & Qibla', desc: 'Boussole géographique mondiale, déclinaison & Qibla', icon: Compass },
            { route: 'downloads' as const, title: 'Téléchargements', desc: 'Audios, sourates, traductions & douas hors connexion', icon: Download },
            { route: 'updates' as const, title: 'Mises à jour', desc: 'Version actuelle, historique, sauvegarde & intégrité', icon: RefreshCw },
            { route: 'invocations' as const, title: 'Invocations authentiques', desc: 'Matin, soir, prière, voyage et dhikr', icon: Sparkles },
            { route: 'guides' as const, title: 'Guides Prière & Ablutions', desc: 'Wudu, Tayammum, Ghusl et Salat', icon: ScrollText },
            { route: 'courses' as const, title: 'Cours structurés', desc: 'Aqida, Coran, Fiqh et éthique', icon: GraduationCap },
            { route: 'stories' as const, title: 'Histoires édifiantes', desc: 'Prophètes, compagnons et Sira', icon: BookOpen },
            { route: 'quiz' as const, title: 'Quiz éducatifs', desc: 'Évaluez vos acquis avec corrections sourcées', icon: HelpCircle },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className="py-5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 text-left hover:text-[var(--brand-emerald)] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <Icon className="w-5 h-5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-emerald)] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate">{item.desc}</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
