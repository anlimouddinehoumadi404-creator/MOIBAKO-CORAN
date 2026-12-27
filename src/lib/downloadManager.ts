import type {
  ActiveDownloadTask,
  OfflineAudioMeta,
  OfflineInvocationAudioMeta,
} from '../types';
import {
  buildOfflineAudioKey,
  deleteDownloadPartial,
  getDownloadPartial,
  listDownloadPartials,
  saveCachedSurah,
  saveDownloadPartial,
  saveOfflineAudio,
  saveOfflineInvocationAudio,
  type PartialDownloadRecord,
} from './offlineStore';
import {
  buildPartialDownloadKey,
  buildRangeHeader,
  computeDownloadPercent,
  isValidDownloadUrl,
  parseContentRangeTotal,
  resolveOwnerId,
} from '../utils/downloadsUtils';
import { fetchSurahDetail } from './islamicApi';
import type { ResolvedInvocationAudio } from '../utils/invocationAudio';

export interface AudioSurahDownloadSpec {
  taskId: string;
  ownerId: string;
  reciterId: string;
  reciterName: string;
  mushafId: string;
  mushafLabel: string;
  riwayaLabel: string;
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  url: string;
  sourceName: string;
  licenseNote: string;
}

type TaskListener = (task: ActiveDownloadTask) => void;

class DownloadManager {
  private controllers = new Map<string, AbortController>();
  private pausedKeys = new Set<string>();
  private cancelledKeys = new Set<string>();
  private listeners = new Set<TaskListener>();

