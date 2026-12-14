import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { ApiAd } from '@/services/api';

type GoogleMobileAds = typeof import('react-native-google-mobile-ads');

/**
 * The AdMob SDK is a native module that calls TurboModuleRegistry.getEnforcing
 * at import time, so a plain import throws on web and in any binary that was
 * built before the SDK was added (Expo Go, stale dev builds). Load it lazily so
 * the rest of the app keeps running and the banner simply stays hidden.
 */
let googleMobileAds: GoogleMobileAds | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    googleMobileAds = require('react-native-google-mobile-ads') as GoogleMobileAds;
  } catch {
    googleMobileAds = null;
  }
}

interface GoogleAdsProps {
  ad: ApiAd;
}

/**
 * Renders the AdMob banner configured for this placement. The unit id comes
 * from the dashboard ad record, so the served creative can be swapped without
 * shipping a new build. Ads in test mode fall back to Google's test unit.
 */
export function GoogleAds({ ad }: GoogleAdsProps) {
  const sdk = googleMobileAds;
  const google = ad.google;

  if (!sdk || ad.type !== 'GOOGLE' || !google) return null;
  if (google.format !== 'BANNER') return null;

  const { BannerAd, BannerAdSize, TestIds } = sdk;
  const unitId = google.testMode || !google.adUnitId ? TestIds.BANNER : google.adUnitId;

  return (
    <View style={styles.container} testID="google-ads">
      <BannerAd unitId={unitId} size={BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    overflow: 'hidden',
  },
});
