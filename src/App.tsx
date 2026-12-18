import { useEffect, useRef, useState } from 'react';
import { TetCardScene } from './card/TetCardScene';
import { resolveCustomCharacterForName } from './card/customCharacters';
import { TetBackdropDecor } from './components/TetBackdropDecor';
import { VisitorCounterBadge } from './components/VisitorCounterBadge';
import { WishSignatureFooter } from './components/WishSignatureFooter';
import { resolveAssetUrl } from './utils/assetUrl';
import { CardAudioController } from './utils/cardAudio';
import { parseWishNameFromSearch } from './utils/shareLink';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TetCardScene | null>(null);
  const audioRef = useRef<CardAudioController | null>(null);
  const recoveryTimerRef = useRef<number | null>(null);
  const recoveryAttemptsRef = useRef(0);
  const [sceneKey, setSceneKey] = useState(0);
  const [webglError, setWebglError] = useState(false);
  const [banknoteLoadState, setBanknoteLoadState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [customName, setCustomName] = useState<string>(() =>
    parseWishNameFromSearch(window.location.search),
  );
  const customNameRef = useRef(customName);
  customNameRef.current = customName;

  // Mount Three.js WebGL scene; automatically recovers if WebGL context is dropped by Safari/mobile tab switching
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const clearRecoveryTimer = () => {
      if (recoveryTimerRef.current !== null) {
        window.clearTimeout(recoveryTimerRef.current);
        recoveryTimerRef.current = null;
      }
    };

    const scheduleAutoRecovery = () => {
      clearRecoveryTimer();
      if (recoveryAttemptsRef.current >= 2) {
        setWebglError(true);
        return;
      }
      recoveryTimerRef.current = window.setTimeout(() => {
        recoveryTimerRef.current = null;
        recoveryAttemptsRef.current += 1;
        setSceneKey((prev) => prev + 1);
      }, 1200);
    };

    const audio = new CardAudioController(resolveAssetUrl('assets/song_a4591ffc.mp3'));
    audioRef.current = audio;
    setBanknoteLoadState('idle');

    try {
      const scene = new TetCardScene(mount, {
        initialCustomCharacter: resolveCustomCharacterForName(customNameRef.current),
        onUserInteraction: () => audio.warmUp(),
        onOpenStateChange: (isOpen) => audio.setPlaying(isOpen),
        onBanknoteLoadStateChange: setBanknoteLoadState,
        onWebGLContextLost: () => {
          scheduleAutoRecovery();
        },
        onWebGLContextRestored: () => {
          clearRecoveryTimer();
          recoveryAttemptsRef.current = 0;
          setWebglError(false);
        },
      });
      sceneRef.current = scene;
      setWebglError(false);

      return () => {
        clearRecoveryTimer();
        scene.dispose();
        sceneRef.current = null;
        audio.dispose();
        audioRef.current = null;
      };
    } catch {
      audio.dispose();
      audioRef.current = null;
      scheduleAutoRecovery();
      return () => {
        clearRecoveryTimer();
      };
    }
  }, [sceneKey]);

  const handleManualReloadScene = () => {
    recoveryAttemptsRef.current = 0;
    setWebglError(false);
    setSceneKey((prev) => prev + 1);
  };

  // Live-swap character artwork whenever the custom name matches (or stops matching) a custom character
  useEffect(() => {
    sceneRef.current?.setCustomCharacter(resolveCustomCharacterForName(customName));
  }, [customName]);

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
    <main className="fixed inset-0 h-full w-full overflow-hidden bg-[#260E0D] select-none">
      {/* Minimalist Tết rice-paper backdrop with warm gallery spotlight, left 4-diamond string & top-right Hoa Mai branch */}
      <TetBackdropDecor />

      {/* Full-viewport interactive 3D WebGL stage (transparent alpha over spotlighted Tết backdrop) */}
      <div
        ref={canvasMountRef}
        aria-label="Interactive 3D Vietnamese Tết card. Click or tap the card to open or close, drag to rotate, and scroll or pinch to zoom."
        className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {banknoteLoadState !== 'idle' && (
        <div
          role={banknoteLoadState === 'error' ? 'alert' : 'status'}
          className="pointer-events-none fixed left-1/2 top-6 z-20 w-max max-w-[90%] -translate-x-1/2 rounded-full border border-[#E5C17B]/30 bg-[#2E0B0E]/95 px-5 py-3 text-center text-sm text-[#F9E19F] shadow-lg"
        >
          {banknoteLoadState === 'loading'
            ? 'Preparing your lucky note…'
            : 'Could not load the lucky note. Tap the card to try again.'}
        </div>
      )}

      {/* Quiet bottom-left visitor counter for GitHub Pages */}
      <VisitorCounterBadge />

      {/* Minimalist gilded signature footer with subtle + personalize & share popover */}
      <WishSignatureFooter customName={customName} onCustomNameChange={setCustomName} />

      {/* Graceful WebGL recovery overlay if hardware context cannot be restored automatically */}
      {webglError && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#260E0D]/92 p-6"
        >
          <div className="max-w-sm rounded-2xl border border-[#E5C17B]/30 bg-[#2E0B0E] p-6 text-center shadow-[0_18px_48px_rgba(8,2,2,0.78)]">
            <h2 className="font-display text-xl font-bold text-[#F9E19F]">
              3D Display Paused
            </h2>
            <p className="mt-2 text-sm text-[#EED9AE]/85">
              Your browser paused 3D rendering to save memory. Tap below to restore the Tết card.
            </p>
            <button
              type="button"
              onClick={handleManualReloadScene}
              className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-xl bg-gradient-to-b from-[#EAC575] to-[#C8963E] px-5 py-2.5 text-xs font-semibold tracking-[0.04em] text-[#28080A] shadow-md transition-all hover:brightness-105 active:scale-[0.98]"
            >
              Restore 3D Card
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
