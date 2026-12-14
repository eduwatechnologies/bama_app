/**
 * Grammar module types.
 *
 * Grammar lessons are a different content shape from the flat word/phrase
 * records: a module holds ordered lessons, each with prose sections, worked
 * examples, and an interactive quiz. This mirrors data/hausa_grammar.json.
 */

/** Localized short text keyed by language code (e.g., { en: 'Hausa Grammar', ha: 'Nahawun Hausa' }). */
export type LocalizedText = Record<string, string>;

export interface GrammarModule {
  id: string;
  version: number;
  title: LocalizedText;
  /** Language code the grammar teaches (e.g., 'ha'). */
  language: string;
  reviewStatus?: string;
  notes?: string;
  lessons: GrammarLesson[];
}

export interface GrammarLesson {
  id: string;
  order: number;
  title: LocalizedText;
  /** Short English summary shown on the lesson list. */
  summary: string;
  sections: GrammarSection[];
  examples: GrammarExample[];
  quiz: GrammarQuestion[];
}

export type GrammarSection = ExplanationSection | TipSection | TableSection;

export interface ExplanationSection {
  type: 'explanation';
  text: string;
}

export interface TipSection {
  type: 'tip';
  text: string;
}

export interface TableSection {
  type: 'table';
  columns: string[];
  rows: string[][];
}

export interface GrammarBreakdown {
  text: string;
  gloss: string;
  role: string;
}

export interface GrammarExample {
  id: string;
  /** Target-language sentence. */
  ha: string;
  /** English translation. */
  en: string;
  /** Bundled recording path, or null until recorded. */
  audio: string | null;
  breakdown?: GrammarBreakdown[];
}

export type GrammarQuestion =
  | MultipleChoiceQuestion
  | FillBlankQuestion
  | SentenceOrderQuestion;

export interface MultipleChoiceQuestion {
  id: string;
  type: 'multiple_choice';
  prompt: string;
  options: string[];
  answer: string;
  explanation?: string;
}

export interface FillBlankQuestion {
  id: string;
  type: 'fill_blank';
  prompt: string;
  answer: string;
  acceptedAnswers?: string[];
  explanation?: string;
}

export interface SentenceOrderQuestion {
  id: string;
  type: 'sentence_order';
  prompt: string;
  /** Shuffled token bank offered to the learner. */
  tokens: string[];
  /** Correct token order. */
  answer: string[];
  explanation?: string;
}

/** A learner's current answer for a single question. */
export type GrammarAnswer = string | string[] | null;

/** Returns the lesson/example text for the learner's language, falling back to the base language. */
export function pickLocalized(text: LocalizedText, language: string, baseLanguage = 'en'): string {
  return text[language] ?? text[baseLanguage] ?? Object.values(text)[0] ?? '';
}
