/* ================================================================
 * POS staff auth (JWT session) — fully separate from the ecommerce
 * admin panel. Stored under its own storage keys so the two systems
 * never share a login state.
 *
 * Backend (PHP8) will issue two distinct JWTs:
 *   - POST /api/pos/auth/login   → audience "pos",   role: cashier/manager
 *   - POST /api/admin/auth/login → audience "admin", role: admin/staff
 * ================================================================ */

const KEY = 'pos_auth';

export function getPosAuth() {
  try {
    const raw = sessionStorage.getItem(KEY); // per-register tab session
    const auth = raw ? JSON.parse(raw) : null;
    // soft expiry check — a real 401 from the API also invalidates
    if (auth?.exp && Date.now() / 1000 > auth.exp) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return auth;
  } catch {
    return null;
  }
}

import { apiUrl } from './base';

/** fetch with the POS Bearer token attached; marks authFailed on 401.
 * "/api/..." paths are auto-prefixed with the deploy base
 * (e.g. /NagoyaCravings/api/...) so the app works under a sub-folder. */
export async function posFetch(url, options = {}) {
  const auth = getPosAuth();
  const res = await fetch(apiUrl(url), {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(auth?.token ? { Authorization: 'Bearer ' + auth.token } : {}),
    },
  });
  if (res.status === 401) {
    const err = new Error('Session expired');
    err.authFailed = true;
    throw err;
  }
  return res;
}

export function setPosAuth(auth) {
  sessionStorage.setItem(KEY, JSON.stringify(auth));
}

export function clearPosAuth() {
  sessionStorage.removeItem(KEY);
}

export function posAuthHeader() {
  const a = getPosAuth();
  return a?.token ? { Authorization: 'Bearer ' + a.token } : {};
}
