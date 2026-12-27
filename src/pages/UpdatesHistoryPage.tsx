import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Globe,
  HardDriveDownload,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import type {
  AppReleaseDoc,
  ChannelResolution,
  ConfirmedUpdateNotice,
  InstallChannelOverride,
  PendingUpdateRecord,
  ServerVersionInfo,
  UpdateEvaluation,
  UpdatePlatformKind,
} from '../types';
import type { ServiceWorkerStatus } from '../hooks/useAppUpdates';
import {
  getInstallChannelLabel,
  getInstallChannelSourceLabel,
  getReleaseChannelReadiness,
} from '../lib/distributionChannel';
import {
  compareSha256,
  computeSha256Hex,
  formatReleaseDateFr,
  getDistributionModeLabel,
  getPlatformLabel,
  isSafeHttpsUrl,
  SHA256_HEX_REGEX,
} from '../utils/updateEngine';
import {
  createPreUpdateBackup,
  exportLocalDataBackupFile,
  getLastPreUpdateBackup,
} from '../lib/updateBackup';

interface UpdatesHistoryPageProps {
  currentVersion: string;
  currentBuildId: string;
  serverInfo: ServerVersionInfo | null;
  releases: AppReleaseDoc[];
  swStatus: ServiceWorkerStatus;
  checking: boolean;
  lastCheckedAt: string | null;
  checkError: string | null;
  platformKind: UpdatePlatformKind;
  channelInfo: ChannelResolution;
  pendingUpdate: PendingUpdateRecord | null;
  confirmedUpdateNotice: ConfirmedUpdateNotice | null;
  evaluation: UpdateEvaluation;
  onChangeChannelPreference: (channel: InstallChannelOverride) => void;
  onClearPendingUpdate: () => void;
  onDismissConfirmedNotice: () => void;
  onCheckNow: () => Promise<void>;
  onOpenUpdateModal: () => void;
  onOpenApkModal?: () => void;
  apkVersion?: string | null;
  onToast: (msg: string) => void;
}

