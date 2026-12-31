import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { setAdminAuth } from '../adminAuth';
import { apiUrl } from '../base';
import BrandLogo from '../components/BrandLogo';

/* ================================================================
 * Ecommerce ADMIN PANEL login — separate from POS staff auth.
 * ================================================================ */

export default function AdminLogin() {
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const response = await fetch(apiUrl('/api/admin/auth/login'), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error(`Login server returned an invalid response (${response.status})`);
      }
      if (!response.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : `Sign-in failed (${response.status})`
        );
      }
      if (
        typeof payload?.token !== 'string' ||
        !payload.token ||
        !payload.user ||
        typeof payload.user !== 'object' ||
        payload.user.role !== 'admin' ||
        typeof payload.user.name !== 'string' ||
        typeof payload.user.email !== 'string'
      ) {
        throw new Error('Login server returned an invalid admin session');
      }

      setAdminAuth({
        token: payload.token,
        name: payload.user.name,
        email: payload.user.email,
        role: payload.user.role,
      });
      nav(loc.state?.from || '/admin', { replace: true });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 p-4 font-jp">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <BrandLogo className="mx-auto h-14 w-14 object-contain" />
          <h1 className="mt-2 text-lg font-black text-slate-800">Nagoya Cravings E-commerce Admin Panel</h1>
          <p className="mt-1 text-[11px] text-slate-500">E-commerce site administration login</p>
        </div>

        <form
          onSubmit={submit}
          className="mt-6 space-y-3 rounded-2xl bg-white p-5 shadow-[var(--shadow-md)]"
        >
          {err && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 ring-1 ring-red-200">
              ⚠ {err}
            </div>
          )}
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Email address</span>
            <div className="relative mt-1">
              <svg className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20c.7-3.3 3.3-5 7-5s6.3 1.7 7 5" />
              </svg>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="admin@halalmart.jp"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
              />
            </div>
          </label>
          <div>
            <label htmlFor="admin-password" className="text-[11px] font-bold text-slate-500">Password</label>
            <div className="relative mt-1">
              <svg className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-light"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {showPassword ? (
                    <>
                      <path d="M3 3l18 18" />
                      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                      <path d="M9.9 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15.8 15.8 0 0 1-4 4.8" />
                      <path d="M6.6 6.6C3.8 8.2 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8" />
                    </>
                  ) : (
                    <>
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-sm font-black text-white shadow-md transition hover:-translate-y-0.5 hover:bg-brand-dark hover:shadow-lg active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
          >
            {busy ? 'Signing in…' : 'Sign in to Admin Panel'}
          </button>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            ℹ️ This is a login for the e-commerce site administration panel. This is a separate account from the login for in-store POS (cashier) staff.
          </p>
        </form>
        <p className="mt-4 text-center text-[11px] text-slate-500">
          Developed by <a className="font-bold text-brand hover:text-brand-dark" href="https://a2technologiesbd.com/" target="_blank" rel="noopener noreferrer">A2 Technologies</a>
        </p>
      </div>
    </div>
  );
}
