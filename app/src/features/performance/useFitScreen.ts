import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

export interface FitScreenOptions {
  /** Menor fonte legivel permitida (RN23). */
  minFontPx?: number;
  /** Maior fonte, usada quando a musica cabe inteira. */
  maxFontPx?: number;
  /** Passo de reducao em px. */
  stepPx?: number;
  /**
   * Muda quando o conteudo muda de altura sem mudar o container
   * (ex.: alternar a forma principal). Forca nova medicao.
   */
  remeasureKey?: string | number;
}

export interface FitScreenResult {
  containerRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  /** Fonte-base atual aplicada ao conteudo. */
  fontPx: number;
  /** true quando a musica inteira cabe sem rolagem. */
  fits: boolean;
  /** Reexecuta a medicao manualmente. */
  measure: () => void;
}

/**
 * Mede a altura do conteudo e reduz a fonte em passos ate caber na tela
 * ou atingir o minimo legivel. Se ainda nao couber, o container permite
 * rolagem manual (RN23, US05).
 */
export function useFitScreen(options: FitScreenOptions = {}): FitScreenResult {
  const {
    minFontPx = 14,
    maxFontPx = 30,
    stepPx = 1,
    remeasureKey,
  } = options;

  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [fontPx, setFontPx] = useState(maxFontPx);
  const [fits, setFits] = useState(true);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const available = container.clientHeight;
    if (available <= 0) return;

    // Mede de fato no DOM (estilo temporario) para nao depender de
    // varias renderizacoes do React a cada passo.
    const previous = content.style.fontSize;
    let size = maxFontPx;

    while (size > minFontPx) {
      content.style.fontSize = `${size}px`;
      if (content.scrollHeight <= available) break;
      size -= stepPx;
    }

    const finalSize = Math.max(minFontPx, size);
    content.style.fontSize = `${finalSize}px`;
    const didFit = content.scrollHeight <= available;
    content.style.fontSize = previous;

    setFontPx(finalSize);
    setFits(didFit);
  }, [maxFontPx, minFontPx, stepPx]);

  useEffect(() => {
    let frame = 0;

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    schedule();

    const container = containerRef.current;
    const observer =
      container && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(schedule)
        : null;
    observer?.observe(container as HTMLDivElement);

    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
    };
  }, [measure, remeasureKey]);

  return { containerRef, contentRef, fontPx, fits, measure };
}
