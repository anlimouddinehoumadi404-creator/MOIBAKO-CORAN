import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  History,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { AppReleaseDoc } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { formatReleaseDateFr, isSafeHttpsUrl } from '../utils/updateEngine';

interface ApkDownloadModalProps {
  apkRelease: AppReleaseDoc | null;
  playStoreRelease: AppReleaseDoc | null;
  currentVersion: string;
  isAdmin: boolean;
  onTrackDownload?: (channel: 'direct_apk' | 'google_play', targetVersion: string) => void;
  onClose: () => void;
  onOpenUpdates: () => void;
  onOpenAdmin: () => void;
  onToast: (msg: string) => void;
}

export const ApkDownloadModal: React.FC<ApkDownloadModalProps> = ({
  apkRelease,
  playStoreRelease,
  currentVersion,
  isAdmin,
  onTrackDownload,
  onClose,
  onOpenUpdates,
  onOpenAdmin,
  onToast,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const hasValidApk = Boolean(apkRelease?.downloadUrl && isSafeHttpsUrl(apkRelease.downloadUrl));
  const playUrl =
    (apkRelease?.playStoreUrl && isSafeHttpsUrl(apkRelease.playStoreUrl)
      ? apkRelease.playStoreUrl
      : playStoreRelease?.playStoreUrl && isSafeHttpsUrl(playStoreRelease.playStoreUrl)
        ? playStoreRelease.playStoreUrl
        : null);

  const handleCopySha = async () => {
    if (!apkRelease?.sha256Checksum) return;
    try {
      await navigator.clipboard.writeText(apkRelease.sha256Checksum);
      setCopiedHash(true);
      onToast('Empreinte SHA-256 copiée.');
      window.setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      onToast('Copie impossible automatiquement.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-modal-title"
      data-testid="apk-download-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[var(--accent-gold)] inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Application Android · MOIBAKO CORAN</span>
            </p>
            <h2
              id="apk-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]"
            >
              {hasValidApk
                ? `Télécharger l’APK v${apkRelease!.version}`
                : 'Télécharger l’application (APK)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de téléchargement APK"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hasValidApk ? (
          <div className="space-y-4">
            <div className="p-3.5 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                Version v{apkRelease!.version}
              </span>
              <span className="text-[var(--text-muted)]">
                Publiée le {formatReleaseDateFr(apkRelease!.publishedAt)}
              </span>
            </div>

            {apkRelease!.releaseNotes && (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                {apkRelease!.releaseNotes}
              </p>
            )}

            <a
              href={apkRelease!.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={`moibako-coran-v${apkRelease!.version}.apk`}
              data-testid="apk-direct-download-link"
              onClick={() => {
                onTrackDownload?.('direct_apk', apkRelease!.version);
                onToast('Téléchargement HTTPS lancé — l’installation sera confirmée après lancement de la nouvelle version.');
              }}
              className="w-full min-h-[46px] px-5 py-3 bg-[var(--brand-emerald)] hover:bg-[var(--brand-emerald-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Télécharger le fichier APK (v{apkRelease!.version})</span>
            </a>

            {playUrl && (
              <a
                href={playUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  onTrackDownload?.(
                    'google_play',
                    playStoreRelease?.version || apkRelease!.version,
                  );
                }}
                className="w-full min-h-[42px] px-4 py-2.5 border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Ouvrir sur Google Play</span>
              </a>
            )}

            {apkRelease!.sha256Checksum && (
              <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)] font-medium">
                    Empreinte officielle SHA-256
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySha()}
                    className="inline-flex items-center gap-1 text-[var(--brand-emerald)] font-medium hover:underline cursor-pointer"
                  >
                    {copiedHash ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedHash ? 'Copiée' : 'Copier'}</span>
                  </button>
                </div>
                <p className="font-mono break-all text-[var(--text-primary)]">
                  {apkRelease!.sha256Checksum}
                </p>
              </div>
            )}

            <ol className="space-y-1.5 text-xs text-[var(--text-secondary)] list-decimal list-inside leading-relaxed">
              <li>Téléchargez le fichier APK officiel via le bouton HTTPS ci-dessus.</li>
              <li>
                Sur Android, autorisez l’installation depuis votre navigateur si demandé par le
                système.
              </li>
              <li>
                Vérifiez l’empreinte SHA-256 dans « Historique des mises à jour » avant de lancer
                l’installation.
              </li>
            </ol>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/50 text-xs text-[var(--text-primary)] flex items-start gap-2.5 leading-relaxed">
              <AlertCircle
                className="w-4 h-4 text-[var(--accent-gold)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Aucun fichier APK signé n’est encore publié</p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Pour votre sécurité, aucun faux fichier APK n’est proposé. Dès que l’administrateur
                  publiera le lien HTTPS officiel du fichier <code className="font-mono">.apk</code>{' '}
                  dans « Gestion des mises à jour », le téléchargement direct s’activera ici.
                </p>
              </div>
            </div>

            {playUrl && (
              <a
                href={playUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 py-2.5 bg-[var(--brand-emerald)] hover:bg-[var(--brand-emerald-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Télécharger sur Google Play</span>
              </a>
            )}

            {/* Real immediate alternative: Installable Web App (PWA) */}
            <div className="p-4 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-3">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Installer MOIBAKO CORAN dès maintenant (version Web / PWA v{currentVersion})
              </p>
              {isInstalled ? (
                <p className="text-xs text-[var(--brand-emerald)] font-medium">
                  ✓ L’application est déjà installée sur cet appareil.
                </p>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-[var(--brand-emerald)] hover:bg-[var(--brand-emerald-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Installer l’application maintenant</span>
                </button>
              ) : isIOS ? (
                <ol className="space-y-1 text-xs text-[var(--text-secondary)] list-decimal list-inside leading-relaxed">
                  <li>Touchez le bouton Partager dans la barre de Safari.</li>
                  <li>Sélectionnez « Sur l’écran d’accueil ».</li>
                  <li>Validez avec « Ajouter » pour l’utiliser comme une application.</li>
                </ol>
              ) : (
                <ol className="space-y-1 text-xs text-[var(--text-secondary)] list-decimal list-inside leading-relaxed">
                  <li>
                    Sur Android (Chrome, Edge, Samsung Internet), ouvrez le menu{' '}
                    <span className="font-mono">⋮</span> du navigateur.
                  </li>
                  <li>
                    Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».
                  </li>
                  <li>
                    L’icône MOIBAKO CORAN apparaîtra sur votre téléphone avec le mode hors ligne.
                  </li>
                </ol>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="w-full min-h-[42px] px-4 py-2.5 border border-[var(--accent-gold)] text-sm font-medium text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] transition-colors cursor-pointer"
              >
                Ajouter le lien APK officiel (Administration → Mises à jour)
              </button>
            )}
          </div>
        )}

        <div className="p-3 bg-[var(--brand-emerald-soft)] border border-[var(--brand-emerald)]/30 text-xs text-[var(--text-primary)] flex items-start gap-2.5">
          <ShieldCheck
            className="w-4 h-4 text-[var(--brand-emerald)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            Vos favoris, téléchargements hors ligne, préférences et progression de lecture sont
            toujours conservés lors d’une mise à jour.
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpdates();
            }}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Historique &amp; vérificateur SHA-256</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
