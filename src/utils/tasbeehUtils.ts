import type { TasbeehCounterItem, TasbeehSessionItem } from '../types';

export const DEFAULT_TASBEEH_PRESETS: Array<Omit<TasbeehCounterItem, 'updatedAt'>> = [
  {
    id: 'tasbeeh_subhanallah',
    label: 'SubhanAllah',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    meaning: 'Gloire et pureté à Allah',
    targetCount: 33,
    currentCount: 0,
    totalLifetime: 0,
    isCustom: false,
  },
  {
    id: 'tasbeeh_alhamdulillah',
    label: 'Alhamdulillah',
    arabic: 'الْحَمْدُ لِلَّهِ',
    transliteration: 'Alhamdulillah',
    meaning: 'Louange à Allah',
    targetCount: 33,
    currentCount: 0,
    totalLifetime: 0,
    isCustom: false,
  },
  {
    id: 'tasbeeh_allahuakbar',
    label: 'Allahu Akbar',
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu Akbar',
    meaning: 'Allah est le Plus Grand',
    targetCount: 34,
    currentCount: 0,
    totalLifetime: 0,
    isCustom: false,
  },
  {
    id: 'tasbeeh_astaghfirullah',
    label: 'Astaghfirullah',
    arabic: 'أَسْتَغْفِرُ اللَّهَ',
    transliteration: 'Astaghfirullah',
    meaning: 'Je demande pardon à Allah',
    targetCount: 100,
    currentCount: 0,
    totalLifetime: 0,
    isCustom: false,
  },
  {
    id: 'tasbeeh_tahlil',
    label: 'La ilaha illa Allah',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ',
    transliteration: 'La ilaha illa Allah',
    meaning: 'Nul ne mérite d’être adoré en dehors d’Allah',
    targetCount: 100,
    currentCount: 0,
    totalLifetime: 0,
    isCustom: false,
  },
];

export function createInitialTasbeehCounters(nowIso: string = new Date().toISOString()): TasbeehCounterItem[] {
  return DEFAULT_TASBEEH_PRESETS.map((p) => ({ ...p, updatedAt: nowIso }));
}

export function sanitizeTargetCount(value: number): number {
  if (!Number.isFinite(value)) return 33;
  return Math.max(1, Math.min(100000, Math.round(value)));
}

export function buildCustomTasbeehId(label: string, ts: number = Date.now()): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `custom_${slug || 'dhikr'}_${ts}`;
}

export function validateCustomTasbeehInput(input: {
  label: string;
  targetCount: number;
}): { ok: boolean; error?: string } {
  const trimmed = input.label.trim();
  if (trimmed.length < 2) {
    return { ok: false, error: 'Entrez un intitulé d’au moins 2 caractères.' };
  }
  if (trimmed.length > 120) {
    return { ok: false, error: 'L’intitulé ne doit pas dépasser 120 caractères.' };
  }
  if (!Number.isFinite(input.targetCount) || input.targetCount < 1 || input.targetCount > 100000) {
    return { ok: false, error: 'L’objectif doit être compris entre 1 et 100 000.' };
  }
  return { ok: true };
}

export function computeGoalPercent(currentCount: number, targetCount: number): number {
  const safeTarget = Math.max(1, targetCount);
  return Math.min(100, Math.round((Math.max(0, currentCount) / safeTarget) * 100));
}

export function computeTodayTasbeehTotal(
  sessions: TasbeehSessionItem[],
  todayIsoPrefix: string = new Date().toISOString().slice(0, 10),
): number {
  return sessions.reduce((sum, s) => {
    if (s.completedAt.startsWith(todayIsoPrefix)) {
      return sum + Math.max(0, s.count);
    }
    return sum;
  }, 0);
}
