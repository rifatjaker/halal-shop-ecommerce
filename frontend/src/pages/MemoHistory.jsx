import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { clearPosAuth, getPosAuth, posFetch } from '../posAuth';
import BranchBadge from '../components/BranchBadge';
import { img } from '../data/mockData';
import usePosDocumentTitle from '../usePosDocumentTitle';
import '../pos.css';

const yen = (n) => '¥' + Math.round(Number(n || 0)).toLocaleString('ja-JP');

function paymentLabel(method) {
  return method === 'cash' ? 'Cash' : method === 'card' ? 'Card' : String(method || 'Payment');
}

export default function MemoHistory() {
  usePosDocumentTitle();
  const auth = getPosAuth();
  const navigate = useNavigate();
  const [period, setPeriod] = useState('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reprint, setReprint] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });

  const load = useCallback(async () => {
    if (period === 'custom' && (!from || !to)) {
      setSales([]);
      setPagination({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ period, limit: '20', page: String(page) });
      if (period === 'custom') {
        params.set('from', from);
        params.set('to', to);
      }
      if (query.trim()) params.set('q', query.trim());
      const res = await posFetch(`/api/pos/sales/history?${params}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not load memo history');
      setSales(data.sales || []);
      if (data.pagination) setPagination(data.pagination);
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        navigate('/pos/login', { replace: true });
        return;
      }
      setError(e.message || 'Could not load memo history');
    } finally {
      setLoading(false);
    }
  }, [from, navigate, page, period, query]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    setPage(1);
  }, [period, from, to, query]);

  useEffect(() => {
    if (!reprint) return undefined;
    document.body.classList.add('receipt-print');
    const timer = window.setTimeout(() => window.print(), 120);
    const afterPrint = () => setReprint(null);
    window.addEventListener('afterprint', afterPrint);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', afterPrint);
      document.body.classList.remove('receipt-print');
    };
  }, [reprint]);

  const printMemo = async (saleId) => {
    setPrinting(true);
    setError('');
    try {
      const res = await posFetch(`/api/pos/sales/history/${saleId}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not load memo');
      setReprint(data);
    } catch (e) {
      setError(e.message || 'Could not load memo');
    } finally {
      setPrinting(false);
    }
  };

  if (!auth?.token) return <Navigate to="/pos/login" replace />;
  if (auth.token === 'expired') {
    clearPosAuth();
    return <Navigate to="/pos/login" replace />;
  }
  if (auth.role === 'restaurant_staff') return <Navigate to="/restaurant/dashboard" replace />;

  return (
    <main className="flex min-h-screen flex-col bg-slate-100 px-4 pb-4 pt-0 font-jp text-slate-800">
      <div className="w-full flex-1">
        <header className="-mx-4 mb-5 flex flex-wrap items-center gap-3 rounded-none bg-slate-900 px-4 py-3 text-white shadow-lg">
          <img src={img('logo.png')} alt="Nagoya Cravings" className="h-10 w-10 shrink-0 rounded-full ring-1 ring-white/15" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-black tracking-wide">{auth?.branchName || 'YUME GLOBAL LLC'}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="rounded-md border border-sky-400/40 bg-sky-400/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-sky-300">
                POS Memo History
              </h1>
              <BranchBadge branchName={auth?.branchCode} />
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-slate-200">
              🧑‍💼 {auth?.name} ({auth?.role})
            </span>
            <button onClick={() => navigate('/pos/dashboard')}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white transition hover:bg-emerald-700">
              📊 Dashboard
            </button>
            <button onClick={() => { clearPosAuth(); navigate('/pos/login', { replace: true }); }}
              className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-red-400/50 hover:bg-slate-700 hover:text-red-300">
              ⏻ <span className="ml-1">Logout</span>
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-5xl">
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-3">
            <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-bold text-sky-800">
              Find and reprint previous sales receipts
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-[160px_1fr_auto]">
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="all">All dates</option>
              <option value="custom">Custom range</option>
            </select>
            <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="Receipt no. or staff"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button onClick={load} disabled={loading} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white disabled:opacity-50">Search</button>
          </div>
          {period === 'custom' && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="text-xs font-bold text-slate-600">From
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-xs font-bold text-slate-600">To
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2" />
              </label>
            </div>
          )}
          {error && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>}
        </section>

        <section className="mt-4 overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <div className="p-8 text-center text-sm font-bold text-slate-400">Loading…</div>
          ) : sales.length === 0 ? (
            <div className="p-8 text-center text-sm font-bold text-slate-400">No memos found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Date / time</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3"></th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold">{sale.receipt_no}</td>
                      <td className="px-4 py-3 text-xs">{new Date(sale.created_at).toLocaleString()}</td>
                      <td className="px-4 py-3">{paymentLabel(sale.payment_method)}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">{yen(sale.total)}</td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => printMemo(sale.id)} disabled={printing} className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">🖨 Reprint</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {!loading && pagination.total > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-xs font-bold text-slate-600 shadow-sm">
            <div>
              {(pagination.page - 1) * pagination.pageSize + 1}-{Math.min(pagination.page * pagination.pageSize, pagination.total)} of {pagination.total}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={pagination.page <= 1}
                className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">Previous</button>
              <span>Page {pagination.page} of {pagination.totalPages}</span>
              <button onClick={() => setPage((p) => p + 1)} disabled={pagination.page >= pagination.totalPages}
                className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
        </div>
      </div>

      <footer className="-mx-4 -mb-4 mt-6 border-t border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 px-5 py-4 text-slate-300">
        <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-3">
            <img src={img('logo.png')} alt="Nagoya Cravings" className="h-9 w-9 rounded-full ring-2 ring-emerald-400/30" />
            <div>
              <div className="text-sm font-black text-white">Yume Global LLC POS</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">POS Memo History</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] sm:justify-end">
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 font-bold text-emerald-300">● System online</span>
            <span className="text-slate-400">© {new Date().getFullYear()} Yume Global LLC</span>
            <span className="text-slate-600">•</span>
            <span>
              Developed by{' '}
              <a href="https://a2technologiesbd.com" target="_blank" rel="noopener noreferrer"
                className="font-black text-sky-300 underline decoration-sky-400/40 underline-offset-2 hover:text-sky-200">
                A2 Technologies
              </a>
            </span>
          </div>
        </div>
      </footer>

      {reprint && (
        <div className="print-area rcpt-paper px-4 pb-4 pt-5 text-slate-800" style={{ fontFamily: 'monospace, serif' }}>
          <div className="text-center">
            <img src={img('logo.png')} alt="Nagoya Cravings" className="mx-auto mb-1 h-16 w-16 rounded-full" />
          </div>
          <div className="text-center font-black tracking-wide" style={{ fontFamily: 'Arial, sans-serif', fontSize: '18pt', lineHeight: 1.1 }}>
            {auth?.branchName || 'Nagoya Cravings'}
          </div>
          <div className="mt-1 text-center text-[11px] text-slate-500">
            {auth?.branchAddress && <div>{auth.branchAddress}</div>}
            {auth?.branchPhone && <div>TEL {auth.branchPhone}</div>}
            <div>RECEIPT</div>
          </div>
          <hr className="my-2 border-dashed border-slate-300" />
          <div className="text-[11px]">{new Date(reprint.sale.created_at).toLocaleString('en-GB')} · {reprint.sale.receipt_no}</div>
          <div className="mt-2 text-[11px] text-slate-500">Tax-inclusive pricing (10%)</div>
          <table className="w-full text-xs">
            <tbody>
              {reprint.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-0.5">{item.name || item.name_jp}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{item.qty}×{yen(item.unit_price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <hr className="my-2 border-dashed border-slate-300" />
          <div className="flex justify-between text-xs"><span>Items</span><span className="tabular-nums">{reprint.items.reduce((n, i) => n + Number(i.qty), 0)} pcs</span></div>
          <div className="flex justify-between text-sm font-bold"><span>TOTAL (tax incl.)</span><span className="tabular-nums">{yen(reprint.sale.total)}</span></div>
          <div className="flex justify-between text-[11px] text-slate-500"><span>incl. consumption tax 10%</span><span className="tabular-nums">{yen(reprint.sale.tax_incl)}</span></div>
          {reprint.sale.payment_method === 'cash' && (
            <>
              <div className="mt-1 flex justify-between text-xs"><span>Paid (Cash)</span><span className="tabular-nums">{yen(reprint.sale.deposit)}</span></div>
              <div className="flex justify-between text-sm font-bold"><span>Change</span><span className="tabular-nums">{yen(reprint.sale.change_given)}</span></div>
            </>
          )}
          <hr className="my-2 border-dashed border-slate-300" />
          <div className="text-center text-[10px] text-slate-400">Thank you for shopping at Nagoya Cravings!<br />Please come again.</div>
        </div>
      )}
    </main>
  );
}
