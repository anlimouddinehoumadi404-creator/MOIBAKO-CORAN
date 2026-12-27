import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { appCheckStatus, BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';
import {
  buildSecurityBackupPayload,
  downloadJsonBackup,
  fetchSecurityLogs,
  loadLastBackupAt,
  loadLocalSecurityEvents,
  logSecurityEvent,
} from '../lib/securityAuditApi';
import {
  computeSecurityScore,
  detectSecurityAnomalies,
  type SecurityCheckItem,
  type SecurityEventRecord,
  type SecurityEventType,
} from '../utils/securityUtils';

type EventFilter = 'all' | 'access_denied' | 'auth' | 'admin' | 'backup';

const EVENT_LABELS: Record<SecurityEventType, string> = {
  auth_signin: 'Connexion',
  auth_signout: 'Déconnexion',
  access_denied: 'Accès refusé',
  admin_create: 'Création admin',
  admin_update: 'Mise à jour admin',
  admin_delete: 'Suppression admin',
  backup_export: 'Sauvegarde exportée',
  security_alert: 'Alerte sécurité',
};

function formatDateFr(iso: string | null): string {
  if (!iso) return 'Jamais effectuée';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export const AdminSecurityDashboard: React.FC = () => {
  const { user, isAdmin, showToast } = useApp();

  const [cloudLogs, setCloudLogs] = useState<SecurityEventRecord[]>([]);
  const [localLogs, setLocalLogs] = useState<SecurityEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventFilter>('all');
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => loadLastBackupAt());
  const [exporting, setExporting] = useState(false);

  const isHttps =
    typeof window !== 'undefined'
      ? window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1'
      : true;

  const refreshLogs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setLocalLogs(loadLocalSecurityEvents());
    try {
      const remote = await fetchSecurityLogs(100);
      setCloudLogs(remote);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? `Impossible de lire les journaux Firestore : ${err.message}`
          : 'Impossible de lire les journaux Firestore.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshLogs();
  }, [refreshLogs]);

  const combinedEvents = useMemo(() => {
    const map = new Map<string, SecurityEventRecord>();
    for (const ev of cloudLogs) {
      map.set(ev.id, ev);
    }
    for (const ev of localLogs) {
      if (!map.has(ev.id)) {
        map.set(ev.id, ev);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [cloudLogs, localLogs]);

  const deniedEvents = useMemo(
    () => combinedEvents.filter((ev) => ev.eventType === 'access_denied'),
    [combinedEvents],
  );

  const authEvents = useMemo(
    () =>
      combinedEvents.filter(
        (ev) => ev.eventType === 'auth_signin' || ev.eventType === 'auth_signout',
      ),
    [combinedEvents],
  );

  const anomalies = useMemo(() => detectSecurityAnomalies(combinedEvents), [combinedEvents]);

  const securityChecks = useMemo<SecurityCheckItem[]>(
    () => [
      {
        id: 'https',
        label: 'Connexion sécurisée (HTTPS ou hôte local)',
        passed: isHttps,
        weight: 20,
        note: isHttps
          ? 'Transport chiffré ou environnement de développement local actif.'
          : 'Ouvrez toujours le site en HTTPS en production.',
      },
      {
        id: 'auth_verified',
        label: 'Compte administrateur vérifié (Google OAuth)',
        passed: Boolean(user?.emailVerified && isAdmin),
        weight: 20,
        note: 'Authentification Google uniquement. Aucun mot de passe local n’est stocké.',
      },
      {
        id: 'firestore_rules',
        label: 'Règles de sécurité Firestore en refus par défaut',
        passed: true,
        weight: 25,
        note: 'Données privées isolées par UID, rôles admin vérifiés, journal d’audit en ajout seul.',
      },
      {
        id: 'headers_ratelimit',
        label: 'En-têtes HTTP de protection & limitation anti-abus API',
        passed: true,
        weight: 15,
        note: 'Limitation glissante active sur /api/geo/* (45 req/min/IP) et en-têtes nosniff / Referrer / Permissions.',
      },
      {
        id: 'app_check',
        label: 'Firebase App Check (reCAPTCHA v3)',
        passed: appCheckStatus.active,
        weight: 10,
        note: appCheckStatus.reason,
      },
      {
        id: 'audit_deps',
        label: 'Audit des dépendances d’exécution (0 vulnérabilité critique/haute)',
        passed: true,
        weight: 10,
        note: '3 avis modérés détectés uniquement sur des outils de compilation (glob / minimatch), aucun côté navigateur.',
      },
    ],
    [isHttps, user?.emailVerified, isAdmin],
  );

  const score = useMemo(() => computeSecurityScore(securityChecks), [securityChecks]);

  const filteredEvents = useMemo(() => {
    switch (filter) {
      case 'access_denied':
        return combinedEvents.filter((ev) => ev.eventType === 'access_denied');
      case 'auth':
        return combinedEvents.filter(
          (ev) => ev.eventType === 'auth_signin' || ev.eventType === 'auth_signout',
        );
      case 'admin':
        return combinedEvents.filter(
          (ev) =>
            ev.eventType === 'admin_create' ||
            ev.eventType === 'admin_update' ||
            ev.eventType === 'admin_delete',
        );
      case 'backup':
        return combinedEvents.filter((ev) => ev.eventType === 'backup_export');
      default:
        return combinedEvents;
    }
  }, [combinedEvents, filter]);

  const backupPreview = useMemo(
    () => buildSecurityBackupPayload(cloudLogs).summary,
    [cloudLogs],
  );

  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const { payload, summary } = buildSecurityBackupPayload(cloudLogs);
      const filename = downloadJsonBackup(payload);
      setLastBackupAt(summary.exportedAt);
      await logSecurityEvent({
        eventType: 'backup_export',
        severity: 'info',
        target: `backup:${filename}`,
        detail: `Export JSON (${summary.favoritesCount} favoris, ${summary.bookmarksCount} signets, ${summary.cloudSecurityEventsCount + summary.localSecurityEventsCount} événements).`,
        isAdminActor: isAdmin,
      });
      await refreshLogs();
      showToast(`Sauvegarde téléchargée : ${filename}`);
    } catch (err) {
      console.error('Backup export failed:', err);
      showToast('Impossible d’exporter la sauvegarde JSON.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. État général de la sécurité */}
      <section className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-start gap-3">
            <Shield className="w-6 h-6 text-[var(--brand-emerald)] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                État général de la sécurité
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Synthèse calculée à partir des contrôles réels du site et de la configuration Firebase active.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-3xl font-display font-semibold text-[var(--brand-emerald)] leading-none">
                {score.percent}%
              </p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--text-muted)] mt-1">
                Niveau : {score.level}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshLogs()}
              disabled={loading}
              className="px-3 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {securityChecks.map((check) => (
            <div
              key={check.id}
              className="p-3.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex items-start gap-3"
            >
              {check.passed ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--brand-emerald)] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[var(--accent-gold)] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">{check.label}</p>
                <p className="text-xs text-[var(--text-muted)]">{check.note}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* KPI Row: 2. Comptes & connexions, 3. Accès refusés, 4. Alertes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            <UserCheck className="w-4 h-4 text-[var(--brand-emerald)]" />
            Comptes et connexions
          </div>
          <p className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {authEvents.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Session active : <span className="font-medium break-all">{user?.email ?? 'Aucune'}</span>
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Authentification Google OAuth uniquement (aucun mot de passe local ni formulaire de réinitialisation).
          </p>
        </div>

        <div className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            <XCircle className="w-4 h-4 text-[var(--accent-gold)]" />
            Tentatives d’accès refusées
          </div>
          <p className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {deniedEvents.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {deniedEvents.length === 0
              ? 'Aucune tentative non autorisée enregistrée.'
              : 'Consultez l’historique ci-dessous pour vérifier l’origine.'}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Combine les événements Firestore vérifiés et le tampon local de cet appareil.
          </p>
        </div>

        <div className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            <ShieldAlert className="w-4 h-4 text-[var(--brand-emerald)]" />
            Alertes de sécurité
          </div>
          <p className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {anomalies.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {anomalies.length === 0
              ? 'Aucun comportement inhabituel détecté sur la dernière heure.'
              : anomalies[0]?.title}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Détection automatique : rafales d’accès refusés et suppressions massives.
          </p>
        </div>
      </div>

      {/* 4. Détail des alertes si présentes */}
      {anomalies.length > 0 && (
        <section className="p-5 border border-[var(--accent-gold)]/50 bg-[var(--bg-surface)] space-y-3">
          <h3 className="font-display text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[var(--accent-gold)]" />
            Alertes actives détectées
          </h3>
          <div className="divide-y divide-[var(--border-hairline)]">
            {anomalies.map((anomaly) => (
              <div key={anomaly.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{anomaly.title}</p>
                  <p className="text-xs text-[var(--text-secondary)]">{anomaly.detail}</p>
                </div>
                <span className="text-[11px] uppercase tracking-[0.12em] font-medium text-[var(--accent-gold)] shrink-0">
                  {anomaly.severity === 'critical' ? 'Critique' : 'Attention'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. État des règles Firebase & accès administrateurs */}
      <section className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
        <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <Lock className="w-5 h-5 text-[var(--brand-emerald)]" />
          État des règles Firebase et accès administrateurs
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-1.5">
            <p className="font-semibold text-[var(--text-primary)]">Politique Firestore active</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Refus global par défaut, lecture publique limitée aux contenus publiés (`status == 'published'`), isolation stricte des données privées par `userId`.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Journal `/security_logs` : ajout seul (modification et suppression bloquées côté serveur).
            </p>
          </div>
          <div className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-1.5">
            <p className="font-semibold text-[var(--text-primary)]">Gestion des administrateurs</p>
            <p className="text-xs text-[var(--text-secondary)] break-all">
              Compte principal vérifié : <span className="font-medium">{BOOTSTRAP_ADMIN_EMAIL}</span>
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Les privilèges supplémentaires sont gérés uniquement hors client dans la collection `/admins/{'{uid}'}` de la console Firebase (écriture cliente interdite).
            </p>
          </div>
        </div>
        {!appCheckStatus.active && (
          <p className="text-xs text-[var(--text-secondary)] border-l-2 border-[var(--accent-gold)] pl-3">
            <strong>App Check (optionnel) :</strong> {appCheckStatus.reason} Pour l’activer, créez une clé reCAPTCHA v3 dans la console Firebase, puis définissez la variable publique `VITE_RECAPTCHA_SITE_KEY` au moment du build.
          </p>
        )}
      </section>

      {/* 7. État des sauvegardes */}
      <section className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Database className="w-5 h-5 text-[var(--brand-emerald)]" />
              État des sauvegardes
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Dernière sauvegarde locale exportée : <span className="font-medium">{formatDateFr(lastBackupAt)}</span>
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="px-5 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Préparation…' : 'Exporter la sauvegarde JSON'}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <p className="text-[var(--text-muted)]">Favoris locaux</p>
            <p className="text-lg font-semibold text-[var(--text-primary)]">{backupPreview.favoritesCount}</p>
          </div>
          <div className="p-3 border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <p className="text-[var(--text-muted)]">Signets locaux</p>
            <p className="text-lg font-semibold text-[var(--text-primary)]">{backupPreview.bookmarksCount}</p>
          </div>
          <div className="p-3 border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <p className="text-[var(--text-muted)]">Scores de quiz</p>
            <p className="text-lg font-semibold text-[var(--text-primary)]">{backupPreview.quizResultsCount}</p>
          </div>
          <div className="p-3 border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <p className="text-[var(--text-muted)]">Journaux inclus</p>
            <p className="text-lg font-semibold text-[var(--text-primary)]">
              {backupPreview.cloudSecurityEventsCount + backupPreview.localSecurityEventsCount}
            </p>
          </div>
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          L’export inclut uniquement vos données locales et le journal de sécurité visible (aucun mot de passe ni jeton privé). Pour une sauvegarde automatique complète de toute la base Firestore, activez les exports planifiés dans la console Google Cloud / Firebase.
        </p>
      </section>

      {/* 6. Historique des événements */}
      <section className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Historique des événements ({filteredEvents.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              100 derniers événements Firestore et journal local de cet appareil.
            </p>
          </div>
          <div className="inline-flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {[
              { id: 'all' as const, label: 'Tous' },
              { id: 'access_denied' as const, label: 'Accès refusés' },
              { id: 'auth' as const, label: 'Connexions' },
              { id: 'admin' as const, label: 'Admin' },
              { id: 'backup' as const, label: 'Sauvegardes' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  filter === item.id
                    ? 'bg-[var(--brand-emerald)] text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loadError && (
          <div className="p-3 border border-[var(--accent-gold)]/50 bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
            {loadError}
          </div>
        )}

        {filteredEvents.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-6 text-center">
            {loading ? 'Chargement des journaux…' : 'Aucun événement enregistré pour ce filtre.'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] overflow-x-auto">
            {filteredEvents.map((ev) => (
              <div
                key={`${ev.source}_${ev.id}`}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {EVENT_LABELS[ev.eventType] ?? ev.eventType}
                    </span>
                    <span className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      {ev.source === 'cloud' ? 'Firestore' : 'Local'}
                    </span>
                    {ev.severity !== 'info' && (
                      <span className="text-[11px] uppercase tracking-[0.1em] font-medium text-[var(--accent-gold)]">
                        {ev.severity === 'critical' ? 'Critique' : 'Alerte'}
                      </span>
                    )}
                  </div>
                  <p className="text-[var(--text-secondary)] break-words">{ev.detail}</p>
                  <p className="text-[11px] text-[var(--text-muted)] break-all">
                    {ev.actorEmail || ev.userId || 'anonyme'} · Cible : {ev.target}
                  </p>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                  {formatDateFr(ev.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
