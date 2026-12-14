import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { Phrase } from '@/types/phrase';
import { playPhraseAudio } from '@/services/audio';


export function AudioButton({ phrase }: { phrase: Phrase }) {
  const colors = useColors();
  const { getAudioUrl, targetLanguage, baseLanguage } = useApp();
  const [isPlaying, setIsPlaying] = useState(false);
  const audioUrl = getAudioUrl(phrase);
  // No recorded audio? We can still pronounce the English source text via TTS.
  const englishText = phrase.translations?.[baseLanguage] ?? phrase.translations?.en ?? '';
  const canPlay = !!audioUrl || !!englishText.trim();

  const handlePress = async () => {
    if (isPlaying || !canPlay) return;
    setIsPlaying(true);
    try {
      await playPhraseAudio(phrase, audioUrl, { language: targetLanguage, baseLanguage });
    } finally {
      setIsPlaying(false);
    }
  };

  return (
    <Pressable
      testID={`detail-audio-${phrase.id}`}
      onPress={handlePress}
      disabled={isPlaying || !canPlay}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.primary },
        isPlaying && styles.playing,
        pressed && styles.pressed,
        !canPlay && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Playing' : canPlay ? 'Listen' : 'Audio not available'}
      accessibilityState={{ busy: isPlaying, disabled: !canPlay }}
    >
      <Feather
        name={isPlaying ? 'pause-circle' : 'volume-2'}
        size={18}
        color={colors.primaryForeground}
      />
      <Text style={[styles.label, { color: colors.primaryForeground }]}>
        {isPlaying ? 'Playing' : canPlay ? 'Listen' : 'No Audio'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 22 },
  playing: { opacity: 0.92 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  disabled: { opacity: 0.4 },
});
