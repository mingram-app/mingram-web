import { getActions, getGlobal } from '../../global';

import type { ApiChat } from '../../api/types';
import { MAIN_THREAD_ID } from '../../api/types';

import { fetchChatByUsername } from '../../global/actions/api/chats';
import { selectUser } from '../../global/selectors';
import { callApi } from '../../api/gramjs';
import { IS_TAURI } from '../browser/globalEnvironment';
import { extractCurrentThemeParams } from '../themeStyle';
import { getMingramState, updateMingramState } from './store';

export const MINGRAM_API_URL = 'https://api.mingram.app';
export const MINGRAM_PANEL_URL = 'https://app.mingram.app/';
export const FORTUNE_BOT_USERNAME = 'minglisibot';
export const GROUP_BOT_USERNAME = 'wenzhenbazibot';
export const GROUP_BOT_START_PARAM = 'mingram';

export type MingramBotKind = 'fortune' | 'group';

// Each bot opens its own page of the Mingram panel as a Mini App
export const MINGRAM_BOTS: Record<MingramBotKind, { username: string; view: string }> = {
  fortune: { username: FORTUNE_BOT_USERNAME, view: 'fortune' },
  group: { username: GROUP_BOT_USERNAME, view: 'group' },
};

const HOUR = 36e5;
const FORTUNE_TIMEZONE_OFFSET = 8 * HOUR;

export type MingramWebEvent = 'card_bazi' | 'card_group' | 'card_group_add'
  | 'pin_shown' | 'pin_yes' | 'pin_no' | 'fortune_auth'
  | 'hub_bazi' | 'hub_fortune' | 'hub_fortune_vip' | 'hub_console' | 'hub_settings' | 'hub_recall'
  | 'hub_translate' | 'hub_add_group'
  | 'earn_aff' | 'earn_group' | 'earn_points' | 'earn_master' | 'earn_tasks';

// Sends an anonymous counter: only the event name, no account data
export function reportMingramEvent(ev: MingramWebEvent | `acct_${string}`) {
  fetch(`${MINGRAM_API_URL}/api/stats/web`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ev }),
    keepalive: true,
  }).catch(() => undefined);
}

const DEVICE_KEY = 'mingram-device-id';
const OPEN_DAY_KEY = 'mingram-open-day';

function getMingramPlatform() {
  const ua = navigator.userAgent;
  if (/MingramAndroid/.test(ua)) return 'android';
  if (IS_TAURI) return /Mac/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'win';
  if (window.matchMedia?.('(display-mode: standalone)').matches) return /iPhone|iPad/.test(ua) ? 'ios_pwa' : 'pwa';
  return 'web';
}

// Once a day: an anonymous device ID and the platform, so we can count how many devices use Mingram.
// No account, chat or contact data is sent
export function reportMingramOpen() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(OPEN_DAY_KEY) === day) return;
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(DEVICE_KEY, id);
    }
    localStorage.setItem(OPEN_DAY_KEY, day);
    const body = JSON.stringify({ id, pf: getMingramPlatform(), v: APP_VERSION });
    if (!navigator.sendBeacon?.(`${MINGRAM_API_URL}/api/stats/open`, body)) {
      fetch(`${MINGRAM_API_URL}/api/stats/open`, { method: 'POST', body, keepalive: true }).catch(() => undefined);
    }
  } catch {
    // Storage can be unavailable in private mode; the counter is optional
  }
}

// Usernames of recommended public channels; their posts are then read with the user's own Telegram session
export async function fetchFeedChannels(): Promise<{ username: string; isOfficial?: boolean }[]> {
  const response = await fetch(`${MINGRAM_API_URL}/api/feed/channels`);
  const result = await response.json() as { list?: { u: string; pin?: number }[] };
  return (result.list || []).map((item) => ({ username: item.u, isOfficial: item.pin ? true : undefined }));
}