  subscribe(listener: TaskListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(task: ActiveDownloadTask) {
    for (const listener of this.listeners) {
      try {
        listener(task);
      } catch {
        // Ignore consumer exceptions
      }
    }
  }

  async restorePausedTasks(activeOwnerId: string): Promise<ActiveDownloadTask[]> {
    const owner = resolveOwnerId(activeOwnerId);
    const partials = await listDownloadPartials(owner);
    return partials.map((p) => ({
      id: p.taskId,
      ownerId: p.ownerId,
      kind: (p.kind as ActiveDownloadTask['kind']) || 'audio_surah',
      tab: (p.tab as ActiveDownloadTask['tab']) || 'audio',
      title: p.title,
      subtitle: p.subtitle,
      reciterName: p.reciterName,
      sourceUrl: p.sourceUrl,
      sourceName: p.sourceName,
      licenseNote: p.licenseNote,
      status: 'paused',
      loadedBytes: p.loadedBytes,
      totalBytes: p.totalBytes,
      percent: computeDownloadPercent(p.loadedBytes, p.totalBytes),
      supportsResume: true,
      updatedAt: p.updatedAt,
    }));
  }

  pause(ownerId: string, taskId: string): void {
    const key = buildPartialDownloadKey(ownerId, taskId);
    this.pausedKeys.add(key);
    this.controllers.get(key)?.abort();
  }

  async cancel(ownerId: string, taskId: string): Promise<void> {
    const key = buildPartialDownloadKey(ownerId, taskId);
    this.cancelledKeys.add(key);
    this.pausedKeys.delete(key);
    this.controllers.get(key)?.abort();
    await deleteDownloadPartial(key);
  }

  /**
   * Télécharge réellement une sourate MP3 avec progression octet par octet,
   * mise en pause avec conservation des fragments dans IndexedDB, et reprise HTTP Range.
   */
  async startOrResumeAudioSurah(spec: AudioSurahDownloadSpec): Promise<OfflineAudioMeta | null> {
    const ownerId = resolveOwnerId(spec.ownerId);
    const partialKey = buildPartialDownloadKey(ownerId, spec.taskId);

    if (!isValidDownloadUrl(spec.url)) {
      throw new Error('URL audio non sécurisée (HTTPS requis).');
    }

    this.pausedKeys.delete(partialKey);
    this.cancelledKeys.delete(partialKey);
    this.controllers.get(partialKey)?.abort();

    const controller = new AbortController();
    this.controllers.set(partialKey, controller);

    const existing = await getDownloadPartial(partialKey);
    const baseChunks: Blob[] = existing?.chunks ? [...existing.chunks] : [];
    let loadedBytes = existing?.loadedBytes ?? 0;
    let totalBytes: number | null = existing?.totalBytes ?? null;
    let mimeType = existing?.mimeType || 'audio/mpeg';

    const makeTask = (
      status: ActiveDownloadTask['status'],
      overrides?: Partial<ActiveDownloadTask>,
    ): ActiveDownloadTask => ({
      id: spec.taskId,
      ownerId,
      kind: 'audio_surah',
      tab: 'audio',
      title: `Sourate ${spec.surahNumber} — ${spec.surahName}`,
      subtitle: `${spec.riwayaLabel} · ${spec.mushafLabel}`,
      reciterName: spec.reciterName,
      sourceUrl: spec.url,
      sourceName: spec.sourceName,
      licenseNote: spec.licenseNote,
      status,
      loadedBytes,
      totalBytes,
      percent: computeDownloadPercent(loadedBytes, totalBytes),
      supportsResume: true,
      updatedAt: Date.now(),
      ...overrides,
    });

    this.emit(makeTask('downloading'));

    try {
      const rangeHeaders = loadedBytes > 0 ? buildRangeHeader(loadedBytes) : undefined;
      const res = await fetch(spec.url, {
        mode: 'cors',
        headers: rangeHeaders,
        signal: controller.signal,
      });

      if (!res.ok && res.status !== 206) {
        throw new Error(`Téléchargement refusé par le serveur (HTTP ${res.status}).`);
      }

      // If server ignored Range and sent 200 OK, reset chunks cleanly to avoid corrupted MP3
      if (loadedBytes > 0 && res.status === 200) {
        baseChunks.length = 0;
        loadedBytes = 0;
      }

      mimeType = res.headers.get('content-type') || mimeType;
      const contentRangeTotal = parseContentRangeTotal(res.headers.get('content-range'));
      const contentLenHeader = res.headers.get('content-length');
      if (contentRangeTotal) {
        totalBytes = contentRangeTotal;
      } else if (contentLenHeader) {
        const len = Number(contentLenHeader);
        if (Number.isFinite(len) && len > 0) {
          totalBytes = res.status === 206 ? loadedBytes + len : len;
        }
      }

      const newChunks: Uint8Array[] = [];
      let lastEmit = 0;

      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            newChunks.push(value);
            loadedBytes += value.byteLength;
            const now = Date.now();
            if (now - lastEmit > 120) {
              lastEmit = now;
              this.emit(makeTask('downloading'));
            }
          }
        }
      } else {
        const buf = new Uint8Array(await res.arrayBuffer());
        newChunks.push(buf);
        loadedBytes += buf.byteLength;
      }

      if (this.cancelledKeys.has(partialKey)) {
        await deleteDownloadPartial(partialKey);
        this.emit(makeTask('cancelled', { loadedBytes: 0, percent: 0 }));
        return null;
      }

      if (this.pausedKeys.has(partialKey)) {
        if (newChunks.length > 0) {
          baseChunks.push(new Blob(newChunks as BlobPart[], { type: mimeType }));
        }
        await saveDownloadPartial({
          key: partialKey,
          ownerId,
          taskId: spec.taskId,
          title: `Sourate ${spec.surahNumber} — ${spec.surahName}`,
          subtitle: `${spec.riwayaLabel} · ${spec.mushafLabel}`,
          reciterName: spec.reciterName,
          sourceUrl: spec.url,
          sourceName: spec.sourceName,
          licenseNote: spec.licenseNote,
          kind: 'audio_surah',
          tab: 'audio',
          mimeType,
          loadedBytes,
          totalBytes,
          chunks: baseChunks,
          payloadMeta: { ...spec },
          updatedAt: Date.now(),
        });
        this.emit(makeTask('paused'));
        return null;
      }

