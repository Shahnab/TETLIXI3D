/**
 * Cross-browser looping audio controller for the Tết card greeting song.
 * Designed for GitHub Pages static hosting (relative `./assets/...` URL, same-origin)
 * and hardened for Safari (iOS & macOS), Chrome, Brave (desktop & mobile), and Edge:
 * - Uses a single reusable <audio> element created ahead of time and unlocked on user tap
 * - Synchronizes playback directly inside user-gesture handlers (required by iOS Safari)
 * - Falls back smoothly with gesture retry if a browser rejects initial autoplay
 * - Loops seamlessly via native `loop = true` plus an `'ended'` event fallback
 * - Handles both Promise-returning `.play()` and legacy synchronous `.play()`
 */
export class CardAudioController {
  private audio: HTMLAudioElement | null = null;
  private desiredPlaying = false;
  private retryArmed = false;
  private disposed = false;

  private sourceAttached = false;

  constructor(private readonly srcUrl: string) {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return;
    }

    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'none';
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.addEventListener('ended', this.handleAudioEnded);

    this.audio = audio;
    window.addEventListener('pagehide', this.handlePageHide);
  }

  private ensureSourceAttached() {
    if (this.disposed || !this.audio || this.sourceAttached) return;
    this.sourceAttached = true;
    this.audio.src = this.srcUrl;
  }

  /** Pre-warms audio buffering on initial user tap without firing requests on idle page load */
  public warmUp() {
    if (this.disposed || !this.audio) return;
    this.ensureSourceAttached();
    if (this.audio.readyState === 0 && !this.desiredPlaying) {
      try {
        this.audio.load();
      } catch {
        // Ignore preload restrictions on data-saver mobile modes
      }
    }
  }

  /** Starts looping from the beginning when open=true, or stops & rewinds when open=false */
  public setPlaying(shouldPlay: boolean) {
    if (this.disposed) return;

    if (!shouldPlay) {
      this.desiredPlaying = false;
      this.disarmRetryListeners();
      this.stopAudio();
      return;
    }

    const wasPlaying = this.desiredPlaying;
    this.desiredPlaying = true;

    if (!wasPlaying) {
      this.resetToStart();
    }
    this.attemptPlay();
  }

  public isPlaying(): boolean {
    return Boolean(this.audio && !this.audio.paused && !this.audio.ended);
  }

  private resetToStart() {
    if (!this.audio) return;
    try {
      if (this.audio.readyState > 0) {
        this.audio.currentTime = 0;
      }
    } catch {
      // Safari / legacy browsers throw InvalidStateError if metadata is not yet loaded
    }
  }

  private attemptPlay() {
    const audio = this.audio;
    if (!audio || !this.desiredPlaying || this.disposed) return;

    this.ensureSourceAttached();
    audio.loop = true;
    if (!audio.paused && !audio.ended) {
      this.disarmRetryListeners();
      return;
    }

    try {
      const playResult = audio.play() as Promise<void> | undefined;
      if (playResult && typeof playResult.then === 'function') {
        playResult
          .then(() => {
            if (this.disposed || !this.desiredPlaying) {
              this.stopAudio();
              return;
            }
            this.disarmRetryListeners();
          })
          .catch(() => {
            if (!this.disposed && this.desiredPlaying) {
              this.armRetryListeners();
            }
          });
      } else {
        this.disarmRetryListeners();
      }
    } catch {
      if (!this.disposed && this.desiredPlaying) {
        this.armRetryListeners();
      }
    }
  }

  private stopAudio() {
    const audio = this.audio;
    if (!audio) return;
    try {
      audio.pause();
    } catch {
      // Ignore pause errors
    }
    this.resetToStart();
  }

  private handleAudioEnded = () => {
    if (this.disposed || !this.desiredPlaying || !this.audio) return;
    this.resetToStart();
    this.attemptPlay();
  };

  private handleGestureRetry = () => {
    if (this.disposed || !this.desiredPlaying) {
      this.disarmRetryListeners();
      return;
    }
    this.attemptPlay();
  };

  private handlePageHide = () => {
    this.desiredPlaying = false;
    this.disarmRetryListeners();
    this.stopAudio();
  };

  private armRetryListeners() {
    if (this.retryArmed || typeof window === 'undefined') return;
    this.retryArmed = true;
    window.addEventListener('touchend', this.handleGestureRetry, { capture: true, passive: true });
    window.addEventListener('click', this.handleGestureRetry, { capture: true, passive: true });
    window.addEventListener('pointerup', this.handleGestureRetry, { capture: true, passive: true });
    window.addEventListener('keydown', this.handleGestureRetry, { capture: true, passive: true });
  }

  private disarmRetryListeners() {
    if (!this.retryArmed || typeof window === 'undefined') return;
    this.retryArmed = false;
    window.removeEventListener('touchend', this.handleGestureRetry, true);
    window.removeEventListener('click', this.handleGestureRetry, true);
    window.removeEventListener('pointerup', this.handleGestureRetry, true);
    window.removeEventListener('keydown', this.handleGestureRetry, true);
  }

  public dispose() {
    this.disposed = true;
    this.desiredPlaying = false;
    this.disarmRetryListeners();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.handlePageHide);
    }
    if (this.audio) {
      this.audio.removeEventListener('ended', this.handleAudioEnded);
      this.stopAudio();
      this.audio.removeAttribute('src');
      this.audio = null;
    }
  }
}
