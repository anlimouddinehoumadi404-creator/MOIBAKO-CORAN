import type {
  AppReleaseDoc,
  ChannelResolution,
  ConfirmedUpdateNotice,
  InstallChannel,
  InstallChannelOverride,
  InstallChannelSource,
  MoibakoNativeBridge,
  PendingUpdateRecord,
} from '../types';
import { compareVersions, isSafeHttpsUrl } from '../utils/updateEngine';

export const CHANNEL_OVERRIDE_STORAGE_KEY = 'moibako_install_channel_override_v1';
export const PENDING_UPDATE_STORAGE_KEY = 'moibako_pending_update_v1';
export const CONFIRMED_UPDATE_STORAGE_KEY = 'moibako_confirmed_update_v1';

declare global {
  interface Window {
    MoibakoNativeBridge?: MoibakoNativeBridge;
  }
}

export function getNativeBridge(): MoibakoNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = window.MoibakoNativeBridge;
  if (!candidate || typeof candidate !== 'object') return null;
  return candidate;
}

export function resolveInstallChannel(input: {
  fallbackVersion: string;
  override?: InstallChannelOverride;
  nativeBridge?: MoibakoNativeBridge | null;
  documentReferrer?: string;
}): ChannelResolution {
  const bridge = input.nativeBridge !== undefined ? input.nativeBridge : getNativeBridge();
  const referrer =
    input.documentReferrer !== undefined
      ? input.documentReferrer
      : typeof document !== 'undefined'
        ? document.referrer || ''
        : '';
  const override: InstallChannelOverride =
    input.override === 'google_play' ||
    input.override === 'direct_apk' ||
    input.override === 'web_pwa'
      ? input.override
      : 'auto';

  let detectedChannel: InstallChannel = 'web_pwa';
  let source: InstallChannelSource = 'web_default';

  const bridgeChannel = bridge?.getInstallChannel?.();
  if (bridgeChannel === 'google_play' || bridgeChannel === 'direct_apk') {
    detectedChannel = bridgeChannel;
    source = 'native_bridge';
  } else if (referrer.startsWith('android-app://com.android.vending')) {
    detectedChannel = 'google_play';
    source = 'play_referrer';
  }

  let effectiveChannel: InstallChannel = detectedChannel;
  if (override !== 'auto') {
    effectiveChannel = override;
    source = 'user_override';
  }

  const nativeVersionRaw = bridge?.getInstalledAppVersion?.();
  const installedVersion =
    typeof nativeVersionRaw === 'string' && nativeVersionRaw.trim()
      ? nativeVersionRaw.trim().replace(/^v/i, '')
      : input.fallbackVersion;

  const apiLevelRaw = bridge?.getAndroidApiLevel?.();
  const androidApiLevel =
    typeof apiLevelRaw === 'number' && Number.isInteger(apiLevelRaw) && apiLevelRaw > 0
      ? apiLevelRaw
      : null;

  return {
    detectedChannel,
    effectiveChannel,
    override,
    source,
    nativeBridgeAvailable: Boolean(bridge),
    playInAppUpdateAvailable: typeof bridge?.startPlayInAppUpdate === 'function',
    nativeApkInstallerAvailable: typeof bridge?.downloadAndInstallApk === 'function',
    installedVersion,
    androidApiLevel,
  };
}

export function getInstallChannelLabel(channel: InstallChannel): string {
  switch (channel) {
    case 'google_play':
      return 'Google Play Store';
    case 'direct_apk':
      return 'APK officiel direct';
    case 'web_pwa':
    default:
      return 'Web / PWA';
  }
}

export function getInstallChannelSourceLabel(source: InstallChannelSource): string {
  switch (source) {
    case 'native_bridge':
      return 'Détecté via l’application Android native';
    case 'play_referrer':
      return 'Détecté via Google Play (référent Android)';
    case 'user_override':
      return 'Sélectionné manuellement par l’utilisateur';
    case 'web_default':
    default:
      return 'Navigateur Web / PWA (aucun conteneur natif détecté)';
  }
}

export function getReleaseChannelReadiness(release: Pick<AppReleaseDoc, 'downloadUrl' | 'playStoreUrl' | 'sha256Checksum' | 'distributionMode'>) {
  const hasApkUrl = Boolean(release.downloadUrl && isSafeHttpsUrl(release.downloadUrl));
  const hasPlayUrl = Boolean(release.playStoreUrl && isSafeHttpsUrl(release.playStoreUrl));
  const hasSha256 = Boolean(release.sha256Checksum && release.sha256Checksum.trim().length === 64);
  const supportsWeb =
    release.distributionMode === 'web_pwa' || release.distributionMode === 'hybrid';
  return {
    hasApkUrl,
    hasPlayUrl,
    hasSha256,
    supportsWeb,
    isDualReady: hasApkUrl && hasPlayUrl,
  };
}

