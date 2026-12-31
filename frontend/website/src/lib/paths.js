// Path helpers for storefront routes deployed at the domain root.
import { BASENAME } from '../base';

// Prefix a route path so hard navigations work with the configured app base.
export const withBase = (path) => {
  if (!path) return BASENAME;
  const p = String(path).startsWith('/') ? path : '/' + path;
  return BASENAME + p;
};

// Absolute URL for a path (useful for redirects).
export const absolutePath = (path) => withBase(path);
