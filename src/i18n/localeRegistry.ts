import english from './locales/en.json';
import type { LanguageCode } from './languages';

export const sourceMessages: Record<string, string> = english;

// Literal module paths let Metro bundle every locale while deferring its JSON
// initialization until the player actually selects that language.
export function loadExtraCatalog(code: LanguageCode): Record<string, string> {
  switch (code) {
    case 'es': return require('./locales/es.json');
    case 'fr': return require('./locales/fr.json');
    case 'pt-BR': return require('./locales/pt-BR.json');
    case 'zh-Hans': return require('./locales/zh-Hans.json');
    case 'it': return require('./locales/it.json');
    case 'tr': return require('./locales/tr.json');
    case 'ar': return require('./locales/ar.json');
    case 'hi': return require('./locales/hi.json');
    case 'ur': return require('./locales/ur.json');
    default: return sourceMessages;
  }
}
