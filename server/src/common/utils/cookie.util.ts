export interface CrossSiteCookieOptions {
  secure: boolean;
  sameSite: 'none' | 'lax';
  /** Only set in production: cross-site cookies must be CHIPS-partitioned. */
  partitioned?: boolean;
  domain?: string;
  path: string;
}

/**
 * Shared attributes for every cookie the API sets (`Authentication`,
 * `Refresh`, `XSRF-TOKEN`).
 *
 * In production the client is served from a different site than the API
 * (e.g. Cloudflare Workers vs Heroku), so cookies are cross-site:
 * `SameSite=None; Secure; Partitioned` — without `Partitioned` Chrome
 * rejects the cookie as a foreign third-party cookie. Outside production
 * they stay plain `Lax` host cookies for localhost. The same options must
 * be passed to `clearCookie`, otherwise the browser keeps the original.
 */
export function getCookieOptions(
  isProd: boolean,
  cookieDomain?: string,
): CrossSiteCookieOptions {
  return {
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    ...(isProd && { partitioned: true }),
    ...(cookieDomain && { domain: cookieDomain }),
    path: '/',
  };
}
