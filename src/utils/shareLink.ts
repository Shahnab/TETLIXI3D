export const DEFAULT_WISH_NAME = 'SHAHNAB';
export const MAX_WISH_NAME_LENGTH = 28;

/**
 * Normalizes a custom sender name: strips control characters, collapses extra whitespace,
 * preserves Unicode/Vietnamese diacritics, and enforces a clean display length cap.
 */
export function sanitizeWishName(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_WISH_NAME_LENGTH);
}

/**
 * Extracts a custom sender name from URL query parameters (?n=..., ?name=..., or ?from=...).
 * Returns an empty string when no custom name is present.
 */
export function parseWishNameFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const raw = params.get('n') ?? params.get('name') ?? params.get('from');
  return sanitizeWishName(raw);
}

/**
 * Returns the live display name for the footer ("Wishes from <name>"),
 * falling back to the default signature when no custom name is entered.
 */
export function getDisplayWishName(customName: string): string {
  return sanitizeWishName(customName) || DEFAULT_WISH_NAME;
}

/**
 * Builds a compact, GitHub Pages-safe shareable URL preserving the current origin and
 * repository subpath (e.g. https://<user>.github.io/<repo>/?n=Minh).
 */
export function buildShareableWishUrl(currentHref: string, customName: string): string {
  try {
    const url = new URL(currentHref);
    url.searchParams.delete('from');
    url.searchParams.delete('name');

    const cleanName = sanitizeWishName(customName);
    if (cleanName) {
      url.searchParams.set('n', cleanName);
    } else {
      url.searchParams.delete('n');
    }
    url.hash = '';
    return url.toString();
  } catch {
    return currentHref;
  }
}

/** Escapes HTML special characters for safe rich-clipboard hyperlink generation */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Builds a festive, personalized page & share-sheet title */
export function buildShareTitle(customName: string): string {
  const display = getDisplayWishName(customName);
  return `Tết Lì Xì from ${display} — Chúc Mừng Năm Mới`;
}

/** Builds the friendly invitation label used as clickable hyperlink anchor text */
export function buildInviteLinkLabel(customName: string): string {
  const display = getDisplayWishName(customName);
  return `Open Tết Lì Xì Card from ${display}`;
}

/** Builds a rich HTML clickable hyperlink for apps supporting formatted paste (Gmail, Notes, Slack, etc.) */
export function buildShareInviteHtml(customName: string, shareUrl: string): string {
  const safeName = escapeHtml(getDisplayWishName(customName));
  const safeUrl = escapeHtml(shareUrl);
  const safeLabel = escapeHtml(buildInviteLinkLabel(customName));
  return `🧧 Tết Wishes from <strong>${safeName}</strong> — <a href="${safeUrl}">${safeLabel} ✨</a>`;
}

/** Builds a clean, inviting plain-text message for WhatsApp, Zalo, SMS, and native share sheets */
export function buildShareInviteText(customName: string, shareUrl: string): string {
  const display = getDisplayWishName(customName);
  return `🧧 Tết Wishes from ${display} — Tap to open your 3D Lì Xì card & draw your lucky note!\n${shareUrl}`;
}
