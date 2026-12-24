'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/** Line at the top of the screen from the click on a link until the page is there. */
export function NavProgress() {
  const [on, setOn] = useState(false);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => setOn(false), [pathname, search]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onClick = (e: MouseEvent) => {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.hasAttribute('download') || link.origin !== location.origin) return;
      if (link.pathname + link.search === location.pathname + location.search || /\/export$/.test(link.pathname)) return;
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), 12000);
    };
    document.addEventListener('click', onClick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', onClick);
    };
  }, []);

  return <div className={`nav-progress ${on ? 'on' : ''}`} aria-hidden="true" />;
}
