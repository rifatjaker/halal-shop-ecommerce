// The storefront is hosted at the domain root; API requests use the backend origin.
export const BASE_URL = import.meta.env.BASE_URL || '/';
// basename for BrowserRouter (no trailing slash)
export const BASENAME = BASE_URL.replace(/\/$/, '');

// website/.env.production points the storefront at the shared backend.
export const API_BASE = import.meta.env.VITE_API_BASE || BASE_URL;

/** Prefix a root-absolute "/api/..." or "/media/..." path with the API base. */
export const apiUrl = (path) => {
  const p = String(path);
  if (/^https?:\/\//.test(p)) return p;          // already absolute
  return API_BASE.replace(/\/$/, '') + (p.startsWith('/') ? p : '/' + p);
};
