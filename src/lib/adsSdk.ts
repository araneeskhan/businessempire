import { Platform, TurboModuleRegistry } from 'react-native';
import { levelPlayConfig } from './levelPlayConfig';

export type AdsSdk = typeof import('unity-levelplay-mediation');
let sdk: AdsSdk | null = null;
let initialization: Promise<void> | null = null;

// The official package enforces its TurboModule on import. Expo Go must not import it.
export function loadAdsSdk(): AdsSdk | null {
  if (Platform.OS !== 'android' || !TurboModuleRegistry.get('LevelPlayMediation')) return null;
  if (!sdk) sdk = require('unity-levelplay-mediation') as AdsSdk;
  return sdk;
}
export function nativeAdsLinked(): boolean { return loadAdsSdk() !== null; }

export function initializeAdsSdk(): Promise<void> {
  if (initialization) return initialization;
  const api = loadAdsSdk(), config = levelPlayConfig();
  if (!api || !config.appKey) return Promise.reject(new Error('Ads are not available in this build.'));
  // Share initialization across banners and videos. A caller's load timeout does not
  // replace native listeners while a previous initialization is still in progress.
  const attempt = (async () => {
    await api.LevelPlayPrivacySettings.setGDPRConsent(false);
    await api.LevelPlayPrivacySettings.setCCPA(true);
    // Unity's adapter maps this flag to non-behavioral advertising, not an age claim.
    await api.LevelPlay.setMetaData('UnityAds_coppa', ['true']);
    if (config.testSuite) await api.LevelPlay.setMetaData('is_test_suite', ['enable']);
    await new Promise<void>((resolve, reject) => {
      void api.LevelPlay.init(api.LevelPlayInitRequest.builder(config.appKey).build(), {
        onInitSuccess: () => resolve(),
        onInitFailed: () => reject(new Error('Ad initialization failed. Please try again.')),
      }).catch(reject);
    });
  })();
  initialization = attempt;
  void attempt.catch(() => { if (initialization === attempt) initialization = null; });
  return attempt;
}
export async function openAdTestSuite(): Promise<void> {
  if (!levelPlayConfig().testSuite) throw new Error('Ad diagnostics are disabled in this build.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([initializeAdsSdk(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Ad diagnostics initialization timed out.')), 20_000);
    })]);
    await loadAdsSdk()!.LevelPlay.launchTestSuite();
  } finally { clearTimeout(timer); }
}
