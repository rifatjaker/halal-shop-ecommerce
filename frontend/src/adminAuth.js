/* Ecommerce ADMIN panel auth (JWT session) — kept completely separate
 * from the POS staff login (different storage key, different backend
 * endpoint, different roles).
 *
 * Backend (PHP8): POST /api/admin/auth/login → audience "admin" JWT.
 */

const KEY = 'admin_auth';

export function getAdminAuth() {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAdminAuth(auth) {
  sessionStorage.setItem(KEY, JSON.stringify(auth));
}

export function clearAdminAuth() {
  sessionStorage.removeItem(KEY);
}
