import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { setAdminAuth } from '../adminAuth';

/* ================================================================
 * Ecommerce ADMIN PANEL login — deliberately a separate system from
 * the POS staff login (different users, different JWT audience).
 *
 * // TODO backend (PHP8): POST /api/admin/auth/login
 *   body: { email, password }
 *   200 → { token: "<JWT>", user: { id, name, role } }  (role: admin)
 * ================================================================ */

const ADMIN_USERS = [
  { email: 'admin@halalmart.jp', password: 'admin1234', name: 'EC管理者' },
];

export default function AdminLogin() {
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    await new Promise((r) => setTimeout(r, 400)); // mock API call
    const hit = ADMIN_USERS.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
    );
    if (!hit) {
      setBusy(false);
      return setErr('認証に失敗しました — メールアドレスかパスワードが違います');
    }
    setAdminAuth({
      token: 'mock.admin.jwt.' + hit.name, // TODO: real JWT from backend
      name: hit.name,
      role: 'admin',
    });
    nav(loc.state?.from || '/admin', { replace: true });
  };

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 p-4 font-jp">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <div className="text-5xl">🛍️</div>
          <h1 className="mt-2 text-lg font-black text-slate-800">Nagoya Cravings 管理パネル</h1>
          <p className="mt-1 text-[11px] text-slate-500">
            ECサイト（オンラインストア）管理者ログイン
          </p>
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
            <span className="text-[11px] font-bold text-slate-500">メールアドレス</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="admin@halalmart.jp"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-light)]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">パスワード</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-light)]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[var(--green)] py-3 text-sm font-black tracking-widest text-white transition hover:bg-[var(--green-dark)] active:scale-95 disabled:opacity-50"
          >
            {busy ? '認証中…' : '管理者ログイン'}
          </button>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            ℹ️ これはECサイト管理パネル用のログインです。
            店頭POS（レジスタッフ）のログインとは別アカウントです。
          </p>
        </form>
      </div>
    </div>
  );
}
