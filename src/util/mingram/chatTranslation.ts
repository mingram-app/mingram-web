import { getActions } from '../../global';

import type { MingramChatTranslation } from './store';

import { createSignal } from '../signals';
import { getMingramState, updateMingramState } from './store';

// Languages the Mingram backend translates into, with their own names
export const MINGRAM_TRANSLATION_LANGUAGES: { code: string; name: string }[] = [
  { code: 'zh', name: '简体中文' },
  { code: 'zh-hant', name: '繁體中文' },
  { code: 'en', name: 'English' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'tl', name: 'Filipino' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'ms', name: 'Bahasa Melayu' },
  { code: 'th', name: 'ไทย' },
  { code: 'my', name: 'မြန်မာ' },
  { code: 'km', name: 'ខ្មែរ' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'es', name: 'Español' },
  { code: 'pt', name: 'Português' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'ru', name: 'Русский' },
  { code: 'ar', name: 'العربية' },
  { code: 'hi', name: 'हिन्दी' },
];

const SUPPORTED_CODES = new Set(MINGRAM_TRANSLATION_LANGUAGES.map(({ code }) => code));
const TRADITIONAL_CODE = /^zh-(hant|tw|hk|mo)/i;

// Chat whose translation settings are open, if any
const [getMingramTranslateChatId, setMingramTranslateChatId] = createSignal<string | undefined>(undefined);
export { getMingramTranslateChatId, setMingramTranslateChatId };

export function getMingramChatTranslation(userId: string, chatId: string): MingramChatTranslation | undefined {
  return getMingramState(userId).chatTranslations?.[chatId];
}

export function setMingramChatTranslation(
  userId: string, chatId: string, translation: MingramChatTranslation | undefined,
) {
  const chatTranslations = { ...getMingramState(userId).chatTranslations };
  if (translation) {
    chatTranslations[chatId] = translation;
  } else {
    delete chatTranslations[chatId];
  }
  updateMingramState(userId, { chatTranslations });
  getActions().requestChatTranslation({ chatId, toLanguageCode: translation?.myLang });
}

// Maps a Telegram or browser language code to a code the Mingram backend supports
export function toMingramLanguage(code?: string) {
  if (!code) return undefined;
  const lower = code.toLowerCase();
  if (TRADITIONAL_CODE.test(lower)) return 'zh-hant';
  const base = lower.split(/[-_]/)[0];
  if (base === 'fil') return 'tl';
  return SUPPORTED_CODES.has(base) ? base : undefined;
}

export function getMingramLanguageName(code: string) {
  return MINGRAM_TRANSLATION_LANGUAGES.find((item) => item.code === code)?.name || code;
}
