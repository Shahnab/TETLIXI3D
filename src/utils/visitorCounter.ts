/**
 * Free, zero-backend visitor counter designed for static hosting (GitHub Pages).
 *
 * Uses Abacus (abacus.jasoncameron.dev) as primary CORS JSON counter and
 * CountAPI (countapi.mileshilliard.com) as automatic fallback.
 *
 * - Counts once per browser session (sessionStorage) so refreshes and ?n= name
 *   edits do not inflate visits while still fetching the latest live total.
 * - Normalizes URLs so all shared links (?n=Chef+Pilah, ?n=THI+THI, etc.)
 *   contribute to one unified visitor count per deployment.
 * - Uses CORS simple GET requests (no custom headers, no credentials) for broad
 *   compatibility across Safari, Chrome, Brave, mobile WebViews, and GitHub Pages.
 */

interface CounterProvider {
  name: string;
  hitUrl: (namespace: string) => string;
  getUrl: (namespace: string) => string;
}

const PROVIDERS: CounterProvider[] = [
  {
    name: 'abacus',
    hitUrl: (ns) => `https://abacus.jasoncameron.dev/hit/${encodeURIComponent(ns)}/visitors`,
    getUrl: (ns) => `https://abacus.jasoncameron.dev/get/${encodeURIComponent(ns)}/visitors`,
  },
  {
    name: 'countapi',
    hitUrl: (ns) => `https://countapi.mileshilliard.com/api/v1/hit/${encodeURIComponent(ns)}-visitors`,
    getUrl: (ns) => `https://countapi.mileshilliard.com/api/v1/get/${encodeURIComponent(ns)}-visitors`,
  },
];

// Deduplicates concurrent calls (e.g., React StrictMode double-mount in dev)
const inFlightByNamespace = new Map<string, Promise<number | null>>();

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Computes a stable, query-independent counter namespace for the current site:
 * - On GitHub Pages (`user.github.io/repo/...`), derives `tet-lixi-<user>-<repo>`
 *   so every shared ?n= link shares one clean production counter starting from 1.
 * - On custom domains, derives `tet-lixi-<hostname>`.
 * - On localhost / preview hosts, derives a separate preview namespace so local
 *   testing never pollutes the GitHub Pages production tally.
 */
export function resolveVisitorNamespace(loc: Location = window.location): string {
  const host = (loc.hostname || 'local').toLowerCase();
  const segments = (loc.pathname || '/')
    .split('/')
    .filter((s) => s.length > 0 && s.toLowerCase() !== 'index.html');

  if (host.endsWith('.github.io')) {
    const user = host.replace(/\.github\.io$/, '');
    const repo = segments[0] || 'site';
    return sanitizeSlug(`tet-lixi-${user}-${repo}`) || 'tet-lixi-gh-pages';
  }

  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
    return 'tet-lixi-card-local-dev';
  }

  return sanitizeSlug(`tet-lixi-${host}`) || 'tet-lixi-card';
}

function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore private browsing / storage quota restrictions
  }
}

function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage restrictions
  }
}

function parseCounterValue(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const raw = record.value ?? record.count;
  const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.floor(parsed);
}

interface CounterFetchResult {
  status: number;
  value: number | null;
}

async function fetchJsonCount(url: string): Promise<CounterFetchResult> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) {
      return { status: response.status, value: null };
    }
    const data: unknown = await response.json();
    return { status: response.status, value: parseCounterValue(data) };
  } catch {
    return { status: 0, value: null };
  }
}

async function queryProvider(
  provider: CounterProvider,
  namespace: string,
  shouldIncrement: boolean,
): Promise<number | null> {
  if (shouldIncrement) {
    const hit = await fetchJsonCount(provider.hitUrl(namespace));
    return hit.value;
  }

  const existing = await fetchJsonCount(provider.getUrl(namespace));
  if (existing.value !== null) return existing.value;

  // Only initialize a missing key on a genuine 404; never increment on timeout/network failure
  if (existing.status === 404) {
    const initialized = await fetchJsonCount(provider.hitUrl(namespace));
    return initialized.value;
  }

  return null;
}

export function getCachedVisitorCount(namespace: string = resolveVisitorNamespace()): number | null {
  const cached = safeLocalGet(`tet_lixi_visitors_cache_${namespace}`);
  if (!cached) return null;
  const num = Number(cached);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : null;
}

/**
 * Tracks a visitor once per browser session and returns the latest global count.
 * Falls back cleanly to a secondary free CORS counter, then to cached count, or
 * returns `null` if blocked offline/by strict privacy extensions.
 */
export function trackAndFetchVisitorCount(
  namespace: string = resolveVisitorNamespace(),
): Promise<number | null> {
  const existingPromise = inFlightByNamespace.get(namespace);
  if (existingPromise) return existingPromise;

  const sessionKey = `tet_lixi_visit_counted_${namespace}`;
  const cacheKey = `tet_lixi_visitors_cache_${namespace}`;
  const alreadyCountedThisSession = safeSessionGet(sessionKey) === '1';

  const request = (async (): Promise<number | null> => {
    for (const provider of PROVIDERS) {
      const value = await queryProvider(provider, namespace, !alreadyCountedThisSession);
      if (value !== null) {
        safeSessionSet(sessionKey, '1');
        safeLocalSet(cacheKey, String(value));
        return value;
      }
    }
    return getCachedVisitorCount(namespace);
  })();

  inFlightByNamespace.set(namespace, request);
  request.finally(() => {
    // Release after completion so future reloads in new sessions can refresh
    if (inFlightByNamespace.get(namespace) === request) {
      inFlightByNamespace.delete(namespace);
    }
  });

  return request;
}

export function formatVisitorCount(count: number): string {
  try {
    return new Intl.NumberFormat(undefined).format(count);
  } catch {
    return String(count);
  }
}
