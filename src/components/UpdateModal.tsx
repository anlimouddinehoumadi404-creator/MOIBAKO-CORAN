import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  History,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import type {
  ChannelResolution,
  InstallChannel,
  UpdateActionResult,
  UpdateEvaluation,
  UpdatePlatformKind,
} from '../types';
import { getInstallChannelLabel } from '../lib/distributionChannel';
import {
  formatReleaseDateFr,
  getDistributionModeLabel,
  getPlatformLabel,
  isSafeHttpsUrl,
} from '../utils/updateEngine';

interface UpdateModalProps {
  evaluation: UpdateEvaluation;
  platformKind: UpdatePlatformKind;
  channelInfo: ChannelResolution;
  applying: boolean;
  onUpdateNow: (channel?: InstallChannel) => Promise<UpdateActionResult>;
  onDismiss: () => void;
  onOpenHistory: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  evaluation,
  platformKind,
  channelInfo,
  applying,
  onUpdateNow,
  onDismiss,
  onOpenHistory,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const rel = evaluation.latestRelease;
  const isMandatory = evaluation.isMandatory;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isMandatory) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isMandatory, onDismiss]);

  const handleApply = async (channel?: InstallChannel) => {
    setFeedback(null);
    const res = await onUpdateNow(channel);
    if (res.action !== 'sw_reloaded' && res.action !== 'page_reloaded') {
      setFeedback(res.message);
    }
  };

  const hasValidDownload = Boolean(rel?.downloadUrl && isSafeHttpsUrl(rel.downloadUrl));
  const hasValidPlay = Boolean(rel?.playStoreUrl && isSafeHttpsUrl(rel.playStoreUrl));
  const activeChannel = channelInfo.effectiveChannel;

  const primaryLabel =
    activeChannel === 'google_play'
      ? channelInfo.playInAppUpdateAvailable
        ? isMandatory
          ? 'Mettre à jour via Google Play (immédiate)'
          : 'Mettre à jour via Google Play (intégrée)'
        : 'Ouvrir Google Play pour mettre à jour'
      : activeChannel === 'direct_apk'
        ? channelInfo.nativeApkInstallerAvailable
          ? 'Télécharger et installer l’APK'
          : 'Télécharger l’APK officielle'
        : 'Mettre à jour maintenant';

  const PrimaryIcon =
    activeChannel === 'google_play'
      ? Store
      : activeChannel === 'direct_apk'
        ? Download
        : CheckCircle2;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
      data-testid="update-modal"
      onClick={() => {
        if (!isMandatory) onDismiss();
      }}
    >
      <div
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border ${
          isMandatory ? 'border-[#E50914]' : 'border-[var(--border-hairline)]'
        } p-6 space-y-5 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p
              className={`text-[11px] uppercase tracking-[0.2em] font-semibold inline-flex items-center gap-1.5 ${
                isMandatory ? 'text-[#E50914]' : 'text-[var(--accent-gold)]'
              }`}
            >
              {isMandatory ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Mise à jour obligatoire</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Mise à jour disponible</span>
                </>
              )}
            </p>
            <h2
              id="update-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]"
            >
              {isMandatory
                ? 'Mise à jour requise pour continuer'
                : 'Une nouvelle mise à jour est disponible'}
            </h2>
          </div>
          {!isMandatory && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fermer la notification de mise à jour"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Version transition & active distribution channel bar */}
        <div className="p-3.5 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span className="text-[var(--text-secondary)]">v{evaluation.currentVersion}</span>
              <ArrowRight className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="font-semibold text-[var(--text-primary)]">
                v{evaluation.targetVersion}
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {getPlatformLabel(platformKind)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] border-t border-[var(--border-hairline)] pt-2">
            {activeChannel === 'google_play' ? (
              <Store className="w-3.5 h-3.5 text-[var(--brand-emerald)] shrink-0" aria-hidden="true" />
            ) : activeChannel === 'direct_apk' ? (
              <Smartphone className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-[var(--brand-emerald)] shrink-0" aria-hidden="true" />
            )}
            <span>
              Canal actif : <strong>{getInstallChannelLabel(activeChannel)}</strong>
            </span>
          </div>
        </div>

        {/* Unified release notes & compatibility */}
        {rel ? (
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-semibold text-[var(--text-primary)]">{rel.title}</p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Publiée le {formatReleaseDateFr(rel.publishedAt)} ·{' '}
                {getDistributionModeLabel(rel.distributionMode)}
                {rel.minSupportedVersion ? ` · Compatible dès v${rel.minSupportedVersion}` : ''}
              </p>
              {rel.releaseNotes && (
                <p className="mt-2 text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                  {rel.releaseNotes}
                </p>
              )}
            </div>

            {rel.addedFeatures.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wider font-semibold text-[var(--brand-emerald)]">
                  Fonctionnalités ajoutées
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {rel.addedFeatures.map((item, i) => (
                    <li key={`add-${i}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {rel.improvements.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wider font-semibold text-[var(--accent-gold)]">
                  Améliorations &amp; modifications
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {rel.improvements.map((item, i) => (
                    <li key={`imp-${i}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {rel.fixes.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wider font-semibold text-[var(--text-primary)]">
                  Corrections
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {rel.fixes.map((item, i) => (
                    <li key={`fix-${i}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {rel.removedFeatures.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wider font-semibold text-[#E50914]">
                  Éléments supprimés
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {rel.removedFeatures.map((item, i) => (
                    <li key={`rem-${i}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {rel.sha256Checksum && activeChannel !== 'google_play' && (
              <div className="p-2.5 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11px] space-y-1">
                <p className="text-[var(--text-muted)] font-medium">
                  Empreinte d’intégrité SHA-256 (APK officiel)
                </p>
                <p className="font-mono break-all text-[var(--text-primary)]">
                  {rel.sha256Checksum}
                </p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {evaluation.reason === 'sw_waiting'
              ? 'Une nouvelle version du Service Worker est prête à être activée pour votre application Web / PWA.'
              : 'Un nouveau build de MOIBAKO CORAN est disponible sur le serveur. Actualisez l’application pour charger les dernières améliorations.'}
          </p>
        )}

        {/* Data safety & honest confirmation notice */}
        <div className="p-3 bg-[var(--brand-emerald-soft)] border border-[var(--brand-emerald)]/30 text-xs text-[var(--text-primary)] flex items-start gap-2.5">
          <ShieldCheck
            className="w-4 h-4 text-[var(--brand-emerald)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            Vos comptes, favoris, historiques, téléchargements hors ligne, préférences et progression
            de lecture sont conservés. Une mise à jour n’est déclarée réussie qu’après confirmation
            réelle de la version installée.
          </span>
        </div>

        {feedback && (
          <div
            role="status"
            className="p-3 bg-[var(--bg-subtle)] border border-[var(--accent-gold)]/50 text-xs text-[var(--text-primary)]"
          >
            {feedback}
          </div>
        )}

        {/* Primary channel-routed action */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            disabled={applying}
            onClick={() => void handleApply(activeChannel)}
            className={`flex-1 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
              isMandatory
                ? 'bg-[#E50914] hover:bg-[#B80710]'
                : 'bg-[var(--brand-emerald)] hover:bg-[var(--brand-emerald-hover)]'
            }`}
          >
            {applying ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <PrimaryIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{primaryLabel}</span>
          </button>

          {!isMandatory && (
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] px-5 py-2.5 border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Plus tard
            </button>
          )}
        </div>

        {/* Alternate distribution channel links when published */}
        {((activeChannel !== 'google_play' && hasValidPlay) ||
          (activeChannel !== 'direct_apk' && hasValidDownload)) && (
          <div className="flex flex-wrap gap-2">
            {activeChannel !== 'google_play' && hasValidPlay && (
              <button
                type="button"
                disabled={applying}
                onClick={() => void handleApply('google_play')}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Passer par Google Play</span>
              </button>
            )}
            {activeChannel !== 'direct_apk' && hasValidDownload && (
              <button
                type="button"
                disabled={applying}
                onClick={() => void handleApply('direct_apk')}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Télécharger l’APK officielle</span>
              </button>
            )}
          </div>
        )}

        {!isMandatory && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onDismiss();
                onOpenHistory();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Voir l’historique des mises à jour</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
