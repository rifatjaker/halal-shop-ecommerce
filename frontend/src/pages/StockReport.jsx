import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
// Manager session = POS staff JWT (role manager/admin)
import { clearPosAuth, getPosAuth, posFetch } from '../posAuth';
import BranchBadge from '../components/BranchBadge';

/* ================================================================
 * STOCK REPORT — full inventory report for the manager.
 *
 * Opens as a FULL-SCREEN overlay (not a small centred box) so the
 * table gets the whole screen, and prints as a clean A4 document:
 * the app chrome is hidden and only the report is rendered.
 *
 * The print stylesheet is injected into <head> right before
 * window.print() and removed right after. That is deliberate:
 * pos.css sets a GLOBAL @page { size: 80mm auto } for the thermal
 * receipt printer, and since production ships one CSS bundle, that
 * rule would otherwise force this report onto an 80mm receipt roll.
 * Injecting an override keeps the receipt print path untouched.
 *
 * DATA SOURCE (live PHP API, manager JWT):
 *   GET /api/pos/stock-report → { summary, byCategory, items, … }
 * ================================================================ */

const yen = (n) => '¥' + Math.round(Number(n) || 0).toLocaleString('ja-JP');

const STATUS_LABEL = { out: 'Sold out', low: 'Low stock', ok: 'In stock' };

/* ------------------------------------------------------------------
 * Print stylesheet (A4 portrait) — injected only while printing.
 * ------------------------------------------------------------------ */
const PRINT_CSS = `
/* Page size — declared at the TOP LEVEL of this stylesheet (not inside
 * @media print) so it wins over the bundled pos.css "@page { size: 80mm auto }"
 * by document order: this file is injected after the bundle. */
@page { size: A4 portrait; margin: 12mm 10mm; }

@media print {
  html, body { width: 100% !important; max-width: 100% !important; overflow: visible !important; }

  /* hide the whole app + any sibling portal, keep only this report */
  body > *:not(.stock-portal) { display: none !important; }

  /* ⚠ pos.css hides EVERY element for the thermal-receipt print
   * ("body * { visibility: hidden !important }"). The stock report is
   * rendered outside #root (portal), so that global rule hides the whole
   * report too and the printout comes out BLANK. Force it back to visible. */
  .stock-portal, .stock-portal * { visibility: visible !important; }

  .stock-portal {
    position: static !important;
    width: 100% !important;
    height: auto !important;
    overflow: visible !important;
  }
  .stock-modal {
    position: static !important;
    inset: auto !important;
    display: block !important;
    width: 100% !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    overflow: visible !important;
    background: #fff !important;
    box-shadow: none !important;
    border-radius: 0 !important;
  }

  /* the report body must flow across pages, not sit in a scroll box */
  .stock-body {
    display: block !important;
    height: auto !important;
    max-height: none !important;
    overflow: visible !important;
    padding: 0 !important;
  }

  /* Print tables must fit the A4 page; screen-only horizontal scrollers
   * must not turn into a second print page/preview scrollbar. */
  .stock-body [class*="overflow-x-auto"] {
    overflow: visible !important;
  }
  .stock-table {
    width: 100% !important;
    min-width: 0 !important;
    table-layout: fixed !important;
  }
  .stock-table th,
  .stock-table td {
    overflow-wrap: anywhere !important;
    word-break: break-word !important;
  }
  .stock-category-table th:nth-child(1),
  .stock-category-table td:nth-child(1) { width: 25%; }
  .stock-category-table th:nth-child(2),
  .stock-category-table td:nth-child(2) { width: 15%; }
  .stock-category-table th:nth-child(3),
  .stock-category-table td:nth-child(3) { width: 15%; }
  .stock-category-table th:nth-child(4),
  .stock-category-table td:nth-child(4) { width: 21%; }
  .stock-category-table th:nth-child(5),
  .stock-category-table td:nth-child(5) { width: 12%; }
  .stock-category-table th:nth-child(6),
  .stock-category-table td:nth-child(6) { width: 12%; }
  .stock-item-table th:nth-child(1),
  .stock-item-table td:nth-child(1) { width: 0; }
  .stock-item-table th:nth-child(2),
  .stock-item-table td:nth-child(2) { width: 5%; }
  .stock-item-table th:nth-child(3),
  .stock-item-table td:nth-child(3) { width: 27%; }
  .stock-item-table th:nth-child(4),
  .stock-item-table td:nth-child(4) { width: 15%; }
  .stock-item-table th:nth-child(5),
  .stock-item-table td:nth-child(5) { width: 17%; }
  .stock-item-table th:nth-child(6),
  .stock-item-table td:nth-child(6) { width: 12%; }
  .stock-item-table th:nth-child(7),
  .stock-item-table td:nth-child(7) { width: 8%; }
  .stock-item-table th:nth-child(8),
  .stock-item-table td:nth-child(8) { width: 10%; }
  .stock-item-table th:nth-child(9),
  .stock-item-table td:nth-child(9) { width: 6%; }

  /* screen-only chrome */
  .stock-noprint { display: none !important; }

  /* report header becomes a printed title block */
  .stock-doc-head { border-bottom: 2px solid #000 !important; margin-bottom: 6mm !important; }
  .stock-doc-head .stock-brand { color: #000 !important; }

  /* summary cards → plain bordered boxes */
  .stock-summary { display: grid !important; grid-template-columns: repeat(3, 1fr) !important; gap: 3mm !important; }
  .stock-card {
    border: 1px solid #333 !important; background: #fff !important; color: #000 !important;
    box-shadow: none !important; border-radius: 0 !important; break-inside: avoid;
  }
  .stock-card .stock-card-value { color: #000 !important; }
  .stock-card .stock-card-label { color: #333 !important; }

  /* tables */
  .stock-table { font-size: 8.5pt !important; }
  .stock-table thead { display: table-header-group !important; }   /* repeat header on every page */
  /* Show totals at the end of the report, rather than repeating on every page. */
  .stock-table tfoot { display: table-row-group !important; }
  .stock-table tr    { break-inside: avoid; page-break-inside: avoid; }
  .stock-table th, .stock-table td { padding: 1.1mm 1.5mm !important; }
  .stock-table thead th {
    background: #e8e8e8 !important; color: #000 !important;
    border-bottom: 1px solid #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .stock-table tbody tr:nth-child(even) td { background: #f6f6f6 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .stock-table .stock-noprint-col { display: none !important; }
  .stock-item-table th:last-child,
  .stock-item-table td:last-child { display: none !important; }
  .stock-status { border: 1px solid #333 !important; border-radius: 0 !important; background: #fff !important; color: #000 !important; padding: 0 1mm !important; }

  .stock-print-foot { margin-top: 5mm !important; border-top: 1px solid #333 !important; padding-top: 2mm !important; font-size: 8pt !important; color: #000 !important; }
}
`;

