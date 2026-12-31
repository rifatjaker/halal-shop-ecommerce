import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getPosAuth, setPosAuth } from '../posAuth';
import { apiUrl } from '../base';
import { img } from '../lib/images'; // logo path → deploy base

/* ================================================================
 * POS staff login — SEPARATE from the ecommerce admin panel login.
 *
 * ✅ LIVE: POST /api/pos/auth/login (PHP8 + MySQL 8, JWT HS256)
 *   body: { staffId, password }
 *   200 → { token, staff: { id, code, name, role }, expiresIn }
 *   401 → { message: "Wrong Staff ID or password (authentication failed)" }
 *   422 → { message: "Staff ID and password are required" }
 * The JWT (aud="pos", ttl 12h) is stored per register tab and sent
 * as Bearer on every /api/pos/* call. Audit rows land in
 * pos_login_audit with a jti for future revocation.
 * ================================================================ */

const destinationForRole = (role) => (
  role === 'restaurant_staff'
    ? '/restaurant/dashboard'
    : role === 'manager' || role === 'admin'
      ? '/pos/dashboard'
      : '/pos'
);

export default function POSLogin() {
  const nav = useNavigate();
  const loc = useLocation();
  const [existingAuth] = useState(() => getPosAuth());
  // remembered staff ID (localStorage) — pre-fills the field so cashiers
  // only type the password. "Remember" checkbox controls saving/removing.
  const REMEMBER_KEY = 'pos_remember_staff_id';
  const remembered = (() => {
    try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; }
  })();
  const [staffId, setStaffId] = useState(remembered);
  const [branchCode, setBranchCode] = useState('BRANCH-1');
  const [remember, setRemember] = useState(remembered !== '');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'YUME GLOBAL LLC POS';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(apiUrl('/api/pos/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: staffId.trim(),
          branchCode: branchCode.trim().toUpperCase(),
          password,
        }),
      });
      const data = await res.json();
      if (res.status === 200) {
        // save / remove the remembered ID depending on the checkbox
        try {
          if (remember) localStorage.setItem(REMEMBER_KEY, staffId.trim());
          else localStorage.removeItem(REMEMBER_KEY);
        } catch { /* storage unavailable — ignore */ }
        setPosAuth({
          staffId: data.staff.code,
          token: data.token, // real JWT — verified by /api/pos/auth/me
          name: data.staff.name,
          role: data.staff.role,
          branchId: data.staff.branchId,
          branchCode: data.staff.branchCode,
          branchName: data.staff.branchName,
          branchAddress: data.staff.branchAddress,
          branchPhone: data.staff.branchPhone,
          exp: Math.floor(Date.now() / 1000) + (data.expiresIn || 43200),
        });
        nav(loc.state?.from || destinationForRole(data.staff.role), { replace: true });
        return;
      }
      setErr(data.message || 'Login failed. Please try again.');
    } catch {
      // axios-style failure: backend down, network, or proxy error
      setErr('Cannot reach the register server. Is the backend running?');
    }
    setBusy(false);
  };

  if (existingAuth?.token) {
    return <Navigate to={loc.state?.from || destinationForRole(existingAuth.role)} replace />;
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-900 p-4 font-jp">
      <div className="w-full max-w-sm">
        <div className="text-center">
          {/* compact round badge logo — rounded-full clips its white corners
              so it sits cleanly on the dark login background */}
          <img src={img('logo.png')} alt="Nagoya Cravings"
            className="mx-auto h-16 w-16 rounded-full ring-1 ring-white/10" />
          <h1 className="mt-2 text-lg font-black tracking-widest text-white">
            YUME GLOBAL LLC POS
          </h1>
          <p className="mt-1 text-[11px] text-slate-400">
            In-store register · staff login
          </p>
        </div>

        <form
          onSubmit={submit}
          className="mt-6 space-y-3 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10"
        >
          {err && (
            <div className="rounded-lg bg-red-950/70 px-3 py-2 text-xs font-bold text-red-300">
              ⚠ {err}
            </div>
          )}
          <label className="block">
            <span className="text-[11px] font-bold text-slate-300">Branch code</span>
            <input
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
              autoComplete="organization"
              placeholder="BRANCH-1"
              className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2.5 font-mono-jp tracking-widest text-white outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-brand"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-300">Staff ID</span>
            <input
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              autoComplete="username"
              placeholder="TANAKA"
              className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2.5 font-mono-jp tracking-widest text-white outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-brand"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-300">Password</span>
            <div className="relative mt-1">
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="••••••"
                className="w-full rounded-lg bg-white/10 px-3 py-2.5 pr-11 text-white outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-brand"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                title={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
              >
                {showPw ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </label>
          {/* Remember staff ID — saved in localStorage, pre-fills next login */}
          <label className="flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span className="text-[11px] font-bold text-slate-300">
              Remember Staff ID{remembered && !remember ? '' : remembered ? ` (${remembered})` : ''}
            </span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-brand py-3 text-sm font-black tracking-widest text-white transition hover:bg-brand-dark active:scale-95 disabled:opacity-50"
          >
            {busy ? 'Signing in…' : 'Log in (open register)'}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-slate-400">
          © {new Date().getFullYear()} Yume Global LLC · Developed by{' '}
          <a
            href="https://a2technologiesbd.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-emerald-400 underline decoration-emerald-400/40 underline-offset-2 hover:text-emerald-300"
          >
            A2 Technologies
          </a>
        </p>
      </div>
    </div>
  );
}
