import { getActions } from '../../global';

import { callApi } from '../../api/gramjs';
import { getTranslationFn } from '../localization';

// Mingram is made for Chinese speakers: the first launch switches the default English UI to Chinese once.
// Any language picked later in Settings stays, because this never runs again on this device
const STORAGE_KEY = 'mingram:lang-default:v1';
const DEFAULT_LANG_CODE = 'en';
const TRADITIONAL_REGION = /^zh-(tw|hk|mo|hant)/i;

let isRunning = false;

export async function applyMingramDefaultLanguage() {
  if (isRunning) return;
  try {
    if (localStorage.getItem(STORAGE_KEY)) return;
  } catch {
    return;
  }
  if (getTranslationFn().rawCode !== DEFAULT_LANG_CODE) {
    markDone();
    return;
  }

  isRunning = true;
  const languages = await callApi('fetchLanguages');
  isRunning = false;
  if (!languages?.length) return;

  const prefix = TRADITIONAL_REGION.test(navigator.language) ? 'zh-hant' : 'zh-hans';
  const language = languages.find((item) => item.langCode.toLowerCase().startsWith(prefix))
    || languages.find((item) => item.langCode.toLowerCase().startsWith('zh'));
  markDone();
  if (language) getActions().applyLanguage({ language });
}

function markDone() {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Storage blocked: the switch is simply retried on the next launch
  }
}