export const UpdatesHistoryPage: React.FC<UpdatesHistoryPageProps> = ({
  currentVersion,
  currentBuildId,
  serverInfo,
  releases,
  swStatus,
  checking,
  lastCheckedAt,
  checkError,
  platformKind,
  channelInfo,
  pendingUpdate,
  confirmedUpdateNotice,
  evaluation,
  onChangeChannelPreference,
  onClearPendingUpdate,
  onDismissConfirmedNotice,
  onCheckNow,
  onOpenUpdateModal,
  onOpenApkModal,
  apkVersion,
  onToast,
}) => {
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(
    () => getLastPreUpdateBackup()?.createdAt ?? null,
  );
  const [expectedHash, setExpectedHash] = useState('');
  const [computedHash, setComputedHash] = useState<string | null>(null);
  const [hashFileName, setHashFileName] = useState<string | null>(null);
  const [hashBusy, setHashBusy] = useState(false);

  const publishedReleases = releases.filter((r) => r.status === 'published');

  const handleInternalBackup = () => {
    const snap = createPreUpdateBackup();
    if (snap) {
      setLastBackupAt(snap.createdAt);
      onToast('Sauvegarde locale interne créée sans supprimer aucune donnée.');
    } else {
      onToast('Impossible de créer la sauvegarde locale (quota navigateur atteint).');
    }
  };

  const handleExportBackup = () => {
    try {
      const snap = exportLocalDataBackupFile();
      setLastBackupAt(snap.createdAt);
      onToast('Sauvegarde JSON exportée sur votre appareil.');
    } catch {
      onToast('Export impossible dans ce navigateur.');
    }
  };

  const handleVerifyFile = async (file: File | null) => {
    if (!file) return;
    setHashBusy(true);
    setComputedHash(null);
    setHashFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const hex = await computeSha256Hex(buffer);
      setComputedHash(hex);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur de calcul SHA-256.');
    } finally {
      setHashBusy(false);
    }
  };

  const swLabel =
    swStatus === 'update_waiting'
      ? 'Nouvelle version prête'
      : swStatus === 'registered'
        ? 'Actif (mode hors ligne)'
        : swStatus === 'checking'
          ? 'Vérification…'
          : swStatus === 'error'
            ? 'Erreur d’enregistrement'
            : 'Non pris en charge';

  const hashMatch =
    computedHash && SHA256_HEX_REGEX.test(expectedHash.trim())
      ? compareSha256(computedHash, expectedHash)
      : null;

  return (
    <div
      className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-10"
      data-testid="updates-history-page"
    >
      <header className="space-y-3 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Mises à jour &amp; Intégrité · MOIBAKO CORAN
        </p>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
              Historique des mises à jour
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
              Gestion centralisée des deux canaux officiels : téléchargement direct APK et Google
              Play Store, avec une seule fiche de version et confirmation réelle d’installation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={checking}
              onClick={() => void onCheckNow()}
              className="min-h-[42px] px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {checking ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Vérifier les mises à jour</span>
            </button>
            {onOpenApkModal && (
              <button
                type="button"
                onClick={onOpenApkModal}
                data-testid="updates-apk-button"
                className="min-h-[42px] px-4 py-2 border border-[var(--accent-gold)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--accent-gold-soft)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>{apkVersion ? `Télécharger l’APK (v${apkVersion})` : 'Télécharger l’APK'}</span>
              </button>
            )}
            {evaluation.hasUpdate && (
              <button
                type="button"
                onClick={onOpenUpdateModal}
                className={`min-h-[42px] px-4 py-2 text-sm font-medium cursor-pointer ${
                  evaluation.isMandatory
                    ? 'bg-[#E50914] text-white'
                    : 'bg-[var(--accent-gold)] text-[#0B0D0C]'
                }`}
              >
                Voir la mise à jour v{evaluation.targetVersion}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Pending / Confirmed Update Honest Status Banners */}
      {pendingUpdate && (
        <div
          role="status"
          data-testid="pending-update-banner"
          className="p-4 border border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Clock className="w-4 h-4 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                Mise à jour v{pendingUpdate.targetVersion} en attente de confirmation réelle
              </p>
              <p className="text-[var(--text-secondary)]">
                Canal : <strong>{getInstallChannelLabel(pendingUpdate.channel)}</strong> · Lancée le{' '}
                {new Date(pendingUpdate.startedAt).toLocaleString('fr-FR')}. Version actuellement
                détectée : <span className="font-mono">v{currentVersion}</span>. Elle ne sera
                confirmée qu’une fois la nouvelle version réellement installée et lancée.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearPendingUpdate}
            className="px-3 py-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11px] font-medium cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap"
          >
            Effacer le suivi
          </button>
        </div>
      )}

      {confirmedUpdateNotice && (
        <div
          role="status"
          data-testid="confirmed-update-banner"
          className="p-4 border border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] flex flex-wrap items-start justify-between gap-3 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="w-4 h-4 text-[var(--brand-emerald)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">
                Mise à jour v{confirmedUpdateNotice.version} confirmée installée
              </p>
              <p className="text-[var(--text-secondary)]">
                Canal : <strong>{getInstallChannelLabel(confirmedUpdateNotice.channel)}</strong> ·
                Confirmée le {new Date(confirmedUpdateNotice.confirmedAt).toLocaleString('fr-FR')}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissConfirmedNotice}
            aria-label="Fermer la confirmation"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live status KPIs */}
      <section
        aria-label="État des versions"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]"
      >
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--text-muted)]">Version installée</p>
          <p
            className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums"
            data-testid="updates-current-version"
          >
            v{currentVersion}
          </p>
          <p className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5">
            {currentBuildId}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--text-muted)]">Version serveur</p>
          <p
            className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums"
            data-testid="updates-server-version"
          >
            {serverInfo ? `v${serverInfo.version}` : 'Indisponible'}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {serverInfo?.environment === 'production' ? 'Production' : 'Développement'}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--text-muted)]">Service Worker (PWA)</p>
          <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{swLabel}</p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {lastCheckedAt
              ? `Vérifié à ${new Date(lastCheckedAt).toLocaleTimeString('fr-FR')}`
              : 'Vérification initiale…'}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--text-muted)]">Canal actif détecté</p>
          <p
            className="mt-1 text-sm font-semibold text-[var(--text-primary)]"
            data-testid="updates-active-channel"
          >
            {getInstallChannelLabel(channelInfo.effectiveChannel)}
          </p>
          <p className="text-[11px] mt-0.5">
            {evaluation.hasUpdate ? (
              <span className={evaluation.isMandatory ? 'text-[#E50914]' : 'text-[var(--accent-gold)]'}>
                {evaluation.isMandatory ? 'Mise à jour obligatoire' : 'Nouvelle version disponible'}
              </span>
            ) : (
              <span className="text-[var(--brand-emerald)]">À jour · {getPlatformLabel(platformKind)}</span>
            )}
          </p>
        </div>
      </section>

      {/* Centralized Dual-Channel Selector & Native Capabilities */}
      <section
        className="p-5 sm:p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4"
        data-testid="distribution-channel-panel"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Canal de distribution &amp; redirection automatique
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Source de détection : <strong>{getInstallChannelSourceLabel(channelInfo.source)}</strong>.
            </p>
          </div>
          <div className="space-y-1 shrink-0 min-w-[240px]">
            <label
              htmlFor="install-channel-select"
              className="block text-[11px] font-medium text-[var(--text-muted)]"
            >
              Canal préféré pour les mises à jour
            </label>
            <select
              id="install-channel-select"
              data-testid="install-channel-select"
              value={channelInfo.override}
              onChange={(e) => onChangeChannelPreference(e.target.value as InstallChannelOverride)}
              className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="auto">
                Détection automatique ({getInstallChannelLabel(channelInfo.detectedChannel)})
              </option>
              <option value="direct_apk">APK officiel direct (site MOIBAKO CORAN)</option>
              <option value="google_play">Google Play Store</option>
              <option value="web_pwa">Web / PWA (navigateur)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-[var(--border-hairline)]">
          <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1">
            <p className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Installateur Android APK direct</span>
            </p>
            <p className="text-[var(--text-secondary)]">
              {channelInfo.nativeApkInstallerAvailable
                ? 'Actif : téléchargement sécurisé + lancement direct de l’installateur Android.'
                : 'Mode Web : téléchargement HTTPS du fichier APK signé + vérification SHA-256 locale.'}
            </p>
          </div>
          <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1">
            <p className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-[var(--brand-emerald)]" aria-hidden="true" />
              <span>Mises à jour intégrées Google Play</span>
            </p>
            <p className="text-[var(--text-secondary)]">
              {channelInfo.playInAppUpdateAvailable
                ? 'Actif : API officielle Play In-App Updates disponible (immédiate ou flexible).'
                : 'Mode Web : redirection vers la fiche officielle Google Play HTTPS lorsqu’elle est publiée.'}
            </p>
          </div>
        </div>
      </section>

      {checkError && (
        <div
          role="alert"
          className="p-3.5 border border-[var(--accent-gold)]/50 bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)]"
        >
          {checkError}
        </div>
      )}

      {/* Published Release History Timeline (single unified record per version) */}
      <section className="space-y-4">
        <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
          Journal des versions (unifié APK &amp; Google Play)
        </h2>

        <div className="space-y-4">
          {publishedReleases.map((rel) => {
            const ready = getReleaseChannelReadiness(rel);
            return (
              <article
                key={rel.id}
                className="p-5 sm:p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xl font-semibold text-[var(--text-primary)]">
                        v{rel.version}
                      </span>
                      <h3 className="text-base font-semibold text-[var(--text-primary)]">
                        {rel.title}
                      </h3>
                      {rel.isMandatory && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E50914]">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          Obligatoire
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Publiée le {formatReleaseDateFr(rel.publishedAt)} ·{' '}
                      {getDistributionModeLabel(rel.distributionMode)}
                      {rel.minSupportedVersion ? ` · Compatible dès v${rel.minSupportedVersion}` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          ready.hasApkUrl ? 'text-[var(--brand-emerald)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                        APK direct : {ready.hasApkUrl ? 'Disponible' : 'En attente'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          ready.hasPlayUrl ? 'text-[var(--brand-emerald)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5" aria-hidden="true" />
                        Google Play : {ready.hasPlayUrl ? 'Disponible' : 'En attente'}
                      </span>
                      {ready.supportsWeb && (
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                          Web / PWA
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {rel.playStoreUrl && isSafeHttpsUrl(rel.playStoreUrl) && (
                      <a
                        href={rel.playStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-hairline)] text-xs font-medium hover:border-[var(--brand-emerald)]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        Google Play
                      </a>
                    )}
                    {rel.downloadUrl && isSafeHttpsUrl(rel.downloadUrl) && (
                      <a
                        href={rel.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-hairline)] text-xs font-medium hover:border-[var(--brand-emerald)]"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        APK officiel
                      </a>
                    )}
                  </div>
                </div>

                {rel.releaseNotes && (
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                    {rel.releaseNotes}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {rel.addedFeatures.length > 0 && (
                    <div className="space-y-1">
                      <p className="uppercase tracking-wider font-semibold text-[var(--brand-emerald)]">
                        Nouvelles fonctionnalités
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                        {rel.addedFeatures.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {rel.improvements.length > 0 && (
                    <div className="space-y-1">
                      <p className="uppercase tracking-wider font-semibold text-[var(--accent-gold)]">
                        Améliorations
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                        {rel.improvements.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {rel.fixes.length > 0 && (
                    <div className="space-y-1">
                      <p className="uppercase tracking-wider font-semibold text-[var(--text-primary)]">
                        Corrections
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                        {rel.fixes.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {rel.sha256Checksum && (
                  <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono break-all text-[var(--text-muted)]">
                      SHA-256 : {rel.sha256Checksum}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setExpectedHash(rel.sha256Checksum);
                        onToast('Empreinte copiée dans le vérificateur ci-dessous.');
                      }}
                      className="text-[var(--brand-emerald)] font-medium hover:underline cursor-pointer"
                    >
                      Vérifier un fichier
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          {/* Real installed baseline version */}
          <article className="p-5 sm:p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xl font-semibold text-[var(--text-primary)]">
                v{currentVersion}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-emerald)]">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Version installée actuelle
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Coran complet, Bibliothèque de Corans, Récitateurs du monde, Invocations audio,
              Boussole &amp; Qibla réelle, Téléchargements hors connexion isolés par utilisateur et
              système centralisé de mises à jour (APK direct, Google Play &amp; Web/PWA).
            </p>
            {publishedReleases.length === 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                Les nouvelles versions publiées depuis l’espace administrateur apparaîtront
                automatiquement au-dessus de cette entrée pour les deux canaux simultanément.
              </p>
            )}
          </article>
        </div>
      </section>

      {/* Pre-update Backup & Integrity Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 sm:p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[var(--brand-emerald)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                Protection &amp; sauvegarde des données
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                Aucune mise à jour ne supprime les comptes, favoris, historiques, téléchargements
                IndexedDB, préférences ou progression de lecture.
              </p>
            </div>
          </div>
          {lastBackupAt && (
            <p className="text-xs text-[var(--text-muted)]">
              Dernière sauvegarde locale : {new Date(lastBackupAt).toLocaleString('fr-FR')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleInternalBackup}
              className="min-h-[40px] px-4 py-2 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
            >
              Créer une sauvegarde interne
            </button>
            <button
              type="button"
              onClick={handleExportBackup}
              className="min-h-[40px] px-4 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
              Exporter (JSON)
            </button>
          </div>
        </section>

        <section className="p-5 sm:p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-5 h-5 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                Vérifier l’intégrité d’un fichier (SHA-256)
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                Contrôlez localement l’authenticité d’une APK officielle avant installation (calcul
                réel dans votre navigateur, aucun fichier envoyé).
              </p>
            </div>
          </div>
          <input
            className="w-full px-3 py-2 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)]"
            placeholder="Coller l’empreinte SHA-256 officielle (64 caractères hexadécimaux)"
            value={expectedHash}
            onChange={(e) => setExpectedHash(e.target.value)}
          />
          <label className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer">
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hashBusy ? 'Calcul en cours…' : 'Choisir un fichier (.apk, etc.)'}</span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => void handleVerifyFile(e.target.files?.[0] ?? null)}
            />
          </label>
          {computedHash && (
            <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1 text-[11px]">
              <p className="text-[var(--text-muted)]">Fichier : {hashFileName}</p>
              <p className="font-mono break-all text-[var(--text-primary)]">
                SHA-256 calculé : {computedHash}
              </p>
              {hashMatch === true && (
                <p className="text-[var(--brand-emerald)] font-semibold">
                  ✓ Intégrité vérifiée : l’empreinte correspond exactement.
                </p>
              )}
              {hashMatch === false && (
                <p className="text-[#E50914] font-semibold">
                  ✗ Attention : l’empreinte ne correspond pas. Ne pas installer ce fichier.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Honest Platform & Dual-Channel Architecture Matrix */}
      <section className="p-5 border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)] space-y-2 leading-relaxed">
        <p className="font-semibold text-[var(--text-primary)]">
          Architecture double canal &amp; état de configuration réel
        </p>
        <ul className="list-disc list-inside space-y-1">
          <li>
            <strong>Source unique de vérité</strong> : les deux canaux partagent la même version,
            les mêmes notes de publication, la compatibilité minimale et le mode obligatoire via
            Firestore (<code className="font-mono">app_releases</code>).
          </li>
          <li>
            <strong>Canal 1 — Téléchargement direct APK</strong> : depuis un navigateur Web,
            propose le téléchargement HTTPS officiel et la vérification SHA-256 locale. Dans un
            conteneur Android exposant le pont natif (<code className="font-mono">MoibakoNativeBridge.downloadAndInstallApk</code>),
            lance le processus officiel d’installation Android.
          </li>
          <li>
            <strong>Canal 2 — Google Play Store</strong> : redirige vers la fiche officielle HTTPS
            en mode Web, et utilise les mises à jour intégrées officielles Play In-App Updates
            (immédiate si obligatoire, flexible si facultative) via{' '}
            <code className="font-mono">MoibakoNativeBridge.startPlayInAppUpdate</code> dans la
            version native Android publiée sur Google Play Console.
          </li>
          <li>
            <strong>Confirmation stricte</strong> : aucune mise à jour n’est déclarée réussie tant
            que la nouvelle version réellement installée n’a pas été confirmée.
          </li>
        </ul>
      </section>
    </div>
  );
};
