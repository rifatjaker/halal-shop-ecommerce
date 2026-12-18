import { Navigate, useLocation } from 'react-router-dom';
import { getPosAuth, clearPosAuth } from '../posAuth';
import POS from './POS';

/* Route guard for the POS — requires POS staff login (separate from
 * the ecommerce admin login). Expired/invalid sessions are cleared. */
export default function RequirePOSAuth() {
  const loc = useLocation();
  const auth = getPosAuth();
  if (!auth?.token) {
    return <Navigate to="/pos/login" state={{ from: loc.pathname }} replace />;
  }
  // TODO backend: on 401 from any /api/pos/* call, call clearPosAuth()
  // and redirect here (wire it in the API client).
  if (auth.token === 'expired') clearPosAuth();
  if (auth.role === 'restaurant_staff') {
    return <Navigate to="/restaurant/dashboard" replace />;
  }
  return <POS />;
}
