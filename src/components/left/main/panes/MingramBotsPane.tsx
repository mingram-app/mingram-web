import { memo, useEffect, useState } from '../../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../../global';

import type { ApiUser } from '../../../../api/types';

import { selectUser } from '../../../../global/selectors';

import buildClassName from '../../../../util/buildClassName';
import { isChineseLangCode } from '../../../../util/localization/branding';
import {
  authorizeMingram,
  getFortuneDate,
  loadMingramFortune,
  type MingramBotKind,
  openAddGroupBot,
  openMingramBotApp,
  reportMingramEvent,
  resolveMingramBotIds,
} from '../../../../util/mingram/api';
import { getMingramState, getMingramVersion, updateMingramState } from '../../../../util/mingram/store';

import useDerivedState from '../../../../hooks/useDerivedState';
import useLang from '../../../../hooks/useLang';
import useLastCallback from '../../../../hooks/useLastCallback';
import useHeaderPane, { type PaneState } from '../../../middle/hooks/useHeaderPane';

import Avatar from '../../../common/Avatar';
import Icon from '../../../common/icons/Icon';
import Button from '../../../ui/Button';
import Modal from '../../../ui/Modal';

import paneStyles from './ChatPane.module.scss';
import styles from './MingramBotsPane.module.scss';

type OwnProps = {
  onPaneStateChange: (state: PaneState) => void;
};

type StateProps = {
  currentUserId?: string;
};

const MAX_STARS = 5;

const STRINGS_ZH = {
  fortuneTitle: '🔮 命理师',
  fortuneSubtitle: '今日运势 · 八字排盘',
  fortuneUnlock: '看我的运势',
  fortuneNoChart: '点击免费排八字',
  fortuneWealth: (stars: string) => `今日财运 ${stars}，点击查看`,
  groupTitle: '🛡️ AI 智能群管',
  groupSubtitle: '自动拦截广告骗子 · 群被封帮你找回群员',
  official: '官方',
  collapsed: '🔮 命理师 · 🛡️ AI 智能群管',
  collapse: '收起',
  authTitle: '在这里显示你的今日运势？',
  authText: '授权后，命理师 @minglisibot 会收到你的 Telegram 账号 ID 和名字，用来查你保存的八字并显示今日财运。'
    + '不会读取你的聊天内容，也不会替你发消息。',
  authOk: '授权',
  authCancel: '暂不',
  authFailed: '授权没有成功，请稍后再试',
};

const STRINGS_EN: typeof STRINGS_ZH = {
  fortuneTitle: '🔮 Fortune Master',
  fortuneSubtitle: 'Daily fortune · BaZi chart',
  fortuneUnlock: 'My fortune',
  fortuneNoChart: 'Tap for a free BaZi chart',
  fortuneWealth: (stars: string) => `Wealth today ${stars} · tap to view`,
  groupTitle: '🛡️ AI Group Admin',
  groupSubtitle: 'Blocks spam and scams · recalls members if a group is banned',
  official: 'Official',
  collapsed: '🔮 Fortune Master · 🛡️ AI Group Admin',
  collapse: 'Collapse',
  authTitle: 'Show your daily fortune here?',
  authText: 'After you authorize, @minglisibot receives your Telegram account ID and name to look up your saved '
    + 'BaZi chart. It never reads your chats and never sends messages for you.',
  authOk: 'Authorize',
  authCancel: 'Not now',
  authFailed: 'Authorization failed, please try again later',
};

export function getMingramBotStrings(langCode?: string) {
  return isChineseLangCode(langCode) ? STRINGS_ZH : STRINGS_EN;
}

type BotIds = Partial<Record<MingramBotKind, string>>;

