import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Phrase } from '@/types/phrase';
import type { UserRecording } from '@/context/AppContext';
import type { AlertOptions } from '@/components/AlertDialog';
import { resolveAudioUri, cacheAudio, isWeb } from '@/services/audioCache';

const RECORDINGS_KEY = '@hausabridge/user-recordings';

type AlertFn = (opts: AlertOptions) => void;

let customAlert: AlertFn | null = null;

export function setAudioAlert(fn: AlertFn | null) {
  customAlert = fn;
}

function alertNativeOrCustom(
  variant: Required<AlertOptions>['variant'],
  title: string,
  message: string,
) {
  if (customAlert) {
    customAlert({ title, message, variant });
  } else {
    Alert.alert(title, message);
  }
}

/**
 * Caches the user recordings map in memory so the first press on a phrase does
 * not have to await an AsyncStorage disk read before playback can even begin.
 */
let userRecordingCache: Record<string, UserRecording> | null = null;
let userRecordingCachePromise: Promise<Record<string, UserRecording>> | null = null;

async function loadUserRecordingMap(): Promise<Record<string, UserRecording>> {
  if (userRecordingCache) return userRecordingCache;
  if (userRecordingCachePromise) return userRecordingCachePromise;
  userRecordingCachePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(RECORDINGS_KEY);
      userRecordingCache = raw ? (JSON.parse(raw) as Record<string, UserRecording>) : {};
    } catch {
      userRecordingCache = {};
    }
    userRecordingCachePromise = null;
    return userRecordingCache;
  })();
  return userRecordingCachePromise;
}

export function primeUserRecordingCache(parsed?: Record<string, UserRecording>): void {
  if (parsed) {
    userRecordingCache = parsed;
    userRecordingCachePromise = null;
    return;
  }
  void loadUserRecordingMap();
}

export function invalidateUserRecordingCache(): void {
  userRecordingCache = null;
  userRecordingCachePromise = null;
}

function userRecordingUri(phraseId: string): string | undefined {
  return userRecordingCache?.[phraseId]?.uri;
}

// Web audio playback
async function playUriWeb(uri: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const audio = new globalThis.Audio(uri);
    audio.preload = 'auto';
    audio.load();
    audio.oncanplaythrough = () => {
      audio.play().then(() => resolve(true)).catch(reject);
    };
    audio.onerror = (e) => {
      reject(new Error(`Failed to load audio: ${e}`));
    };
  });
}

async function playUriNative(uri: string): Promise<boolean> {
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });

    const player = createAudioPlayer(uri);
    // Wait for player to load if needed
    await new Promise<void>((resolve) => {
      let attempts = 0;
      const checkLoaded = () => {
        attempts++;
        if (player.isLoaded || attempts > 50) {
          resolve();
        } else {
          setTimeout(checkLoaded, 100);
        }
      };
      checkLoaded();
    });
    player.play();

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve();
      }, 30_000);

      const handleStatusUpdate = (status: any) => {
        if (settled) return;
        if (status.didJustFinish) {
          settled = true;
          clearTimeout(timer);
          try {
            player.removeListener('playbackStatusUpdate', handleStatusUpdate);
          } catch {}
          resolve();
          return;
        }
        if (!status.playing && status.isLoaded && status.currentTime >= (status.duration || 0) && (status.duration || 0) > 0) {
          settled = true;
          clearTimeout(timer);
          try {
            player.removeListener('playbackStatusUpdate', handleStatusUpdate);
          } catch {}
          resolve();
          return;
        }
      };

      try {
        player.addListener('playbackStatusUpdate', handleStatusUpdate);
      } catch (e) {
        // If listener can't be added, fall back to polling
      }

      const interval = setInterval(() => {
        if (settled) return;
        const status = player.currentStatus;
        if (status?.didJustFinish) {
          settled = true;
          clearTimeout(timer);
          clearInterval(interval);
          try {
            player.removeListener('playbackStatusUpdate', handleStatusUpdate);
          } catch {}
          resolve();
          return;
        }
        if (!player.playing && player.isLoaded && (player.duration || 0) > 0 && player.currentTime >= player.duration) {
          settled = true;
          clearTimeout(timer);
          clearInterval(interval);
          try {
            player.removeListener('playbackStatusUpdate', handleStatusUpdate);
          } catch {}
          resolve();
          return;
        }
      }, 100);
    });

    try {
      player.pause();
    } catch {
      // ignore
    }
    try {
      player.remove();
    } catch {
      // ignore
    }
    return true;
  } catch (error) {
    console.error('Native audio playback error:', error);
    throw error;
  }
}

