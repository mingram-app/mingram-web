import { getGlobal } from '../../global';

import type { ApiChat } from '../../api/types';

import { fetchChatByUsername } from '../../global/actions/api/chats';
import { selectUser } from '../../global/selectors';
import { callApi } from '../../api/gramjs';
import { getMingramState, updateMingramState } from './store';

export const MINGRAM_API_URL = 'https://api.mingram.app';
export const MINGRAM_PANEL_URL = 'https://app.mingram.app/';
export const FORTUNE_BOT_USERNAME = 'minglisibot';
export const GROUP_BOT_USERNAME = 'wenzhenbazibot';
export const GROUP_BOT_START_PARAM = 'mingram';

const HOUR = 36e5;
const FORTUNE_TIMEZONE_OFFSET = 8 * HOUR;

export type MingramWebEvent = 'card_bazi' | 'card_group' | 'card_group_add'
  | 'pin_shown' | 'pin_yes' | 'pin_no' | 'fortune_auth';

// Sends an anonymous counter: only the event name, no account data
export function reportMingramEvent(ev: MingramWebEvent | `acct_${string}`) {
  fetch(`${MINGRAM_API_URL}/api/stats/web`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ev }),
    keepalive: true,
  }).catch(() => undefined);
}

export function getFortuneDate() {
  return new Date(Date.now() + FORTUNE_TIMEZONE_OFFSET).toISOString().slice(0, 10);
}

async function fetchBotChat(username: string) {
  return fetchChatByUsername(getGlobal(), username);
}

/**
 * Asks Telegram for a Mini App launch of @minglisibot and exchanges its signed `initData`
 * for an api.mingram.app session. Only the Telegram account id and name are shared
 */
export async function authorizeMingram(userId: string) {
  const chat = await fetchBotChat(FORTUNE_BOT_USERNAME);
  const bot = chat && selectUser(getGlobal(), chat.id);
  if (!bot) return undefined;

  const result = await callApi('requestSimpleWebView', { bot, url: MINGRAM_PANEL_URL });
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
