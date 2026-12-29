import { memo, useEffect, useState } from '../../lib/teact/teact';
import { withGlobal } from '../../global';

import { selectChat, selectLanguageCode } from '../../global/selectors';
import buildClassName from '../../util/buildClassName';
import { isChineseLangCode } from '../../util/localization/branding';
import {
  getMingramChatTranslation,
  getMingramTranslateChatId,
  getMingramTranslatePrivacyText,
  MINGRAM_TRANSLATION_LANGUAGES,
  setMingramChatTranslation,
  setMingramTranslateChatId,
  toMingramLanguage,
} from '../../util/mingram/chatTranslation';
import { getMingramState, getMingramVersion, updateMingramState } from '../../util/mingram/store';

import useDerivedState from '../../hooks/useDerivedState';
import useLang from '../../hooks/useLang';
import useLastCallback from '../../hooks/useLastCallback';

import Button from '../ui/Button';
import Modal from '../ui/Modal';

import styles from './MingramTranslateModal.module.scss';

type OwnProps = {
  chatId: string;
};

type StateProps = {
  currentUserId?: string;
  appLanguageCode: string;
  detectedChatLanguage?: string;
};

const DEFAULT_CHAT_LANG = 'zh';
const FALLBACK_MY_LANG = 'en';

const STRINGS_ZH = {
  title: '🌏 AI 自动翻译',
  hint: '只对这个聊天生效，设置一次就记住。别人的消息自动显示成「我的语言」；你发的消息自动翻成「群里的语言」再发出去。',
  myLang: '我的语言（看消息）',
  chatLang: '群里的语言（发消息时翻译成）',
  enable: '开启自动翻译',
  agreeEnable: '同意并开启',
  save: '保存',
  disable: '关闭自动翻译',
  sameLang: '两种语言一样，不需要翻译',
};

const STRINGS_EN = {
  title: '🌏 AI auto translate',
  hint: 'Only for this chat, remembered after you set it once. Messages from others show in "My language"; '
    + 'what you send is translated into "Chat language" first.',
  myLang: 'My language (to read)',
  chatLang: 'Chat language (to send)',
  enable: 'Turn on auto translate',
  agreeEnable: 'Agree and turn on',
  save: 'Save',
  disable: 'Turn off auto translate',
  sameLang: 'Both languages are the same, nothing to translate',
};

const MingramTranslateModal = ({
  chatId,
  currentUserId,
  appLanguageCode,
  detectedChatLanguage,
}: OwnProps & StateProps) => {
  const lang = useLang();
  const strings = isChineseLangCode(lang.rawCode) ? STRINGS_ZH : STRINGS_EN;

  const openChatId = useDerivedState(getMingramTranslateChatId);
  const isOpen = openChatId === chatId && Boolean(currentUserId);
  const saved = currentUserId ? getMingramChatTranslation(currentUserId, chatId) : undefined;
  const hasConsent = useDerivedState(
    () => Boolean(currentUserId && getMingramState(currentUserId).hasTranslateConsent),
    // `getMingramVersion` is a signal: listing it subscribes to state changes
    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
    [currentUserId, getMingramVersion],
  );

  const [myLang, setMyLang] = useState(FALLBACK_MY_LANG);
  const [chatLang, setChatLang] = useState(DEFAULT_CHAT_LANG);

  useEffect(() => {
    if (!isOpen) return;
    setMyLang(saved?.myLang || toMingramLanguage(appLanguageCode) || FALLBACK_MY_LANG);
    setChatLang(saved?.chatLang || toMingramLanguage(detectedChatLanguage) || DEFAULT_CHAT_LANG);
  }, [isOpen, saved, appLanguageCode, detectedChatLanguage]);

  const handleClose = useLastCallback(() => {
    setMingramTranslateChatId(undefined);
  });

  const handleSave = useLastCallback(() => {
    if (!hasConsent) updateMingramState(currentUserId!, { hasTranslateConsent: true });
    setMingramChatTranslation(currentUserId!, chatId, { myLang, chatLang });
    handleClose();
  });

  const handleDisable = useLastCallback(() => {
    setMingramChatTranslation(currentUserId!, chatId, undefined);
    handleClose();
  });

  function renderLanguages(selected: string, onSelect: (code: string) => void) {
    return (
      <div className={styles.languages}>
        {MINGRAM_TRANSLATION_LANGUAGES.map(({ code, name }) => (
          <button
            key={code}
            type="button"
            className={buildClassName(styles.language, code === selected && styles.selected)}
            onClick={() => onSelect(code)}
          >
            {name}
          </button>
        ))}
      </div>
    );
  }

  const isSameLang = myLang === chatLang;

  return (
    <Modal isOpen={isOpen} isSlim hasCloseButton title={strings.title} onClose={handleClose}>
      <p className={styles.hint}>{strings.hint}</p>
      <p className={styles.hint}>{getMingramTranslatePrivacyText(lang.rawCode)}</p>
      <div className={styles.label}>{strings.myLang}</div>
      {renderLanguages(myLang, setMyLang)}
      <div className={styles.label}>{strings.chatLang}</div>
      {renderLanguages(chatLang, setChatLang)}
      {isSameLang && <p className={styles.hint}>{strings.sameLang}</p>}
      <Button className={styles.button} disabled={isSameLang} onClick={handleSave}>
        {!hasConsent ? strings.agreeEnable : saved ? strings.save : strings.enable}
      </Button>
      {saved && (
        <Button className={styles.button} color="translucent" onClick={handleDisable}>
          {strings.disable}
        </Button>
      )}
    </Modal>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { chatId }): Complete<StateProps> => ({
    currentUserId: global.currentUserId,
    appLanguageCode: selectLanguageCode(global),
    detectedChatLanguage: selectChat(global, chatId)?.detectedLanguage,
  }),
)(MingramTranslateModal));