// Universal play function
async function playUri(uri: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return playUriWeb(uri);
  }

  try {
    return await playUriNative(uri);
  } catch (nativeError) {
    console.warn('Native playback failed, trying web fallback:', nativeError);
    try {
      return await playUriWeb(uri);
    } catch (webError) {
      console.error('Web fallback also failed:', webError);
      throw webError;
    }
  }
}

/**
 * Plays a bare audio URL (e.g. a single dictionary word) with the same error
 * handling used for phrase playback.
 */
export async function playAudioUrl(uri: string): Promise<boolean> {
  if (!uri) return false;
  try {
    return await playUri(uri);
  } catch (err) {
    console.error('🔊 URL playback failed:', err);
    alertNativeOrCustom(
      'error',
      'Playback failed',
      err instanceof Error && err.message.length < 160
        ? err.message
        : 'We could not play this audio right now. Please try again later.',
    );
    return false;
  }
}

/**
 * Speaks text aloud with the device's built-in text-to-speech engine. Used to
 * give the English (base language) words a pronunciation even when no recorded
 * audio has been attached. Works offline and needs no audio files.
 */
export async function speakText(text: string, language = 'en-US'): Promise<boolean> {
  const value = text.trim();
  if (!value) return false;
  try {
    await Speech.stop();
    return await new Promise<boolean>((resolve) => {
      Speech.speak(value, {
        language,
        onDone: () => resolve(true),
        onStopped: () => resolve(true),
        onError: () => resolve(false),
      });
    });
  } catch {
    return false;
  }
}

export async function playPhraseAudio(phrase: Phrase, audioUrl?: string | null, options: { language?: string; baseLanguage?: string } = {}): Promise<boolean> {
  const language = options.language ?? '';
  const baseLanguage = options.baseLanguage ?? 'en';
  const userUri = userRecordingUri(phrase.id);
  if (userUri) {
    try {
      return await playUri(userUri);
    } catch (err) {
      console.log('⚠️ User recording failed, falling back to default:', err);
    }
  }

  if (!audioUrl) {
    // No recorded audio for this phrase yet — pronounce the English source text
    // with the OS text-to-speech engine instead of showing an error.
    const englishText = phrase.translations?.[baseLanguage] ?? phrase.translations?.en ?? '';
    if (englishText.trim()) {
      return speakText(englishText);
    }
    alertNativeOrCustom(
      'info',
      'Native audio coming soon',
      'This phrase is ready for a recorded voice. Audio has not been attached yet.',
    );
    return false;
  }

  const resolved = await resolveAudioUri(phrase.id, language, audioUrl);
  try {
    const ok = await playUri(resolved.uri);
    if (ok && !resolved.isCached && !isWeb) {
      void cacheAudio(phrase.id, language, audioUrl);
    }
    return ok;
  } catch (err) {
    console.error('❌ Playback failed:', err);
    if (resolved.isCached) {
      try {
        return await playUri(audioUrl);
      } catch {}
    }
    alertNativeOrCustom(
      'error',
      'Playback failed',
      err instanceof Error && err.message.length < 160
        ? err.message
        : 'We could not play this audio right now. Please try again later.',
    );
    return false;
  }
}