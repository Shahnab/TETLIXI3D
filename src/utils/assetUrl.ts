/**
 * Resolves a static asset path in `public/` relative to Vite's configured `BASE_URL`.
 * Works seamlessly on both root domains (`/`) and GitHub Pages repository subpaths
 * (e.g. `https://<user>.github.io/<repo>/`) when Vite builds with `base: './'` or a subpath base.
 */
export function resolveAssetUrl(
  assetPath: string,
  baseUrl: string = import.meta.env?.BASE_URL ?? './',
): string {
  const normalizedPath = assetPath.replace(/^\/+/, '');
  if (!baseUrl || baseUrl === '.' || baseUrl === './') {
    return `./${normalizedPath}`;
  }
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}${normalizedPath}`;
}
