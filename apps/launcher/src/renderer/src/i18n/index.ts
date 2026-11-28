import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, type Language, type LanguageChoice } from '@shared/languages.ts';
import en from './locales/en.json';
import zhCN from './locales/zh-CN.json';

/** The translations. Both files carry the same keys; English is the fallback. */
const resources = {
  en: { translation: en },
  'zh-CN': { translation: zhCN },
} satisfies Record<Language, unknown>;

export async function initI18n(language: Language): Promise<void> {
  await i18next.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
}

/** The translation a settings choice stands for; `system` maps the system locale onto one of ours. */
export function resolveLanguage(choice: LanguageChoice, systemLocale: string): Language {
  if (choice !== 'system') return choice;
  const exact = LANGUAGES.find((language) => language.toLowerCase() === systemLocale.toLowerCase());
  if (exact) return exact;
  return systemLocale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function applyLanguage(language: Language): void {
  void i18next.changeLanguage(language);
  document.documentElement.lang = language;
}
