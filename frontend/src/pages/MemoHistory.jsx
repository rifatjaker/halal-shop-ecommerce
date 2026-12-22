import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { clearPosAuth, getPosAuth, posFetch } from '../posAuth';
import BranchBadge from '../components/BranchBadge';
import '../pos.css';

const yen = (n) => '¥' + Math.round(Number(n || 0)).toLocaleString('ja-JP');

function paymentLabel(method) {
  return method === 'cash' ? 'Cash' : method === 'card' ? 'Card' : String(method || 'Payment');
}

export default function MemoHistory() {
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
    <main className="min-h-screen bg-slate-100 p-4 font-jp text-slate-800">
      <div className="mx-auto max-w-5xl">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black">POS Memo History</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold text-slate-500">Find and reprint previous sales receipts</p>
              <BranchBadge branchName={auth?.branchName} />
            </div>
          </div>
          <button onClick={() => navigate('/pos')} className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white">Back to POS</button>
        </header>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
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

      {reprint && (
        <div className="print-area rcpt-paper px-4 pb-4 pt-5 text-slate-800" style={{ fontFamily: 'monospace, serif' }}>
          <div className="text-center text-sm font-bold tracking-widest">RECEIPT</div>
          <div className="mt-1 text-center text-[11px] text-slate-500">
            Nagoya Cravings Co., Ltd. · Tokyo, Japan
            <br />TEL 03-XXXX-XXXX · Reg. No. T1234567890123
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
