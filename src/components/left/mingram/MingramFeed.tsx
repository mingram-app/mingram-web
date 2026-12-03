import { memo, useEffect, useMemo, useState } from '../../../lib/teact/teact';
import { getActions, getGlobal } from '../../../global';

import type { ApiChat, ApiMessage } from '../../../api/types';
import type { GlobalState } from '../../../global/types';
import type { TabWithProperties } from '../../ui/TabList';
import { MAIN_THREAD_ID } from '../../../api/types';

import { fetchChatByUsername } from '../../../global/actions/api/chats';
import { isChatChannel } from '../../../global/helpers';
import { getMessageSummaryText } from '../../../global/helpers/messageSummary';
import { selectChatLastMessage } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { isChineseLangCode } from '../../../util/localization/branding';
import { fetchFeedChannels, reportFeedChannel } from '../../../util/mingram/api';
import { getServerTime } from '../../../util/serverTime';
import { callApi } from '../../../api/gramjs';

import { useShallowSelector } from '../../../hooks/data/useSelector';
import useMessageMediaHash from '../../../hooks/media/useMessageMediaHash';
import useThumbnail from '../../../hooks/media/useThumbnail';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import useMedia from '../../../hooks/useMedia';

import Avatar from '../../common/Avatar';
import Button from '../../ui/Button';
import Loading from '../../ui/Loading';
import SearchInput from '../../ui/SearchInput';
import TabList from '../../ui/TabList';

import styles from './MingramFeed.module.scss';

type OwnProps = {
  isActive?: boolean;
  onReset: NoneToVoidFunction;
};

type FeedEntry = {
  chat: ApiChat;
  message?: ApiMessage;
  username?: string;
  isOfficial?: boolean;
};

// Posts mentioning gambling, adult content or scams are never shown in recommendations
const BLOCKED_TEXT = new RegExp('色情|成人|约炮|裸聊|福利姬|萝莉|援交|博彩|赌场|赌博|百家乐|彩票计划|时时彩|菠菜|下注|开户送|'
  + '诈骗|洗钱|跑分|代收|代付|料子|黑u|卡料|四件套|实名卡|枪支|毒品|冰毒|大麻|代孕|porn|nsfw|casino|betting', 'i');

// Resolving usernames is rate limited by Telegram, so the list stays short
const MAX_RECOMMENDED = 20;
const MAX_JOINED = 200;
const LOAD_CONCURRENCY = 4;
const RECENT_MESSAGES_LIMIT = 3;
const SUMMARY_LENGTH = 120;
const MINUTE = 60;
const HOUR = 60;
const DAY = 24;

// Recommended posts are read with the user's own Telegram session: nothing about the user is sent to our server
let recommendedCache: FeedEntry[] | undefined;
let recommendedAt = 0;
const CACHE_TTL = 10 * 60 * 1000;

async function loadRecommended(): Promise<FeedEntry[]> {
  if (recommendedCache && Date.now() - recommendedAt < CACHE_TTL) return recommendedCache;
  const channels = (await fetchFeedChannels()).slice(0, MAX_RECOMMENDED);
  const entries: (FeedEntry | undefined)[] = new Array(channels.length);

  let cursor = 0;
  async function worker() {
    while (cursor < channels.length) {
      const index = cursor++;
      entries[index] = await loadOne(channels[index].username, channels[index].isOfficial).catch(() => undefined);
    }
  }

  async function loadOne(username: string, isOfficial?: boolean) {
    const chat = await fetchChatByUsername(getGlobal(), username);
    if (!chat || !isChatChannel(chat)) return undefined;
    const result = await callApi('fetchMessages', { chat, threadId: MAIN_THREAD_ID, limit: RECENT_MESSAGES_LIMIT });
    const message = result?.messages
      .filter((m) => !m.content.action && !BLOCKED_TEXT.test(m.content.text?.text || ''))
      .pop();
    return {
      chat, message, username, isOfficial,
    };
  }

  await Promise.all(Array.from({ length: LOAD_CONCURRENCY }, worker));
  recommendedCache = entries.filter((e): e is FeedEntry => Boolean(e?.message));
  recommendedAt = Date.now();
  return recommendedCache;
}

function formatAgo(date: number | undefined, isZh: boolean) {
  if (!date) return '';
  const minutes = Math.max(1, Math.floor((getServerTime() - date) / MINUTE));
  if (minutes < HOUR) return isZh ? `${minutes} 分钟` : `${minutes}m`;
  const hours = Math.floor(minutes / HOUR);
  if (hours < DAY) return isZh ? `${hours} 小时` : `${hours}h`;
  const days = Math.floor(hours / DAY);
  return isZh ? `${days} 天` : `${days}d`;
}

