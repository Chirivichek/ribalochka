import axios, { type AxiosInstance } from 'axios';

/**
 * CSRF token source for mutating requests.
 *
 * Same-origin setups read the XSRF-TOKEN cookie straight from
 * document.cookie. In production the game is cross-origin (frontend on
 * Cloudflare Workers, API on Heroku): the cookie belongs to the API
 * domain, so document.cookie on the frontend origin cannot see it and
 * the header would never be sent — every POST then fails the server's
 * double-submit check with 403. For that case the token is fetched once
 * from `GET /auth/csrf` (which sets/echoes the caller's cookie value)
 * and cached in memory for the page's lifetime.
 */
let cachedToken: string | null = null;
let tokenRequest: Promise<string | null> | null = null;

const readCookieToken = (): string | null => {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
};

const fetchCsrfToken = async (): Promise<string | null> => {
  try {
    const { data } = await axios.get<{ token: string | null }>(
      `${import.meta.env.VITE_API_URL}/auth/csrf`,
      { withCredentials: true },
    );
    cachedToken = data?.token ?? null;
    return cachedToken;
  } catch {
    return null;
  } finally {
    tokenRequest = null;
  }
};

/** Cookie first (same-origin), then the cached/fetched endpoint token. */
export const ensureXsrfToken = async (): Promise<string | null> => {
  const fromCookie = readCookieToken();
  if (fromCookie) {
    cachedToken = fromCookie;
    return fromCookie;
  }
  if (cachedToken) return cachedToken;

  tokenRequest ??= fetchCsrfToken();
  return tokenRequest;
};

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

const xsrfInterceptors = (axiosInstance: AxiosInstance) => {
  axiosInstance.interceptors.request.use(async (config) => {
    const method = (config.method ?? 'get').toLowerCase();
    if (!MUTATING_METHODS.has(method)) return config;

    // Public auth endpoints are exempt from the server's CSRF check:
    // never fetch a token for them (and never delay login behind it).
    if ((config.url ?? '').includes('/auth/')) return config;

    const token = await ensureXsrfToken();
    if (token) {
      config.headers['x-xsrf-token'] = token;
    }

    return config;
  });
};

export { xsrfInterceptors };
