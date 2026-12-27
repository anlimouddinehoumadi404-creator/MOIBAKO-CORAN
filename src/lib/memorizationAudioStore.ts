export interface VoiceRecordingRecord {
  id: string;
  ownerId: string; // 'local' when signed out, Firebase UID when signed in
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  durationSeconds: number;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  blob: Blob;
}

export type VoiceRecordingMeta = Omit<VoiceRecordingRecord, 'blob'>;

const RECORDINGS_DB_NAME = 'moibako_memorization_recordings_v1';
const RECORDINGS_DB_VERSION = 1;
const STORE_RECORDINGS = 'recordings';

function openRecordingsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Stockage local indisponible'));
      return;
    }
    const req = indexedDB.open(RECORDINGS_DB_NAME, RECORDINGS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDINGS)) {
        db.createObjectStore(STORE_RECORDINGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erreur ouverture IndexedDB'));
  });
}

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export async function saveVoiceRecording(record: VoiceRecordingRecord): Promise<void> {
  const db = await openRecordingsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
      tx.objectStore(STORE_RECORDINGS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Échec sauvegarde audio'));
    });
  } finally {
    db.close();
  }
}

export async function listVoiceRecordings(ownerId: string): Promise<VoiceRecordingRecord[]> {
  try {
    const db = await openRecordingsDb();
    try {
      const rows = await new Promise<VoiceRecordingRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_RECORDINGS, 'readonly');
        const req = tx.objectStore(STORE_RECORDINGS).getAll();
        req.onsuccess = () => resolve((req.result as VoiceRecordingRecord[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      return rows
        .filter((r) => r.ownerId === ownerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function deleteVoiceRecording(id: string, ownerId: string): Promise<boolean> {
  const db = await openRecordingsDb();
  try {
    const existing = await new Promise<VoiceRecordingRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readonly');
      const req = tx.objectStore(STORE_RECORDINGS).get(id);
      req.onsuccess = () => resolve(req.result as VoiceRecordingRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!existing || existing.ownerId !== ownerId) return false;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
      tx.objectStore(STORE_RECORDINGS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } finally {
    db.close();
  }
}
