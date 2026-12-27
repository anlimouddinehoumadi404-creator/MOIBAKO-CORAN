import type {
  AppReleaseDoc,
  ReleaseDistributionMode,
  ServerVersionInfo,
  UpdateEvaluation,
  UpdatePlatformKind,
} from '../types';

export const SEMVER_REGEX = /^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?$/;
export const SHA256_HEX_REGEX = /^[a-fA-F0-9]{64}$/;

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

export function parseSemver(raw: string): ParsedSemver | null {
  const trimmed = raw.trim().replace(/^v/i, '');
  if (!SEMVER_REGEX.test(trimmed)) return null;
  const dashIdx = trimmed.indexOf('-');
  const core = dashIdx >= 0 ? trimmed.slice(0, dashIdx) : trimmed;
  const prerelease = dashIdx >= 0 ? trimmed.slice(dashIdx + 1) : '';
  const parts = core.split('.');
  if (parts.length !== 3) return null;
  const major = Number(parts[0]);
  const minor = Number(parts[1]);
  const patch = Number(parts[2]);
  if (!Number.isInteger(major) || !Number.isInteger(minor) || !Number.isInteger(patch)) {
    return null;
  }
  return { major, minor, patch, prerelease };
}

/**
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal (or unparseable fallback).
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (pa.prerelease === pb.prerelease) return 0;
  // Stable release > prerelease of same core version
  if (!pa.prerelease) return 1;
  if (!pb.prerelease) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function splitLinesToList(raw: string, maxItems = 20, maxItemLen = 300): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, '').trim().slice(0, maxItemLen))
    .filter((line) => line.length > 0)
    .slice(0, maxItems);
}

export interface ReleaseDraftInput {
  version: string;
  title: string;
  releaseNotes: string;
  addedFeatures: string[];
  improvements: string[];
  fixes: string[];
  removedFeatures: string[];
  isMandatory: boolean;
  minSupportedVersion: string;
  downloadUrl: string;
  playStoreUrl: string;
  sha256Checksum: string;
  distributionMode: ReleaseDistributionMode;
}

export function validateReleaseDraft(draft: ReleaseDraftInput): string | null {
  const version = draft.version.trim().replace(/^v/i, '');
  if (!SEMVER_REGEX.test(version)) {
    return 'Le numéro de version doit respecter le format sémantique (ex. 1.1.0 ou 1.2.0-beta.1).';
  }
  const title = draft.title.trim();
  if (title.length < 2 || title.length > 160) {
    return 'Le titre de la mise à jour doit contenir entre 2 et 160 caractères.';
  }
  if (draft.releaseNotes.trim().length > 3000) {
    return 'Les notes de mise à jour ne doivent pas dépasser 3000 caractères.';
  }
  const minVer = draft.minSupportedVersion.trim().replace(/^v/i, '');
  if (minVer && !SEMVER_REGEX.test(minVer)) {
    return 'La version minimale requise doit respecter le format sémantique (ex. 1.0.0).';
  }
  if (minVer && compareVersions(minVer, version) > 0) {
    return 'La version minimale requise ne peut pas être supérieure au numéro de la version publiée.';
  }
  if (draft.downloadUrl.trim() && !isSafeHttpsUrl(draft.downloadUrl)) {
    return 'Le lien officiel de téléchargement doit être une URL HTTPS valide.';
  }
  if (draft.playStoreUrl.trim() && !isSafeHttpsUrl(draft.playStoreUrl)) {
    return 'Le lien Google Play doit être une URL HTTPS valide.';
  }
  const checksum = draft.sha256Checksum.trim();
  if (checksum && !SHA256_HEX_REGEX.test(checksum)) {
    return 'L’empreinte SHA-256 doit contenir exactement 64 caractères hexadécimaux.';
  }
  const allowedModes: ReleaseDistributionMode[] = ['web_pwa', 'android_play', 'android_apk', 'hybrid'];
  if (!allowedModes.includes(draft.distributionMode)) {
    return 'Mode de distribution invalide.';
  }
  const lists = [draft.addedFeatures, draft.improvements, draft.fixes, draft.removedFeatures];
  if (lists.some((arr) => arr.length > 20 || arr.some((item) => item.length > 300))) {
    return 'Chaque liste de changements est limitée à 20 entrées de 300 caractères maximum.';
  }
  return null;
}

export function sortReleasesDescending(releases: AppReleaseDoc[]): AppReleaseDoc[] {
  return [...releases].sort((a, b) => {
    const semCmp = compareVersions(b.version, a.version);
    if (semCmp !== 0) return semCmp;
    return (b.publishedAt || '').localeCompare(a.publishedAt || '');
  });
}

export function findLatestApkRelease(releases: AppReleaseDoc[]): AppReleaseDoc | null {
  const candidates = sortReleasesDescending(
    releases.filter(
      (r) => r.status === 'published' && Boolean(r.downloadUrl) && isSafeHttpsUrl(r.downloadUrl),
    ),
  );
  return candidates[0] ?? null;
}

export function findLatestPlayStoreRelease(releases: AppReleaseDoc[]): AppReleaseDoc | null {
  const candidates = sortReleasesDescending(
    releases.filter(
      (r) => r.status === 'published' && Boolean(r.playStoreUrl) && isSafeHttpsUrl(r.playStoreUrl),
    ),
  );
  return candidates[0] ?? null;
}

export interface EvaluateUpdateInput {
  currentVersion: string;
  currentBuildId: string | null;
  serverInfo: ServerVersionInfo | null;
  releases: AppReleaseDoc[];
  swUpdateReady: boolean;
  dismissedVersion?: string | null;
}

export function getUpdateDismissKey(
  evaluation: Pick<UpdateEvaluation, 'reason' | 'targetVersion' | 'latestRelease'>,
  serverInfo: ServerVersionInfo | null,
  currentBuildId: string | null,
): string | null {
  if (evaluation.reason === 'firestore_release') {
    return evaluation.latestRelease?.version ?? evaluation.targetVersion ?? null;
  }
  if (evaluation.reason === 'server_build') {
    if (
      serverInfo?.environment === 'production' &&
      serverInfo.buildId &&
      serverInfo.buildId !== currentBuildId
    ) {
      return serverInfo.buildId;
    }
    return serverInfo?.version ?? evaluation.targetVersion ?? null;
  }
  if (evaluation.reason === 'sw_waiting') {
    if (
      serverInfo?.environment === 'production' &&
      serverInfo.buildId &&
      serverInfo.buildId !== currentBuildId
    ) {
      return serverInfo.buildId;
    }
    return evaluation.targetVersion || evaluation.latestRelease?.version || null;
  }
  return null;
}

export function evaluateUpdateStatus(input: EvaluateUpdateInput): UpdateEvaluation {
  const { currentVersion, currentBuildId, serverInfo, releases, swUpdateReady, dismissedVersion } = input;

  // Never notify about disabled releases
  const published = sortReleasesDescending(releases.filter((r) => r.status === 'published'));
  const newerReleases = published.filter((r) => compareVersions(r.version, currentVersion) > 0);
  const latestRelease = newerReleases[0] ?? null;

  // Mandatory if ANY newer published release is mandatory OR currentVersion < minSupportedVersion
  const hasMandatoryNewer = newerReleases.some((r) => r.isMandatory);
  const belowMinSupported = published.some(
    (r) => r.minSupportedVersion && compareVersions(currentVersion, r.minSupportedVersion) < 0,
  );
  const isMandatory = hasMandatoryNewer || belowMinSupported;

  // Server new build check (only reliable when production server returns a buildId)
  const serverVersionNewer =
    Boolean(serverInfo?.version) && compareVersions(serverInfo!.version, currentVersion) > 0;
  const serverBuildDifferent =
    serverInfo?.environment === 'production' &&
    Boolean(serverInfo.buildId) &&
    Boolean(currentBuildId) &&
    serverInfo.buildId !== currentBuildId;
  const serverNewBuildAvailable = serverVersionNewer || serverBuildDifferent;

  if (latestRelease) {
    const dismissed = !isMandatory && dismissedVersion === latestRelease.version;
    return {
      hasUpdate: true,
      isMandatory,
      canDismiss: !isMandatory && !dismissed,
      reason: 'firestore_release',
      currentVersion,
      targetVersion: latestRelease.version,
      latestRelease,
      swUpdateReady,
      serverNewBuildAvailable,
    };
  }

  if (swUpdateReady) {
    const targetVersion =
      serverInfo?.version && compareVersions(serverInfo.version, currentVersion) >= 0
        ? serverInfo.version
        : currentVersion;
    const dismissKey = getUpdateDismissKey(
      { reason: 'sw_waiting', targetVersion, latestRelease: published[0] ?? null },
      serverInfo,
      currentBuildId,
    );
    const dismissed = !isMandatory && Boolean(dismissKey) && dismissedVersion === dismissKey;
    return {
      hasUpdate: true,
      isMandatory,
      canDismiss: !isMandatory && !dismissed,
      reason: 'sw_waiting',
      currentVersion,
      targetVersion,
      latestRelease: published[0] ?? null,
      swUpdateReady: true,
      serverNewBuildAvailable,
    };
  }

  if (serverNewBuildAvailable && serverInfo) {
    const dismissKey = getUpdateDismissKey(
      { reason: 'server_build', targetVersion: serverInfo.version, latestRelease: published[0] ?? null },
      serverInfo,
      currentBuildId,
    );
    const dismissed = !isMandatory && Boolean(dismissKey) && dismissedVersion === dismissKey;
    return {
      hasUpdate: true,
      isMandatory,
      canDismiss: !isMandatory && !dismissed,
      reason: 'server_build',
      currentVersion,
      targetVersion: serverInfo.version,
      latestRelease: published[0] ?? null,
      swUpdateReady: false,
      serverNewBuildAvailable: true,
    };
  }

  return {
    hasUpdate: false,
    isMandatory: false,
    canDismiss: true,
    reason: 'none',
    currentVersion,
    targetVersion: currentVersion,
    latestRelease: published[0] ?? null,
    swUpdateReady: false,
    serverNewBuildAvailable: false,
  };
}

export function detectPlatformKind(userAgent?: string, isStandaloneOverride?: boolean): UpdatePlatformKind {
  const isStandalone =
    typeof isStandaloneOverride === 'boolean'
      ? isStandaloneOverride
      : typeof window !== 'undefined' &&
        (window.matchMedia?.('(display-mode: standalone)').matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  if (isStandalone) return 'pwa_standalone';
  const ua = (userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase();
  if (/android/.test(ua)) return 'android_browser';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios_browser';
  return 'desktop_web';
}

export function getPlatformLabel(kind: UpdatePlatformKind): string {
  switch (kind) {
    case 'pwa_standalone':
      return 'Application Web installée (PWA)';
    case 'android_browser':
      return 'Navigateur Android (Web / APK)';
    case 'ios_browser':
      return 'iPhone / iPad (Safari / PWA)';
    case 'desktop_web':
    default:
      return 'Navigateur Web (Ordinateur / Tablette)';
  }
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('La vérification cryptographique SHA-256 n’est pas disponible dans ce navigateur.');
  }
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function compareSha256(computedHex: string, expectedHex: string): boolean {
  const c = computedHex.trim().toLowerCase();
  const e = expectedHex.trim().toLowerCase();
  if (!SHA256_HEX_REGEX.test(c) || !SHA256_HEX_REGEX.test(e)) return false;
  return c === e;
}

export function formatReleaseDateFr(iso: string): string {
  if (!iso) return 'Date non précisée';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function getDistributionModeLabel(mode: ReleaseDistributionMode): string {
  switch (mode) {
    case 'android_play':
      return 'Android (Google Play)';
    case 'android_apk':
      return 'Android (APK officiel)';
    case 'hybrid':
      return 'Double canal (APK direct + Google Play + Web)';
    case 'web_pwa':
    default:
      return 'Web / PWA (Service Worker)';
  }
}
