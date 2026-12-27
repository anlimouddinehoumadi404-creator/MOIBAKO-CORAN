import type { OfflineInvocationAudioMeta } from '../types';
import type { ResolvedInvocationAudio } from '../utils/invocationAudio';
import { saveOfflineInvocationAudio } from './offlineStore';

export async function downloadInvocationAudioOffline(
  invocationTitle: string,
  resolved: ResolvedInvocationAudio,
  signal?: AbortSignal,
): Promise<OfflineInvocationAudioMeta> {
  if (!resolved.offlineSupported || resolved.segments.length === 0) {
    throw new Error('Le téléchargement hors connexion n’est pas disponible pour cet audio.');
  }

  const blobs: Blob[] = [];
  let totalBytes = 0;
  let mimeType = 'audio/mpeg';

  for (const seg of resolved.segments) {
    const res = await fetch(seg.url, { signal });
    if (!res.ok) {
      throw new Error(`Impossible de télécharger l’audio (HTTP ${res.status}).`);
    }
    const blob = await res.blob();
    if (!blob || blob.size < 256) {
      throw new Error('Le fichier audio téléchargé est vide ou invalide.');
    }
    mimeType = blob.type || 'audio/mpeg';
    totalBytes += blob.size;
    blobs.push(blob);
  }

  const meta: OfflineInvocationAudioMeta = {
    key: resolved.offlineKey,
    invocationId: resolved.invocationId,
    invocationTitle,
    reciterId: resolved.reciter.id,
    reciterName: resolved.reciter.name,
    sourceName: resolved.sourceName,
    segmentCount: blobs.length,
    sizeBytes: totalBytes,
    mimeType,
    downloadedAt: new Date().toISOString(),
  };

  await saveOfflineInvocationAudio(meta, blobs);
  return meta;
}
