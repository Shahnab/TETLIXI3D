import { useEffect, useRef, useState } from 'react';
import { TetCardScene } from './card/TetCardScene';
import { TetBackdropDecor } from './components/TetBackdropDecor';
import { WishSignatureFooter } from './components/WishSignatureFooter';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TetCardScene | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Mount Three.js WebGL scene once; user interacts directly by clicking, dragging, and pinching/scrolling
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const scene = new TetCardScene(mount, {
        onWebGLContextLost: () => setWebglError(true),
        onWebGLContextRestored: () => setWebglError(false),
      });
      sceneRef.current = scene;

      return () => {
        scene.dispose();
        sceneRef.current = null;
      };
    } catch {
      setWebglError(true);
      return undefined;
    }
  }, []);

  // Silent convenience keyboard shortcuts (Space: open/close, R: reset view, +/-: zoom)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const scene = sceneRef.current;
      if (!scene) return;

      if (e.code === 'Space') {
        e.preventDefault();
        scene.toggleOpen();
      } else if (e.key === 'r' || e.key === 'R') {
        scene.resetView();
      } else if (e.key === '+' || e.key === '=') {
        scene.zoomBy(0.82);
      } else if (e.key === '-' || e.key === '_') {
        scene.zoomBy(1.22);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#260E0D] select-none">
      {/* Minimalist Tết rice-paper backdrop with warm gallery spotlight, left 4-diamond string & top-right Hoa Mai branch */}
      <TetBackdropDecor />

      {/* Full-viewport interactive 3D WebGL stage (transparent alpha over spotlighted Tết backdrop) */}
      <div
        ref={canvasMountRef}
        aria-label="Interactive 3D Vietnamese Tết card. Click or tap the card to open or close, drag to rotate, and scroll or pinch to zoom."
        className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Minimalist gilded signature footer with subtle + personalize & share popover */}
      <WishSignatureFooter />

      {/* Graceful WebGL fallback banner if context is lost or unavailable */}
      {webglError && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#F7F1E4]/95 p-6"
        >
          <div className="max-w-sm rounded-2xl border border-[#2A1A17]/12 bg-[#FCF8EF] p-6 text-center shadow-lg">
            <h2 className="font-display text-xl font-bold text-[#8F1422]">
              3D View Unavailable
            </h2>
            <p className="mt-2 text-sm text-[#5A3F36]">
              Your browser paused WebGL rendering. Refresh the page to restore the 3D Tết card.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
