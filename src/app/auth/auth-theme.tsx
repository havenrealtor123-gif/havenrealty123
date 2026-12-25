'use client';

import { useLayoutEffect } from 'react';
import { InlineScript } from '../../components/inline-script';
import { Ico } from '../../lib/ui/icons';
import { setDark, useDark } from '../../lib/ui/theme';

// Restores the theme before the first paint.
const RESTORE = `try{document.body.classList.toggle('dark',localStorage.getItem('haven-theme')==='dark')}catch(e){}`;

/** Light or dark on the sign-in pages: the same preference as inside the CRM. */
export function AuthTheme() {
  const dark = useDark();
  useLayoutEffect(() => {
    document.body.classList.toggle('dark', dark);
  }, [dark]);
  return (
    <>
      <InlineScript html={RESTORE} />
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        className="theme-switch"
        onClick={() => setDark(!dark)}
        title="Changer de thème"
        aria-label="Mode sombre"
      >
        <Ico name="sun" sm />
        <Ico name="moon" sm />
      </button>
    </>
  );
}
