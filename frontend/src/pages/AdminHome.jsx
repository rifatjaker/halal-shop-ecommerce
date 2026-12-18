import { useLocation } from 'react-router-dom';
import { getAdminAuth, clearAdminAuth } from '../adminAuth';
import { Navigate } from 'react-router-dom';
import { absolutePath } from '../lib/paths';

/* Ecommerce admin home — placeholder dashboard behind the SEPARATE
 * admin login. The admin panel (orders, products, stock sync) will be
 * built on this shell; backend uses POST /api/admin/* + JWT. */
export default function AdminHome() {
  const auth = getAdminAuth();
  if (!auth?.token) return <Navigate to="/admin/login" replace />;
  return (
    <div className="min-h-screen bg-slate-100 font-jp">
      <header className="flex items-center gap-3 px-5 py-3 text-white" style={{ background: 'var(--ink,#111827)' }}>
        <span className="text-2xl">🛍️</span>
        <strong className="text-sm">Nagoya Cravings 管理パネル</strong>
        <span className="ml-auto text-xs text-slate-300">
          👤 {auth.name}（{auth.role}）
        </span>
        <button
          onClick={() => {
            clearAdminAuth();
            location.href = absolutePath('/admin/login');
          }}
          className="rounded-md bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
        >
          ログアウト
        </button>
      </header>
      <main className="mx-auto max-w-5xl p-6">
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="text-4xl">🏗️</div>
          <h2 className="mt-2 font-bold text-slate-700">EC管理画面は次のフェーズで構築します</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            注文管理・商品管理・在庫同期（POS販売 → EC反映・売切れ表示）は、
            共有MySQLサーバー上にPHP8 API（ {`/api/admin/*`} + JWT）が整い次第、ここに追加されます。
          </p>
        </div>
      </main>
    </div>
  );
}