const MingramBotsPane = ({ currentUserId, onPaneStateChange }: OwnProps & StateProps) => {
  const { showNotification } = getActions();
  const lang = useLang();
  const strings = getMingramBotStrings(lang.rawCode);

  const [botIds, setBotIds] = useState<BotIds>({});
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const state = useDerivedState(
    () => (currentUserId ? getMingramState(currentUserId) : undefined),
    // `getMingramVersion` is a signal: listing it subscribes to state changes
    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
    [currentUserId, getMingramVersion],
  );

  const { ref, shouldRender } = useHeaderPane({
    isOpen: Boolean(currentUserId),
    onStateChange: onPaneStateChange,
    withResizeObserver: true,
  });

  useEffect(() => {
    if (!currentUserId) return;
    loadMingramFortune(currentUserId);
  }, [currentUserId, state?.apiToken]);

  useEffect(() => {
    if (!currentUserId) return;
    void resolveMingramBotIds().then(setBotIds);
  }, [currentUserId]);

  const handleFortuneClick = useLastCallback(() => {
    reportMingramEvent('card_bazi');
    void openMingramBotApp('fortune', strings.fortuneTitle);
  });

  const handleGroupClick = useLastCallback(() => {
    reportMingramEvent('card_group');
    void openMingramBotApp('group', strings.groupTitle);
  });

  const handleAddToGroupClick = useLastCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    reportMingramEvent('card_group_add');
    openAddGroupBot();
  });

  const handleToggleCollapse = useLastCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUserId) return;
    updateMingramState(currentUserId, { areBotCardsCollapsed: !state?.areBotCardsCollapsed });
  });

  const handleUnlockClick = useLastCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsAuthOpen(true);
  });

  const handleAuthClose = useLastCallback(() => {
    setIsAuthOpen(false);
  });

  const handleAuthConfirm = useLastCallback(async () => {
    if (!currentUserId) return;
    setIsAuthLoading(true);
    const token = await authorizeMingram(currentUserId);
    setIsAuthLoading(false);
    setIsAuthOpen(false);
    if (!token) showNotification({ message: strings.authFailed });
  });

  if (!shouldRender || !currentUserId) return undefined;

  const fortune = state?.fortune?.date === getFortuneDate() ? state.fortune : undefined;
  const fortuneSubtitle = !fortune ? strings.fortuneSubtitle
    : !fortune.isPersonal ? strings.fortuneNoChart
      : fortune.wealth ? strings.fortuneWealth('⭐'.repeat(Math.min(fortune.wealth, MAX_STARS)))
        : strings.fortuneSubtitle;

  return (
    <div ref={ref} className={buildClassName(paneStyles.pane, styles.root)}>
      {state?.areBotCardsCollapsed ? (
        <div className={styles.collapsedRow} role="button" tabIndex={0} onClick={handleToggleCollapse}>
          <span className={styles.title}>{strings.collapsed}</span>
          <Icon name="down" className={styles.toggleIcon} />
        </div>
      ) : (
        <>
          <div className={styles.card} role="button" tabIndex={0} onClick={handleFortuneClick}>
            <BotAvatar botId={botIds.fortune} />
            <div className={styles.text}>
              <div className={styles.titleRow}>
                <span className={styles.title}>{strings.fortuneTitle}</span>
                <span className={styles.badge}>{strings.official}</span>
              </div>
              <div className={styles.subtitle}>{fortuneSubtitle}</div>
            </div>
            {!state?.apiToken && (
              <Button className={styles.action} size="tiny" pill fluid={false} onClick={handleUnlockClick}>
                {strings.fortuneUnlock}
              </Button>
            )}
            <Icon
              name="up"
              className={styles.toggleIcon}
              ariaLabel={strings.collapse}
              onClick={handleToggleCollapse}
            />
          </div>
          <div className={styles.card} role="button" tabIndex={0} onClick={handleGroupClick}>
            <BotAvatar botId={botIds.group} />
            <div className={styles.text}>
              <div className={styles.titleRow}>
                <span className={styles.title}>{strings.groupTitle}</span>
                <span className={styles.badge}>{strings.official}</span>
              </div>
              <div className={styles.subtitle}>{strings.groupSubtitle}</div>
            </div>
            <Icon
              name="add-user"
              className={styles.toggleIcon}
              ariaLabel="startgroup"
              onClick={handleAddToGroupClick}
            />
          </div>
        </>
      )}
      <Modal isOpen={isAuthOpen} title={strings.authTitle} onClose={handleAuthClose} className="confirm">
        <p>{strings.authText}</p>
        <div className="dialog-buttons mt-2">
          <Button
            className="confirm-dialog-button"
            isText
            onClick={handleAuthConfirm}
            isLoading={isAuthLoading}
            disabled={isAuthLoading}
          >
            {strings.authOk}
          </Button>
          <Button className="confirm-dialog-button" isText onClick={handleAuthClose}>
            {strings.authCancel}
          </Button>
        </div>
      </Modal>
    </div>
  );
};

const BotAvatar = memo(withGlobal<{ botId?: string }>(
  (global, { botId }): Complete<{ bot?: ApiUser }> => ({
    bot: botId ? selectUser(global, botId) : undefined,
  }),
)(({ bot }: { botId?: string; bot?: ApiUser }) => (
  <Avatar className={styles.avatar} peer={bot} size="medium" />
)));

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => ({
    currentUserId: global.currentUserId,
  }),
)(MingramBotsPane));
