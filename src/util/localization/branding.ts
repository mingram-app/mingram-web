import type { LangKey } from '../../types/language';

type BrandingStrings = Partial<Record<LangKey, string>>;

// Mingram replaces the product name in a few strings that present the app itself.
// Strings that refer to the Telegram service or the official apps stay unchanged
const BRANDING_EN: BrandingStrings = {
  AuthTitle: 'Mingram',
  LoginQRTitle: 'Log in to Mingram by QR Code',
  UpdateTelegram: 'New version available — tap to refresh',
};

const BRANDING_ZH: BrandingStrings = {
  AuthTitle: 'Mingram 命格',
  LoginQRTitle: '用二维码登录 Mingram',
  UpdateTelegram: '有新版本，点击刷新',
};

export const MINGRAM_DISCLAIMER_EN = 'Mingram is an unofficial client built on the Telegram API '
  + 'and is not affiliated with Telegram.';
export const MINGRAM_DISCLAIMER_ZH = 'Mingram（命格）是基于 Telegram API 的非官方客户端，与 Telegram 官方无关联。';

export function isChineseLangCode(langCode?: string) {
  return Boolean(langCode?.toLowerCase().startsWith('zh'));
}

export function getBrandingString(langKey: LangKey, langCode?: string) {
  return (isChineseLangCode(langCode) ? BRANDING_ZH : BRANDING_EN)[langKey];
}

export const MINGRAM_ABOUT_URL = 'https://mingram.app/';

export function getMingramAboutLabel(langCode?: string) {
  return isChineseLangCode(langCode) ? '关于 Mingram（非官方客户端）' : 'About Mingram (unofficial client)';
}

export function getMingramDisclaimer(langCode?: string) {
  return isChineseLangCode(langCode) ? MINGRAM_DISCLAIMER_ZH : MINGRAM_DISCLAIMER_EN;
}

export function getMingramPinMenuLabel(langCode?: string) {
  return isChineseLangCode(langCode) ? '置顶命理师和群管' : 'Pin Mingram bots';
}

export function getMingramUpdateMenuLabel(langCode?: string) {
  return isChineseLangCode(langCode) ? '检查更新' : 'Check for updates';
}

export function getMingramHubMenuLabel(langCode?: string) {
  return isChineseLangCode(langCode) ? '命格' : 'Mingram';
}
