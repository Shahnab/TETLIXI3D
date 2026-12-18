import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import {
  formatVisitorCount,
  getCachedVisitorCount,
  resolveVisitorNamespace,
  trackAndFetchVisitorCount,
} from '../utils/visitorCounter';

/**
 * Quiet, unboxed heirloom visitor tally anchored in the bottom-left corner,
 * aligned horizontally with the centered WishSignatureFooter.
 *
 * Stays compact on narrow mobile screens (icon + count) to guarantee zero
 * overlap with the centered "Wishes from ..." signature, and reveals the
 * "visitors" label on sm+ viewports.
 */
export function VisitorCounterBadge() {
  const [count, setCount] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    return getCachedVisitorCount(resolveVisitorNamespace());
  });

  useEffect(() => {
    let active = true;
    const namespace = resolveVisitorNamespace();

    const rafId = window.requestAnimationFrame(() => {
      if (!active) return;
      trackAndFetchVisitorCount(namespace).then((liveCount) => {
        if (active && liveCount !== null) {
          setCount(liveCount);
        }
      });
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (count === null) {
    return null;
  }

  const formatted = formatVisitorCount(count);
  const unitLabel = count === 1 ? 'visitor' : 'visitors';

  return (
    <aside
      aria-label={`${formatted} ${unitLabel}`}
      title={`${formatted} ${unitLabel}`}
      className="pointer-events-none fixed bottom-3 left-3 z-20 flex items-center gap-1.5 text-[11px] leading-5 tracking-[0.04em] text-[#EED9AE]/72 drop-shadow-[0_2px_6px_rgba(18,4,4,0.85)] sm:bottom-5 sm:left-6 sm:text-[13px] sm:leading-6"
    >
      <Eye
        aria-hidden="true"
        className="h-3 w-3 shrink-0 text-[#E5C17B]/75 sm:h-3.5 sm:w-3.5"
        strokeWidth={1.85}
      />
      <span className="tabular-nums font-medium text-[#F9E19F]/90">{formatted}</span>
      <span className="hidden text-[#EED9AE]/68 sm:inline">{unitLabel}</span>
    </aside>
  );
}
