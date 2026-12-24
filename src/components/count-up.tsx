'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * A figure that counts up to its value when the page appears. `text` is the final
 * formatted text: only its first run of digits moves, so currencies stay in place.
 */
export function CountUp({ text }: { text: string }) {
  const node = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = node.current;
    const match = /\d[\d\s\u00a0\u202f]*(?:[.,]\d+)?/.exec(text);
    if (!el || !match || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const raw = match[0].trimEnd();
    const target = Number(raw.replace(/\s/g, '').replace(',', '.'));
    if (!target) return;
    const decimals = /[.,](\d+)$/.exec(raw)?.[1].length ?? 0;
    const dot = raw.includes('.');
    const before = text.slice(0, match.index), after = text.slice(match.index + raw.length);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 700);
      if (t === 1) {
        el.textContent = text;
        return;
      }
      const n = (target * (1 - (1 - t) ** 3)).toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      el.textContent = before + (dot ? n.replace(',', '.') : n) + after;
      frame = requestAnimationFrame(tick);
    };
    tick(start);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text;
    };
  }, [text]);

  return (
    <>
      <span ref={node} aria-hidden="true" suppressHydrationWarning>
        {text}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}
