import type { AdsSdk } from './adsSdk';

// Browsers have no native ads. Development simulation is explicitly labelled.
export function nativeAdsLinked(): boolean { return false; }
export function loadAdsSdk(): AdsSdk | null { return null; }
export function initializeAdsSdk(): Promise<void> { return Promise.reject(new Error('Native ads are unavailable in browsers.')); }
export function openAdTestSuite(): Promise<void> { return Promise.reject(new Error('Ad diagnostics require an Android build.')); }
