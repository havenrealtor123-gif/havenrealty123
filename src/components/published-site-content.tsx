'use client';

import { useEffect } from 'react';

/** Apply Studio editorial copy after the public storefront has hydrated. */
export function PublishedSiteContent({ content, view }: { content: Record<string, string>; view: string }) {
  useEffect(() => {
    const root = document.querySelector('#app');
    if (!root) return;
    for (const [key, replacement] of Object.entries(content)) {
      if (typeof replacement !== 'string' || replacement.length > 2048 || !key.startsWith(`${view}:`) && !key.startsWith(`${view}/`)) continue;
      const match = key.match(/:text:(.*):(\d+)$/s);
      if (!match) {
        const image = key.match(/:image:(.*):(\d+)$/s);
        if (image && /^https:\/\//i.test(replacement)) {
          const candidates = [...root.querySelectorAll<HTMLImageElement>('img')].filter((node) => node.getAttribute('src') === image[1]);
          const target = candidates[Number(image[2])];
          if (target) target.src = replacement;
        }
        continue;
      }
      const [, original, occurrence] = match;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let found = 0;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const element = node.parentElement;
        if (!element || element.closest('script,style,svg,.hw-nav,.hw-property,.hw-gallery,.hw-detail,.hw-facts,form')) continue;
        if (node.textContent?.trim() !== original) continue;
        if (found++ === Number(occurrence)) { node.textContent = node.textContent!.replace(original, replacement); break; }
      }
    }
  }, [content, view]);
  return null;
}
