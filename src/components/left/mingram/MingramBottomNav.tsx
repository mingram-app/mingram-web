import { memo, useEffect } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { IconName } from '../../../types/icons';
import { LeftColumnContent, SettingsScreens } from '../../../types';

import { selectCurrentChat, selectTabState } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { isChineseLangCode } from '../../../util/localization/branding';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Icon from '../../common/icons/Icon';

import styles from './MingramBottomNav.module.scss';

import mingramLogoPath from '../../../assets/telegram-logo.svg';

type StateProps = {
  currentUserId?: string;
  contentKey: LeftColumnContent;
  settingsScreen: SettingsScreens;
  isChatOpen: boolean;
};

type NavItem = {
  key: 'chats' | 'contacts' | 'hub' | 'settings' | 'profile';
  icon?: IconName;
  zh: string;
  en: string;
};

const ITEMS: NavItem[] = [
  { key: 'chats', icon: 'message', zh: '聊天', en: 'Chats' },
  { key: 'contacts', icon: 'user', zh: '联系人', en: 'Contacts' },
  { key: 'hub', zh: '命格', en: 'Mingram' },
  { key: 'settings', icon: 'settings', zh: '设置', en: 'Settings' },
  { key: 'profile', icon: 'account-filled', zh: '个人资料', en: 'Profile' },
];

const BODY_CLASS = 'has-mingram-nav';

// Mobile bottom navigation: shown only on the top-level screens of the left column
const MingramBottomNav = ({
  currentUserId, contentKey, settingsScreen, isChatOpen,
}: StateProps) => {
  const { openLeftColumnContent, openSettingsScreen, openChatWithInfo } = getActions();
  const lang = useLang();
  const isZh = isChineseLangCode(lang.rawCode);

  const activeKey = contentKey === LeftColumnContent.ChatList ? 'chats'
    : contentKey === LeftColumnContent.Contacts ? 'contacts'
      : contentKey === LeftColumnContent.Mingram ? 'hub'
        : contentKey === LeftColumnContent.Settings && settingsScreen === SettingsScreens.Main ? 'settings'
          : undefined;
  const isShown = Boolean(currentUserId && activeKey && !isChatOpen);

  useEffect(() => {
    document.body.classList.toggle(BODY_CLASS, isShown);
  }, [isShown]);

  const handleClick = useLastCallback((key: NavItem['key']) => {
    switch (key) {
      case 'chats':
        openLeftColumnContent({ contentKey: LeftColumnContent.ChatList });
        break;
      case 'contacts':
        openLeftColumnContent({ contentKey: LeftColumnContent.Contacts });
        break;
      case 'hub':
        openLeftColumnContent({ contentKey: LeftColumnContent.Mingram });
        break;
      case 'settings':
        openSettingsScreen({ screen: SettingsScreens.Main });
        break;
      case 'profile':
        openChatWithInfo({ id: currentUserId!, shouldReplaceHistory: true, isOwnProfile: true });
        break;
    }
  });

  if (!isShown) return undefined;

  return (
    <nav className={styles.root}>
      {ITEMS.map((item) => (
        <button
          key={item.key}
          type="button"
          className={buildClassName(
            styles.item, item.key === activeKey && styles.active, item.key === 'hub' && styles.hub,
          )}
          onClick={() => handleClick(item.key)}
        >
          {item.icon
            ? <Icon name={item.icon} className={styles.icon} />
            : <img className={styles.hubIcon} src={mingramLogoPath} alt="" />}
          <span className={styles.label}>{isZh ? item.zh : item.en}</span>
        </button>
      ))}
    </nav>
  );
};

export default memo(withGlobal(
  (global): Complete<StateProps> => {
    const { leftColumn } = selectTabState(global);
    return {
      currentUserId: global.currentUserId,
      contentKey: leftColumn.contentKey,
      settingsScreen: leftColumn.settingsScreen,
      isChatOpen: Boolean(selectCurrentChat(global)),
    };
  },
)(MingramBottomNav));
