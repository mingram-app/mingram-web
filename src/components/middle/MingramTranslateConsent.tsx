import { memo } from '../../lib/teact/teact';
import { getActions, withGlobal } from '../../global';

import { isChineseLangCode } from '../../util/localization/branding';
import {
  getIsMingramTranslateConsentOpen,
  getMingramTranslatePrivacyText,
  setIsMingramTranslateConsentOpen,
} from '../../util/mingram/chatTranslation';
import { updateMingramState } from '../../util/mingram/store';

import useDerivedState from '../../hooks/useDerivedState';
import useLang from '../../hooks/useLang';
import useLastCallback from '../../hooks/useLastCallback';

import Button from '../ui/Button';
import Modal from '../ui/Modal';

type StateProps = {
  currentUserId?: string;
};

const STRINGS_ZH = {
  title: '使用 AI 翻译',
  agree: '同意',
  cancel: '取消',
  agreed: '已同意，请再试一次翻译。',
};

const STRINGS_EN: typeof STRINGS_ZH = {
  title: 'Use AI translation',
  agree: 'Agree',
  cancel: 'Cancel',
  agreed: 'Thanks. Please try the translation again.',
};

const MingramTranslateConsent = ({ currentUserId }: StateProps) => {
  const { showNotification } = getActions();
  const lang = useLang();
  const strings = isChineseLangCode(lang.rawCode) ? STRINGS_ZH : STRINGS_EN;

  const isOpen = useDerivedState(getIsMingramTranslateConsentOpen) && Boolean(currentUserId);

  const handleClose = useLastCallback(() => {
    setIsMingramTranslateConsentOpen(false);
  });

  const handleAgree = useLastCallback(() => {
    updateMingramState(currentUserId!, { hasTranslateConsent: true });
    handleClose();
    showNotification({ message: strings.agreed });
  });

  return (
    <Modal isOpen={isOpen} title={strings.title} onClose={handleClose} className="confirm">
      <p>{getMingramTranslatePrivacyText(lang.rawCode)}</p>
      <div className="dialog-buttons mt-2">
        <Button className="confirm-dialog-button" isText onClick={handleAgree}>
          {strings.agree}
        </Button>
        <Button className="confirm-dialog-button" isText onClick={handleClose}>
          {strings.cancel}
        </Button>
      </div>
    </Modal>
  );
};

export default memo(withGlobal(
  (global): Complete<StateProps> => ({
    currentUserId: global.currentUserId,
  }),
)(MingramTranslateConsent));
