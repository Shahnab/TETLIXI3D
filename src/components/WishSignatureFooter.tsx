import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Plus, RotateCcw, Share2, X } from 'lucide-react';
import { resolveAssetUrl } from '../utils/assetUrl';
import {
  DEFAULT_WISH_NAME,
  MAX_WISH_NAME_LENGTH,
  buildInviteLinkLabel,
  buildShareInviteHtml,
  buildShareInviteText,
  buildShareTitle,
  buildShareableWishUrl,
  getDisplayWishName,
  sanitizeWishName,
} from '../utils/shareLink';

async function copyInviteToClipboard(html: string, plainText: string): Promise<boolean> {
  // Prefer rich HTML + plain-text clipboard write so pasting into Gmail, Notes, Slack,
  // Outlook, Notion, etc. inserts an attractive clickable hyperlink instead of a raw URL.
  try {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return true;
    }
  } catch {
    // Fall through to plain-text clipboard API
  }

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(plainText);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe clipboard contexts
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = plainText;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatCompactDisplayUrl(fullUrl: string): string {
  try {
    const parsed = new URL(fullUrl);
    const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${parsed.host}${cleanPath}${parsed.search}`;
  } catch {
    return fullUrl;
  }
}

interface WishSignatureFooterProps {
  customName: string;
  onCustomNameChange: (nextName: string) => void;
}

export function WishSignatureFooter({
  customName,
  onCustomNameChange,
}: WishSignatureFooterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const displayName = getDisplayWishName(customName);
  const hasCustomName = sanitizeWishName(customName).length > 0;
  const shareUrl = buildShareableWishUrl(window.location.href, customName);
  const shareTitle = buildShareTitle(customName);
  const inviteLinkLabel = buildInviteLinkLabel(customName);
  const compactUrlLabel = formatCompactDisplayUrl(shareUrl);
  const faviconUrl = resolveAssetUrl('assets/tet-favicon.svg');
  const ogPreviewUrl = resolveAssetUrl('assets/og-tet-card.jpg');

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, 2200);
  };

  // Keep page & OS share-sheet title personalized to the active sender name
  useEffect(() => {
    document.title = shareTitle;
  }, [shareTitle]);

  // Focus input smoothly when popover opens
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  // Dismiss popover on Escape or clicking outside
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const handleNameChange = (value: string) => {
    const nextValue = value.slice(0, MAX_WISH_NAME_LENGTH);
    onCustomNameChange(nextValue);

    // Sync compact ?n= query param gently without reloading
    try {
      const url = new URL(window.location.href);
      const clean = sanitizeWishName(nextValue);
      url.searchParams.delete('from');
      url.searchParams.delete('name');
      if (clean) {
        url.searchParams.set('n', clean);
      } else {
        url.searchParams.delete('n');
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }
  };

  const handleReset = () => {
    handleNameChange('');
    setStatusMessage(null);
    inputRef.current?.focus();
  };

  const handleCopyInvite = async () => {
    const html = buildShareInviteHtml(customName, shareUrl);
    const plain = buildShareInviteText(customName, shareUrl);
    const copied = await copyInviteToClipboard(html, plain);
    flashStatus(copied ? 'Copied!' : 'Tap link preview to copy');
  };

  const handleNativeShare = async () => {
    const plainInvite = buildShareInviteText(customName, shareUrl);
    const shareData = {
      title: shareTitle,
      text: `🧧 Tết Wishes from ${displayName} — Tap to open your 3D Lì Xì card & draw your lucky note!`,
      url: shareUrl,
    };

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        flashStatus('Shared!');
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    const html = buildShareInviteHtml(customName, shareUrl);
    const copied = await copyInviteToClipboard(html, plainInvite);
    flashStatus(copied ? 'Invite copied to share!' : 'Tap link preview to share');
  };

  return (
    <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex justify-center px-4 sm:bottom-5">
      <div ref={containerRef} className="pointer-events-auto relative flex flex-col items-center">
        {/* Compact dark-crimson & gold personalize popover */}
        {isOpen && (
          <div
            role="dialog"
            aria-label="Create your custom Tết wish link"
            className="mb-3 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-[#E5C17B]/30 bg-[#220709]/98 p-4 text-[#F6E6C2] shadow-[0_18px_48px_rgba(8,2,2,0.78)]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold tracking-[0.06em] text-[#F9E19F]">
                Create Your Own Link
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close customize panel"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#EED9AE]/65 transition-colors hover:bg-[#E5C17B]/15 hover:text-[#F9E19F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="wish-name-input"
                    className="text-xs font-medium tracking-[0.04em] text-[#EED9AE]/80"
                  >
                    Your name
                  </label>
                  {hasCustomName && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#E5C17B]/75 transition-colors hover:text-[#F9E19F]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>

                <input
                  ref={inputRef}
                  id="wish-name-input"
                  type="text"
                  value={customName}
                  maxLength={MAX_WISH_NAME_LENGTH}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder={DEFAULT_WISH_NAME}
                  className="w-full rounded-xl border border-[#E5C17B]/28 bg-[#140406]/85 px-3 py-2 text-sm text-[#FFF4D8] placeholder-[#EED9AE]/35 outline-none transition-colors focus:border-[#F5D68E]/75"
                />
              </div>

              {/* Rich WhatsApp / chat link preview card */}
              <div className="overflow-hidden rounded-xl border border-[#E5C17B]/25 bg-[#150305]/90 shadow-[0_6px_18px_rgba(0,0,0,0.4)]">
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={shareUrl}
                  className="group block"
                >
                  <div className="aspect-[1200/630] w-full overflow-hidden border-b border-[#E5C17B]/15 bg-[#2A0509]">
                    <img
                      src={ogPreviewUrl}
                      alt="Tết Lì Xì link preview card"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                  <div className="flex items-center gap-2.5 px-2.5 py-2">
                    <img
                      src={faviconUrl}
                      alt=""
                      width={28}
                      height={28}
                      className="h-7 w-7 shrink-0 rounded-md shadow-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-[#F9E19F] underline decoration-[#E5C17B]/40 underline-offset-2 transition-colors group-hover:text-[#FFF2CA] group-hover:decoration-[#F9E19F]">
                        {inviteLinkLabel}
                      </span>
                      <p className="mt-0.5 truncate text-[10px] tracking-[0.02em] text-[#EED9AE]/55">
                        {compactUrlLabel}
                      </p>
                    </div>
                  </div>
                </a>
              </div>

              {/* Primary Copy Invite + Native Share controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#EAC575] to-[#C8963E] px-3 py-2 text-xs font-semibold tracking-[0.03em] text-[#28080A] shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-all hover:brightness-105 active:scale-[0.98]"
                >
                  {statusMessage === 'Copied!' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Invite
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNativeShare}
                  aria-label="Share custom link"
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E5C17B]/32 bg-[#360C10]/85 px-3 py-2 text-xs font-medium text-[#F6DFAC] transition-colors hover:border-[#F5D68E]/65 hover:bg-[#461015]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </button>
              </div>

              {statusMessage && statusMessage !== 'Copied!' && (
                <p role="status" className="text-center text-[11px] text-[#F5D68E]/90">
                  {statusMessage}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Minimalist gilded signature + subtle low-opacity + button */}
        <div className="flex items-center gap-2">
          <p className="font-display text-sm tracking-[0.14em] text-[#EED9AE]/90 italic drop-shadow-[0_2px_6px_rgba(18,4,4,0.85)] sm:text-base">
            Wishes from{' '}
            <span className="font-semibold tracking-[0.20em] text-[#F9E19F] not-italic">
              {displayName}
            </span>
          </p>

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label="Create custom wish link"
            aria-expanded={isOpen}
            title="Personalize with your name"
            className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border transition-all sm:h-5.5 sm:w-5.5 ${
              isOpen
                ? 'border-[#F5D68E]/70 bg-[#3C0D12]/90 text-[#F9E19F] opacity-100'
                : 'border-[#E5C17B]/28 bg-[#240709]/45 text-[#EED9AE]/60 opacity-55 hover:border-[#F5D68E]/60 hover:bg-[#360B0F]/80 hover:text-[#F9E19F] hover:opacity-100'
            }`}
          >
            <Plus className="h-3 w-3" strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </footer>
  );
}
