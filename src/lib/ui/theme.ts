'use client';

import { useSyncExternalStore } from 'react';

// Light or dark is kept per device. The header switch and the settings page share it.
const KEY = 'haven-theme', CHANGED = 'haven-theme-change';

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener('storage', notify);
  };
};

export const useDark = () => useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) === 'dark', () => false);

export function setDark(dark: boolean) {
  localStorage.setItem(KEY, dark ? 'dark' : 'light');
  window.dispatchEvent(new Event(CHANGED));
}
