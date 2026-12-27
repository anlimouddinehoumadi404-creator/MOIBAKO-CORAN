import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  AppReleaseDoc,
  ReleaseStatus,
  ServerVersionInfo,
} from '../types';
import {
  sortReleasesDescending,
  validateReleaseDraft,
  type ReleaseDraftInput,
} from '../utils/updateEngine';
import { sanitizeDocId } from '../utils/quizEngine';

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return '';
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 300))
    .slice(0, 20);
}

function mapReleaseDoc(id: string, data: Record<string, unknown>): AppReleaseDoc {
  return {
    id,
    version: typeof data.version === 'string' ? data.version : '0.0.0',
    title: typeof data.title === 'string' ? data.title : '',
    releaseNotes: typeof data.releaseNotes === 'string' ? data.releaseNotes : '',
    addedFeatures: normalizeStringList(data.addedFeatures),
    improvements: normalizeStringList(data.improvements),
    fixes: normalizeStringList(data.fixes),
    removedFeatures: normalizeStringList(data.removedFeatures),
    isMandatory: Boolean(data.isMandatory),
    minSupportedVersion:
      typeof data.minSupportedVersion === 'string' ? data.minSupportedVersion : '',
    downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '',
    playStoreUrl: typeof data.playStoreUrl === 'string' ? data.playStoreUrl : '',
    sha256Checksum: typeof data.sha256Checksum === 'string' ? data.sha256Checksum : '',
    distributionMode:
      data.distributionMode === 'android_play' ||
      data.distributionMode === 'android_apk' ||
      data.distributionMode === 'hybrid'
        ? data.distributionMode
        : 'web_pwa',
    status: data.status === 'disabled' ? 'disabled' : 'published',
    publishedAt: tsToIso(data.publishedAt),
    authorUid: typeof data.authorUid === 'string' ? data.authorUid : undefined,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function fetchServerVersion(): Promise<ServerVersionInfo | null> {
  try {
    const res = await fetch('/api/version', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as Partial<ServerVersionInfo>;
      if (typeof data.version === 'string' && data.version.trim()) {
        return {
          version: data.version.trim(),
          buildId: typeof data.buildId === 'string' ? data.buildId : null,
          builtAt: typeof data.builtAt === 'string' ? data.builtAt : null,
          environment: data.environment === 'production' ? 'production' : 'development',
          checkedAt: typeof data.checkedAt === 'string' ? data.checkedAt : new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fall back to static /version.json emitted into dist/ by Vite
  }

  try {
    const staticRes = await fetch('/version.json', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const staticType = staticRes.headers.get('content-type') || '';
    if (!staticRes.ok || !staticType.includes('application/json')) return null;
    const data = (await staticRes.json()) as Partial<{
      version: string;
      buildId: string;
      builtAt: string;
    }>;
    if (typeof data.version !== 'string' || !data.version.trim()) return null;
    return {
      version: data.version.trim(),
      buildId: typeof data.buildId === 'string' ? data.buildId : null,
      builtAt: typeof data.builtAt === 'string' ? data.builtAt : null,
      environment: 'production',
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchAppReleases(includeDisabled = false): Promise<{
  releases: AppReleaseDoc[];
  permissionDenied: boolean;
  error: string | null;
}> {
  try {
    const colRef = collection(db, 'app_releases');
    const q = includeDisabled
      ? query(colRef, limit(50))
      : query(colRef, where('status', '==', 'published'), limit(30));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapReleaseDoc(d.id, d.data() as Record<string, unknown>));
    return {
      releases: sortReleasesDescending(items),
      permissionDenied: false,
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const permissionDenied =
      msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied');
    if (!permissionDenied) {
      console.warn('Unable to load app_releases:', msg);
    }
    return {
      releases: [],
      permissionDenied,
      error: permissionDenied
        ? null
        : 'Impossible de récupérer les versions publiées pour le moment.',
    };
  }
}

export async function publishAppRelease(draft: ReleaseDraftInput): Promise<AppReleaseDoc> {
  const errMsg = validateReleaseDraft(draft);
  if (errMsg) {
    throw new Error(errMsg);
  }
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Connexion administrateur requise pour publier une version.');
  }

  const cleanVersion = draft.version.trim().replace(/^v/i, '');
  const releaseId = sanitizeDocId(`rel_${cleanVersion.replace(/[^a-zA-Z0-9]+/g, '_')}_${Date.now().toString(36)}`);
  const payload = {
    version: cleanVersion,
    title: draft.title.trim().slice(0, 160),
    releaseNotes: draft.releaseNotes.trim().slice(0, 3000),
    addedFeatures: draft.addedFeatures.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    improvements: draft.improvements.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    fixes: draft.fixes.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    removedFeatures: draft.removedFeatures.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    isMandatory: Boolean(draft.isMandatory),
    minSupportedVersion: draft.minSupportedVersion.trim().replace(/^v/i, ''),
    downloadUrl: draft.downloadUrl.trim().slice(0, 500),
    playStoreUrl: draft.playStoreUrl.trim().slice(0, 500),
    sha256Checksum: draft.sha256Checksum.trim().toLowerCase(),
    distributionMode: draft.distributionMode,
    status: 'published' as ReleaseStatus,
    publishedAt: serverTimestamp(),
    authorUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'app_releases', releaseId), payload);
  const nowIso = new Date().toISOString();
  return {
    id: releaseId,
    version: payload.version,
    title: payload.title,
    releaseNotes: payload.releaseNotes,
    addedFeatures: payload.addedFeatures,
    improvements: payload.improvements,
    fixes: payload.fixes,
    removedFeatures: payload.removedFeatures,
    isMandatory: payload.isMandatory,
    minSupportedVersion: payload.minSupportedVersion,
    downloadUrl: payload.downloadUrl,
    playStoreUrl: payload.playStoreUrl,
    sha256Checksum: payload.sha256Checksum,
    distributionMode: payload.distributionMode,
    status: 'published',
    publishedAt: nowIso,
    authorUid: uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function setAppReleaseStatus(
  releaseId: string,
  status: ReleaseStatus,
): Promise<void> {
  if (!auth.currentUser?.uid) {
    throw new Error('Connexion administrateur requise.');
  }
  await updateDoc(doc(db, 'app_releases', releaseId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function updateAppReleaseDetails(
  releaseId: string,
  draft: ReleaseDraftInput,
): Promise<void> {
  const errMsg = validateReleaseDraft(draft);
  if (errMsg) {
    throw new Error(errMsg);
  }
  if (!auth.currentUser?.uid) {
    throw new Error('Connexion administrateur requise.');
  }
  // Strictly matches firestore.rules affectedKeys() allow-list (version/authorUid/publishedAt/createdAt remain immutable)
  await updateDoc(doc(db, 'app_releases', releaseId), {
    title: draft.title.trim().slice(0, 160),
    releaseNotes: draft.releaseNotes.trim().slice(0, 3000),
    addedFeatures: draft.addedFeatures.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    improvements: draft.improvements.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    fixes: draft.fixes.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    removedFeatures: draft.removedFeatures.slice(0, 20).map((s) => s.trim().slice(0, 300)),
    isMandatory: Boolean(draft.isMandatory),
    minSupportedVersion: draft.minSupportedVersion.trim().replace(/^v/i, ''),
    downloadUrl: draft.downloadUrl.trim().slice(0, 500),
    playStoreUrl: draft.playStoreUrl.trim().slice(0, 500),
    sha256Checksum: draft.sha256Checksum.trim().toLowerCase(),
    distributionMode: draft.distributionMode,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteAppRelease(releaseId: string): Promise<void> {
  if (!auth.currentUser?.uid) {
    throw new Error('Connexion administrateur requise.');
  }
  await deleteDoc(doc(db, 'app_releases', releaseId));
}
