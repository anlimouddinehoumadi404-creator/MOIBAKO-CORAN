import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  CURRENT_APP_VERSION,
  CURRENT_BUILD_ID,
  UPDATE_CHECK_INTERVAL_MS,
} from '../config/appVersion';
import type {
  AppReleaseDoc,
  ChannelResolution,
  ConfirmedUpdateNotice,
  InstallChannel,
  InstallChannelOverride,
  PendingUpdateRecord,
  ServerVersionInfo,
  UpdateActionResult,
  UpdateEvaluation,
} from '../types';
import { fetchAppReleases, fetchServerVersion } from '../lib/appReleasesApi';
import {
  getNativeBridge,
  loadChannelOverride,
  loadConfirmedUpdateNotice,
  loadPendingUpdate,
  reconcilePendingUpdate,
  resolveInstallChannel,
  saveChannelOverride,
  saveConfirmedUpdateNotice,
  savePendingUpdate,
} from '../lib/distributionChannel';
import { createPreUpdateBackup, ensureDataSchemaRecorded } from '../lib/updateBackup';
import {
  detectPlatformKind,
  evaluateUpdateStatus,
  getUpdateDismissKey,
  isSafeHttpsUrl,
} from '../utils/updateEngine';

const DISMISSED_KEY = 'moibako_dismissed_update_version_v1';

export type ServiceWorkerStatus =
  | 'unsupported'
  | 'checking'
  | 'registered'
  | 'update_waiting'
  | 'error';

