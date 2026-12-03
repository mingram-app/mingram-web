import { memo, useEffect, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import { isChineseLangCode } from '../../../util/localization/branding';
import { pinMingramBots, reportMingramEvent, reportMingramOpen } from '../../../util/mingram/api';
import { applyMingramDefaultLanguage } from '../../../util/mingram/language';
import { getMingramState, getMingramVersion, updateMingramState } from '../../../util/mingram/store';

import useDerivedState from '../../../hooks/useDerivedState';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Button from '../../ui/Button';
import Modal from '../../ui/Modal';

type StateProps = {
  currentUserId?: string;
  areChatsLoaded?: boolean;
};

const STRINGS_ZH = {
  title: '置顶两个机器人？',
  text: '要把 命理师 和 AI 智能群管 置顶到你的聊天列表吗？（在官方 Telegram 里也会同步置顶）',
  pin: '置顶',
  skip: '暂不',
  skipped: '还没打开过的机器人没法置顶：先点开它、点「开始」，再到菜单里点「置顶命理师和群管」。',
};

const STRINGS_EN: typeof STRINGS_ZH = {
  title: 'Pin the two bots?',
  text: 'Pin Fortune Master and AI Group Admin to your chat list? (They will be pinned in official Telegram too.)',
  pin: 'Pin',
  skip: 'Not now',
  skipped: 'Bots you have not opened yet cannot be pinned: open one, tap Start, then use "Pin Mingram bots" '
    + 'in the menu.',
};

export function getMingramPinStrings(langCode?: string) {
  return isChineseLangCode(langCode) ? STRINGS_ZH : STRINGS_EN;
}

const MingramPinConsent = ({ currentUserId, areChatsLoaded }: StateProps) => {
  const { showNotification } = getActions();
  const lang = useLang();
  const strings = getMingramPinStrings(lang.rawCode);
  const [isLoading, setIsLoading] = useState(false);

  const pinAnswer = useDerivedState(
    () => (currentUserId ? getMingramState(currentUserId).pinAnswer : 'no'),
    // `getMingramVersion` is a signal: listing it subscribes to state changes
    // eslint-disable-next-line react-hooks-static-deps/exhaustive-deps
    [currentUserId, getMingramVersion],
  );
  const isOpen = Boolean(currentUserId && areChatsLoaded && !pinAnswer);

  useEffect(() => {
    if (isOpen) reportMingramEvent('pin_shown');
  }, [isOpen]);

  useEffect(() => {
    if (currentUserId) void applyMingramDefaultLanguage();
  }, [currentUserId]);

  useEffect(() => {
    if (currentUserId) reportMingramOpen();
  }, [currentUserId]);

  // Closing the dialog in any way counts as "not now" so it is never shown again
  const handleSkip = useLastCallback(() => {
    if (!currentUserId) return;
    updateMingramState(currentUserId, { pinAnswer: 'no' });
    reportMingramEvent('pin_no');
  });

  const handlePin = useLastCallback(async () => {
    if (!currentUserId) return;
    setIsLoading(true);
    reportMingramEvent('pin_yes');
    const skipped = await pinMingramBots();
    setIsLoading(false);
    updateMingramState(currentUserId, { pinAnswer: 'yes' });
    if (skipped.length) showNotification({ message: strings.skipped });
  });

  return (
    <Modal isOpen={isOpen} title={strings.title} onClose={handleSkip} className="confirm">
      <p>{strings.text}</p>
      <div className="dialog-buttons mt-2">
        <Button className="confirm-dialog-button" isText onClick={handlePin} isLoading={isLoading} disabled={isLoading}>
          {strings.pin}
        </Button>
        <Button className="confirm-dialog-button" isText onClick={handleSkip}>
          {strings.skip}
        </Button>
      </div>
    </Modal>
  );
};

export default memo(withGlobal(
  (global): Complete<StateProps> => ({
    currentUserId: global.currentUserId,
    areChatsLoaded: Boolean(global.chats.listIds.active),
  }),
)(MingramPinConsent));
