import { getGlobal, getPromiseActions } from '../../global';

import type { ApiChatFolder } from '../../api/types';

import { selectCurrentLimit } from '../../global/selectors/limits';

type FolderFlags = Pick<ApiChatFolder, 'contacts' | 'nonContacts' | 'groups' | 'channels' | 'bots' | 'excludeRead'>;

type SmartFolder = {
  zh: string;
  en: string;
  // Existing folders with one of these titles count as the same folder and are left untouched
  aliases: string[];
  emoticon: string;
  flags: FolderFlags;
};

const SMART_FOLDERS: SmartFolder[] = [
  {
    zh: '群组', en: 'Groups', aliases: ['群', '群聊', 'group'], emoticon: '👥', flags: { groups: true },
  },
  {
    zh: '频道', en: 'Channels', aliases: ['channel'], emoticon: '📢', flags: { channels: true },
  },
  {
    zh: '机器人', en: 'Bots', aliases: ['bot'], emoticon: '🤖', flags: { bots: true },
  },
  {
    zh: '私聊', en: 'Personal', aliases: ['private', '个人'], emoticon: '👤', flags: { contacts: true, nonContacts: true },
  },
  {
    zh: '未读',
    en: 'Unread',
    aliases: [],
    emoticon: '✅',
    flags: {
      contacts: true, nonContacts: true, groups: true, channels: true, bots: true, excludeRead: true,
    },
  },
];

const FLAG_KEYS: (keyof FolderFlags)[] = ['contacts', 'nonContacts', 'groups', 'channels', 'bots', 'excludeRead'];

/** Adds the missing smart folders to the account; returns titles created, already present and not added */
export async function createSmartFolders(isZh: boolean) {
  const created: string[] = [];
  const existing: string[] = [];
  const overLimit: string[] = [];

  for (const smart of SMART_FOLDERS) {
    const title = isZh ? smart.zh : smart.en;
    const global = getGlobal();
    const folders = Object.values(global.chatFolders.byId);
    const names = [smart.zh, smart.en, ...smart.aliases].map((name) => name.toLowerCase());
    const isPresent = folders.some((folder) => (
      names.includes(folder.title.text.trim().toLowerCase()) || hasSameRules(folder, smart.flags)
    ));
    if (isPresent) {
      existing.push(title);
      continue;
    }
    // The limit counts the "All chats" tab, which is not stored as a folder
    if (folders.length + 1 >= selectCurrentLimit(global, 'dialogFilters')) {
      overLimit.push(title);
      continue;
    }

    await getPromiseActions().addChatFolder({
      folder: {
        id: 0,
        title: { text: title },
        emoticon: smart.emoticon,
        includedChatIds: [],
        excludedChatIds: [],
        ...smart.flags,
      },
    });
    created.push(title);
  }

  return { created, existing, overLimit };
}

function hasSameRules(folder: ApiChatFolder, flags: FolderFlags) {
  if (folder.includedChatIds.length || folder.excludedChatIds.length) return false;
  return FLAG_KEYS.every((key) => Boolean(folder[key]) === Boolean(flags[key]));
}
