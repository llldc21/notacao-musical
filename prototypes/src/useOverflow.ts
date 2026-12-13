import { useEffect, useRef, useState, type RefObject } from 'react';

/** true quando o conteúdo rolável passa da altura visível. */
export function useOverflow<T extends HTMLElement>(
  deps: ReadonlyArray<unknown>,
): { ref: RefObject<T | null>; overflowing: boolean } {
  const ref = useRef<T | null>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const check = () =>
      setOverflowing(element.scrollHeight > element.clientHeight + 1);

    check();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    observer?.observe(element);
    window.addEventListener('resize', check);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ref, overflowing };
}
