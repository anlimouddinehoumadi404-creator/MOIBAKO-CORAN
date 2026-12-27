import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, MapPin, RefreshCw, Search } from 'lucide-react';
import type { PrayerDayData, PrayerNotificationPrefs, PrayerReminderKey } from '../types';
import { useApp } from '../context/AppContext';
import {
  fetchPrayerTimes,
  geocodeCity,
  PRAYER_METHODS,
  PRESET_CITIES,
} from '../lib/islamicApi';
import {
  buildPrayerSchedule,
  findNextPrayer,
  formatCountdown,
} from '../utils/prayerUtils';
import {
  findDuePrayerReminder,
  loadFiredReminderKeys,
  loadPrayerNotificationPrefs,
  markReminderFired,
  PRAYER_REMINDER_LABELS,
  savePrayerNotificationPrefs,
} from '../utils/prayerNotifications';

export const PrayerTimesPage: React.FC = () => {
  const { prefs, updatePrefs, showToast } = useApp();
  const [data, setData] = useState<PrayerDayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cityQuery, setCityQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [notifPrefs, setNotifPrefs] = useState<PrayerNotificationPrefs>(() =>
    loadPrayerNotificationPrefs(),
  );
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );
  const firedRef = useRef<Set<string>>(loadFiredReminderKeys());

  const loadTimes = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchPrayerTimes(
        prefs.latitude,
        prefs.longitude,
        prefs.prayerMethod,
        prefs.asrSchool,
      );
      setData(result);
    } catch {
      setError('Impossible de charger les horaires depuis AlAdhan. Vérifiez votre connexion.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTimes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.latitude, prefs.longitude, prefs.prayerMethod, prefs.asrSchool]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Check local prayer reminder every second while app is open
  useEffect(() => {
    if (!data || !notifPrefs.enabled) return;
    const due = findDuePrayerReminder(data.timings, notifPrefs, now, firedRef.current);
    if (!due) return;
    firedRef.current.add(due.triggerKey);
    markReminderFired(due.triggerKey);

    const message =
      due.minutesBefore > 0
        ? `Rappel : ${due.label} dans ${due.minutesBefore} min (${due.prayerTime}).`
        : `C’est l’heure de la prière ${due.label} (${due.prayerTime}).`;

    showToast(message);
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(`MOIBAKO CORAN — ${due.label}`, { body: message });
      } catch {
        // Some mobile browsers require ServiceWorkerRegistration.showNotification
      }
    }
  }, [data, notifPrefs, now, showToast]);

  const updateNotifPrefs = (patch: Partial<PrayerNotificationPrefs>) => {
    setNotifPrefs((prev) => {
      const next: PrayerNotificationPrefs = {
        ...prev,
        ...patch,
        prayers: { ...prev.prayers, ...(patch.prayers ?? {}) },
      };
      savePrayerNotificationPrefs(next);
      return next;
    });
  };

  const handleToggleNotifications = async () => {
    if (notifPrefs.enabled) {
      updateNotifPrefs({ enabled: false });
      showToast('Rappels de prière désactivés.');
      return;
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
        if (perm === 'denied') {
          showToast('Notifications navigateur refusées. Les rappels resteront affichés dans l’application.');
        } else {
          showToast('Rappels locaux de prière activés.');
        }
      } catch {
        showToast('Rappels locaux activés dans l’application.');
      }
    } else {
      showToast('Rappels locaux activés dans l’application (navigateur sans API Notification).');
    }
    updateNotifPrefs({ enabled: true });
  };

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      showToast('Géolocalisation non supportée sur ce navigateur.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updatePrefs({
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          cityLabel: `Position GPS (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`,
        });
        setLocating(false);
        showToast('Position GPS mise à jour.');
      },
      () => {
        setLocating(false);
        showToast('Accès GPS refusé. Sélectionnez une ville manuellement.');
      },
      { timeout: 10000 },
    );
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    const found = await geocodeCity(cityQuery);
    if (!found) {
      showToast('Ville introuvable. Essayez une ville voisine.');
      return;
    }
    updatePrefs({
      latitude: found.latitude,
      longitude: found.longitude,
      cityLabel: found.displayName,
    });
    setCityQuery('');
    showToast(`Horaires mis à jour pour ${found.displayName}.`);
  };

  const schedule = data ? buildPrayerSchedule(data.timings) : [];
  const nextPrayer = data ? findNextPrayer(data.timings, now) : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-10">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          AlAdhan API · Calendrier hégirien
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Horaires de prière
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {prefs.cityLabel}
          {data ? ` · ${data.readableDate} · ${data.hijriDate}` : ''}
        </p>
      </header>

      {/* Next Prayer Spotlight */}
      {nextPrayer && (
        <section className="bg-[#0B0D0C] text-[#FAF9F6] p-8 border border-[#D4AF5F]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.18em] text-[#D4AF5F]">
              Prochaine prière obligatoire
            </p>
            <div className="flex items-baseline gap-4">
              <h2 className="font-display text-4xl sm:text-5xl font-semibold">
                {nextPrayer.label}
              </h2>
              <span className="font-arabic text-3xl text-[#D4AF5F]">
                {nextPrayer.arabicLabel}
              </span>
            </div>
            <p className="text-sm text-[#BCC3BE]">
              {nextPrayer.isTomorrow ? 'Demain matin · ' : ''}Heure prévue : {nextPrayer.time}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-[#BCC3BE]">Temps restant</p>
            <p className="text-3xl sm:text-4xl font-semibold tabular-nums tracking-tight text-[#FAF9F6] mt-1">
              {formatCountdown(nextPrayer.secondsRemaining)}
            </p>
          </div>
        </section>
      )}

      {/* Location & Method Controls */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6">
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCitySearch(e)} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Rechercher une ville (ex. Lille, Dakar)…"
                aria-label="Rechercher une ville"
                className="w-full pl-9 pr-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer whitespace-nowrap"
            >
              Chercher
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGeolocate}
              disabled={locating}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
              <span>{locating ? 'Localisation…' : 'Utiliser ma position GPS'}</span>
            </button>

            <select
              aria-label="Villes prédéfinies"
              value=""
              onChange={(e) => {
                const city = PRESET_CITIES.find((c) => c.label === e.target.value);
                if (city) {
                  updatePrefs({
                    latitude: city.latitude,
                    longitude: city.longitude,
                    cityLabel: city.label,
                    prayerMethod: city.defaultMethod,
                  });
                }
              }}
              className="px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)]"
            >
              <option value="">Villes rapides…</option>
              {PRESET_CITIES.map((c) => (
                <option key={c.label} value={c.label}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Méthode de calcul</span>
            <select
              value={prefs.prayerMethod}
              onChange={(e) => updatePrefs({ prayerMethod: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
            >
              {PRAYER_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Calcul de l’Asr</span>
            <select
              value={prefs.asrSchool}
              onChange={(e) => updatePrefs({ asrSchool: Number(e.target.value) === 1 ? 1 : 0 })}
              className="w-full px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
            >
              <option value={0}>Standard (Maliki / Shafi / Hanbali)</option>
              <option value={1}>Hanafi</option>
            </select>
          </label>
        </div>
      </section>

      {/* Prayer Schedule Table */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[var(--text-muted)]">
          Calcul des horaires de prière…
        </div>
      ) : error ? (
        <div className="py-10 px-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadTimes()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : (
        <div className="border-t border-[var(--border-hairline)]">
          {schedule.map((row) => {
            const isNext = nextPrayer?.key === row.key && !nextPrayer.isTomorrow;
            return (
              <div
                key={row.key}
                className={`py-5 px-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 ${
                  isNext ? 'bg-[var(--brand-emerald-soft)]' : ''
                }`}
              >
                <div className="flex items-baseline gap-4">
                  <span className="text-base sm:text-lg font-semibold text-[var(--text-primary)] w-24">
                    {row.label}
                  </span>
                  <span className="font-arabic text-xl text-[var(--brand-emerald)]">
                    {row.arabicLabel}
                  </span>
                  {!row.isObligatory && (
                    <span className="hidden sm:inline text-xs text-[var(--text-muted)]">
                      Lever du soleil
                    </span>
                  )}
                  {isNext && (
                    <span className="text-xs font-medium text-[var(--accent-gold)]">
                      Prochaine
                    </span>
                  )}
                </div>
                <span className="text-xl sm:text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                  {row.time}
                </span>
              </div>
            );
          })}
          {data && (
            <p className="pt-4 text-xs text-[var(--text-muted)]">
              Méthode : {data.methodName} · Fuseau horaire : {data.timezone}
            </p>
          )}
        </div>
      )}

      {/* Configurable Local Prayer Notifications (F2) */}
      <section
        data-testid="prayer-notifications-panel"
        className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
              {notifPrefs.enabled ? (
                <Bell className="w-5 h-5 text-[var(--accent-gold)]" />
              ) : (
                <BellOff className="w-5 h-5 text-[var(--text-muted)]" />
              )}
              <span>Notifications de prière</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
              Rappels locaux configurables pendant que l’application est ouverte (permission système :{' '}
              <strong>
                {notifPermission === 'granted'
                  ? 'accordée'
                  : notifPermission === 'denied'
                    ? 'refusée'
                    : notifPermission === 'unsupported'
                      ? 'non supportée'
                      : 'à demander'}
              </strong>
              ).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleNotifications()}
            aria-pressed={notifPrefs.enabled}
            className={`min-h-[40px] px-4 text-sm font-medium cursor-pointer transition-colors ${
              notifPrefs.enabled
                ? 'bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)]'
                : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
            }`}
          >
            {notifPrefs.enabled ? 'Rappels activés' : 'Activer les rappels'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--border-hairline)]">
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span>Déclenchement :</span>
            <select
              value={notifPrefs.minutesBefore}
              onChange={(e) =>
                updateNotifPrefs({ minutesBefore: Number(e.target.value) as 0 | 5 | 10 | 15 | 30 })
              }
              className="px-2.5 py-1.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)]"
            >
              <option value={0}>À l’heure exacte</option>
              <option value={5}>5 min avant</option>
              <option value={10}>10 min avant</option>
              <option value={15}>15 min avant</option>
              <option value={30}>30 min avant</option>
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            {(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as PrayerReminderKey[]).map((key) => {
              const checked = notifPrefs.prayers[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    updateNotifPrefs({ prayers: { ...notifPrefs.prayers, [key]: !checked } })
                  }
                  aria-pressed={checked}
                  className={`px-3 py-1.5 text-xs font-medium border cursor-pointer transition-colors ${
                    checked
                      ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                  }`}
                >
                  {PRAYER_REMINDER_LABELS[key]}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-muted)]">
          Limite technique honnête : sur le Web/PWA, les rappels se déclenchent lorsque l’application est ouverte en premier ou arrière-plan actif. Pour des alarmes exactes application totalement fermée (notamment au Fajr), le futur paquet Android natif devra utiliser AlarmManager / canaux de notification Android.
        </p>
      </section>
    </div>
  );
};
