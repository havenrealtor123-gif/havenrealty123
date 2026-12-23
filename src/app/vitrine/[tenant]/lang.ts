import { cache } from 'react';
import { headers } from 'next/headers';
import { pickLang, translate, type Lang, type Translate } from '../../../core/i18n';

// One value per request (React `cache`), so nested server components can
// translate without every one of them receiving the language.
const request = cache((): { lang: Lang } => ({ lang: 'fr' }));

/** Language asked for by the visitor's browser. */
export const browserLang = async (): Promise<Lang> => pickLang((await headers()).get('accept-language'));

/** Set the language of this request. The Studio edits the French texts, so its preview stays French. */
export async function initLang(studio = false): Promise<Lang> {
  const lang = studio ? 'fr' : await browserLang();
  request().lang = lang;
  return lang;
}
export const siteLang = (): Lang => request().lang;
export const tr: Translate = (text, values) => translate(request().lang, text, values);
