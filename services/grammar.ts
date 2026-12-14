import AsyncStorage from '@react-native-async-storage/async-storage';
import grammarData from '@/data/hausa_grammar.json';
import {
  GrammarAnswer,
  GrammarLesson,
  GrammarModule,
  GrammarQuestion,
} from '@/types/grammar';

/**
 * Local-first grammar content and progress.
 *
 * The module ships as a bundled JSON asset (data/hausa_grammar.json), so
 * browsing and quizzes work fully offline with no server round-trip. Quiz
 * results are persisted in AsyncStorage, mirroring the daily-word progress.
 */
const PROGRESS_KEY = '@hausabridge/grammar-progress';

// The bundled file is shaped as { module: {...}, lessons: [...] }; flatten it
// into a single GrammarModule.
const source = grammarData as unknown as {
  module: Omit<GrammarModule, 'lessons'>;
  lessons: GrammarLesson[];
};

const module: GrammarModule = { ...source.module, lessons: source.lessons ?? [] };

export function getGrammarModule(): GrammarModule {
  return module;
}

export function getGrammarLessons(): GrammarLesson[] {
  return [...module.lessons].sort((a, b) => a.order - b.order);
}

export function getGrammarLessonById(id: string): GrammarLesson | undefined {
  return module.lessons.find((lesson) => lesson.id === id);
}

export function getAdjacentLessonId(id: string, direction: 1 | -1): string | null {
  const lessons = getGrammarLessons();
  const index = lessons.findIndex((lesson) => lesson.id === id);
  if (index < 0) return null;
  return lessons[index + direction]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Quiz grading
// ---------------------------------------------------------------------------

function normalize(text: string): string {
  return text.trim().toLocaleLowerCase();
}

/** Grades a single question against the learner's answer. */
export function isAnswerCorrect(question: GrammarQuestion, answer: GrammarAnswer): boolean {
  if (answer == null) return false;

  if (question.type === 'multiple_choice') {
    return typeof answer === 'string' && answer === question.answer;
  }

  if (question.type === 'fill_blank') {
    if (typeof answer !== 'string') return false;
    const accepted = question.acceptedAnswers?.length ? question.acceptedAnswers : [question.answer];
    const value = normalize(answer);
    return value.length > 0 && accepted.some((candidate) => normalize(candidate) === value);
  }

  // sentence_order — the built tokens must match the expected order exactly.
  if (!Array.isArray(answer)) return false;
  return answer.length === question.answer.length && answer.every((token, i) => token === question.answer[i]);
}

export interface QuizResult {
  correct: number;
  total: number;
  /** Per-question correctness, keyed by question id. */
  results: Record<string, boolean>;
}

export function gradeQuiz(
  lesson: GrammarLesson,
  answers: Record<string, GrammarAnswer>,
): QuizResult {
  const results: Record<string, boolean> = {};
  let correct = 0;
  for (const question of lesson.quiz) {
    const ok = isAnswerCorrect(question, answers[question.id] ?? null);
    results[question.id] = ok;
    if (ok) correct += 1;
  }
  return { correct, total: lesson.quiz.length, results };
}

// ---------------------------------------------------------------------------
// Progress persistence
// ---------------------------------------------------------------------------

export interface LessonScore {
  correct: number;
  total: number;
  updatedAt: number;
}

export interface GrammarProgress {
  completedLessonIds: string[];
  /** Best score per lesson id (monotonic: only ever improves). */
  scores: Record<string, LessonScore>;
}

export const DEFAULT_GRAMMAR_PROGRESS: GrammarProgress = {
  completedLessonIds: [],
  scores: {},
};

export async function loadGrammarProgress(): Promise<GrammarProgress> {
  try {
    const raw = await AsyncStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_GRAMMAR_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<GrammarProgress>;
    return {
      completedLessonIds: Array.isArray(parsed.completedLessonIds) ? parsed.completedLessonIds : [],
      scores: parsed.scores && typeof parsed.scores === 'object' ? parsed.scores : {},
    };
  } catch {
    return { ...DEFAULT_GRAMMAR_PROGRESS };
  }
}

export async function saveGrammarProgress(progress: GrammarProgress): Promise<void> {
  try {
    await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Best-effort; in-memory state still reflects the result.
  }
}

/**
 * Folds a quiz attempt into progress: records the best score and marks the
 * lesson complete only when every question was answered correctly.
 */
export function applyQuizResult(
  progress: GrammarProgress,
  lessonId: string,
  result: { correct: number; total: number },
): GrammarProgress {
  const passed = result.total > 0 && result.correct === result.total;
  const alreadyComplete = progress.completedLessonIds.includes(lessonId);
  const completedLessonIds =
    passed && !alreadyComplete ? [...progress.completedLessonIds, lessonId] : progress.completedLessonIds;

  const previous = progress.scores[lessonId];
  const previousRatio = previous ? previous.correct / (previous.total || 1) : -1;
  const nextRatio = result.correct / (result.total || 1);
  const scores =
    nextRatio >= previousRatio
      ? { ...progress.scores, [lessonId]: { ...result, updatedAt: Date.now() } }
      : progress.scores;

  return { completedLessonIds, scores };
}
