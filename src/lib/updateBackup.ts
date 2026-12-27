import { DATA_SCHEMA_VERSION, CURRENT_APP_VERSION } from '../config/appVersion';

const BACKUP_STORAGE_KEY = 'moibako_pre_update_backup_v1';
const SCHEMA_VERSION_KEY = 'moibako_data_schema_version';

const PRESERVED_LOCAL_KEYS = [
  'moibako_favorites_v1',
  'moibako_prefs_v1',
  'moibako_quiz_results_v1',
  'moibako_last_read_v1',
  'moibako_dhikr_counts_v1',
  'moibako_listening_history_v1',
  'moibako_playback_resume_v1',
  'moibako_library_prefs_v1',
  'moibako_bookmarks_v1',
  'moibako_reading_history_v1',
  'moibako_invocation_audio_prefs_v1',
];

export interface LocalDataBackupSnapshot {
  appVersion: string;
  dataSchemaVersion: number;
  createdAt: string;
  entries: Record<string, unknown>;
}

export function ensureDataSchemaRecorded(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const existingRaw = localStorage.getItem(SCHEMA_VERSION_KEY);
    const existingVer = existingRaw ? Number(existingRaw) : 0;
    // Non-destructive migration hook: never clears user keys
    if (!Number.isFinite(existingVer) || existingVer < DATA_SCHEMA_VERSION) {
      if (existingVer > 0) {
        createPreUpdateBackup();
      }
      localStorage.setItem(SCHEMA_VERSION_KEY, String(DATA_SCHEMA_VERSION));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function buildLocalDataBackup(): LocalDataBackupSnapshot {
  const entries: Record<string, unknown> = {};
  if (typeof localStorage !== 'undefined') {
    for (const key of PRESERVED_LOCAL_KEYS) {
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) {
          entries[key] = JSON.parse(raw);
        }
      } catch {
        // Skip unreadable individual entry without losing others
      }
    }
  }
  return {
    appVersion: CURRENT_APP_VERSION,
    dataSchemaVersion: DATA_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    entries,
  };
}

export function createPreUpdateBackup(): LocalDataBackupSnapshot | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const snapshot = buildLocalDataBackup();
    localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(snapshot));
    return snapshot;
  } catch {
    return null;
  }
}

export function getLastPreUpdateBackup(): LocalDataBackupSnapshot | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalDataBackupSnapshot;
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function exportLocalDataBackupFile(): LocalDataBackupSnapshot {
  const snapshot = buildLocalDataBackup();
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `moibako-coran-sauvegarde-v${snapshot.appVersion}-${snapshot.createdAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return snapshot;
}
