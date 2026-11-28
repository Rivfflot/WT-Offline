/**
 * The languages the window is translated into. Dependency-free so the window can use it without
 * pulling in the schema library.
 */
export const LANGUAGES = ['zh-CN', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** A language choice: one of the translations, or `system` to follow the operating system. */
export const LANGUAGE_CHOICES = ['system', ...LANGUAGES] as const;
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number];
