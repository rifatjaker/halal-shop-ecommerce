// Base path used by the SPA when deployed under a sub-directory
// (e.g. /NagoyaCravings/). Derived from Vite's base so builds
// under different bases stay correct.
export const BASE_URL = import.meta.env.BASE_URL || '/';
// basename for BrowserRouter (no trailing slash)
export const BASENAME = BASE_URL.replace(/\/$/, '');

// The PHP API lives in the SAME folder as the SPA by default (index.php
// + .htaccess sit next to index.html), so API/media URLs carry the deploy
// base: '/NagoyaCravings/' + 'api/pos/...'
//
// CROSS-DOMAIN DEPLOY (ecommerce phase): the storefront build runs on
// nagoyacravings.com while the API stays on soft.a2technologiesbd.com.
// For that build set VITE_API_BASE at build time:
//   VITE_API_BASE=https://soft.a2technologiesbd.com/NagoyaCravings/ npm run build
// (CORS_ORIGINS in the server .env already allows nagoyacravings.com.)
export const API_BASE = import.meta.env.VITE_API_BASE || BASE_URL;

/** Prefix a root-absolute "/api/..." or "/media/..." path with the API base. */
export const apiUrl = (path) => {
  const p = String(path);
  if (/^https?:\/\//.test(p)) return p;          // already absolute
  return API_BASE.replace(/\/$/, '') + (p.startsWith('/') ? p : '/' + p);
};
