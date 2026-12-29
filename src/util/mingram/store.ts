import { createSignal } from '../signals';

// Languages for automatic translation in one chat: messages show in `myLang`, sent text goes out in `chatLang`
export type MingramChatTranslation = {
  myLang: string;
  chatLang: string;
};

// Per-account Mingram UI state kept in this browser only. Nothing here is sent to Telegram
export type MingramAccountState = {
  // `yes` / `no` once the pin consent is answered; `no` is never asked again
  pinAnswer?: 'yes' | 'no';
  areBotCardsCollapsed?: boolean;
  // Set by the Mingram membership check; members get unlimited keyword alerts
  isMember?: boolean;
  // Session token for api.mingram.app, issued after the user authorizes the fortune teaser
  apiToken?: string;
  // Set once the user agrees that message text is sent to the Mingram translation server
  hasTranslateConsent?: boolean;
  // Chats with automatic translation, by chat ID
  chatTranslations?: Record<string, MingramChatTranslation>;
  fortune?: {
    date: string;
    isPersonal: boolean;
    wealth: number;
  };
};

const STORAGE_PREFIX = 'mingram:v1:';

const cache = new Map<string, MingramAccountState>();

// Bumped on every change so components can re-read the state they show
const [getMingramVersion, setMingramVersion] = createSignal(0);
export { getMingramVersion };

export function getMingramState(userId: string): MingramAccountState {
  const cached = cache.get(userId);
  if (cached) return cached;

  let state: MingramAccountState = {};
  try {
    state = JSON.parse(localStorage.getItem(STORAGE_PREFIX + userId) || '{}') || {};
  } catch {
    // Storage can be unavailable or corrupted; start fresh
  }

  cache.set(userId, state);
  return state;
}

export function updateMingramState(userId: string, patch: Partial<MingramAccountState>) {
  const state = { ...getMingramState(userId), ...patch };
  cache.set(userId, state);
  setMingramVersion(getMingramVersion() + 1);

  try {
    localStorage.setItem(STORAGE_PREFIX + userId, JSON.stringify(state));
  } catch {
    // Keep the in-memory state when storage is full or blocked
  }
}

export function clearMingramState(userId: string) {
  cache.delete(userId);
  setMingramVersion(getMingramVersion() + 1);

  try {
    localStorage.removeItem(STORAGE_PREFIX + userId);
  } catch {
    // Ignore storage errors
  }
}
