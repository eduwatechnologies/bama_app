import { Feather } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { pickLocalized } from '@/types/grammar';
import {
  DEFAULT_GRAMMAR_PROGRESS,
  GrammarProgress,
  getGrammarLessons,
  getGrammarModule,
  loadGrammarProgress,
} from '@/services/grammar';

export default function GrammarScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { targetLanguage, baseLanguage } = useApp();
  const [progress, setProgress] = useState<GrammarProgress>(DEFAULT_GRAMMAR_PROGRESS);

  const module = getGrammarModule();
  const lessons = useMemo(() => getGrammarLessons(), []);
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadGrammarProgress()
        .then((loaded) => {
          if (active) setProgress(loaded);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  const isComplete = (id: string) => progress.completedLessonIds.includes(id);
  const completedCount = lessons.filter((lesson) => isComplete(lesson.id)).length;
  const ratio = lessons.length > 0 ? completedCount / lessons.length : 0;
  const nextLesson = lessons.find((lesson) => !isComplete(lesson.id)) ?? lessons[0];
  const started = completedCount > 0;
  const allDone = lessons.length > 0 && completedCount === lessons.length;

  const openLesson = (id: string) => router.push({ pathname: '/grammar/[id]', params: { id } });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topInset + 17, paddingBottom: Platform.OS === 'web' ? 118 : 98 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.eyebrow, { color: colors.primary }]}>GRAMMAR</Text>
      <Text style={[styles.title, { color: colors.foreground }]}>
        {pickLocalized(module.title, targetLanguage, baseLanguage)}
      </Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        Learn how Hausa works, one lesson at a time.
      </Text>

      <View style={styles.badgeRow}>
        <View style={[styles.newBadge, { backgroundColor: `${colors.primary}16` }]}>
          <Feather name="star" size={11} color={colors.primary} />
          <Text style={[styles.newBadgeText, { color: colors.primary }]}>NEW LEARNING MODULE</Text>
        </View>
        <Text style={[styles.badgeCount, { color: colors.mutedForeground }]}>
          {lessons.length} lessons
        </Text>
      </View>

      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <Feather
          name="book-open"
          size={150}
          color={`${colors.primaryForeground}12`}
          style={styles.heroWatermark}
        />
        <View style={styles.heroTopRow}>
          <View style={[styles.heroBadge, { backgroundColor: `${colors.primaryForeground}26` }]}>
            <Feather name="zap" size={11} color={colors.primaryForeground} />
            <Text style={[styles.heroBadgeText, { color: colors.primaryForeground }]}>GRAMMAR PATH</Text>
          </View>
          <View style={[styles.heroChip, { backgroundColor: `${colors.primaryForeground}1f` }]}>
            <Text style={[styles.heroChipText, { color: colors.primaryForeground }]}>
              {completedCount}/{lessons.length}
            </Text>
          </View>
        </View>

        <Text style={[styles.heroTitle, { color: colors.primaryForeground }]}>
          {allDone ? 'All lessons complete' : `${completedCount} of ${lessons.length} lessons done`}
        </Text>
        <Text style={[styles.heroSub, { color: colors.primaryForeground }]}>
          {allDone
            ? 'Revisit any lesson whenever you like.'
            : started
              ? 'Keep it going — you are making progress.'
              : 'Start with how a sentence is built.'}
        </Text>

        <View style={[styles.heroTrack, { backgroundColor: `${colors.primaryForeground}26` }]}>
          <View
            style={[
              styles.heroFill,
              { backgroundColor: colors.primaryForeground, width: `${Math.round(ratio * 100)}%` },
            ]}
          />
        </View>

        {nextLesson ? (
          <Pressable
            onPress={() => openLesson(nextLesson.id)}
            style={({ pressed }) => [styles.heroAction, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={started ? 'Continue the next lesson' : 'Start the first lesson'}
          >
            <Text style={[styles.heroActionText, { color: colors.primary }]}>
              {allDone ? 'Review a lesson' : started ? 'Continue' : 'Start learning'}
            </Text>
            <Feather name="arrow-right" size={15} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Topics</Text>
        <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>6 essentials</Text>
      </View>
      <View style={styles.topicGrid}>
        {lessons.slice(0, 6).map((topic) => (
          <Pressable
            key={`topic-${topic.id}`}
            onPress={() => openLesson(topic.id)}
            style={({ pressed }) => [
              styles.topicCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Open topic ${topic.title.en}`}
          >
            <Text style={[styles.topicNumber, { color: colors.primary }]}>
              {String(topic.order).padStart(2, '0')}
            </Text>
            <Text style={[styles.topicEn, { color: colors.foreground }]} numberOfLines={2}>
              {topic.title.en}
            </Text>
            <Text style={[styles.topicHa, { color: colors.mutedForeground }]} numberOfLines={1}>
              {topic.title.ha}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Lessons</Text>
        <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
          {lessons.length} total
        </Text>
      </View>

      {lessons.map((lesson) => {
        const done = isComplete(lesson.id);
        const score = progress.scores[lesson.id];
        return (
          <Pressable
            key={lesson.id}
            onPress={() => openLesson(lesson.id)}
            style={({ pressed }) => [
              styles.lessonCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Open lesson ${lesson.order}: ${pickLocalized(lesson.title, targetLanguage, baseLanguage)}`}
          >
            <View style={[styles.lessonBadge, { backgroundColor: done ? colors.accent : colors.secondary }]}>
              {done ? (
                <Feather name="check" size={18} color={colors.accentForeground} />
              ) : (
                <Text style={[styles.lessonBadgeText, { color: colors.secondaryForeground }]}>
                  {lesson.order}
                </Text>
              )}
            </View>
            <View style={styles.lessonCopy}>
              <Text style={[styles.lessonTitle, { color: colors.foreground }]}>
                {pickLocalized(lesson.title, targetLanguage, baseLanguage)}
              </Text>
              <Text style={[styles.lessonSummary, { color: colors.mutedForeground }]} numberOfLines={2}>
                {lesson.summary}
              </Text>
              {score ? (
                <Text style={[styles.lessonScore, { color: colors.primary }]}>
                  Best score {score.correct}/{score.total}
                </Text>
              ) : null}
            </View>
            <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
          </Pressable>
        );
      })}

      <Text style={[styles.disclaimer, { color: colors.mutedForeground }]}>
        Grammar notes are starter content for review by native Hausa speakers.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.4 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 29, lineHeight: 36, marginTop: 8 },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, marginTop: 8, maxWidth: 330 },

  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  newBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 5 },
  newBadgeText: { fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 1 },
  badgeCount: { fontFamily: 'Inter_500Medium', fontSize: 12 },

  topicGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  topicCard: { flexGrow: 1, flexBasis: '45%', minWidth: 140, borderWidth: 1, borderRadius: 16, padding: 14 },
  topicNumber: { fontFamily: 'Inter_700Bold', fontSize: 12, letterSpacing: 1 },
  topicEn: { fontFamily: 'Inter_600SemiBold', fontSize: 14, lineHeight: 18, marginTop: 8 },
  topicHa: { fontFamily: 'Inter_500Medium', fontSize: 12, marginTop: 3 },

  hero: {
    borderRadius: 26,
    padding: 22,
    overflow: 'hidden',
    marginTop: 20,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  heroWatermark: { position: 'absolute', right: -26, bottom: -30 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroBadgeText: { fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 1.2 },
  heroChip: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  heroChipText: { fontFamily: 'Inter_600SemiBold', fontSize: 10 },
  heroTitle: { fontFamily: 'Inter_700Bold', fontSize: 26, lineHeight: 32, marginTop: 16 },
  heroSub: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, marginTop: 6, opacity: 0.88 },
  heroTrack: { height: 7, borderRadius: 999, marginTop: 16, overflow: 'hidden' },
  heroFill: { height: '100%', borderRadius: 999 },
  heroAction: { minHeight: 44, borderRadius: 999, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 18, backgroundColor: '#ffffff' },
  heroActionText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },

  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 25, marginBottom: 12 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  sectionHint: { fontFamily: 'Inter_400Regular', fontSize: 12 },

  lessonCard: { borderWidth: 1, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  lessonBadge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  lessonBadgeText: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  lessonCopy: { flex: 1 },
  lessonTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  lessonSummary: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 17, marginTop: 3 },
  lessonScore: { fontFamily: 'Inter_600SemiBold', fontSize: 11, marginTop: 6 },

  pressed: { opacity: 0.78 },
  disclaimer: { fontFamily: 'Inter_400Regular', textAlign: 'center', fontSize: 11, lineHeight: 17, marginTop: 18, paddingHorizontal: 14 },
});
