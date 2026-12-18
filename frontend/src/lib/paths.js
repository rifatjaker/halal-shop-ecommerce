// Path helpers for the SPA deployed under a sub-directory base.
import { BASENAME } from '../base';

// Prefix a route path (e.g. '/pos/login') with the deploy base so
// hard navigations (location.href) work under /NagoyaCravings/.
export const withBase = (path) => {
  if (!path) return BASENAME;
  const p = String(path).startsWith('/') ? path : '/' + path;
  return BASENAME + p;
};

// Absolute URL for a path (useful for redirects).
export const absolutePath = (path) => withBase(path);