export function useAppUpdates() {
  const [serverInfo, setServerInfo] = useState<ServerVersionInfo | null>(null);
  const [releases, setReleases] = useState<AppReleaseDoc[]>([]);
  const [swStatus, setSwStatus] = useState<ServiceWorkerStatus>('unsupported');
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [channelOverride, setChannelOverrideState] = useState<InstallChannelOverride>(() =>
    loadChannelOverride(),
  );
  const [pendingUpdate, setPendingUpdate] = useState<PendingUpdateRecord | null>(() =>
    loadPendingUpdate(),
  );
  const [confirmedUpdateNotice, setConfirmedUpdateNotice] =
    useState<ConfirmedUpdateNotice | null>(() => loadConfirmedUpdateNotice());
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });
  const [manualModalOpen, setManualModalOpen] = useState(false);

  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const platformKind = useMemo(() => detectPlatformKind(), []);
  const channelInfo: ChannelResolution = useMemo(
    () =>
      resolveInstallChannel({
        fallbackVersion: CURRENT_APP_VERSION,
        override: channelOverride,
      }),
    [channelOverride],
  );
  const effectiveInstalledVersion = channelInfo.installedVersion;

  // Ensure non-destructive data schema tracking is recorded once
  useEffect(() => {
    ensureDataSchemaRecorded();
  }, []);

  // Reconcile any previously launched update strictly against the ACTUALLY running version/buildId
  useEffect(() => {
    if (!pendingUpdate) return;
    const { stillPending, confirmed } = reconcilePendingUpdate(
      pendingUpdate,
      effectiveInstalledVersion,
      CURRENT_BUILD_ID,
    );
    if (confirmed) {
      savePendingUpdate(null);
      saveConfirmedUpdateNotice(confirmed);
      setPendingUpdate(null);
      setConfirmedUpdateNotice(confirmed);
    } else if (!stillPending) {
      savePendingUpdate(null);
      setPendingUpdate(null);
    }
  }, [effectiveInstalledVersion, pendingUpdate]);

  const setChannelPreference = useCallback((next: InstallChannelOverride) => {
    saveChannelOverride(next);
    setChannelOverrideState(next);
  }, []);

  const recordPendingUpdate = useCallback(
    (channel: InstallChannel, targetVersion: string, targetBuildId: string | null = null) => {
      const record: PendingUpdateRecord = {
        targetVersion,
        targetBuildId,
        initialVersion: effectiveInstalledVersion,
        initialBuildId: CURRENT_BUILD_ID,
        channel,
        startedAt: new Date().toISOString(),
        status: 'awaiting_confirmation',
      };
      savePendingUpdate(record);
      saveConfirmedUpdateNotice(null);
      setPendingUpdate(record);
      setConfirmedUpdateNotice(null);
    },
    [effectiveInstalledVersion],
  );

  const clearPendingUpdate = useCallback(() => {
    savePendingUpdate(null);
    setPendingUpdate(null);
  }, []);

  const dismissConfirmedNotice = useCallback(() => {
    saveConfirmedUpdateNotice(null);
    setConfirmedUpdateNotice(null);
  }, []);

  // Register Service Worker in controlled prompt mode
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      setSwStatus('unsupported');
      return;
    }
    setSwStatus('checking');
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setSwUpdateReady(true);
        setSwStatus('update_waiting');
      },
      onRegisteredSW(_swUrl, registration) {
        swRegistrationRef.current = registration ?? null;
        if (registration?.waiting) {
          setSwUpdateReady(true);
          setSwStatus('update_waiting');
        } else {
          setSwStatus('registered');
        }
      },
      onRegisterError() {
        setSwStatus('error');
      },
    });
    updateSwFnRef.current = updateSW;
  }, []);

  const checkForUpdates = useCallback(async (options?: { includeDisabled?: boolean }) => {
    setChecking(true);
    setCheckError(null);
    try {
      const [srv, relRes] = await Promise.all([
        fetchServerVersion(),
        fetchAppReleases(Boolean(options?.includeDisabled)),
      ]);
      if (srv) {
        setServerInfo(srv);
      }
      setReleases(relRes.releases);
      if (relRes.error) {
        setCheckError(relRes.error);
      }
      // Ask native Google Play bridge if actually embedded in a Play-installed Android app
      const bridge = getNativeBridge();
      if (bridge?.checkPlayInAppUpdate) {
        try {
          await bridge.checkPlayInAppUpdate();
        } catch {
          // Honest silence on transient bridge error
        }
      }
      // Ask browser Service Worker to check for a newer worker script
      if (swRegistrationRef.current) {
        try {
          await swRegistrationRef.current.update();
          if (swRegistrationRef.current.waiting) {
            setSwUpdateReady(true);
            setSwStatus('update_waiting');
          }
        } catch {
          // Offline or update check rate-limited — keep current state honestly
        }
      }
      setLastCheckedAt(new Date().toISOString());
    } finally {
      setChecking(false);
    }
  }, []);

  // Initial check on startup + periodic check while tab is visible + online reconnect
  useEffect(() => {
    void checkForUpdates();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void checkForUpdates();
      }
    }, UPDATE_CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void checkForUpdates();
      }
    };
    const handleOnline = () => {
      void checkForUpdates();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdates]);

  const evaluation: UpdateEvaluation = useMemo(
    () =>
      evaluateUpdateStatus({
        currentVersion: effectiveInstalledVersion,
        currentBuildId: CURRENT_BUILD_ID,
        serverInfo,
        releases,
        swUpdateReady,
        dismissedVersion,
      }),
    [dismissedVersion, effectiveInstalledVersion, releases, serverInfo, swUpdateReady],
  );

  const dismissUpdate = useCallback(() => {
    if (evaluation.isMandatory) return;
    setManualModalOpen(false);
    const target = getUpdateDismissKey(evaluation, serverInfo, CURRENT_BUILD_ID);
    if (target) {
      setDismissedVersion(target);
      try {
        localStorage.setItem(DISMISSED_KEY, target);
      } catch {
        // Ignore storage errors
      }
    }
  }, [evaluation, serverInfo]);

  const applyUpdateNow = useCallback(
    async (requestedChannel?: InstallChannel): Promise<UpdateActionResult> => {
      const channel = requestedChannel ?? channelInfo.effectiveChannel;
      setApplying(true);
      try {
        // 1. Always create a local non-destructive safety snapshot before any update/download
        createPreUpdateBackup();

        const rel = evaluation.latestRelease;
        const bridge = getNativeBridge();
        const hasValidApk = Boolean(rel?.downloadUrl && isSafeHttpsUrl(rel.downloadUrl));
        const hasValidPlay = Boolean(rel?.playStoreUrl && isSafeHttpsUrl(rel.playStoreUrl));
        const targetVersion = evaluation.targetVersion || rel?.version || effectiveInstalledVersion;

        // 2. Canal Google Play Store (in-app update API if embedded, else official HTTPS Play link)
        if (channel === 'google_play') {
          if (bridge?.startPlayInAppUpdate) {
            const mode = evaluation.isMandatory ? 'immediate' : 'flexible';
            const res = await bridge.startPlayInAppUpdate(mode);
            if (res.confirmedInstalled) {
              const latestInstalled = bridge.getInstalledAppVersion?.()?.trim().replace(/^v/i, '');
              if (latestInstalled && latestInstalled === targetVersion) {
                const confirmed: ConfirmedUpdateNotice = {
                  version: latestInstalled,
                  channel: 'google_play',
                  confirmedAt: new Date().toISOString(),
                };
                savePendingUpdate(null);
                saveConfirmedUpdateNotice(confirmed);
                setPendingUpdate(null);
                setConfirmedUpdateNotice(confirmed);
                return {
                  action: 'confirmed_installed',
                  channel: 'google_play',
                  message: `Mise à jour v${latestInstalled} confirmée installée via Google Play.`,
                };
              }
            }
            if (res.started) {
              recordPendingUpdate('google_play', targetVersion, null);
              return {
                action: 'play_in_app_started',
                channel: 'google_play',
                message:
                  res.message ||
                  `Mise à jour Google Play (${mode === 'immediate' ? 'immédiate' : 'flexible'}) lancée. En attente de confirmation réelle de l’installation.`,
              };
            }
          }

          if (hasValidPlay) {
            recordPendingUpdate('google_play', targetVersion, null);
            window.open(rel!.playStoreUrl, '_blank', 'noopener,noreferrer');
            return {
              action: 'play_store_opened',
              channel: 'google_play',
              message:
                'Google Play Store ouvert. La mise à jour sera confirmée uniquement après détection de la nouvelle version installée.',
            };
          }

          return {
            action: 'unavailable',
            channel: 'google_play',
            message:
              'Le lien Google Play officiel n’est pas encore renseigné pour cette version. Utilisez le canal APK direct ou l’application Web.',
          };
        }

        // 3. Canal APK officiel direct (native installer bridge if embedded, else secure HTTPS download)
        if (channel === 'direct_apk') {
          if (hasValidApk && bridge?.downloadAndInstallApk) {
            const res = await bridge.downloadAndInstallApk({
              url: rel!.downloadUrl,
              version: targetVersion,
              sha256: rel!.sha256Checksum || undefined,
            });
            if (res.started) {
              recordPendingUpdate('direct_apk', targetVersion, null);
              return {
                action: 'native_apk_started',
                channel: 'direct_apk',
                message:
                  res.message ||
                  'Téléchargement sécurisé et installateur Android officiel lancés. En attente de confirmation réelle de l’installation.',
              };
            }
          }

          if (hasValidApk) {
            recordPendingUpdate('direct_apk', targetVersion, null);
            const anchor = document.createElement('a');
            anchor.href = rel!.downloadUrl;
            anchor.target = '_blank';
            anchor.rel = 'noopener noreferrer';
            anchor.download = `moibako-coran-v${targetVersion}.apk`;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            return {
              action: 'apk_download_started',
              channel: 'direct_apk',
              message: rel!.sha256Checksum
                ? 'Téléchargement HTTPS de l’APK lancé. Vérifiez l’empreinte SHA-256 avant installation — la mise à jour n’est pas encore confirmée.'
                : 'Téléchargement HTTPS de l’APK lancé. Lancez le fichier téléchargé sur Android — la mise à jour sera confirmée au prochain lancement de la nouvelle version.',
            };
          }

          return {
            action: 'unavailable',
            channel: 'direct_apk',
            message:
              'Aucun fichier APK signé HTTPS n’est encore publié pour cette version. Utilisez Google Play ou la version Web/PWA.',
          };
        }

        // 4. Canal Web / PWA (controlled Service Worker / production build reload)
        if (swUpdateReady && updateSwFnRef.current) {
          recordPendingUpdate('web_pwa', targetVersion, serverInfo?.buildId ?? null);
          await updateSwFnRef.current(true);
          return {
            action: 'sw_reloaded',
            channel: 'web_pwa',
            message:
              'Activation du nouveau Service Worker en cours. La confirmation apparaîtra après rechargement.',
          };
        }

        if (evaluation.serverNewBuildAvailable) {
          recordPendingUpdate('web_pwa', targetVersion, serverInfo?.buildId ?? null);
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('u', String(Date.now()));
          window.location.replace(nextUrl.toString());
          return {
            action: 'page_reloaded',
            channel: 'web_pwa',
            message: 'Rechargement vers le nouveau build serveur en cours…',
          };
        }

        // Android browser convenience: if only native release links exist, redirect honestly
        if (platformKind === 'android_browser') {
          if (hasValidPlay && rel?.distributionMode === 'android_play') {
            recordPendingUpdate('google_play', targetVersion, null);
            window.open(rel.playStoreUrl, '_blank', 'noopener,noreferrer');
            return {
              action: 'play_store_opened',
              channel: 'google_play',
              message:
                'Ouverture de Google Play Store. La mise à jour sera confirmée après installation.',
            };
          }
          if (hasValidApk) {
            recordPendingUpdate('direct_apk', targetVersion, null);
            window.open(rel!.downloadUrl, '_blank', 'noopener,noreferrer');
            return {
              action: 'apk_download_started',
              channel: 'direct_apk',
              message:
                'Téléchargement officiel APK ouvert. Vérifiez l’empreinte SHA-256 avant installation.',
            };
          }
        }

        return {
          action: 'unavailable',
          channel: 'web_pwa',
          message:
            'Aucune nouvelle version Web/PWA ou binaire Android n’est prête à installer pour le moment.',
        };
      } finally {
        setApplying(false);
      }
    },
    [
      channelInfo.effectiveChannel,
      effectiveInstalledVersion,
      evaluation.isMandatory,
      evaluation.latestRelease,
      evaluation.serverNewBuildAvailable,
      evaluation.targetVersion,
      platformKind,
      recordPendingUpdate,
      serverInfo?.buildId,
      swUpdateReady,
    ],
  );

  const shouldShowModal =
    manualModalOpen ||
    (evaluation.hasUpdate && (evaluation.isMandatory || evaluation.canDismiss));

  return {
    currentVersion: effectiveInstalledVersion,
    currentBuildId: CURRENT_BUILD_ID,
    serverInfo,
    releases,
    swStatus,
    swUpdateReady,
    checking,
    applying,
    lastCheckedAt,
    checkError,
    platformKind,
    channelInfo,
    pendingUpdate,
    confirmedUpdateNotice,
    evaluation,
    shouldShowModal,
    setChannelPreference,
    recordPendingUpdate,
    clearPendingUpdate,
    dismissConfirmedNotice,
    openUpdateModal: () => setManualModalOpen(true),
    closeUpdateModal: dismissUpdate,
    checkForUpdates,
    applyUpdateNow,
  };
}
