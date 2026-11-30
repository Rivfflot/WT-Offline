import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface TooltipState {
  readonly text: string;
  readonly anchor: DOMRect;
  readonly element: HTMLElement;
}

function isTruncated(element: HTMLElement): boolean {
  return element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1;
}

function findTooltipCandidate(start: EventTarget | null): { element: HTMLElement; text: string } | null {
  let node = start instanceof Element ? start : null;
  while (node && node instanceof HTMLElement) {
    const explicit = node.getAttribute('data-ellipsis-tip');
    if (explicit !== null) {
      const text = explicit.trim();
      if (text && (isTruncated(node) || text !== (node.textContent?.trim() ?? ''))) {
        return { element: node, text };
      }
      return null;
    }

    const style = window.getComputedStyle(node);
    if (style.textOverflow === 'ellipsis' && style.overflowX !== 'visible') {
      const text = node.textContent?.trim() ?? '';
      if (text && isTruncated(node)) {
        return { element: node, text };
      }
      return null;
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Window-level tooltip overlay for truncated (ellipsis) text and explicit `data-ellipsis-tip`
 * elements. Positioned fixed above the shell so overflow-hidden containers never clip it.
 */
export function EllipsisTooltipHost() {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerOver = (event: PointerEvent): void => {
      const candidate = findTooltipCandidate(event.target);
      if (!candidate) return;
      setTip({ text: candidate.text, anchor: candidate.element.getBoundingClientRect(), element: candidate.element });
    };

    const onPointerOut = (event: PointerEvent): void => {
      setTip((current) => {
        if (!current) return null;
        const related = event.relatedTarget;
        if (related instanceof Node && current.element.contains(related)) return current;
        return null;
      });
    };

    const clear = (): void => setTip(null);

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('pointerdown', clear, true);
    document.addEventListener('scroll', clear, true);
    window.addEventListener('blur', clear);
    window.addEventListener('resize', clear);
    return () => {
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('pointerdown', clear, true);
      document.removeEventListener('scroll', clear, true);
      window.removeEventListener('blur', clear);
      window.removeEventListener('resize', clear);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !boxRef.current) {
      setPosition(null);
      return;
    }
    const margin = 10;
    const gap = 8;
    const box = boxRef.current.getBoundingClientRect();
    const preferredLeft = tip.anchor.left + (tip.anchor.width - box.width) / 2;
    const left = Math.max(margin, Math.min(preferredLeft, window.innerWidth - box.width - margin));
    const aboveTop = tip.anchor.top - box.height - gap;
    const top = aboveTop >= margin
      ? aboveTop
      : Math.min(tip.anchor.bottom + gap, window.innerHeight - box.height - margin);
    setPosition({ left, top });
  }, [tip]);

  if (!tip) return null;

  return (
    <div
      ref={boxRef}
      role="tooltip"
      className="ellipsis-tooltip"
      style={position ? { left: `${position.left}px`, top: `${position.top}px`, visibility: 'visible' } : { left: 0, top: 0, visibility: 'hidden' }}
    >
      {tip.text}
    </div>
  );
}
