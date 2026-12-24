import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import ProductImg from '../components/ProductImg';
import { img } from '../data/mockData'; // logo path → deploy base
// Manager session = POS staff JWT (role manager/admin) — the same
// session the register and the manager dashboard use.
import { getPosAuth, clearPosAuth, posFetch } from '../posAuth';
import BranchBadge from '../components/BranchBadge';
import usePosDocumentTitle from '../usePosDocumentTitle';

/* ================================================================
 * PRODUCT RETURNS — customer brings goods back, manager refunds.
 *
 * A return is ALWAYS tied to an original sale (found by receipt
 * number, or picked from the recent-sales list when the customer
 * has no receipt). Only the units of that sale can come back, and
 * a unit can only be returned ONCE — the backend blocks a second
 * return of the same unit and restores the stock transactionally.
 *
 * DATA SOURCE (live PHP API, manager JWT):
 *   GET  /api/pos/returns/search?receipt=…  → sale + returnable units
 *   GET  /api/pos/sales/recent               → recent sales (no receipt?)
 *   POST /api/pos/returns                    → process the return
 *   GET  /api/pos/returns                    → recent returns (audit)
 * ================================================================ */

const yen = (n) => '¥' + Math.round(Number(n) || 0).toLocaleString('ja-JP');
const TAX_RATE = 0.1; // 10% consumption tax (tax-inclusive prices)

const REFUND_METHODS = [
  { id: 'cash', label: '💵 Cash' },
  { id: 'card', label: '💳 Card' },
  { id: 'emoney', label: '🎴 e-Money' },
  { id: 'qr', label: '📱 QR' },
  { id: 'store_credit', label: '🎫 Store credit' },
];

const PAY_LABELS = { cash: '💵 Cash', card: '💳 Card', emoney: '🎴 e-Money', qr: '📱 QR' };

const REASONS = [
  'Damaged / broken',
  'Wrong item received',
  'Expired / date issue',
  'Customer changed mind',
  'Quality complaint',
  'Duplicate purchase',
];

function useToast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3000);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg, setMsg];
}

/* route guard — manager/admin only; cashiers go back to the register */
export default function Returns() {
  usePosDocumentTitle();
  const staff = getPosAuth();
  if (!staff?.token) return <Navigate to="/pos/login" replace />;
  if (staff.role && staff.role !== 'manager' && staff.role !== 'admin') {
    return <Navigate to="/pos" replace />;
  }
  return <ReturnsInner />;
}

