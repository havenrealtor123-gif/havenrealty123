'use client';

import { useEffect } from 'react';

/** Applies the standalone (no-sidebar) body class and the persisted theme on the
 * auth pages, and cleans up on unmount so the app shell is unaffected. */
export function AuthChrome() {
  useEffect(() => {
    document.body.classList.add('v2-standalone');
    const dark = localStorage.getItem('haven-theme') === 'dark';
    document.body.classList.toggle('dark', dark);
    return () => {
      document.body.classList.remove('v2-standalone');
    };
  }, []);
  return null;
}
