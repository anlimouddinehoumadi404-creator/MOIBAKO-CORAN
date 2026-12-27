import type { QuizQuestionItem } from '../types';

export function computeQuizScore(
  questions: Pick<QuizQuestionItem, 'id' | 'correctIndex'>[],
  answers: Record<string, number>,
): { score: number; total: number; percentage: number } {
  const total = questions.length;
  if (total === 0) {
    return { score: 0, total: 0, percentage: 0 };
  }
  let score = 0;
  for (const q of questions) {
    if (answers[q.id] === q.correctIndex) {
      score += 1;
    }
  }
  return {
    score,
    total,
    percentage: Math.round((score / total) * 100),
  };
}

export function sanitizeDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  return cleaned || `item_${Date.now()}`;
}

export function validateQuizDraft(input: {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef: string;
}): string | null {
  if (input.question.trim().length < 5) return 'La question doit contenir au moins 5 caractères.';
  const validOpts = input.options.map((o) => o.trim()).filter(Boolean);
  if (validOpts.length < 2) return 'Ajoutez au moins 2 propositions de réponse.';
  if (input.correctIndex < 0 || input.correctIndex >= validOpts.length) {
    return 'Sélectionnez un index de bonne réponse valide.';
  }
  if (input.explanation.trim().length < 5) return "L'explication doit contenir au moins 5 caractères.";
  if (input.sourceRef.trim().length < 3) return 'Indiquez une source religieuse vérifiable.';
  return null;
}

export function validateCourseDraft(input: {
  title: string;
  duration: string;
  summary: string;
  body: string;
  sourceRef: string;
}): string | null {
  if (input.title.trim().length < 2) return 'Le titre doit contenir au moins 2 caractères.';
  if (input.duration.trim().length < 2) return 'La durée doit contenir au moins 2 caractères.';
  if (input.summary.trim().length < 10) return 'Le résumé doit contenir au moins 10 caractères.';
  if (input.body.trim().length < 20) return 'Le contenu du cours doit contenir au moins 20 caractères.';
  if (input.sourceRef.trim().length < 3) return 'Indiquez une source religieuse vérifiable (≥ 3 caractères).';
  return null;
}

export function validateStoryDraft(input: {
  title: string;
  readTime: string;
  summary: string;
  body: string;
  lesson: string;
  sourceRef: string;
}): string | null {
  if (input.title.trim().length < 2) return 'Le titre doit contenir au moins 2 caractères.';
  if (input.readTime.trim().length < 2) return 'Le temps de lecture doit contenir au moins 2 caractères.';
  if (input.summary.trim().length < 10) return 'Le résumé doit contenir au moins 10 caractères.';
  if (input.body.trim().length < 20) return 'Le récit doit contenir au moins 20 caractères.';
  if (input.lesson.trim().length < 5) return 'La leçon à retenir doit contenir au moins 5 caractères.';
  if (input.sourceRef.trim().length < 3) return 'Indiquez une source religieuse vérifiable (≥ 3 caractères).';
  return null;
}

export function validateInvocationDraft(input: {
  title: string;
  arabic: string;
  transliteration: string;
  french: string;
  sourceRef: string;
}): string | null {
  if (input.title.trim().length < 2) return 'Le titre doit contenir au moins 2 caractères.';
  if (input.arabic.trim().length < 2) return 'Le texte arabe est requis (≥ 2 caractères).';
  if (input.transliteration.trim().length < 2) return 'La translittération doit contenir au moins 2 caractères.';
  if (input.french.trim().length < 2) return 'La traduction française est requise (≥ 2 caractères).';
  if (input.sourceRef.trim().length < 3) return 'Indiquez une référence authentique (≥ 3 caractères).';
  return null;
}

export function normalizeSurahSearch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’\-_\s]+/g, '')
    .replace(/ou/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/aa/g, 'a')
    .replace(/oo/g, 'u')
    .replace(/uu/g, 'u')
    .replace(/ss/g, 's')
    .replace(/ah$/g, 'a');
}

export function filterSurahs<
  T extends { number: number; name: string; englishName: string; englishNameTranslation: string; revelationType: string },
>(surahs: T[], query: string, revelation: 'ALL' | 'Meccan' | 'Medinan'): T[] {
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  const phoneticQuery = normalizeSurahSearch(trimmed);
  return surahs.filter((s) => {
    if (revelation !== 'ALL' && s.revelationType !== revelation) return false;
    if (!normalized) return true;
    return (
      String(s.number) === normalized ||
      s.englishName.toLowerCase().includes(normalized) ||
      s.englishNameTranslation.toLowerCase().includes(normalized) ||
      s.name.includes(trimmed) ||
      (phoneticQuery.length > 0 && normalizeSurahSearch(s.englishName).includes(phoneticQuery))
    );
  });
}
