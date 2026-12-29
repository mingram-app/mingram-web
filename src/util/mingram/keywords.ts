import { getActions } from '../../global';

import type { ApiChat, ApiMessage } from '../../api/types';

import { isChineseLangCode } from '../localization/branding';
import { createSignal } from '../signals';
import { getMingramState } from './store';

// Keyword alerts run only in this browser: group messages the account already receives are matched locally.
// Nothing is uploaded, stored on a server or sent to any bot
export const FREE_KEYWORD_LIMIT = 5;
const MAX_HITS = 200;
const MAX_KEYWORD_LENGTH = 30;
const STORAGE_PREFIX = 'mingram:kw:v1:';

export type MingramKeywordHit = {
  chatId: string;
  messageId: number;
  chatTitle: string;
  keyword: string;
  text: string;
  date: number;
};

export type MingramKeywordState = {
  keywords: string[];
  isEnabled: boolean;
  shouldNotify: boolean;
  hits: MingramKeywordHit[];
};

const DEFAULT_STATE: MingramKeywordState = {
  keywords: [], isEnabled: true, shouldNotify: true, hits: [],
};

const cache = new Map<string, MingramKeywordState>();
const [getKeywordVersion, setKeywordVersion] = createSignal(0);
export { getKeywordVersion };

export function getKeywordState(userId: string): MingramKeywordState {
  const cached = cache.get(userId);
  if (cached) return cached;

  let state = DEFAULT_STATE;
  try {
    state = { ...DEFAULT_STATE, ...JSON.parse(localStorage.getItem(STORAGE_PREFIX + userId) || '{}') };
  } catch {
    // Storage can be unavailable or corrupted; start fresh
  }
  cache.set(userId, state);
  return state;
}

function saveKeywordState(userId: string, patch: Partial<MingramKeywordState>) {
  const state = { ...getKeywordState(userId), ...patch };
  cache.set(userId, state);
  setKeywordVersion(getKeywordVersion() + 1);
  try {
    localStorage.setItem(STORAGE_PREFIX + userId, JSON.stringify(state));
  } catch {
    // Keep the in-memory state when storage is full or blocked
  }
}

export function getKeywordLimit(userId: string) {
  return getMingramState(userId).isMember ? Infinity : FREE_KEYWORD_LIMIT;
}

/** Returns an error key when the keyword can't be added */
export function addKeyword(userId: string, raw: string): 'empty' | 'exists' | 'limit' | undefined {
  const keyword = raw.trim().slice(0, MAX_KEYWORD_LENGTH);
  if (!keyword) return 'empty';
  const { keywords } = getKeywordState(userId);
  if (keywords.some((k) => k.toLowerCase() === keyword.toLowerCase())) return 'exists';
  if (keywords.length >= getKeywordLimit(userId)) return 'limit';
  saveKeywordState(userId, { keywords: [...keywords, keyword] });
  return undefined;
}

export function removeKeyword(userId: string, keyword: string) {
  saveKeywordState(userId, { keywords: getKeywordState(userId).keywords.filter((k) => k !== keyword) });
}

type KeywordOptions = Pick<Partial<MingramKeywordState>, 'isEnabled' | 'shouldNotify'>;

export function setKeywordOptions(userId: string, patch: KeywordOptions) {
  saveKeywordState(userId, patch);
}

export function clearKeywordState(userId: string) {
  cache.delete(userId);
  setKeywordVersion(getKeywordVersion() + 1);
  try {
    localStorage.removeItem(STORAGE_PREFIX + userId);
  } catch {
    // Ignore storage errors
  }
}

export function clearKeywordHits(userId: string) {
  saveKeywordState(userId, { hits: [] });
}

const isGroup = (chat: ApiChat) => chat.type === 'chatTypeBasicGroup' || chat.type === 'chatTypeSuperGroup';

/** Called for every new incoming message; only group messages are checked */
export function checkMingramKeywords(userId: string | undefined, chat: ApiChat | undefined, message: ApiMessage) {
  if (!userId || !chat || !isGroup(chat) || message.isOutgoing) return;
  const state = getKeywordState(userId);
  if (!state.isEnabled || !state.keywords.length) return;

  const text = message.content.text?.text;
  if (!text) return;
  const lower = text.toLowerCase();
  const keyword = state.keywords.find((k) => lower.includes(k.toLowerCase()));
  if (!keyword) return;
  if (state.hits.some((h) => h.chatId === chat.id && h.messageId === message.id)) return;

  const hit: MingramKeywordHit = {
    chatId: chat.id,
    messageId: message.id,
    chatTitle: chat.title || '',
    keyword,
    text: text.slice(0, 200),
    date: message.date,
  };
  saveKeywordState(userId, { hits: [hit, ...state.hits].slice(0, MAX_HITS) });

  if (state.shouldNotify) {
    const isZh = isChineseLangCode(navigator.language);
    getActions().showNotification({
      title: isZh ? `🔔 关键词「${keyword}」· ${hit.chatTitle}` : `🔔 Keyword "${keyword}" · ${hit.chatTitle}`,
      message: hit.text.slice(0, 80),
      actionText: isZh ? '查看' : 'View',
      action: { action: 'focusMessage', payload: { chatId: chat.id, messageId: message.id } },
      duration: 6000,
    });
  }
}
