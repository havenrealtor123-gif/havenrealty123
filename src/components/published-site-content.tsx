'use client';

import { useEffect } from 'react';
import { applyEditorialContent } from '../core/public-site';

/** Apply Studio editorial copy after the public storefront has hydrated. */
export function PublishedSiteContent({ content, view }: { content: Record<string, string>; view: string }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('#app');
    if (root) applyEditorialContent(root, content, view);
  }, [content, view]);
  return null;
}
