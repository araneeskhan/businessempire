import Constants from 'expo-constants';

export function levelPlayConfig() {
  const config = Constants.expoConfig?.extra?.levelPlay as {
    androidAppKey?: string; rewardedAdUnitId?: string; interstitialAdUnitId?: string;
    bannerAdUnitId?: string; testSuite?: boolean;
  } | undefined;
  return {
    appKey: config?.androidAppKey ?? '',
    rewarded: config?.rewardedAdUnitId ?? '',
    interstitial: config?.interstitialAdUnitId ?? '',
    banner: config?.bannerAdUnitId ?? '',
    testSuite: config?.testSuite === true,
  };
}