export function reportFeedChannel(username: string, reason: string) {
  return fetch(`${MINGRAM_API_URL}/api/feed/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ u: username, why: reason }),
  }).then((r) => r.ok).catch(() => false);
}

export function getFortuneDate() {
  return new Date(Date.now() + FORTUNE_TIMEZONE_OFFSET).toISOString().slice(0, 10);
}

async function fetchBotChat(username: string) {
  return fetchChatByUsername(getGlobal(), username);
}

const authorizationRequests = new Map<string, Promise<string | undefined>>();

/**
 * Asks Telegram for a Mini App launch of @minglisibot and exchanges its signed `initData`
 * for an api.mingram.app session. Only the Telegram account id and name are shared.
 * Parallel callers, such as several translation batches, share one request
 */
export function authorizeMingram(userId: string) {
  const pending = authorizationRequests.get(userId);
  if (pending) return pending;

  const request = requestMingramAuthorization(userId).finally(() => authorizationRequests.delete(userId));
  authorizationRequests.set(userId, request);
  return request;
}

async function requestMingramAuthorization(userId: string) {
  const chat = await fetchBotChat(FORTUNE_BOT_USERNAME);
  const bot = chat && selectUser(getGlobal(), chat.id);
  if (!bot) return undefined;

  // Simple web views get no `initData` for arbitrary URLs; a regular web view in the bot chat is signed
  const result = await callApi('requestWebView', { peer: bot, bot, url: MINGRAM_PANEL_URL });
  if (!result?.url) return undefined;

  const initData = new URLSearchParams(new URL(result.url).hash.slice(1)).get('tgWebAppData');
  if (!initData) return undefined;

  const response = await fetch(`${MINGRAM_API_URL}/api/auth/telegram`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData }),
  }).catch(() => undefined);
  if (!response?.ok) return undefined;

  const { token } = await response.json() as { token?: string };
  if (!token) return undefined;

  updateMingramState(userId, { apiToken: token, fortune: undefined });
  void fetch(`${MINGRAM_API_URL}/api/tasks/mingram`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  }).catch(() => undefined);
  reportMingramEvent('fortune_auth');
  return token;
}

const fortuneRequests = new Map<string, Promise<void>>();

export function loadMingramFortune(userId: string) {
  const { apiToken, fortune } = getMingramState(userId);
  const date = getFortuneDate();
  if (!apiToken || fortune?.date === date) return;
  if (fortuneRequests.has(userId)) return;

  const request = (async () => {
    const response = await fetch(`${MINGRAM_API_URL}/api/fortune/today`, {
      headers: { Authorization: `Bearer ${apiToken}` },
    }).catch(() => undefined);

    if (response?.status === 401) {
      updateMingramState(userId, { apiToken: undefined, fortune: undefined });
      return;
    }
    if (!response?.ok) return;

    const data = await response.json() as { personal?: boolean; wealth?: number };
    updateMingramState(userId, {
      fortune: { date, isPersonal: Boolean(data.personal), wealth: Number(data.wealth) || 0 },
    });
  })().finally(() => fortuneRequests.delete(userId));

  fortuneRequests.set(userId, request);
}

/**
 * Pins both Mingram bots in the Telegram dialog list. Telegram allows pinning only chats that
 * already exist in the list, so a bot the user never opened is skipped and reported back
 */
export async function pinMingramBots() {
  const skipped: string[] = [];

  for (const username of [GROUP_BOT_USERNAME, FORTUNE_BOT_USERNAME]) {
    const chat: ApiChat | undefined = await fetchBotChat(username);
    if (chat && getGlobal().chats.orderedPinnedIds.active?.includes(chat.id)) continue;

    const isDone = chat
      ? await callApi('toggleChatPinned', { chat, shouldBePinned: true, shouldIgnoreErrors: true })
      : undefined;
    if (!isDone) skipped.push(username);
  }

  return skipped;
}

/** Opens the bot's Mini App inside Mingram. Telegram asks once whether to trust the bot, as for any Mini App */
export async function openMingramBotApp(kind: MingramBotKind, title: string, tab?: string, section?: string) {
  const { username, view } = MINGRAM_BOTS[kind];
  const chat = await fetchBotChat(username);
  if (!chat) return;

  // `mg=1` tells the panel it runs inside Mingram, which completes the "install Mingram" task in the bot
  const url = `${MINGRAM_PANEL_URL}?view=${view}&mg=1${tab ? `&tab=${tab}` : ''}${section ? `&sec=${section}` : ''}`;
  getActions().requestWebView({
    botId: chat.id,
    peerId: chat.id,
    threadId: MAIN_THREAD_ID,
    url,
    buttonText: title,
    theme: extractCurrentThemeParams(),
  });
}

export function openMingramBotChat(kind: MingramBotKind) {
  getActions().openChatByUsername({ username: MINGRAM_BOTS[kind].username });
}

/** Opens the group bot chat with a start parameter; the user still taps Start to send it */
export function openGroupBotStart(startParam: string) {
  getActions().openChatByUsername({ username: GROUP_BOT_USERNAME, startParam });
}

export function openAddGroupBot() {
  getActions().openChatByUsername({ username: GROUP_BOT_USERNAME, startGroup: GROUP_BOT_START_PARAM });
}

export async function resolveMingramBotIds() {
  const [fortune, group] = await Promise.all([
    fetchBotChat(FORTUNE_BOT_USERNAME),
    fetchBotChat(GROUP_BOT_USERNAME),
  ]);
  return { fortune: fortune?.id, group: group?.id };
}

/**
 * Translates `text` into `toLang` through the free Mingram backend (Gemini), so translation does not
 * require Telegram Premium. Returns the translation, or `undefined` when unavailable
 */
export async function translateTextWithMingram(
  userId: string, text: string, toLang: string,
): Promise<string | undefined> {
  if (!text.trim() || !getMingramState(userId).hasTranslateConsent) return undefined;

  const data = await postWithMingramAuth<{ result?: string }>(userId, '/api/ai/translate', { text, to: toLang });
  return data?.result?.trim() || undefined;
}

/**
 * Translates chat messages into `toLang` in one request through the free Mingram backend.
 * Returns translations in the order of `texts`, or `undefined` when unavailable
 */
export async function translateTextsWithMingram(
  userId: string, texts: string[], toLang: string,
): Promise<string[] | undefined> {
  // Message text leaves the device only after the user agrees to it
  if (!getMingramState(userId).hasTranslateConsent) return undefined;

  const data = await postWithMingramAuth<{ results?: string[] }>(
    userId, '/api/ai/translate-batch', { texts, to: toLang },
  );
  return data?.results?.length === texts.length ? data.results : undefined;
}

// Authorizes Mingram on demand and retries once after an expired token
async function postWithMingramAuth<T>(userId: string, path: string, body: object): Promise<T | undefined> {
  function request(token: string) {
    return fetch(`${MINGRAM_API_URL}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  }

  let token = getMingramState(userId).apiToken || await authorizeMingram(userId);
  if (!token) return undefined;

  let response = await request(token);
  if (response?.status === 401) {
    updateMingramState(userId, { apiToken: undefined });
    token = await authorizeMingram(userId);
    if (!token) return undefined;
    response = await request(token);
  }
  if (!response?.ok) return undefined;

  return response.json().catch(() => undefined) as Promise<T | undefined>;
}