/**
 * Pure verification: NEVER confirm an update succeeded unless the actually running
 * version >= targetVersion (or matching production targetBuildId for same-version web rebuilds).
 */
export function reconcilePendingUpdate(
  pending: PendingUpdateRecord | null,
  currentVersion: string,
  currentBuildId: string | null,
  nowIso = new Date().toISOString(),
): {
  stillPending: PendingUpdateRecord | null;
  confirmed: ConfirmedUpdateNotice | null;
} {
  if (!pending) {
    return { stillPending: null, confirmed: null };
  }

  const versionReached = compareVersions(currentVersion, pending.targetVersion) >= 0;
  const isSameVersionWebRebuild =
    pending.channel === 'web_pwa' &&
    Boolean(pending.targetBuildId) &&
    compareVersions(pending.targetVersion, pending.initialVersion) === 0;

  if (isSameVersionWebRebuild) {
    if (currentBuildId && currentBuildId === pending.targetBuildId && currentBuildId !== pending.initialBuildId) {
      return {
        stillPending: null,
        confirmed: {
          version: currentVersion,
          channel: pending.channel,
          confirmedAt: nowIso,
        },
      };
    }
    return { stillPending: pending, confirmed: null };
  }

  if (versionReached && compareVersions(pending.targetVersion, pending.initialVersion) > 0) {
    return {
      stillPending: null,
      confirmed: {
        version: currentVersion,
        channel: pending.channel,
        confirmedAt: nowIso,
      },
    };
  }

  return { stillPending: pending, confirmed: null };
}

export function loadChannelOverride(): InstallChannelOverride {
  try {
    const raw = localStorage.getItem(CHANNEL_OVERRIDE_STORAGE_KEY);
    if (raw === 'google_play' || raw === 'direct_apk' || raw === 'web_pwa') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function saveChannelOverride(override: InstallChannelOverride): void {
  try {
    if (override === 'auto') {
      localStorage.removeItem(CHANNEL_OVERRIDE_STORAGE_KEY);
    } else {
      localStorage.setItem(CHANNEL_OVERRIDE_STORAGE_KEY, override);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadPendingUpdate(): PendingUpdateRecord | null {
  try {
    const raw = localStorage.getItem(PENDING_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingUpdateRecord>;
    if (
      typeof parsed.targetVersion === 'string' &&
      typeof parsed.initialVersion === 'string' &&
      (parsed.channel === 'google_play' ||
        parsed.channel === 'direct_apk' ||
        parsed.channel === 'web_pwa') &&
      typeof parsed.startedAt === 'string'
    ) {
      return {
        targetVersion: parsed.targetVersion,
        targetBuildId: typeof parsed.targetBuildId === 'string' ? parsed.targetBuildId : null,
        initialVersion: parsed.initialVersion,
        initialBuildId: typeof parsed.initialBuildId === 'string' ? parsed.initialBuildId : null,
        channel: parsed.channel,
        startedAt: parsed.startedAt,
        status: 'awaiting_confirmation',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function savePendingUpdate(record: PendingUpdateRecord | null): void {
  try {
    if (!record) {
      localStorage.removeItem(PENDING_UPDATE_STORAGE_KEY);
    } else {
      localStorage.setItem(PENDING_UPDATE_STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadConfirmedUpdateNotice(): ConfirmedUpdateNotice | null {
  try {
    const raw = localStorage.getItem(CONFIRMED_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConfirmedUpdateNotice>;
    if (
      typeof parsed.version === 'string' &&
      typeof parsed.confirmedAt === 'string' &&
      (parsed.channel === 'google_play' ||
        parsed.channel === 'direct_apk' ||
        parsed.channel === 'web_pwa')
    ) {
      return {
        version: parsed.version,
        channel: parsed.channel,
        confirmedAt: parsed.confirmedAt,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function saveConfirmedUpdateNotice(notice: ConfirmedUpdateNotice | null): void {
  try {
    if (!notice) {
      localStorage.removeItem(CONFIRMED_UPDATE_STORAGE_KEY);
    } else {
      localStorage.setItem(CONFIRMED_UPDATE_STORAGE_KEY, JSON.stringify(notice));
    }
  } catch {
    // Ignore storage errors
  }
}
