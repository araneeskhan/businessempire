import { useSyncExternalStore } from 'react';
import { Platform,type TextStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next, { type TOptions } from 'i18next';
import { catalogs } from './catalog';
import { isLanguageCode, languageInfo, type LanguageCode } from './languages';
import { loadExtraCatalog, sourceMessages } from './localeRegistry';
import { createTemplateMatcher } from './templateTranslation';

export const LANGUAGE_STORAGE_KEY = 'business-empire-language';
const engine = i18next.createInstance();
void engine.init({ lng: 'en', fallbackLng: 'en', initAsync: false,
  // i18next merges lazy resources in place; keep the authored catalogs independent.
  resources: Object.fromEntries(Object.entries(catalogs).map(([code, translation]) => [code, { translation: code === 'en' ? { ...sourceMessages, ...translation } : { ...translation } }])),
  keySeparator: false, nsSeparator: false, interpolation: { escapeValue: false, skipOnVariables: true }, returnEmptyString: false,
});
const loaded = new Set<LanguageCode>(['en']);
function ensureCatalog(code: LanguageCode) {
  if (loaded.has(code)) return;
  engine.addResourceBundle(code, 'translation', { ...loadExtraCatalog(code), ...catalogs[code] }, true, true);
  loaded.add(code);
}

type LanguageState = { code: LanguageCode; ready: boolean; saving: boolean; error: boolean };
let state: LanguageState = { code: 'en', ready: false, saving: false, error: false };
let revision = 0;
let writeQueue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function update(patch: Partial<LanguageState>) { state = { ...state, ...patch }; listeners.forEach(listener => listener()); }
export const getLanguageState = () => state;
export function useLanguageState() { return useSyncExternalStore(subscribe, getLanguageState, getLanguageState); }
export function useLanguage() { return languageInfo(useLanguageState().code); }

export async function hydrateLanguage(): Promise<void> {
  const started = revision;
  let code: unknown;
  try { code = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY); } catch { /* English remains usable offline. */ }
  if (started !== revision) return;
  const selected = isLanguageCode(code) ? code : 'en';
  try {
    ensureCatalog(selected);
    await engine.changeLanguage(selected);
    if (started === revision) update({ code: selected, ready: true });
  } catch {
    if (started === revision) update({ code: 'en', ready: true, error: true });
  }
}

export async function setLanguage(code: LanguageCode): Promise<boolean> {
  if (!isLanguageCode(code)) return false;
  const current = ++revision;
  update({ saving: true, error: false });
  try {
    ensureCatalog(code);
    const write = writeQueue.then(() => AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, code));
    writeQueue = write.catch(() => {});
    await write;
    if (current !== revision) return false;
    await engine.changeLanguage(code);
    if (current !== revision) return false;
    update({ code, ready: true, saving: false, error: false });
    return true;
  } catch {
    if (current === revision) update({ saving: false, ready: true, error: true });
    return false;
  }
}

export function t(key: string, options?: TOptions): string {
  return String(engine.t(key, { ...options, lng: state.code, defaultValue: key }));
}
const sourceKeys = Object.keys({ ...sourceMessages, ...catalogs.en });
const normalizedKeys = new Map(sourceKeys.map(key => [key.toLocaleLowerCase('en'), key]));
for (const key of Object.keys(catalogs.en)) normalizedKeys.set(key.toLocaleLowerCase('en'), key);
const matchTemplate = createTemplateMatcher(sourceKeys);
const labelCache = new Map<string, string>();
let cachedLanguage: LanguageCode = 'en';

/** Only presentation labels opt in. Player names, chat, money, IDs and saves never pass through this. */
export function translateLabel(value: string): string {
  if (state.code === 'en') return value;
  if (cachedLanguage !== state.code) { labelCache.clear(); cachedLanguage = state.code; }
  const cached = labelCache.get(value);
  if (cached !== undefined) return cached;
  const trimmed = value.trim();
  const normalized = trimmed.replace(/\s+/g, ' ');
  let key = Object.hasOwn(catalogs.en, normalized) || Object.hasOwn(sourceMessages, normalized)
    ? normalized : normalizedKeys.get(normalized.toLocaleLowerCase('en'));
  // A reviewed common label can cover a differently-cased source key that
  // is still absent from this locale's larger catalog.
  if (key && engine.getResource(state.code, 'translation', key) === undefined)
    key = normalizedKeys.get(normalized.toLocaleLowerCase('en')) ?? key;
  if (!key) {
    const quantity = /^(Buy|Sell|Max) ([\d,.]+)$/i.exec(trimmed);
    if (quantity) return t(`${quantity[1][0].toUpperCase()}${quantity[1].slice(1).toLowerCase()} {{amount}}`, { amount: quantity[2] });
    const matched = matchTemplate(trimmed);
    if (matched) return t(matched.key, matched.values);
    return value;
  }
  let translated = t(key);
  if (/[a-z]/i.test(trimmed) && trimmed === trimmed.toLocaleUpperCase('en')) translated = translated.toLocaleUpperCase(state.code);
  const result = value.slice(0, value.indexOf(trimmed)) + translated + value.slice(value.indexOf(trimmed) + trimmed.length);
  if (labelCache.size >= 512) labelCache.delete(labelCache.keys().next().value!);
  labelCache.set(value, result);
  return result;
}

export function localizedFont(code: LanguageCode,source?:TextStyle): Pick<TextStyle,'fontFamily'|'letterSpacing'|'fontWeight'> | undefined {
  if(!languageInfo(code).systemFont)return undefined;
  // The Latin font encodes its weight in the family name; preserve it in script fallbacks.
  const weight=source?.fontWeight??source?.fontFamily?.match(/Nunito_(\d00)/)?.[1]as TextStyle['fontWeight'];
  return {fontFamily:Platform.OS==='ios'?'System':'sans-serif',letterSpacing:0,...(weight?{fontWeight:weight}:{})};
}