      if (newChunks.length > 0) {
        baseChunks.push(new Blob(newChunks as BlobPart[], { type: mimeType }));
      }
      const fullBlob = new Blob(baseChunks, { type: mimeType });
      if (fullBlob.size < 1024) {
        throw new Error('Le fichier audio téléchargé est vide ou invalide.');
      }

      const offlineKey = `${ownerId === 'guest' ? '' : `${ownerId}_`}${buildOfflineAudioKey(
        spec.mushafId,
        spec.surahNumber,
      )}`;
      const meta: OfflineAudioMeta = {
        key: offlineKey,
        ownerId,
        reciterId: spec.reciterId,
        reciterName: spec.reciterName,
        mushafId: spec.mushafId,
        mushafLabel: spec.mushafLabel,
        riwayaLabel: spec.riwayaLabel,
        surahNumber: spec.surahNumber,
        surahName: spec.surahName,
        surahArabicName: spec.surahArabicName,
        sizeBytes: fullBlob.size,
        mimeType: fullBlob.type || mimeType,
        sourceName: spec.sourceName,
        licenseNote: spec.licenseNote,
        sourceUrl: spec.url,
        downloadedAt: new Date().toISOString(),
      };

      await saveOfflineAudio(meta, fullBlob);
      await deleteDownloadPartial(partialKey);
      this.emit(makeTask('completed', { loadedBytes: fullBlob.size, totalBytes: fullBlob.size, percent: 100 }));
      return meta;
    } catch (err) {
      if (this.cancelledKeys.has(partialKey)) {
        await deleteDownloadPartial(partialKey);
        this.emit(makeTask('cancelled', { loadedBytes: 0, percent: 0 }));
        return null;
      }
      if (this.pausedKeys.has(partialKey)) {
        // Persist whatever bytes were already safely read before AbortError
        const record: PartialDownloadRecord = {
          key: partialKey,
          ownerId,
          taskId: spec.taskId,
          title: `Sourate ${spec.surahNumber} — ${spec.surahName}`,
          subtitle: `${spec.riwayaLabel} · ${spec.mushafLabel}`,
          reciterName: spec.reciterName,
          sourceUrl: spec.url,
          sourceName: spec.sourceName,
          licenseNote: spec.licenseNote,
          kind: 'audio_surah',
          tab: 'audio',
          mimeType,
          loadedBytes,
          totalBytes,
          chunks: baseChunks,
          payloadMeta: { ...spec },
          updatedAt: Date.now(),
        };
        await saveDownloadPartial(record).catch(() => {});
        this.emit(makeTask('paused'));
        return null;
      }
      const message =
        err instanceof Error && err.name !== 'AbortError'
          ? err.message
          : 'Téléchargement interrompu (réseau indisponible ou restriction CORS).';
      this.emit(makeTask('error', { error: message }));
      throw new Error(message);
    } finally {
      if (this.controllers.get(partialKey) === controller) {
        this.controllers.delete(partialKey);
      }
    }
  }

  /**
   * Télécharge réellement le texte arabe Uthmani + traduction française (Hamidullah) d'une sourate.
   */
  async downloadSurahText(params: {
    ownerId: string;
    surahNumber: number;
    surahLabel: string;
  }): Promise<void> {
    const ownerId = resolveOwnerId(params.ownerId);
    const taskId = `surah_text_${params.surahNumber}`;
    const makeTask = (
      status: ActiveDownloadTask['status'],
      overrides?: Partial<ActiveDownloadTask>,
    ): ActiveDownloadTask => ({
      id: taskId,
      ownerId,
      kind: 'surah_text',
      tab: 'surahs',
      title: `Sourate ${params.surahNumber} — ${params.surahLabel}`,
      subtitle: 'Arabe Uthmani + Traduction française (Hamidullah)',
      sourceName: 'Al-Quran Cloud',
      status,
      loadedBytes: 0,
      totalBytes: null,
      percent: status === 'completed' ? 100 : 15,
      supportsResume: false,
      updatedAt: Date.now(),
      ...overrides,
    });

    this.emit(makeTask('downloading'));
    try {
      const detail = await fetchSurahDetail(params.surahNumber, false);
      await saveCachedSurah({ ...detail, ownerId });
      this.emit(makeTask('completed', { percent: 100 }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau lors du téléchargement de la sourate.';
      this.emit(makeTask('error', { error: msg, percent: 0 }));
      throw new Error(msg);
    }
  }

  /**
   * Télécharge réellement les fichiers audio d'une invocation/doua avec isolation par utilisateur.
   */
  async downloadInvocationAudio(params: {
    ownerId: string;
    invocationTitle: string;
    resolved: ResolvedInvocationAudio;
  }): Promise<OfflineInvocationAudioMeta | null> {
    const ownerId = resolveOwnerId(params.ownerId);
    const taskId = `inv_${params.resolved.offlineKey}`;
    const partialKey = buildPartialDownloadKey(ownerId, taskId);

    if (!params.resolved.offlineSupported || params.resolved.segments.length === 0) {
      throw new Error('Le téléchargement hors connexion n’est pas disponible pour cet audio.');
    }

    this.cancelledKeys.delete(partialKey);
    const controller = new AbortController();
    this.controllers.set(partialKey, controller);

    const makeTask = (
      status: ActiveDownloadTask['status'],
      overrides?: Partial<ActiveDownloadTask>,
    ): ActiveDownloadTask => ({
      id: taskId,
      ownerId,
      kind: 'audio_invocation',
      tab: 'invocations',
      title: params.invocationTitle,
      subtitle: `Invocation / Doua audio · ${params.resolved.segments.length} segment(s)`,
      reciterName: params.resolved.reciter.name,
      sourceName: params.resolved.sourceName,
      status,
      loadedBytes: 0,
      totalBytes: null,
      percent: 0,
      supportsResume: false,
      updatedAt: Date.now(),
      ...overrides,
    });

    this.emit(makeTask('downloading'));
    try {
      const blobs: Blob[] = [];
      let totalBytes = 0;
      let mimeType = 'audio/mpeg';
      const totalSegs = params.resolved.segments.length;

      for (let i = 0; i < totalSegs; i += 1) {
        const seg = params.resolved.segments[i];
        if (!isValidDownloadUrl(seg.url)) {
          throw new Error('URL audio d’invocation non sécurisée.');
        }
        const res = await fetch(seg.url, { signal: controller.signal });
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
        this.emit(
          makeTask('downloading', {
            loadedBytes: totalBytes,
            percent: Math.round(((i + 1) / totalSegs) * 100),
          }),
        );
      }

      const offlineKey = `${ownerId === 'guest' ? '' : `${ownerId}_`}${params.resolved.offlineKey}`;
      const meta: OfflineInvocationAudioMeta = {
        key: offlineKey,
        ownerId,
        invocationId: params.resolved.invocationId,
        invocationTitle: params.invocationTitle,
        reciterId: params.resolved.reciter.id,
        reciterName: params.resolved.reciter.name,
        sourceName: params.resolved.sourceName,
        segmentCount: blobs.length,
        sizeBytes: totalBytes,
        mimeType,
        downloadedAt: new Date().toISOString(),
      };

      await saveOfflineInvocationAudio(meta, blobs);
      this.emit(makeTask('completed', { loadedBytes: totalBytes, totalBytes, percent: 100 }));
      return meta;
    } catch (err) {
      if (this.cancelledKeys.has(partialKey)) {
        this.emit(makeTask('cancelled', { loadedBytes: 0, percent: 0 }));
        return null;
      }
      const msg = err instanceof Error ? err.message : 'Erreur lors du téléchargement audio.';
      this.emit(makeTask('error', { error: msg }));
      throw new Error(msg);
    } finally {
      if (this.controllers.get(partialKey) === controller) {
        this.controllers.delete(partialKey);
      }
    }
  }
}

export const downloadManager = new DownloadManager();
