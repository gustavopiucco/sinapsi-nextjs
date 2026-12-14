"use client";

import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type Size = { w: number; h: number };

/**
 * One ResizeObserver for every node frame of a canvas; returns the measured sizes (keyed by node id)
 * and the observer to hand to each <NodeFrame>.
 */
export function useMeasuredSizes() {
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [observer] = useState(() =>
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          setSizes((prev) => {
            let next = prev;
            for (const entry of entries) {
              const el = entry.target as HTMLElement;
              const id = el.dataset.nodeId!;
              const w = el.offsetWidth;
              const h = el.offsetHeight;
              const cur = prev[id];
              if (cur && cur.w === w && cur.h === h) continue;
              if (next === prev) next = { ...prev };
              next[id] = { w, h };
            }
            return next;
          });
        }),
  );
  useEffect(() => () => observer?.disconnect(), [observer]);
  return { sizes, observer };
}

/** Positions a node in world space; the observer (if any) reports its rendered size. */
export const NodeFrame = memo(function NodeFrame({
  id,
  x,
  y,
  observer,
  className = "",
  style,
  children,
}: {
  id: string;
  x: number;
  y: number;
  observer: ResizeObserver | null;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !observer) return;
    observer.observe(el);
    return () => observer.unobserve(el);
  }, [observer]);
  return (
    <div
      ref={ref}
      data-node-id={id}
      className={`absolute left-0 top-0 w-max cursor-pointer ${className}`}
      style={{ ...style, transform: `translate(${x}px, ${y}px)` }}
    >
      {children}
    </div>
  );
});
