'use client';

import { useEffect } from 'react';
import { sourcesOf } from '../core/i18n';
import { applyEditorialContent } from '../core/public-site';

/** Apply Studio editorial copy after the public storefront has hydrated. */
export function PublishedSiteContent({ content, view, translated = false }: { content: Record<string, string>; view: string; translated?: boolean }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('#app');
    if (root) applyEditorialContent(root, content, view, false, false, translated ? sourcesOf : undefined);
  }, [content, view, translated]);
  return null;
}
