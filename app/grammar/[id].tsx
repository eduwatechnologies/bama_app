import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { EmptyState } from '@/components/EmptyState';
import {
  FillBlankQuestion,
  GrammarAnswer,
  GrammarExample,
  GrammarQuestion,
  GrammarSection,
  MultipleChoiceQuestion,
  SentenceOrderQuestion,
  pickLocalized,
} from '@/types/grammar';
import {
  QuizResult,
  applyQuizResult,
  getAdjacentLessonId,
  getGrammarLessonById,
  gradeQuiz,
  loadGrammarProgress,
  saveGrammarProgress,
} from '@/services/grammar';

/** Pool left after removing the tokens the learner has already placed. */
function remainingTokens(tokens: string[], chosen: string[]): string[] {
  const pool = [...tokens];
  for (const token of chosen) {
    const index = pool.indexOf(token);
    if (index >= 0) pool.splice(index, 1);
  }
  return pool;
}

export default function GrammarLessonScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { targetLanguage, baseLanguage } = useApp();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;

  const lesson = useMemo(() => (id ? getGrammarLessonById(id) : undefined), [id]);
  const nextLessonId = useMemo(() => (id ? getAdjacentLessonId(id, 1) : null), [id]);

  const [answers, setAnswers] = useState<Record<string, GrammarAnswer>>({});
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);

  const setAnswer = useCallback((questionId: string, value: GrammarAnswer) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }, []);

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/grammar');
  }, [router]);

  if (!lesson) {
    return (
      <View style={[styles.missing, { backgroundColor: colors.background, paddingTop: topInset }]}>
        <EmptyState icon="alert-circle" title="Lesson not found" message="This grammar lesson is not available." />
      </View>
    );
  }

  const results = result?.results ?? {};
  const allAnswered = lesson.quiz.every((question) => {
    const answer = answers[question.id];
    if (question.type === 'sentence_order') {
      return Array.isArray(answer) && answer.length === question.answer.length;
    }
    return typeof answer === 'string' && answer.trim().length > 0;
  });
  const passed = !!result && result.total > 0 && result.correct === result.total;

  const handleCheck = async () => {
    const quizResult = gradeQuiz(lesson, answers);
    setResult(quizResult);
    setChecked(true);
    void Haptics.notificationAsync(
      quizResult.correct === quizResult.total
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning,
    );
    const progress = await loadGrammarProgress();
    await saveGrammarProgress(applyQuizResult(progress, lesson.id, quizResult));
  };

  const handleRetry = () => {
    setAnswers({});
    setResult(null);
    setChecked(false);
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topInset + 12, paddingBottom: Platform.OS === 'web' ? 60 : 40 },
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={goBack} style={styles.back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back to grammar lessons">
        <Feather name="arrow-left" size={21} color={colors.foreground} />
        <Text style={[styles.backText, { color: colors.foreground }]}>Grammar</Text>
      </Pressable>

      <Text style={[styles.eyebrow, { color: colors.primary }]}>LESSON {lesson.order}</Text>
      <Text style={[styles.title, { color: colors.foreground }]}>
        {pickLocalized(lesson.title, targetLanguage, baseLanguage)}
      </Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{lesson.summary}</Text>

      {lesson.sections.map((section, index) => (
        <SectionView key={`section-${index}`} section={section} />
      ))}

      {lesson.examples.length > 0 ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Examples</Text>
            <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
              {lesson.examples.length} example{lesson.examples.length === 1 ? '' : 's'}
            </Text>
          </View>
          {lesson.examples.map((example) => (
            <ExampleCard key={example.id} example={example} />
          ))}
        </>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Practice</Text>
        <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
          {lesson.quiz.length} question{lesson.quiz.length === 1 ? '' : 's'}
        </Text>
      </View>
      <Text style={[styles.quizHint, { color: colors.mutedForeground }]}>
        Answer all of them, then check your answers.
      </Text>

      {lesson.quiz.map((question, index) => (
        <QuestionCard
          key={question.id}
          question={question}
          index={index}
          answer={answers[question.id] ?? null}
          checked={checked}
          correct={results[question.id] ?? false}
          onChange={(value) => setAnswer(question.id, value)}
        />
      ))}

      {checked && result ? (
        <View
          style={[
            styles.resultCard,
            {
              backgroundColor: passed ? colors.accent : colors.card,
              borderColor: passed ? colors.accentForeground : colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.resultIcon,
              { backgroundColor: passed ? `${colors.accentForeground}1f` : `${colors.primary}16` },
            ]}
          >
            <Feather name={passed ? 'award' : 'target'} size={18} color={passed ? colors.accentForeground : colors.primary} />
          </View>
          <View style={styles.resultCopy}>
            <Text style={[styles.resultTitle, { color: passed ? colors.accentForeground : colors.foreground }]}>
              {result.correct} of {result.total} correct
            </Text>
            <Text style={[styles.resultHint, { color: passed ? colors.accentForeground : colors.mutedForeground }]}>
              {passed ? 'Lesson complete — nicely done.' : 'Review the notes above, then try again.'}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.actions}>
        {!checked ? (
          <Pressable
            onPress={handleCheck}
            disabled={!allAnswered}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: colors.primary },
              !allAnswered && styles.disabled,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !allAnswered }}
          >
            <Text style={[styles.primaryButtonText, { color: colors.primaryForeground }]}>Check answers</Text>
            <Feather name="check" size={17} color={colors.primaryForeground} />
          </Pressable>
        ) : (
          <View style={styles.actionRow}>
            <Pressable
              onPress={handleRetry}
              style={({ pressed }) => [
                styles.secondaryButton,
                { backgroundColor: colors.card, borderColor: colors.border },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Feather name="rotate-ccw" size={16} color={colors.foreground} />
              <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>Try again</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                nextLessonId
                  ? router.replace({ pathname: '/grammar/[id]', params: { id: nextLessonId } })
                  : goBack()
              }
              style={({ pressed }) => [
                styles.primaryButton,
                styles.grow,
                { backgroundColor: colors.primary },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.primaryButtonText, { color: colors.primaryForeground }]}>
                {nextLessonId ? 'Next lesson' : 'Back to lessons'}
              </Text>
              <Feather name={nextLessonId ? 'arrow-right' : 'check'} size={17} color={colors.primaryForeground} />
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function SectionView({ section }: { section: GrammarSection }) {
  const colors = useColors();

  if (section.type === 'tip') {
    return (
      <View style={[styles.tipCard, { backgroundColor: colors.secondary }]}>
        <Feather name="zap" size={15} color={colors.primary} />
        <Text style={[styles.tipText, { color: colors.secondaryForeground }]}>{section.text}</Text>
      </View>
    );
  }

  if (section.type === 'table') {
    return (
      <View style={[styles.tableCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={[styles.tableRow, { borderColor: colors.border }]}>
              {section.columns.map((column) => (
                <Text key={column} style={[styles.tableHeaderCell, { color: colors.mutedForeground }]}>
                  {column}
                </Text>
              ))}
            </View>
            {section.rows.map((row, rowIndex) => (
              <View
                key={`row-${rowIndex}`}
                style={[styles.tableRow, { borderColor: colors.border }, rowIndex === section.rows.length - 1 && styles.tableLastRow]}
              >
                {row.map((cell, cellIndex) => (
                  <Text
                    key={`cell-${cellIndex}`}
                    style={[
                      styles.tableCell,
                      { color: cellIndex === 0 ? colors.foreground : colors.mutedForeground },
                      cellIndex === 0 && styles.tableCellStrong,
                    ]}
                  >
                    {cell}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  }

  return <Text style={[styles.explanation, { color: colors.foreground }]}>{section.text}</Text>;
}

function ExampleCard({ example }: { example: GrammarExample }) {
  const colors = useColors();
  return (
    <View style={[styles.exampleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.exampleTarget, { color: colors.foreground }]}>{example.ha}</Text>
      <Text style={[styles.exampleEnglish, { color: colors.mutedForeground }]}>{example.en}</Text>
      {example.breakdown && example.breakdown.length > 0 ? (
        <View style={[styles.breakdown, { borderColor: colors.border }]}>
          {example.breakdown.map((part, index) => (
            <View
              key={`${example.id}-${index}`}
              style={[styles.part, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
            >
              <View style={styles.partTop}>
                <Text style={[styles.partText, { color: colors.foreground }]}>{part.text}</Text>
                <Text style={[styles.partGloss, { color: colors.mutedForeground }]}>{part.gloss}</Text>
              </View>
              <Text style={[styles.partRole, { color: colors.mutedForeground }]}>{part.role}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function QuestionCard({
  question,
  index,
  answer,
  checked,
  correct,
  onChange,
}: {
  question: GrammarQuestion;
  index: number;
  answer: GrammarAnswer;
  checked: boolean;
  correct: boolean;
  onChange: (value: GrammarAnswer) => void;
}) {
  const colors = useColors();

  return (
    <View style={[styles.questionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.questionHeader}>
        <Text style={[styles.questionIndex, { color: colors.primary }]}>Q{index + 1}</Text>
        <Text style={[styles.questionPrompt, { color: colors.foreground }]}>{question.prompt}</Text>
      </View>

      {question.type === 'multiple_choice' ? (
        <MultipleChoiceBody
          question={question}
          answer={typeof answer === 'string' ? answer : null}
          checked={checked}
          onChange={onChange}
        />
      ) : null}

      {question.type === 'fill_blank' ? (
        <FillBlankBody
          question={question}
          answer={typeof answer === 'string' ? answer : ''}
          checked={checked}
          correct={correct}
          onChange={onChange}
        />
      ) : null}

      {question.type === 'sentence_order' ? (
        <SentenceOrderBody
          question={question}
          chosen={Array.isArray(answer) ? answer : []}
          checked={checked}
          onChange={onChange}
        />
      ) : null}

      {checked ? (
        <View style={styles.feedbackRow}>
          <Feather
            name={correct ? 'check-circle' : 'x-circle'}
            size={15}
            color={correct ? colors.accentForeground : colors.destructive}
          />
          <Text style={[styles.feedbackText, { color: correct ? colors.accentForeground : colors.destructive }]}>
            {correct ? 'Correct' : 'Not quite'}
          </Text>
        </View>
      ) : null}

      {checked && question.explanation ? (
        <Text style={[styles.explanationNote, { color: colors.mutedForeground }]}>{question.explanation}</Text>
      ) : null}
    </View>
  );
}

function MultipleChoiceBody({
  question,
  answer,
  checked,
  onChange,
}: {
  question: MultipleChoiceQuestion;
  answer: string | null;
  checked: boolean;
  onChange: (value: GrammarAnswer) => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.options}>
      {question.options.map((option) => {
        const selected = answer === option;
        const isAnswer = option === question.answer;
        let backgroundColor = colors.card;
        let borderColor = colors.border;
        let radioColor = colors.mutedForeground;
        if (checked && isAnswer) {
          backgroundColor = colors.accent;
          borderColor = colors.accentForeground;
          radioColor = colors.accentForeground;
        } else if (checked && selected) {
          backgroundColor = `${colors.destructive}14`;
          borderColor = colors.destructive;
          radioColor = colors.destructive;
        } else if (selected) {
          backgroundColor = `${colors.primary}14`;
          borderColor = colors.primary;
          radioColor = colors.primary;
        }
        return (
          <Pressable
            key={option}
            onPress={() => !checked && onChange(option)}
            disabled={checked}
            style={[styles.option, { backgroundColor, borderColor }]}
            accessibilityRole="button"
          >
            <View style={[styles.radio, { borderColor: radioColor }]}>
              {selected || (checked && isAnswer) ? (
                <View style={[styles.radioDot, { backgroundColor: radioColor }]} />
              ) : null}
            </View>
            <Text style={[styles.optionText, { color: colors.foreground }]}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function FillBlankBody({
  question,
  answer,
  checked,
  correct,
  onChange,
}: {
  question: FillBlankQuestion;
  answer: string;
  checked: boolean;
  correct: boolean;
  onChange: (value: GrammarAnswer) => void;
}) {
  const colors = useColors();
  return (
    <TextInput
      value={answer}
      onChangeText={(text) => onChange(text)}
      editable={!checked}
      placeholder="Type your answer"
      placeholderTextColor={colors.mutedForeground}
      autoCapitalize="none"
      autoCorrect={false}
      style={[
        styles.input,
        {
          backgroundColor: colors.background,
          borderColor: checked ? (correct ? colors.accentForeground : colors.destructive) : colors.input,
          color: colors.foreground,
        },
      ]}
      accessibilityLabel={question.prompt}
    />
  );
}

function SentenceOrderBody({
  question,
  chosen,
  checked,
  onChange,
}: {
  question: SentenceOrderQuestion;
  chosen: string[];
  checked: boolean;
  onChange: (value: GrammarAnswer) => void;
}) {
  const colors = useColors();
  const pool = remainingTokens(question.tokens, chosen);

  return (
    <View>
      <View style={[styles.orderAnswer, { borderColor: colors.input, backgroundColor: colors.background }]}>
        {chosen.length === 0 ? (
          <Text style={[styles.orderPlaceholder, { color: colors.mutedForeground }]}>Tap the words in order</Text>
        ) : (
          chosen.map((token, index) => (
            <Pressable
              key={`${token}-${index}`}
              onPress={() => !checked && onChange(chosen.filter((_, i) => i !== index))}
              disabled={checked}
              style={[styles.token, { backgroundColor: `${colors.primary}14`, borderColor: colors.primary }]}
              accessibilityRole="button"
            >
              <Text style={[styles.tokenText, { color: colors.primary }]}>{token}</Text>
            </Pressable>
          ))
        )}
      </View>
      <View style={styles.pool}>
        {pool.map((token, index) => (
          <Pressable
            key={`${token}-${index}`}
            onPress={() => !checked && onChange([...chosen, token])}
            disabled={checked}
            style={[styles.token, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityRole="button"
          >
            <Text style={[styles.tokenText, { color: colors.foreground }]}>{token}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1 },
  content: { paddingHorizontal: 18 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
  backText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.4, marginTop: 16 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 27, lineHeight: 34, marginTop: 8 },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, marginTop: 8, maxWidth: 330 },

  explanation: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 22, marginTop: 16 },
  tipCard: { flexDirection: 'row', gap: 10, borderRadius: 16, padding: 14, marginTop: 16 },
  tipText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 20 },

  tableCard: { borderWidth: 1, borderRadius: 16, marginTop: 16, overflow: 'hidden' },
  tableRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  tableLastRow: { borderBottomWidth: 0 },
  tableHeaderCell: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 0.4, width: 104, paddingHorizontal: 12, paddingVertical: 10 },
  tableCell: { fontFamily: 'Inter_500Medium', fontSize: 12, width: 104, paddingHorizontal: 12, paddingVertical: 10 },
  tableCellStrong: { fontFamily: 'Inter_600SemiBold' },

  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  sectionHint: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  quizHint: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18, marginBottom: 4 },

  exampleCard: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 10 },
  exampleTarget: { fontFamily: 'Inter_700Bold', fontSize: 20, lineHeight: 26 },
  exampleEnglish: { fontFamily: 'Inter_400Regular', fontSize: 13, marginTop: 4 },
  breakdown: { marginTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  part: { paddingVertical: 9 },
  partTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  partText: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  partGloss: { flexShrink: 1, textAlign: 'right', fontFamily: 'Inter_500Medium', fontSize: 13 },
  partRole: { fontFamily: 'Inter_400Regular', fontSize: 10, marginTop: 3 },

  questionCard: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 12 },
  questionHeader: { flexDirection: 'row', gap: 9 },
  questionIndex: { fontFamily: 'Inter_700Bold', fontSize: 12, marginTop: 2 },
  questionPrompt: { flex: 1, fontFamily: 'Inter_600SemiBold', fontSize: 14, lineHeight: 20 },

  options: { gap: 8, marginTop: 13 },
  option: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  optionText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 14 },

  input: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 12, marginTop: 13, fontFamily: 'Inter_500Medium', fontSize: 14 },

  orderAnswer: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 13, minHeight: 54, padding: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13, alignItems: 'center' },
  orderPlaceholder: { fontFamily: 'Inter_400Regular', fontSize: 13, paddingHorizontal: 6 },
  pool: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  token: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  tokenText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },

  feedbackRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  feedbackText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  explanationNote: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18, marginTop: 6 },

  resultCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 6 },
  resultIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  resultCopy: { flex: 1 },
  resultTitle: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  resultHint: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 3 },

  actions: { marginTop: 18 },
  actionRow: { flexDirection: 'row', gap: 10 },
  primaryButton: { minHeight: 50, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  primaryButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  secondaryButton: { minHeight: 50, borderWidth: 1, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  secondaryButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  grow: { flex: 1 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.45 },
});