function ReturnsInner() {
  const nav = useNavigate();
  const staff = getPosAuth();
  const [toast, showToast] = useToast();

  /* ----- step 1: find the original sale ----- */
  const [receipt, setReceipt] = useState('');
  const [searching, setSearching] = useState(false);
  const [sale, setSale] = useState(null);   // the original sale header
  const [items, setItems] = useState([]);   // sale lines + returnable qty
  const [notFound, setNotFound] = useState(null);

  /* ----- step 2: pick what comes back ----- */
  const [qty, setQty] = useState({});        // { saleItemId: qty }
  const [reason, setReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null);    // { returnNo, totalRefunded, … }

  /* ----- recent sales (customer lost the receipt) ----- */
  const [recent, setRecent] = useState([]);
  const [showRecent, setShowRecent] = useState(false);

  const loadRecent = useCallback(async () => {
    try {
      const res = await posFetch('/api/pos/sales/recent?limit=12');
      const data = await res.json().catch(() => ({}));
      if (res.ok) setRecent(data.sales ?? []);
    } catch {
      /* the list is a convenience — a failure must not block the screen */
    }
  }, []);

  useEffect(() => { loadRecent(); }, [loadRecent]);

  const reset = () => {
    setSale(null);
    setItems([]);
    setQty({});
    setReason('');
    setRefundMethod('cash');
    setNotFound(null);
  };

  /* ----- look up a sale by receipt number ----- */
  const findSale = async (code) => {
    const c = String(code || receipt).trim();
    if (!c) return showToast('Type the receipt number from the customer');
    setSearching(true);
    setNotFound(null);
    try {
      const res = await posFetch(`/api/pos/returns/search?receipt=${encodeURIComponent(c)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSale(null);
        setItems([]);
        setNotFound(data.message || 'Sale not found');
        return;
      }
      setSale(data.sale);
      setItems(data.items ?? []);
      // start at 0 — the manager explicitly picks what comes back
      setQty({});
      setReason('');
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = '/pos/login';
        return;
      }
      showToast(e?.message || 'Cannot reach the server');
    } finally {
      setSearching(false);
    }
  };

  const maxFor = (id) => {
    const it = items.find((x) => x.sale_item_id === id);
    return it ? it.returnable_qty : 0;
  };

  const setQtyFor = (id, value) =>
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(Number(value) || 0, maxFor(id))) }));

  /* "return everything" — every unit of every line that is still returnable */
  const selectAll = () => {
    const all = {};
    items.forEach((it) => { if (it.returnable_qty > 0) all[it.sale_item_id] = it.returnable_qty; });
    setQty(all);
  };

  const clearAll = () => setQty({});

  /* ----- totals of the current selection ----- */
  const selected = useMemo(
    () =>
      items
        .map((it) => ({ ...it, retQty: Math.min(Number(qty[it.sale_item_id]) || 0, it.returnable_qty) }))
        .filter((it) => it.retQty > 0),
    [items, qty]
  );
  const refundTotal = selected.reduce((n, it) => n + it.retQty * it.unit_price, 0);
  const refundTax = Math.round(refundTotal - refundTotal / (1 + TAX_RATE));
  const refundCount = selected.reduce((n, it) => n + it.retQty, 0);

  /* ----- submit the return ----- */
  const submit = async () => {
    if (!sale) return showToast('Search a sale first');
    if (!selected.length) return showToast('Enter how many units the customer is returning');
    if (submitting) return;

    setSubmitting(true);
    try {
      const res = await posFetch('/api/pos/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          saleId: sale.id,
          items: selected.map((it) => ({ saleItemId: it.sale_item_id, qty: it.retQty })),
          reason: reason.trim(),
          refundMethod,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Return failed');
        // the sale changed under us → refresh what is still returnable
        if (res.status === 409) findSale(sale.receipt_no);
        return;
      }
      setDone({
        ...data,
        items: selected.map((it) => ({
          name: it.name,
          qty: it.retQty,
          unit_price: it.unit_price,
        })),
        receiptNo: sale.receipt_no,
      });
      setReceipt('');
      reset();
      loadRecent();
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = '/pos/login';
        return;
      }
      showToast(e?.message || 'Cannot reach the server');
    } finally {
      setSubmitting(false);
    }
  };

  const logout = () => {
    clearPosAuth();
    nav('/pos/login', { replace: true });
  };

  const fmtWhen = (ts) => {
    if (!ts) return '';
    const d = new Date(String(ts).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };

  /* ----- receipt print scope -----
   * pos.css only hides the app (so the receipt prints alone) while
   * <body> carries the "receipt-print" class. Toggle it with the
   * receipt modal so both the 🖨 button and Ctrl+P print the receipt
   * — and so OTHER print features (stock report) stay unaffected. */
  useEffect(() => {
    document.body.classList.toggle('receipt-print', !!done);
    return () => document.body.classList.remove('receipt-print');
  }, [done]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 font-jp text-slate-800">
      {/* ===== top bar ===== */}
      <header className="flex flex-wrap items-center gap-3 bg-slate-900 px-4 py-3 text-white">
        <img src={img('logo.png')} alt="Nagoya Cravings" title="Nagoya Cravings"
          className="h-10 w-10 shrink-0 rounded-full ring-1 ring-white/10" />
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-wide">{staff?.branchName || 'YUME GLOBAL LLC'}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-sky-400/40 bg-sky-400/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-sky-300 shadow-sm">
              Product returns
            </span>
            <BranchBadge branchName={staff?.branchCode} />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="rounded-md bg-white/10 px-3 py-1.5 text-xs">
            🧑‍💼 {staff?.name} ({staff?.role})
          </span>
          <button onClick={() => nav('/pos/dashboard')}
            className="rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white transition hover:bg-brand-dark">
            📊 Dashboard
          </button>
          <button onClick={logout}
            className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-red-400/50 hover:bg-slate-700 hover:text-red-300">
            ⏻ <span className="ml-1">Logout</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-4">
        {/* ===== step 1: find the sale ===== */}
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black text-slate-800">1️⃣ Find the original sale</h2>
          <p className="mt-1 text-[11px] font-bold text-slate-500">
            Ask the customer for the receipt number (e.g. <b>R-20260108-A1B2C3</b>).
            A return is only possible against a real sale.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              value={receipt}
              onChange={(e) => setReceipt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') findSale(); }}
              placeholder="Receipt number…"
              className="w-64 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
            />
            <button onClick={() => findSale()} disabled={searching}
              className="rounded-lg bg-brand px-5 py-2.5 text-sm font-black text-white transition hover:bg-brand-dark active:scale-95 disabled:opacity-50">
              {searching ? 'Searching…' : '🔍 Find sale'}
            </button>
            <button onClick={() => { setShowRecent((v) => !v); loadRecent(); }}
              className="rounded-lg border border-sky-600 bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:from-sky-700 hover:to-indigo-700 hover:shadow-md">
              🕒 Recent sales
            </button>
            {sale && (
              <button onClick={reset}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-500 transition hover:bg-red-400 hover:text-red-600">
                ✕ Clear
              </button>
            )}
          </div>

          {notFound && (
            <div className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-xs font-bold text-red-700 ring-1 ring-red-200">
              ⚠ {notFound} — check the number, or pick the sale from “Recent sales”.
            </div>
          )}

          {/* recent sales picker — for customers who lost the receipt */}
          {showRecent && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              {recent.length === 0 ? (
                <p className="px-4 py-3 text-xs font-bold text-slate-400">No sales recorded yet.</p>
              ) : (
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400">
                      <th className="px-3 py-2 font-bold">Receipt</th>
                      <th className="px-3 py-2 font-bold">When</th>
                      <th className="px-3 py-2 font-bold">Payment</th>
                      <th className="px-3 py-2 text-right font-bold">Total</th>
                      <th className="px-3 py-2 font-bold"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recent.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-700">{s.receipt_no}</td>
                        <td className="px-3 py-2 text-slate-500">{fmtWhen(s.created_at)}</td>
                        <td className="px-3 py-2 text-slate-500">{PAY_LABELS[s.payment_method] || s.payment_method}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">{yen(s.total)}</td>
                        <td className="px-3 py-2 text-right">
                          <button onClick={() => { setReceipt(s.receipt_no); findSale(s.receipt_no); }}
                            className="rounded-lg border border-slate-300 px-3 py-1 text-[11px] font-bold text-slate-600 transition hover:border-brand hover:text-brand">
                            Use
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>

        {/* ===== step 2: choose the items ===== */}
        {sale && (
          <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="text-sm font-black text-slate-800">2️⃣ Choose what the customer returns</h2>

            {/* sale summary */}
            <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Receipt', sale.receipt_no],
                ['Sold', fmtWhen(sale.created_at)],
                ['Payment', PAY_LABELS[sale.payment_method] || sale.payment_method],
                ['Original total', yen(sale.total)],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="text-[10px] font-black uppercase tracking-wide text-slate-400">{k}</div>
                  <div className="truncate text-xs font-bold text-slate-700">{v}</div>
                </div>
              ))}
            </div>

            {/* items */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wide text-slate-400">
                {items.length} line{items.length === 1 ? '' : 's'} on this receipt
              </span>
              <button onClick={selectAll}
                className="ml-auto rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-brand hover:text-brand">
                ↩️ Return everything
              </button>
              <button onClick={clearAll}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-red-400 hover:text-red-600">
                Clear selection
              </button>
            </div>

            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-3 font-bold">Product</th>
                    <th className="py-2 pr-3 font-bold">Barcode</th>
                    <th className="py-2 pr-3 text-right font-bold">Sold</th>
                    <th className="py-2 pr-3 text-right font-bold">Returned</th>
                    <th className="py-2 pr-3 text-right font-bold">Can return</th>
                    <th className="py-2 pr-3 text-right font-bold">Returning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => {
                    const max = it.returnable_qty;
                    return (
                      <tr key={it.sale_item_id} className={max === 0 ? 'bg-slate-50/70' : ''}>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                              <ProductImg product={{ ...it, emoji: '📦' }} className="h-full w-full object-contain" />
                            </div>
                            <div className="min-w-0">
                              <div className="max-w-[220px] truncate font-bold text-slate-700">{it.name}</div>
                              {it.name_jp && <div className="max-w-[220px] truncate text-[10px] text-slate-400">{it.name_jp}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{it.barcode || '—'}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{it.qty}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{it.returned_qty}</td>
                        <td className="py-2 pr-3 text-right">
                          <span className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${
                            max === 0 ? 'bg-slate-100 text-slate-400' : 'bg-emerald-100 text-emerald-700'}`}>
                            {max}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {max === 0 ? (
                            <span className="text-[11px] font-bold text-slate-400">fully returned</span>
                          ) : (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number" min="0" max={max} value={qty[it.sale_item_id] ?? ''}
                                placeholder="0"
                                onChange={(e) => setQtyFor(it.sale_item_id, e.target.value)}
                                className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-xs tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
                              />
                              <button onClick={() => setQtyFor(it.sale_item_id, max)}
                                title="Return all of this item"
                                className="rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-brand hover:text-brand">
                                ALL
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* reason + refund method + totals */}
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div>
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">Reason (optional)</span>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={255}
                    placeholder="Why is the customer returning it?"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
                  />
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {REASONS.map((r) => (
                    <button key={r} onClick={() => setReason(r)}
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
                        reason === r
                          ? 'border-brand bg-brand text-white'
                          : 'border-slate-300 bg-white text-slate-500 hover:border-brand hover:text-brand'}`}>
                      {r}
                    </button>
                  ))}
                </div>

                <label className="mt-3 block">
                  <span className="text-[11px] font-bold text-slate-500">Refund method</span>
                  <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30">
                    {REFUND_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* refund summary */}
              <div className="rounded-xl bg-slate-900 p-4 text-white">
                <div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Refund summary</div>
                <div className="mt-2 flex items-baseline justify-between text-sm">
                  <span className="text-slate-300">Items returned</span>
                  <span className="font-bold tabular-nums">{refundCount} pcs</span>
                </div>
                <div className="mt-1 flex items-baseline justify-between text-[11px] text-slate-400">
                  <span>incl. consumption tax 10%</span>
                  <span className="tabular-nums">{yen(refundTax)}</span>
                </div>
                <div className="mt-2 flex items-end justify-between border-t border-white/10 pt-2">
                  <span className="text-xs font-bold text-slate-300">TOTAL REFUND</span>
                  <span className="text-3xl font-black tabular-nums text-emerald-400">
                    {yen(refundTotal)}
                  </span>
                </div>
                <p className="mt-2 text-[10px] font-bold text-slate-500">
                  The returned units go back into the shop stock automatically.
                </p>
                <button onClick={submit} disabled={submitting || !selected.length}
                  className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-black tracking-widest text-white shadow-lg transition hover:bg-brand-dark active:scale-95 disabled:opacity-40">
                  {submitting ? 'PROCESSING…' : '↩️ PROCESS RETURN'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ===== recent returns (audit) ===== */}
        <RecentReturns />
      </main>

      <footer className="mt-auto border-t border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 px-5 py-4 text-slate-300">
        <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-3">
            <img src={img('logo.png')} alt="Nagoya Cravings" className="h-9 w-9 rounded-full ring-2 ring-emerald-400/30" />
            <div>
              <div className="text-sm font-black text-white">Yume Global LLC POS</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Product Returns</div>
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

      {/* ===== success receipt ===== */}
      {done && (
        <div
          className="rcpt-backdrop fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setDone(null)}
        >
          <div className="rcpt-pop w-[340px]" onClick={(e) => e.stopPropagation()}>
            {/* success banner */}
            <div className="rcpt-success rounded-t-xl px-4 pb-4 pt-5 text-center shadow-lg">
              <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-white/20 text-xl font-black">
                ↩
              </div>
              <div className="mt-1.5 text-[11px] font-bold tracking-[0.2em] opacity-90">
                RETURN COMPLETE · 返品完了
              </div>
              <div className="mt-1 text-3xl font-black tabular-nums">{yen(done.totalRefunded)}</div>
              <div className="text-[11px] opacity-85">
                {done.returnNo} · {done.items.reduce((n, it) => n + it.qty, 0)} items returned
              </div>
            </div>

            {/* receipt paper — print-area = the ONLY thing that prints
                (pos.css hides the whole app and shows .print-area) */}
            <div
              className="print-area rcpt-paper px-4 pb-4 pt-5 text-slate-800"
              style={{ fontFamily: 'monospace, serif' }}
            >
              <div className="text-center text-sm font-bold tracking-widest">RETURN RECEIPT</div>
              <div className="mt-1 text-center text-[11px] text-slate-500">
                Nagoya Cravings Co., Ltd. · Tokyo, Japan
              </div>
              <hr className="my-2 border-dashed border-slate-300" />
              <div className="text-[11px]">
                {done.returnNo} · {new Date().toLocaleString('en-GB')}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Original receipt: {done.receiptNo}</div>
              <div className="mt-1 text-[11px] text-slate-500">
                Refunded via: {REFUND_METHODS.find((m) => m.id === done.refundMethod)?.label || done.refundMethod}
              </div>
              <hr className="my-2 border-dashed border-slate-300" />
              <table className="w-full text-xs">
                <tbody>
                  {done.items.map((it, i) => (
                    <tr key={i}>
                      <td className="py-0.5">{it.name}</td>
                      <td className="text-right tabular-nums whitespace-nowrap">
                        {it.qty}×{yen(it.unit_price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <hr className="my-2 border-dashed border-slate-300" />
              <div className="flex justify-between text-sm font-bold">
                <span>REFUNDED</span>
                <span className="tabular-nums">{yen(done.totalRefunded)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>incl. consumption tax 10%</span>
                <span className="tabular-nums">{yen(done.taxRefunded)}</span>
              </div>
              <hr className="my-2 border-dashed border-slate-300" />
              <div className="text-center text-[10px] text-slate-400">
                Stock has been restored.
                <br />
                Thank you for shopping at Nagoya Cravings!
              </div>
            </div>
            <div className="rcpt-cut text-center">✂ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─</div>

            <div className="mt-3 flex gap-2">
              <button onClick={() => window.print()}
                className="flex-1 rounded-lg bg-slate-800 py-2.5 text-xs font-bold text-white shadow hover:bg-slate-700">
                🖨 Print
              </button>
              <button onClick={() => setDone(null)}
                className="flex-1 rounded-lg bg-brand py-2.5 text-xs font-bold text-white shadow hover:bg-brand-dark">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

/* ---------------- recent returns (audit list) ---------------- */
function RecentReturns() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await posFetch('/api/pos/returns?limit=20');
      const data = await res.json().catch(() => ({}));
      if (res.ok) setRows(data.returns ?? []);
    } catch {
      /* ignore — the list is informational */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const fmtWhen = (ts) => {
    if (!ts) return '';
    const d = new Date(String(ts).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleString('en-GB', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  };

  return (
    <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-black text-slate-800">🕒 Recent returns</h2>
        <button onClick={load}
          className="ml-auto rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-brand hover:text-brand">
          ⟳ Refresh
        </button>
      </div>

      {loading ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs font-bold text-slate-400">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs font-bold text-slate-400">
          No returns recorded yet.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
                <th className="py-2 pr-3 font-bold">Return no.</th>
                <th className="py-2 pr-3 font-bold">Receipt</th>
                <th className="py-2 pr-3 font-bold">When</th>
                <th className="py-2 pr-3 font-bold">By</th>
                <th className="py-2 pr-3 font-bold">Reason</th>
                <th className="py-2 pr-3 text-right font-bold">Units</th>
                <th className="py-2 pr-3 text-right font-bold">Refunded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 pr-3 font-mono text-[11px] font-bold text-slate-700">{r.return_no}</td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{r.receipt_no || '—'}</td>
                  <td className="py-2 pr-3 text-slate-500">{fmtWhen(r.created_at)}</td>
                  <td className="py-2 pr-3 text-slate-500">{r.staff_code || '—'}</td>
                  <td className="max-w-[160px] truncate py-2 pr-3 text-slate-500">{r.reason || '—'}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.qty_returned}</td>
                  <td className="py-2 pr-3 text-right font-bold tabular-nums">{yen(r.total_refunded)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