const FeedItem = ({ entry, isZh }: { entry: FeedEntry; isZh: boolean }) => {
  const { openChat, focusMessage, showNotification } = getActions();
  const lang = useLang();
  const { chat, message } = entry;
  const thumb = useThumbnail(message);
  const mediaHash = useMessageMediaHash(message, 'pictogram');
  const mediaUrl = useMedia(mediaHash);
  const image = message && (message.content.photo || message.content.video) ? (mediaUrl || thumb) : undefined;
  const text = message ? getMessageSummaryText(lang, message, undefined, true, SUMMARY_LENGTH) : '';

  const handleClick = useLastCallback(() => {
    if (message) {
      focusMessage({ chatId: chat.id, messageId: message.id, threadId: MAIN_THREAD_ID });
    } else {
      openChat({ id: chat.id });
    }
  });

  const handleReport = useLastCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    const reason = window.prompt(isZh ? '举报原因（例如：赌博、色情、诈骗）' : 'Reason (e.g. gambling, adult, scam)');
    // `window.prompt` returns `null` when the user cancels
    // eslint-disable-next-line no-null/no-null
    if (reason === null || !entry.username) return;
    await reportFeedChannel(entry.username, reason);
    showNotification({
      message: isZh ? '已收到举报，这个频道会先暂停推荐，等待人工复核' : 'Thanks. This channel is paused until it is reviewed.',
    });
  });

  return (
    <div role="button" tabIndex={0} className={styles.item} onClick={handleClick}>
      <div className={styles.body}>
        <div className={styles.head}>
          <Avatar peer={chat} size="micro" className={styles.avatar} />
          <span className={styles.title}>{chat.title}</span>
          <span className={styles.time}>{formatAgo(message?.date, isZh)}</span>
          {entry.username && !entry.isOfficial && (
            <button type="button" className={styles.report} onClick={handleReport} title={isZh ? '举报' : 'Report'}>
              {isZh ? '举报' : 'Report'}
            </button>
          )}
        </div>
        <div className={styles.text}>{text}</div>
      </div>
      {image && <img className={styles.image} src={image} alt="" draggable={false} />}
    </div>
  );
};

const MingramFeed = ({ isActive, onReset }: OwnProps) => {
  const lang = useLang();
  const channelIds = useShallowSelector(selectJoinedChannelIds);
  const lastMessages = useShallowSelector(selectJoinedLastMessages);
  const joined = useMemo(() => {
    const global = getGlobal();
    return channelIds
      .map((id) => ({ chat: global.chats.byId[id], message: lastMessages[id] }))
      .sort((a, b) => (b.message?.date || 0) - (a.message?.date || 0));
  }, [channelIds, lastMessages]);
  const isZh = isChineseLangCode(lang.rawCode);
  const [activeTab, setActiveTab] = useState(0);
  const [query, setQuery] = useState('');
  const [recommended, setRecommended] = useState<FeedEntry[] | undefined>(recommendedCache);
  const [isFailed, setIsFailed] = useState(false);

  useHistoryBack({ isActive, onBack: onReset });

  useEffect(() => {
    if (!isActive || activeTab !== 0) return;
    loadRecommended().then(setRecommended).catch(() => setIsFailed(true));
  }, [isActive, activeTab]);

  const tabs: TabWithProperties[] = useMemo(() => [
    { title: isZh ? '为您推荐' : 'For you' },
    { title: isZh ? '已添加' : 'Joined' },
  ], [isZh]);

  const list = activeTab === 0 ? recommended : joined;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!list || !q) return list;
    return list.filter(({ chat, message }) => (
      chat.title.toLowerCase().includes(q)
      || Boolean(message?.content.text?.text.toLowerCase().includes(q))
    ));
  }, [list, query]);

  function renderList() {
    if (!filtered) {
      return isFailed
        ? <div className={styles.empty}>{isZh ? '加载失败，请稍后再试' : 'Could not load. Please try again later.'}</div>
        : <Loading />;
    }
    if (!filtered.length) {
      return (
        <div className={styles.empty}>
          {query ? (isZh ? '没有找到相关内容' : 'Nothing found')
            : activeTab === 1 ? (isZh ? '你还没有加入频道' : 'You have not joined any channels yet')
              : (isZh ? '暂时没有推荐' : 'No recommendations yet')}
        </div>
      );
    }
    return filtered.map((entry) => <FeedItem key={entry.chat.id} entry={entry} isZh={isZh} />);
  }

  return (
    <div className={styles.root}>
      <div className={buildClassName('left-header', styles.header)}>
        <Button round size="smaller" color="translucent" onClick={onReset} iconName="arrow-left" ariaLabel="Back" />
        <h3>{isZh ? '频道动态' : 'Channel feed'}</h3>
      </div>
      <TabList tabs={tabs} activeTab={activeTab} onSwitchTab={setActiveTab} />
      <div className={styles.search}>
        <SearchInput value={query} placeholder={isZh ? '搜索' : 'Search'} onChange={setQuery} />
      </div>
      <div className={buildClassName(styles.content, 'custom-scroll')}>
        {renderList()}
      </div>
    </div>
  );
};

function selectJoinedChannelIds(global: GlobalState) {
  const ids = global.chats.listIds.active || [];
  return ids.filter((id) => {
    const chat = global.chats.byId[id];
    return chat && isChatChannel(chat);
  }).slice(0, MAX_JOINED);
}

function selectJoinedLastMessages(global: GlobalState) {
  const result: Record<string, ApiMessage | undefined> = {};
  for (const id of selectJoinedChannelIds(global)) result[id] = selectChatLastMessage(global, id);
  return result;
}

export default memo(MingramFeed);
