import { memo, useEffect, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { MingramBotKind, MingramWebEvent } from '../../../util/mingram/api';
import type { TabWithProperties } from '../../ui/TabList';
import { LeftColumnContent } from '../../../types';

import buildClassName from '../../../util/buildClassName';
import { getDefaultFormattedDateText } from '../../../util/dates/formattedDate';
import { isChineseLangCode } from '../../../util/localization/branding';
import {
  authorizeMingram, getFortuneDate, openAddGroupBot, openGroupBotStart, openMingramBotApp, reportMingramEvent,
} from '../../../util/mingram/api';
import { createSmartFolders } from '../../../util/mingram/folders';
import {
  addKeyword, clearKeywordHits, getKeywordLimit, getKeywordState, getKeywordVersion, removeKeyword, setKeywordOptions,
} from '../../../util/mingram/keywords';
import { getMingramState, getMingramVersion } from '../../../util/mingram/store';

import useDerivedState from '../../../hooks/useDerivedState';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import InputText from '../../ui/InputText';
import Switcher from '../../ui/Switcher';
import TabList from '../../ui/TabList';

import styles from './MingramHub.module.scss';

type OwnProps = {
  isActive?: boolean;
  onReset: NoneToVoidFunction;
};

type StateProps = {
  currentUserId?: string;
};

type HubAction = {
  kind: MingramBotKind;
  tab?: string;
  section?: string;
  emoji: string;
  zh: string;
  en: string;
  event: MingramWebEvent;
};

const FORTUNE_ACTIONS: HubAction[] = [
  { kind: 'fortune', tab: 'bazi', emoji: '☯️', zh: '八字排盘', en: 'BaZi chart', event: 'hub_bazi' },
  { kind: 'fortune', tab: 'fortune', emoji: '🌤', zh: '今日运势', en: 'Daily fortune', event: 'hub_fortune' },
  { kind: 'fortune', tab: 'ai', emoji: '🌏', zh: 'AI 翻译', en: 'AI translate', event: 'hub_translate' },
  { kind: 'fortune', tab: 'vip', emoji: '💎', zh: '会员', en: 'Membership', event: 'hub_fortune_vip' },
];

const GROUP_ACTIONS: HubAction[] = [
  { kind: 'group', tab: 'groups', emoji: '📊', zh: '控制台', en: 'Console', event: 'hub_console' },
  {
    kind: 'group', tab: 'groups', section: 'settings', emoji: '⚙️', zh: '群设置', en: 'Settings', event: 'hub_settings',
  },
  {
    kind: 'group', tab: 'groups', section: 'recall', emoji: '🆘', zh: '封群召回', en: 'Recall members', event: 'hub_recall',
  },
];

type EarnAction = {
  startParam?: string;
  emoji: string;
  zh: string;
  en: string;
  event: MingramWebEvent;
};

const EARN_ACTIONS: EarnAction[] = [
  {
    startParam: 'aff', emoji: '🔗', zh: '分享赚佣金', en: 'Share & earn', event: 'earn_aff',
  },
  {
    emoji: '👥', zh: '群主分成', en: 'Group owners', event: 'earn_group',
  },
  {
    startParam: 'points', emoji: '🪙', zh: '邀请赚金币', en: 'Invite for coins', event: 'earn_points',
  },
  {
    startParam: 'master', emoji: '🧙', zh: '命理师入驻', en: 'Become a master', event: 'earn_master',
  },
  {
    startParam: 'tasks', emoji: '📋', zh: '做任务赚金币', en: 'Tasks for coins', event: 'earn_tasks',
  },
];

const STRINGS_ZH = {
  title: '命格',
  tabHub: '命格',
  tabKeywords: '关键词',
  signInNote: '🔐 打开命格面板时，会用你的 Telegram 账号登录命格服务'
    + '（只记录 Telegram ID、名字和用户名，用来解锁会员功能和统计使用人数），不会读取你的聊天内容。',
  feedTitle: '📰 频道动态',
  feedHint: '推荐频道和你加入的频道最新内容，一眼看完',
  fortuneTitle: '📖 命理师',
  fortuneHint: '点击免费排八字',
  fortuneWealth: (stars: string) => `今日财运 ${stars}`,
  groupTitle: '🛡️ AI 智能群管',
  groupHint: '自动拦截广告骗子 · 群被封帮你找回群员',
  addToGroup: '拉进我的群',
  earnTitle: '💰 赚钱',
  earnHint: '佣金由 Telegram 官方联盟计划以 Stars 发放，可在 Telegram 里提现；Mingram 不经手资金，也不承诺收益。',
  earnGroupNote: '群主可获得官方佣金（联盟 77%）',
  foldersTitle: '📂 智能分组',
  foldersHint: '一键建好「群组、频道、机器人、私聊、未读」5 个文件夹。已有的不会重复建，也不会改动你现有的文件夹；手机上的 Telegram 也能看到。',
  foldersButton: '一键分组',
  foldersDone: (created: string[], existing: string[], overLimit: string[]) => [
    created.length ? `已新建：${created.join('、')}` : '没有需要新建的文件夹',
    existing.length ? `已存在：${existing.join('、')}` : '',
    overLimit.length ? `文件夹数量已到上限，未建：${overLimit.join('、')}` : '',
  ].filter(Boolean).join('；'),
  kwIntro: '你所在的群里出现这些词时提醒你。只在这台设备上匹配，消息不会上传到任何服务器。',
  kwPlaceholder: '输入关键词，例如：烤鸭',
  kwAdd: '添加',
  kwCount: (n: number, limit: number) => (
    limit === Infinity ? `已添加 ${n} 个（会员不限）` : `已添加 ${n}/${limit} 个（会员不限数量）`
  ),
  kwEnabled: '开启关键词监控',
  kwNotify: '命中时弹出提醒',
  kwHits: '最近命中',
  kwNoHits: '还没有命中的消息。保持 Mingram 打开，群里出现关键词就会记录在这里。',
  kwClear: '清空记录',
  kwErrEmpty: '请输入关键词',
  kwErrExists: '这个关键词已经添加过了',
  kwErrLimit: '免费版最多 5 个关键词，开通会员不限数量',
};

const STRINGS_EN: typeof STRINGS_ZH = {
  title: 'Mingram',
  tabHub: 'Mingram',
  tabKeywords: 'Keywords',
  signInNote: '🔐 Opening this panel signs you in to Mingram services with your Telegram account. '
    + 'We keep only your Telegram ID, name and username, to unlock member features and count users. '
    + 'Your chats are never read.',
  feedTitle: '📰 Channel feed',
  feedHint: 'Latest posts from recommended and joined channels',
  fortuneTitle: '📖 Fortune Master',
  fortuneHint: 'Tap for a free BaZi chart',
  fortuneWealth: (stars: string) => `Wealth today ${stars}`,
  groupTitle: '🛡️ AI Group Admin',
  groupHint: 'Blocks spam and scams · recalls members if a group is banned',
  addToGroup: 'Add to my group',
  earnTitle: '💰 Earn',
  earnHint: 'Commissions are paid in Stars by the official Telegram affiliate program and can be withdrawn in '
    + 'Telegram. Mingram never handles the money and promises no income.',
  earnGroupNote: 'Group owners get the official commission (77% via the affiliate program)',
  foldersTitle: '📂 Smart folders',
  foldersHint: 'Create Groups, Channels, Bots, Personal and Unread folders in one tap. Existing folders are '
    + 'kept as they are; the folders also show up in Telegram on your phone.',
  foldersButton: 'Create folders',
  foldersDone: (created: string[], existing: string[], overLimit: string[]) => [
    created.length ? `Created: ${created.join(', ')}` : 'No new folders needed',
    existing.length ? `Already there: ${existing.join(', ')}` : '',
    overLimit.length ? `Folder limit reached, skipped: ${overLimit.join(', ')}` : '',
  ].filter(Boolean).join('; '),
  kwIntro: 'Get alerted when these words appear in your groups. Matching runs on this device only; '
    + 'messages are never uploaded.',
  kwPlaceholder: 'Keyword, e.g. roast duck',
  kwAdd: 'Add',
  kwCount: (n: number, limit: number) => (
    limit === Infinity ? `${n} keywords (unlimited)` : `${n}/${limit} keywords (unlimited for members)`
  ),
  kwEnabled: 'Watch keywords',
  kwNotify: 'Show an alert on match',
  kwHits: 'Recent matches',
  kwNoHits: 'No matches yet. Keep Mingram open and matching group messages will appear here.',
  kwClear: 'Clear',
  kwErrEmpty: 'Enter a keyword',
  kwErrExists: 'This keyword is already added',
  kwErrLimit: 'Free accounts can add up to 5 keywords; members have no limit',
};

const MAX_STARS = 5;

const MingramHub = ({ isActive, currentUserId, onReset }: OwnProps & StateProps) => {
  const { focusMessage, showNotification, openLeftColumnContent } = getActions();
  const lang = useLang();
  const strings = isChineseLangCode(lang.rawCode) ? STRINGS_ZH : STRINGS_EN;
  const isZh = strings === STRINGS_ZH;

  const [activeTab, setActiveTab] = useState(0);

  // Signing in once marks this account as a Mingram user, which unlocks the paid bot features for free
  useEffect(() => {
    if (isActive && currentUserId && !getMingramState(currentUserId).apiToken) void authorizeMingram(currentUserId);
  }, [isActive, currentUserId]);

  const handleOpenFeed = useLastCallback(() => {
    openLeftColumnContent({ contentKey: LeftColumnContent.MingramFeed });
  });
  const [keywordInput, setKeywordInput] = useState('');
  const [keywordError, setKeywordError] = useState<string | undefined>();
  const [isCreatingFolders, setIsCreatingFolders] = useState(false);

  useHistoryBack({ isActive, onBack: onReset });

  const accountState = useDerivedState(
    () => (currentUserId ? getMingramState(currentUserId) : undefined),
    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
    [currentUserId, getMingramVersion],
  );
  const keywordState = useDerivedState(
    () => (currentUserId ? getKeywordState(currentUserId) : undefined),
    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
    [currentUserId, getKeywordVersion],
  );

  const handleAction = useLastCallback((action: HubAction) => {
    reportMingramEvent(action.event);
    const title = action.kind === 'fortune' ? strings.fortuneTitle : strings.groupTitle;
    void openMingramBotApp(action.kind, title, action.tab, action.section);
  });

  const handleAddToGroup = useLastCallback(() => {
    reportMingramEvent('hub_add_group');
    openAddGroupBot();
  });

  const handleEarn = useLastCallback((action: EarnAction) => {
    reportMingramEvent(action.event);
    if (action.startParam) {
      openGroupBotStart(action.startParam);
    } else {
      openAddGroupBot();
    }
  });

  const handleCreateFolders = useLastCallback(async () => {
    setIsCreatingFolders(true);
    try {
      const { created, existing, overLimit } = await createSmartFolders(isZh);
      showNotification({ message: strings.foldersDone(created, existing, overLimit) });
    } finally {
      setIsCreatingFolders(false);
    }
  });

  const handleKeywordChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setKeywordInput(e.target.value);
    setKeywordError(undefined);
  });

  const handleKeywordAdd = useLastCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentUserId) return;
    const err = addKeyword(currentUserId, keywordInput);
    if (err) {
      setKeywordError(
        err === 'empty' ? strings.kwErrEmpty : err === 'exists' ? strings.kwErrExists : strings.kwErrLimit,
      );
      return;
    }
    setKeywordInput('');
  });

  const handleToggleEnabled = useLastCallback((isChecked: boolean) => {
    if (currentUserId) setKeywordOptions(currentUserId, { isEnabled: isChecked });
  });

  const handleToggleNotify = useLastCallback((isChecked: boolean) => {
    if (currentUserId) setKeywordOptions(currentUserId, { shouldNotify: isChecked });
  });

  const handleClearHits = useLastCallback(() => {
    if (currentUserId) clearKeywordHits(currentUserId);
  });

  if (!currentUserId) return undefined;

  const tabs: TabWithProperties[] = [{ title: strings.tabHub }, { title: strings.tabKeywords }];
  const fortune = accountState?.fortune?.date === getFortuneDate() ? accountState.fortune : undefined;
  const fortuneHint = fortune?.isPersonal && fortune.wealth
    ? strings.fortuneWealth('⭐'.repeat(Math.min(fortune.wealth, MAX_STARS)))
    : strings.fortuneHint;

  function renderActions(actions: HubAction[]) {
    return (
      <div className={styles.actions}>
        {actions.map((action) => (
          <button
            key={action.event}
            type="button"
            className={styles.action}
            onClick={() => handleAction(action)}
          >
            <span className={styles.actionEmoji}>{action.emoji}</span>
            <span>{isZh ? action.zh : action.en}</span>
          </button>
        ))}
      </div>
    );
  }

  function renderHub() {
    return (
      <>
        <p className={buildClassName(styles.cardHint, styles.signInNote)}>{strings.signInNote}</p>
        <button type="button" className={buildClassName(styles.card, styles.feedCard)} onClick={handleOpenFeed}>
          <div className={styles.cardTitle}>{strings.feedTitle}</div>
          <div className={styles.cardHint}>{strings.feedHint}</div>
        </button>
        <div className={styles.card}>
          <div className={styles.cardTitle}>{strings.fortuneTitle}</div>
          <div className={styles.cardHint}>{fortuneHint}</div>
          {renderActions(FORTUNE_ACTIONS)}
        </div>
        <div className={styles.card}>
          <div className={styles.cardTitle}>{strings.groupTitle}</div>
          <div className={styles.cardHint}>{strings.groupHint}</div>
          {renderActions(GROUP_ACTIONS)}
          <Button className={styles.addButton} onClick={handleAddToGroup}>{strings.addToGroup}</Button>
        </div>
        <div className={styles.card}>
          <div className={styles.cardTitle}>{strings.earnTitle}</div>
          <div className={styles.cardHint}>{strings.earnGroupNote}</div>
          <div className={styles.earnActions}>
            {EARN_ACTIONS.map((action) => (
              <button key={action.event} type="button" className={styles.action} onClick={() => handleEarn(action)}>
                <span className={styles.actionEmoji}>{action.emoji}</span>
                <span>{isZh ? action.zh : action.en}</span>
              </button>
            ))}
          </div>
          <div className={buildClassName(styles.cardHint, styles.earnNote)}>{strings.earnHint}</div>
        </div>
        <div className={styles.card}>
          <div className={styles.cardTitle}>{strings.foldersTitle}</div>
          <div className={styles.cardHint}>{strings.foldersHint}</div>
          <Button
            className={styles.addButton}
            isLoading={isCreatingFolders}
            disabled={isCreatingFolders}
            onClick={handleCreateFolders}
          >
            {strings.foldersButton}
          </Button>
        </div>
      </>
    );
  }

  function renderKeywords() {
    const keywords = keywordState?.keywords || [];
    const hits = keywordState?.hits || [];
    return (
      <>
        <div className={styles.card}>
          <p className={styles.cardHint}>{strings.kwIntro}</p>
          <form className={styles.keywordForm} onSubmit={handleKeywordAdd}>
            <InputText
              className={styles.keywordInput}
              value={keywordInput}
              placeholder={strings.kwPlaceholder}
              maxLength={30}
              error={keywordError}
              noMargin
              onChange={handleKeywordChange}
            />
            <Button className={styles.keywordAdd} fluid={false} onClick={handleKeywordAdd}>{strings.kwAdd}</Button>
          </form>
          <div className={styles.cardHint}>{strings.kwCount(keywords.length, getKeywordLimit(currentUserId!))}</div>
          <div className={styles.chips}>
            {keywords.map((keyword) => (
              <span key={keyword} className={styles.chip}>
                {keyword}
                <Icon
                  name="close"
                  className={styles.chipRemove}
                  onClick={() => removeKeyword(currentUserId!, keyword)}
                />
              </span>
            ))}
          </div>
          <div className={styles.switchRow}>
            <Switcher label={strings.kwEnabled} checked={keywordState?.isEnabled} onCheck={handleToggleEnabled} />
            <span>{strings.kwEnabled}</span>
          </div>
          <div className={styles.switchRow}>
            <Switcher label={strings.kwNotify} checked={keywordState?.shouldNotify} onCheck={handleToggleNotify} />
            <span>{strings.kwNotify}</span>
          </div>
        </div>
        <div className={styles.card}>
          <div className={styles.hitsHeader}>
            <span className={styles.cardTitle}>{strings.kwHits}</span>
            {Boolean(hits.length) && (
              <Button size="tiny" isText fluid={false} onClick={handleClearHits}>{strings.kwClear}</Button>
            )}
          </div>
          {!hits.length && <div className={styles.cardHint}>{strings.kwNoHits}</div>}
          {hits.map((hit) => (
            <button
              key={`${hit.chatId}_${hit.messageId}`}
              type="button"
              className={styles.hit}
              onClick={() => focusMessage({ chatId: hit.chatId, messageId: hit.messageId })}
            >
              <span className={styles.hitMeta}>
                <b>{hit.keyword}</b>
                {' · '}
                {hit.chatTitle}
                {' · '}
                {getDefaultFormattedDateText(lang, hit.date)}
              </span>
              <span className={styles.hitText}>{hit.text}</span>
            </button>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className={styles.root}>
      <div className={buildClassName('left-header', styles.header)}>
        <Button round size="smaller" color="translucent" onClick={onReset} iconName="arrow-left" ariaLabel="Back" />
        <h3>{strings.title}</h3>
      </div>
      <TabList tabs={tabs} activeTab={activeTab} onSwitchTab={setActiveTab} />
      <div className={buildClassName(styles.content, 'custom-scroll')}>
        {activeTab === 0 ? renderHub() : renderKeywords()}
      </div>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => ({
    currentUserId: global.currentUserId,
  }),
)(MingramHub));
