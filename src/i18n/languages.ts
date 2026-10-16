export const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', rtl: false, systemFont: false },
  { code: 'es', name: 'Spanish', nativeName: 'Español', rtl: false, systemFont: false },
  { code: 'fr', name: 'French', nativeName: 'Français', rtl: false, systemFont: false },
  { code: 'pt-BR', name: 'Portuguese', nativeName: 'Português (Brasil)', rtl: false, systemFont: false },
  { code: 'zh-Hans', name: 'Chinese', nativeName: '简体中文', rtl: false, systemFont: true },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', rtl: false, systemFont: false },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', rtl: false, systemFont: false },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, systemFont: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', rtl: false, systemFont: true },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true, systemFont: true },
] as const;

export type LanguageCode = typeof LANGUAGES[number]['code'];
export function isLanguageCode(value: unknown): value is LanguageCode {
  return LANGUAGES.some(language => language.code === value);
}
export function languageInfo(code: LanguageCode) {
  return LANGUAGES.find(language => language.code === code)!;
}