/* inject the print CSS, print, then clean up */
function printReport() {
  const style = document.createElement('style');
  style.id = 'stock-report-print-css';
  style.textContent = PRINT_CSS;
  document.head.appendChild(style);

  const cleanup = () => {
    style.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  // safety net: some browsers skip afterprint
  setTimeout(cleanup, 3000);
}

/* ------------------------------------------------------------------
 * CSV export (Excel-friendly, UTF-8 BOM)
 * ------------------------------------------------------------------ */
function downloadCsv(items, stamp) {
  const head = ['No', 'Product', 'Japanese name', 'Category', 'Barcode', 'Price (JPY)', 'Stock', 'Stock value (JPY)', 'Status', 'Visible'];
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = items.map((it, i) => [
    i + 1, it.name, it.name_jp || '', it.category_name || '', it.barcode || '',
    it.price, it.stock, it.stock_value, STATUS_LABEL[it.status] || it.status,
    it.is_active ? 'yes' : 'no',
  ].map(esc).join(','));
  const csv = '\uFEFF' + [head.map(esc).join(','), ...rows].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `stock-report-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ==================================================================
 * Modal
 * ================================================================== */
export default function StockReportModal({ open, onClose }) {
  const staff = getPosAuth();
  const [data, setData] = useState(null);
  const [printedAt, setPrintedAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /* filters */
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [status, setStatus] = useState('all');
  const [showHidden, setShowHidden] = useState(true);
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posFetch('/api/pos/stock-report');
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(payload.message || 'Server returned an error');
        return;
      }
      setData(payload);
      // captured when the report is built, so the printed footer shows a
      // real timestamp without calling Date() during render
      setPrintedAt(
        new Date().toLocaleString('en-GB', {
          day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        })
      );
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = '/pos/login';
        return;
      }
      setError(e?.message || 'Cannot reach the server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  /* ESC closes the overlay */
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo(() => data?.items ?? [], [data]);

  /* category list for the filter */
  const categories = useMemo(() => {
    const seen = new Map();
    items.forEach((it) => {
      if (it.category_name && !seen.has(it.category_name)) seen.set(it.category_name, it.category);
    });
    return [...seen.entries()].map(([name, slug]) => ({ name, slug }));
  }, [items]);

  /* apply filters + sort */
  const view = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = items.filter((it) => {
      if (!showHidden && !it.is_active) return false;
      if (cat !== 'all' && it.category_name !== cat) return false;
      if (status !== 'all' && it.status !== status) return false;
      if (!q) return true;
      return (
        (it.name || '').toLowerCase().includes(q) ||
        (it.name_jp || '').toLowerCase().includes(q) ||
        (it.barcode || '').toLowerCase().includes(q) ||
        String(it.id) === q
      );
    });

    const dir = sort.dir === 'asc' ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const va = a[sort.key] ?? '';
      const vb = b[sort.key] ?? '';
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
    });
    return rows;
  }, [items, query, cat, status, showHidden, sort]);

  /* totals for the FILTERED view (what the printed report shows) */
  const viewTotals = useMemo(
    () => ({
      units: view.reduce((n, it) => n + it.stock, 0),
      value: view.reduce((n, it) => n + it.stock_value, 0),
      count: view.length,
    }),
    [view]
  );

  const sortBy = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' || key === 'category_name' ? 'asc' : 'desc' }));

  const th = (key, label, right) => (
    <th
      onClick={() => sortBy(key)}
      className={`cursor-pointer select-none px-2 py-2 font-bold transition-colors hover:text-brand ${right ? 'text-right' : ''} ${
        sort.key === key ? 'text-brand-dark' : ''}`}
    >
      {label}
      <span className="ml-0.5 text-[9px]">{sort.key === key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </th>
  );

  if (!open) return null;

  const s = data?.summary;
  const stamp = (data?.generatedAt || '').replace(/[: ]/g, '-').slice(0, 16);

  const content = (
    <div className="stock-portal">
      <div
        className="stock-modal fixed inset-0 z-[70] flex flex-col bg-slate-100 font-jp text-slate-800"
        role="dialog"
        aria-modal="true"
        aria-label="Stock report"
      >
        {/* ================= toolbar (screen only) ================= */}
        <header className="stock-noprint flex flex-wrap items-center gap-2 bg-slate-900 px-4 py-3 text-white">
          <div className="leading-tight">
            <div className="text-sm font-black tracking-wide">{staff?.branchName || 'YUME GLOBAL LLC'}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
              <span className="rounded-md border border-sky-400/40 bg-sky-400/15 px-2 py-1 font-black uppercase tracking-wider text-sky-300">📦 Stock Report</span>
              <BranchBadge branchName={staff?.branchCode} />
              <span>{data ? `${viewTotals.count} of ${items.length} products · generated ${data.generatedAt}` : 'Loading…'}</span>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button onClick={load} disabled={loading}
              className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-slate-700 disabled:opacity-50">
              ⟳ Refresh
            </button>
            <button onClick={() => downloadCsv(view, stamp)} disabled={!view.length}
              className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-emerald-400/40 hover:text-emerald-300 disabled:opacity-40">
              ⬇️ CSV
            </button>
            <button onClick={printReport} disabled={!view.length}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-black text-white transition hover:bg-brand-dark active:scale-95 disabled:opacity-40">
              🖨️ Print / PDF
            </button>
            <button onClick={onClose}
              className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-red-400/50 hover:bg-slate-700 hover:text-red-300">
              ✕ Close
            </button>
          </div>
        </header>

        {/* ================= filters (screen only) ================= */}
        <div className="stock-noprint flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name / Japanese / barcode…"
            className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
          <select value={cat} onChange={(e) => setCat(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-brand">
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.slug ?? c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-brand">
            <option value="all">All stock levels</option>
            <option value="out">🚫 Sold out only</option>
            <option value="low">⚠️ Low stock only</option>
            <option value="ok">✅ In stock only</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-600">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)}
              className="h-4 w-4 accent-emerald-500" />
            Include hidden products
          </label>
          {(query || cat !== 'all' || status !== 'all') && (
            <button onClick={() => { setQuery(''); setCat('all'); setStatus('all'); }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-500 transition hover:border-red-400 hover:text-red-600">
              Clear filters
            </button>
          )}
          <span className="ml-auto text-[11px] font-bold text-slate-500">
            Showing {viewTotals.count} products · {viewTotals.units} units · {yen(viewTotals.value)}
          </span>
        </div>

        {/* ================= report body ================= */}
        <div className="stock-body min-h-0 flex-1 overflow-y-auto p-4">
          {loading && (
            <div className="grid place-items-center py-24 text-slate-400">
              <div className="animate-pulse text-4xl">📦</div>
              <div className="mt-2 text-sm font-bold">Building the stock report…</div>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl bg-white p-8 text-center shadow">
              <div className="text-4xl">📡</div>
              <div className="mt-2 text-sm font-bold text-red-600">Could not build the report</div>
              <div className="mt-1 text-xs text-slate-500">{error}</div>
              <button onClick={load}
                className="mt-4 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
                ⟳ Retry
              </button>
            </div>
          )}

          {!loading && !error && s && (
            <>
              {/* ---- printed title block ---- */}
              <div className="stock-doc-head mb-4 flex flex-wrap items-end justify-between gap-2 border-b-2 border-slate-800 pb-2">
                <div>
                  <div className="stock-brand text-lg font-black text-slate-900">{staff?.branchName || 'YUME GLOBAL LLC'} — Stock Report</div>
                  <div className="text-[11px] font-bold text-slate-500">Branch code: {staff?.branchCode || '—'}</div>
                </div>
                <div className="text-right text-[11px] font-bold text-slate-500">
                  <div>Generated: {data.generatedAt}</div>
                  <div>Low-stock threshold: ≤ {data.lowStockAt} units</div>
                </div>
              </div>

              {/* ---- summary cards ---- */}
              <div className="stock-summary grid grid-cols-2 gap-3 lg:grid-cols-5">
                {[
                  { label: 'Products', value: s.totalItems, sub: `${s.activeItems} visible · ${s.hiddenItems} hidden`, cls: 'bg-white text-slate-800' },
                  { label: 'Units in stock', value: s.totalUnits, sub: `${s.categories} categories`, cls: 'bg-white text-slate-800' },
                  { label: 'Stock value (retail)', value: yen(s.totalValue), sub: 'stock × selling price', cls: 'bg-white text-slate-800' },
                  { label: 'Low stock', value: s.lowStock, sub: `≤ ${data.lowStockAt} units`, cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' },
                  { label: 'Sold out', value: s.outOfStock, sub: '0 units left', cls: 'bg-red-50 text-red-800 ring-1 ring-red-200' },
                ].map((c) => (
                  <div key={c.label} className={`stock-card rounded-2xl p-4 shadow-sm ${c.cls}`}>
                    <div className="stock-card-label text-[10px] font-black uppercase tracking-wide opacity-70">{c.label}</div>
                    <div className="stock-card-value mt-1 text-xl font-black tabular-nums">{c.value}</div>
                    <div className="mt-1 text-[10px] font-bold opacity-60">{c.sub}</div>
                  </div>
                ))}
              </div>

              {/* ---- category breakdown ---- */}
              <section className="mt-4">
                <h3 className="text-[11px] font-black uppercase tracking-wide text-slate-400">Breakdown by category</h3>
                <div className="mt-2 overflow-x-auto rounded-xl bg-white shadow-sm">
                  <table className="stock-table stock-category-table w-full min-w-[640px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                        <th className="px-3 py-2 font-bold">Category</th>
                        <th className="px-3 py-2 text-right font-bold">Products</th>
                        <th className="px-3 py-2 text-right font-bold">Units</th>
                        <th className="px-3 py-2 text-right font-bold">Stock value</th>
                        <th className="px-3 py-2 text-right font-bold">Low</th>
                        <th className="px-3 py-2 text-right font-bold">Out</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.byCategory.map((c) => (
                        <tr key={c.category} className="hover:bg-slate-50">
                          <td className="px-3 py-1.5 font-bold text-slate-700">{c.category}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{c.products}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{c.units}</td>
                          <td className="px-3 py-1.5 text-right font-bold tabular-nums">{yen(c.value)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-amber-700">{c.lowStock || ''}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-red-700">{c.outOfStock || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-800 bg-slate-50 font-black">
                      <tr>
                        <td className="px-3 py-2">TOTAL</td>
                        <td className="px-3 py-2 text-right tabular-nums">{viewTotals.count}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{viewTotals.units}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{yen(viewTotals.value)}</td>
                        <td className="px-3 py-2" />
                        <td className="px-3 py-2" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* ---- item list ---- */}
              <section className="mt-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-[11px] font-black uppercase tracking-wide text-slate-400">Stock list</h3>
                  <span className="text-[10px] font-bold text-slate-400">
                    (print it and tick the box while counting the shelf)
                  </span>
                </div>
                <div className="mt-2 overflow-x-auto rounded-xl bg-white shadow-sm">
                  <table className="stock-table stock-item-table w-full min-w-[820px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                        <th className="stock-noprint-col w-8 px-2 py-2 text-center font-bold">✓</th>
                        <th className="px-3 py-2 font-bold">#</th>
                        {th('name', 'Product')}
                        {th('category_name', 'Category')}
                        <th className="px-3 py-2 font-bold">Barcode</th>
                        {th('price', 'Price', true)}
                        {th('stock', 'Stock', true)}
                        {th('stock_value', 'Value', true)}
                        <th className="px-3 py-2 font-bold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {view.map((it, i) => (
                        <tr key={it.id}
                          className={it.status === 'out' ? 'bg-red-50/50' : it.status === 'low' ? 'bg-amber-50/40' : ''}>
                          <td className="stock-noprint-col px-2 py-1.5 text-center">
                            <input type="checkbox" className="h-3.5 w-3.5 accent-emerald-500" />
                          </td>
                          <td className="px-3 py-1.5 tabular-nums text-slate-400">{i + 1}</td>
                          <td className="px-3 py-1.5">
                            <div className="font-bold text-slate-700">{it.name}</div>
                            {it.name_jp && <div className="text-[10px] text-slate-400">{it.name_jp}</div>}
                            {!it.is_active && <div className="text-[10px] font-bold text-slate-400">(hidden from EC/POS)</div>}
                          </td>
                          <td className="px-3 py-1.5 text-slate-500">{it.category_name || '—'}</td>
                          <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500">{it.barcode || '—'}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{yen(it.price)}</td>
                          <td className="px-3 py-1.5 text-right">
                            <span className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${
                              it.stock <= 0 ? 'bg-red-100 text-red-700'
                              : it.stock <= data.lowStockAt ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-600'}`}>
                              {it.stock}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right font-bold tabular-nums">{yen(it.stock_value)}</td>
                          <td className="px-3 py-1.5">
                            <span className={`stock-status rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              it.status === 'out' ? 'bg-red-100 text-red-700'
                              : it.status === 'low' ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'}`}>
                              {STATUS_LABEL[it.status]}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {view.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-400">
                            No products match these filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-800 bg-slate-50 font-black">
                      <tr>
                        <td className="stock-noprint-col" />
                        <td className="px-3 py-2" />
                        <td className="px-3 py-2">TOTAL ({viewTotals.count} products)</td>
                        <td className="px-3 py-2" />
                        <td className="px-3 py-2" />
                        <td className="px-3 py-2" />
                        <td className="px-3 py-2 text-right tabular-nums">{viewTotals.units}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{yen(viewTotals.value)}</td>
                        <td className="px-3 py-2" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* ---- printed footer ---- */}
              <div className="stock-print-foot mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[10px] font-bold text-slate-400">
                <span>Nagoya Cravings · Stock report · printed {printedAt} · {viewTotals.count} products · {viewTotals.units} units · {yen(viewTotals.value)}</span>
                <span>Counted by: ______________________</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  /* portal → the report lives directly under <body>, so the print CSS
   * can hide the whole app with one rule and still show this report */
  return createPortal(content, document.body);
}
