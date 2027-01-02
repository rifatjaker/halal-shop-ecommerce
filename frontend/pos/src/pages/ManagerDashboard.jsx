import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import ProductImg from '../components/ProductImg';
import { img } from '../lib/images'; // logo path → deploy base
import JsBarcode from 'jsbarcode'; // barcode label printing
// Stock report — full-screen overlay with its own A4 print stylesheet
import StockReportModal from './StockReport';
import UserManagement from '../components/UserManagement';
import BranchManagement from '../components/BranchManagement';
import HRManagement from '../components/HRManagement';
import HRAttendance from '../components/HRAttendance';
import BranchBadge from '../components/BranchBadge';
import usePosDocumentTitle from '../usePosDocumentTitle';
// Manager session = POS staff JWT (role manager/admin) — same login
// system as the register, but the landing page is this dashboard.
import { getPosAuth, clearPosAuth, posFetch } from '../posAuth';

/* ================================================================
 * Manager Dashboard — lands here after manager/staff-ID login.
 *
 * From this screen the manager can:
 *   - see today's stats + LOW STOCK / SOLD OUT alerts
 *   - add a new product (name, price, stock, barcode, photo…)
 *   - edit any product (change image, set barcode, restock…)
 *
 * DATA SOURCE (live PHP API, manager JWT):
 *   GET  /api/pos/dashboard            → stats + lowStock[]
 *   GET  /api/pos/categories           → category tabs
 *   GET  /api/pos/admin/products       → full catalog (incl. inactive)
 *   POST /api/pos/admin/products       → create
 *   POST /api/pos/admin/products/{id}  → update (partial)
 *   POST /api/pos/admin/media/upload   → product photo (5 MB max)
 * ================================================================ */

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');

const toLocalISODate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const startOfLocalDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const addLocalDays = (d, days) => {
  const next = startOfLocalDay(d);
  next.setDate(next.getDate() + days);
  return next;
};

const parseLocalISODate = (value) => {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(year, month - 1, day);
};

function useToast() {
  const [msg, setMsg] = useState(null);
  const t = useRef(null);
  const show = useCallback((m) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 2600);
  }, []);
  useEffect(() => () => clearTimeout(t.current), []);
  return [msg, show];
}

/* ---------------- shared data-table plumbing ----------------
 * Sorting + pagination + rows-per-page used by BOTH tables
 * (low-stock alerts and product management). Search filtering
 * happens in the component; the hook gets the filtered rows.
 * ================================================================= */
function useDataTable(rows, { defaultSort = ['id', 'desc'], defaultSize = 10 } = {}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultSize);
  const [sortKey, setSortKey] = useState(defaultSort[0]);
  const [sortDir, setSortDir] = useState(defaultSort[1]);

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = a[sortKey] ?? '';
      const vb = b[sortKey] ?? '';
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
    });
  }, [rows, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount); // shrink if the list got shorter
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const sortBy = (k) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(k);
      setSortDir(k === 'name' || k === 'category_name' ? 'asc' : 'desc');
    }
  };

  // window of up to 5 page numbers centered on the current page
  const pageWindow = useMemo(() => {
    const start = Math.max(1, Math.min(safePage - 2, pageCount - 4));
    const end = Math.min(pageCount, start + 4);
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i);
  }, [safePage, pageCount]);

  return {
    safePage,
    goto: setPage,
    reset: () => setPage(1),
    pageSize,
    setPageSize: (n) => { setPageSize(n); setPage(1); },
    sortKey,
    sortDir,
    sortBy,
    sorted,
    paged,
    pageCount,
    pageWindow,
  };
}

/* clickable sortable table header cell */
function SortTh({ dt, k, right, children }) {
  return (
    <th
      onClick={() => dt.sortBy(k)}
      className={`cursor-pointer select-none py-2 pr-3 font-bold transition-colors hover:text-brand ${
        right ? 'text-right' : ''} ${dt.sortKey === k ? 'text-brand-dark' : ''}`}
    >
      {children}
      <span className="ml-0.5">{dt.sortKey === k ? (dt.sortDir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </th>
  );
}

/* rows-per-page + pagination footer shared by both tables */
function TableFooter({ dt, emptyLabel = 'No results' }) {
  const total = dt.sorted.length;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
      <label className="flex items-center gap-2">
        Rows per page
        <select
          value={dt.pageSize}
          onChange={(e) => dt.setPageSize(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] outline-none focus:border-brand"
        >
          {[10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <span>
        {total
          ? `Showing ${(dt.safePage - 1) * dt.pageSize + 1}–${Math.min(dt.safePage * dt.pageSize, total)} of ${total}`
          : emptyLabel}
      </span>
      <div className="ml-auto flex items-center gap-1">
        <button onClick={() => dt.goto(1)} disabled={dt.safePage === 1}
          className="rounded-md border border-slate-300 px-2 py-1 font-bold disabled:opacity-40 hover:bg-slate-50"
          title="First page">«</button>
        <button onClick={() => dt.goto(dt.safePage - 1)} disabled={dt.safePage === 1}
          className="rounded-md border border-slate-300 px-2 py-1 font-bold disabled:opacity-40 hover:bg-slate-50"
          title="Previous page">‹</button>
        {dt.pageWindow.map((n) => (
          <button key={n} onClick={() => dt.goto(n)}
            className={`min-w-7 rounded-md border px-2 py-1 font-bold tabular-nums ${
              n === dt.safePage
                ? 'border-brand bg-brand text-white'
                : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
            {n}
          </button>
        ))}
        <button onClick={() => dt.goto(dt.safePage + 1)} disabled={dt.safePage === dt.pageCount}
          className="rounded-md border border-slate-300 px-2 py-1 font-bold disabled:opacity-40 hover:bg-slate-50"
          title="Next page">›</button>
        <button onClick={() => dt.goto(dt.pageCount)} disabled={dt.safePage === dt.pageCount}
          className="rounded-md border border-slate-300 px-2 py-1 font-bold disabled:opacity-40 hover:bg-slate-50"
          title="Last page">»</button>
      </div>
    </div>
  );
}

/* ---------------- collapsible section panel ----------------
 * Keeps the dashboard short — reports expand only when needed.
 * ================================================================= */
function Section({ refObj, icon, title, badge, open, onToggle, hint, children }) {
  return (
    <section ref={refObj} className="mt-4 scroll-mt-4 overflow-hidden rounded-2xl bg-white shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-slate-50"
      >
        <span className="text-sm font-black text-slate-800">
          {icon} {title}
        </span>
        {badge}
        <span className="ml-auto flex items-center gap-2">
          {hint && (
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-black tracking-wide text-slate-500 sm:inline">
              {hint}
            </span>
          )}
          <span
            className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-black transition-transform ${
              open ? 'rotate-180 bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}
          >
            ▼
          </span>
        </span>
      </button>
      {open && <div className="border-t border-slate-100 p-4">{children}</div>}
    </section>
  );
}

/* ---------------- barcode label printing ----------------
 * Symbology is picked automatically: 13-digit numeric codes are
 * rendered as EAN-13 (retail standard); anything else as Code 128
 * (internal codes — full printable ASCII).
 * ================================================================= */
const LABEL_SIZES = { '38x25': [38, 25], '50x25': [50, 25], '70x36': [70, 36] }; // mm
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function barcodeSvgHtml(code) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  try {
    if (/^\\d{13}$/.test(code)) {
      JsBarcode(svg, code, { format: 'EAN13', width: 1.6, height: 32, fontSize: 13, margin: 2 });
    } else {
      JsBarcode(svg, code, { format: 'CODE128', width: 1.5, height: 32, fontSize: 13, margin: 2 });
    }
  } catch {
    return null;
  }
  return svg.outerHTML;
}

function buildLabelPrintHtml(items, { w, h, a4, copies, withName, withPrice }) {
  const labels = [];
  items.forEach((p) => {
    for (let i = 0; i < copies; i++) {
      labels.push(
        `<div class="lbl">` +
        (withName ? `<div class="nm">${escHtml(p.name)}</div>` : '') +
        p.barcodeSvg +
        (withPrice ? `<div class="pr">¥${Number(p.price).toLocaleString('ja-JP')}</div>` : '') +
        `</div>`
      );
    }
  });

  /* exact-fit pagination — labels are chunked into pages of the exact
   * grid that fits A4, so a label is NEVER sliced across a page break.
   * A4 portrait content area: 210-16 = 194mm wide, 297-16 = 281mm tall. */
  let body;
  if (a4) {
    const GAP = 2;
    const perRow = Math.max(1, Math.floor((194 + GAP) / (w + GAP)));
    const rows = Math.max(1, Math.floor((281 + GAP) / (h + GAP)));
    const perPage = perRow * rows;
    const chunks = [];
    for (let i = 0; i < labels.length; i += perPage) chunks.push(labels.slice(i, i + perPage));
    body = chunks.map((c) => `<div class="page">${c.join('')}</div>`).join('');
  } else {
    // thermal roll: continuous flow, just prevent cutting a single label
    body = labels.join('');
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Barcode labels</title><style>
    @page { size: ${a4 ? 'A4 portrait' : '80mm auto'}; margin: ${a4 ? '8mm' : '3mm'}; }
    html, body { margin: 0; padding: 0; font-family: 'Hiragino Sans', 'Noto Sans JP', Arial, sans-serif; }
    ${a4 ? '' : 'body { width: 72mm; }'}
    .page { display: flex; flex-wrap: wrap; gap: 2mm; align-content: flex-start; }
    .page:not(:last-child) { page-break-after: always; break-after: page; }
    .lbl { box-sizing: border-box; width: ${w}mm; height: ${h}mm; padding: 1mm 1.2mm;
           display: flex; flex-direction: column; align-items: center; justify-content: center;
           overflow: hidden; break-inside: avoid; page-break-inside: avoid;
           ${a4 ? 'outline: 0.2mm dotted #bbb;' : 'margin-bottom: 1mm;'} }
    .nm { font-size: 2.4mm; font-weight: 700; line-height: 1.15; max-height: 3mm; overflow: hidden;
          text-align: center; width: 100%; white-space: nowrap; text-overflow: ellipsis; }
    .pr { font-size: 2.6mm; font-weight: 900; line-height: 1.1; }
    .lbl svg { max-width: 96%; height: auto; display: block; }
  </style></head><body>${body}</body></html>`;
}

/* ---------------- restock modal ---------------- */

function RestockModal({ product, onClose, onSaved }) {
  const [quantity, setQuantity] = useState('');
  const [barcodes, setBarcodes] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const existingCodes = [...new Set([
    product.barcode,
    ...(product.manufacturer_barcodes || []),
  ].filter(Boolean))];

  const submit = async (e) => {
    e.preventDefault();
    const qty = parseInt(quantity, 10) || 0;
    if (qty <= 0) {
      setErr('Restock quantity must be greater than zero');
      return;
    }
    const newCodes = [...new Set(
      barcodes.split(/[\n,]+/)
        .map((code) => code.trim())
        .filter(Boolean)
    )];
    setBusy(true);
    setErr(null);
    try {
      const res = await posFetch(`/api/pos/admin/products/${product.id}/restock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quantity: qty,
          manufacturer_barcodes: newCodes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.message || 'Restock failed');
        setBusy(false);
        return;
      }
      onSaved(data.product, qty, data.added_barcodes || 0);
    } catch (e2) {
      setErr(e2?.authFailed ? 'Session expired' : 'Cannot reach the server');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 font-jp">
      <form onSubmit={submit}
        className="my-6 w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black text-slate-800">📦 Restock: {product.name}</h3>
          <button type="button" onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100">
            ✕
          </button>
        </div>
        <div className="mt-2 text-xs text-slate-500">
          Current stock: <b className="text-slate-700">{product.stock}</b>
        </div>
        {err && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">⚠ {err}</div>
        )}
        <label className="mt-4 block">
          <span className="text-[11px] font-bold text-slate-500">Arrived quantity *</span>
          <input required type="number" min="1" value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="e.g. 100"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
        </label>
        <label className="mt-3 block">
          <span className="text-[11px] font-bold text-slate-500">
            Manufacturer barcode (printed on packet)
          </span>
          <textarea value={barcodes} onChange={(e) => setBarcodes(e.target.value)}
            rows={6} placeholder={'8901234567001\n8901234567002\n8901234567003'}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          <span className="mt-1 block rounded-lg bg-amber-50 px-2 py-1.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
            Use this when Multiple different packet barcodes belong to the same product. One barcode per line or comma-separated.
          </span>
        </label>
        {existingCodes.length > 0 && (
          <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
            <b>{existingCodes.length} existing barcode{existingCodes.length === 1 ? '' : 's'}:</b>{' '}
            <span className="font-mono">{existingCodes.slice(0, 8).join(', ')}</span>
            {existingCodes.length > 8 ? ` +${existingCodes.length - 8} more` : ''}
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">
            Cancel
          </button>
          <button type="submit" disabled={busy}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-black text-white disabled:opacity-60">
            {busy ? 'Restocking…' : 'Restock product'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- product add/edit modal ---------------- */

function ProductForm({ initial, categories, onClose, onSaved }) {
  const editing = Boolean(initial?.id);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  const [f, setF] = useState({
    name: initial?.name || '',
    name_jp: initial?.name_jp || '',
    category_id: initial?.category_id || '',
    brand: initial?.brand || '',
    weight: initial?.weight || '',
    price_excl: initial?.price_excl != null
      ? initial.price_excl
      : initial?.price != null
        ? Math.round(Number(initial.price) / (1 + (Number(initial?.tax_percent ?? 10) / 100)))
        : '',
    tax_percent: initial?.tax_percent ?? 10,
    price: initial?.price ?? '',
    old_price: initial?.old_price ?? '',
    stock: initial?.stock ?? 0,
    barcode: initial?.barcode || '',
    manufacturer_barcodes: (initial?.manufacturer_barcodes || [])
      .filter((code) => code !== initial?.barcode)
      .join('\n'),
    image: initial?.image || '',
    is_new: !!initial?.is_new,
    is_popular: !!initial?.is_popular,
    is_ramadan: !!initial?.is_ramadan,
    is_mini_slider: !!initial?.is_mini_slider,
    is_active: initial?.id ? !!initial?.is_active : true,
  });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const nameRef = useRef(null);
  const modalRef = useRef(null);
  const duplicateName = err === 'A product with this name already exists';
  const set = (k) => (e) =>
    setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setTaxPrice = (k) => (e) => {
    const value = e.target.value;
    setF((p) => {
      const next = { ...p, [k]: value };
      const priceExcl = Number(next.price_excl);
      const taxPercent = Number(next.tax_percent);
      next.price = next.price_excl === '' || !Number.isFinite(priceExcl)
        ? ''
        : String(Math.round(priceExcl * (1 + (Number.isFinite(taxPercent) ? taxPercent : 0) / 100)));
      return next;
    });
  };
  // image changed since the modal opened (shows the "will replace" note)
  const imageDirty = f.image !== (initial?.image || '');

  const uploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await posFetch('/api/pos/admin/media/upload?type=products', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) setErr(data.message || 'Image upload failed');
      else setF((p) => ({ ...p, image: data.url }));
    } catch (e2) {
      setErr(e2?.authFailed ? 'Session expired' : 'Cannot reach the server for upload');
    }
    setUploading(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const payload = {
      name: f.name,
      name_jp: f.name_jp,
      category_id: f.category_id || null,
      brand: f.brand,
      weight: f.weight,
      price: f.price,
      price_excl: f.price_excl,
      tax_percent: f.tax_percent,
      old_price: f.old_price === '' ? null : f.old_price,
      stock: f.stock,
      barcode: f.barcode,
      manufacturer_barcodes: f.manufacturer_barcodes
        .split(/[\n,]+/)
        .map((code) => code.trim())
        .filter(Boolean),
      image: f.image,
      is_new: f.is_new,
      is_popular: f.is_popular,
      is_ramadan: f.is_ramadan,
      is_mini_slider: f.is_mini_slider,
      is_active: f.is_active,
    };
    try {
      const res = await posFetch(
        editing ? `/api/pos/admin/products/${initial.id}` : '/api/pos/admin/products',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      );
      const data = await res.json();
      if (!res.ok) {
        setErr(data.message || (res.status === 409 ? 'Barcode already used by another product' : 'Save failed'));
        setBusy(false);
        requestAnimationFrame(() => {
          const modal = modalRef.current;
          if (!modal) return;
          modal.scrollTo({ top: 0, behavior: 'smooth' });
          setTimeout(() => {
            if (modal.scrollTop > 0) modal.scrollTo({ top: 0, behavior: 'auto' });
          }, 450);
        });
        if (data.message === 'A product with this name already exists') {
          setTimeout(() => nameRef.current?.focus(), 0);
        }
        return;
      }
      onSaved(data.product);
    } catch {
      setErr('Cannot reach the server. Is the backend running?');
      setBusy(false);
    }
  };

  return (
    <div ref={modalRef}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 font-jp">
      <form
        onSubmit={submit}
        className="my-6 w-full max-w-5xl rounded-2xl bg-white p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black text-slate-800">
            {editing ? `✏️ Edit product #${initial.id}` : '➕ Add new product'}
          </h3>
          <button type="button" onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            ✕
          </button>
        </div>

        {err && !duplicateName && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">⚠ {err}</div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block sm:col-span-3">
            <span className="text-[11px] font-bold text-slate-500">Product name *</span>
            <input ref={nameRef} required value={f.name}
              onChange={(e) => {
                set('name')(e);
                if (duplicateName) setErr(null);
              }}
              maxLength={160} aria-invalid={duplicateName}
              aria-describedby={duplicateName ? 'product-name-error' : undefined}
              className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none ${
                duplicateName
                  ? 'border-red-500 bg-red-50 text-red-900 ring-2 ring-red-200 focus:border-red-600 focus:ring-red-300'
                  : 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
              }`} />
            {duplicateName && (
              <div id="product-name-error"
                className="mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                ⚠ This product name already exists. Use a different name or edit the existing product.
              </div>
            )}
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Japanese name (日本語名)</span>
            <input value={f.name_jp} onChange={set('name_jp')} maxLength={160}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Category</span>
            <select value={f.category_id} onChange={set('category_id')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30">
              <option value="">— none —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Price (¥, tax exclude.) *</span>
            <input required type="number" min="0" step="0.01" value={f.price_excl} onChange={setTaxPrice('price_excl')}
              className="mt-1 w-full rounded-lg border border-red-400 px-3 py-2 text-sm tabular-nums outline-none focus:border-red-600 focus:ring-2 focus:ring-red-200" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Tax % *</span>
            <div className="mt-1 flex rounded-lg border border-red-400 focus-within:border-red-600 focus-within:ring-2 focus-within:ring-red-200">
              <input required type="number" min="0" max="100" step="0.01" value={f.tax_percent} onChange={setTaxPrice('tax_percent')}
                className="min-w-0 flex-1 rounded-l-lg px-3 py-2 text-sm tabular-nums outline-none" />
              <span className="grid place-items-center border-l border-red-300 px-3 text-sm font-bold text-slate-500">%</span>
            </div>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Price (¥, tax incl.) *</span>
            <input required readOnly type="number" min="0" value={f.price}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm tabular-nums outline-none" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Old price (¥, optional — sale tag)</span>
            <input type="number" min="0" value={f.old_price} onChange={set('old_price')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Stock quantity</span>
            <input type="number" min="0" value={f.stock} onChange={set('stock')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Manufacturer barcode (printed on packet)</span>
            <input value={f.barcode} onChange={set('barcode')} maxLength={48}
              placeholder="Scan or type the existing packet barcode"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          </label>
          <label className="block sm:col-span-3">
            <span className="text-[11px] font-bold text-slate-500">Additional manufacturer barcodes (one per line)</span>
            <textarea value={f.manufacturer_barcodes} onChange={set('manufacturer_barcodes')}
              rows={4} placeholder={'8901234567001\n8901234567002\n8901234567003'}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
            <span className="mt-1 block text-[10px] text-slate-400">
              Use this when Multiple different packet barcodes belong to the same product. One barcode per line or comma-separated.
            </span>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Brand</span>
            <input value={f.brand} onChange={set('brand')} maxLength={80}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Weight / size</span>
            <input value={f.weight} onChange={set('weight')} maxLength={80} placeholder="e.g. 200g"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
          </label>

          {/* image picker */}
          <div className="sm:col-span-3">
            <span className="text-[11px] font-bold text-slate-500">Product photo (JPEG / PNG / WebP / GIF · max 5 MB)</span>
            <div className="mt-1 flex items-center gap-2">
              <label className="inline-block cursor-pointer rounded-lg bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-dark">
                {uploading ? 'Uploading…' : '📁 Choose image'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={uploadImage} className="hidden" disabled={uploading} />
              </label>
              {f.image && (
                <button type="button"
                  onClick={() => setF((p) => ({ ...p, image: '' }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-50">
                  Remove
                </button>
              )}
              {uploading && <span className="text-[11px] font-bold text-slate-400">⏳ uploading…</span>}
            </div>
          </div>

          {/* image preview — when editing, shows the EXISTING photo
              (img() adds the deploy base to /media/... so it loads
              both in dev and under the /NagoyaCravings/ sub-folder) */}
          <div className="sm:col-span-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-[11px] font-bold text-slate-500">
              {editing ? '📷 Existing image preview' : '📷 Image preview'}
              {f.image && editing && !imageDirty && ' (current)'}
            </span>
            <div className="mt-2 grid h-40 w-full place-items-center overflow-hidden rounded-lg bg-white ring-1 ring-slate-100">
              {f.image ? (
                <ProductImg
                  product={{ image: f.image, name: f.name || 'product', emoji: '🖼️' }}
                  className="max-h-36 w-full object-contain p-2"
                />
              ) : (
                <div className="text-center text-slate-400">
                  <div className="text-3xl">🖼️</div>
                  <div className="mt-1 text-[11px] font-bold">No image yet — choose a photo above</div>
                </div>
              )}
            </div>
            {editing && imageDirty && f.image && (
              <p className="mt-2 text-[11px] font-bold text-amber-600">↑ New image will replace the current one after saving</p>
            )}
          </div>

          {/* flags */}
          <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
            {[
              ['is_new', '🆕 New'],
              ['is_popular', '⭐ Popular'],
              ['is_ramadan', '🌙 Ramadan'],
              ['is_mini_slider', '🖼️ Website mini slider'],
              ['is_active', 'Active (visible on EC + POS)'],
            ].map(([k, label]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-600">
                <input type="checkbox" checked={f[k]} onChange={set(k)} className="h-4 w-4 accent-emerald-500" />
                {label}
              </label>
            ))}
          </div>
          <p className="sm:col-span-3 -mt-2 text-[10px] font-bold text-black">
            The website mini slider shows only the first 5 active products with this checkbox enabled.
          </p>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          <button type="submit" disabled={busy || uploading}
            className="rounded-xl bg-brand px-6 py-2.5 text-sm font-black text-white transition hover:bg-brand-dark active:scale-95 disabled:opacity-50">
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Add product'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- main dashboard ---------------- */

/* route guard wrapper — POS session required; cashiers go to the
 * register. Kept separate so the inner component can call hooks
 * unconditionally (rules-of-hooks). */
export default function ManagerDashboard() {
  const staff = getPosAuth();
  if (!staff?.token) return <Navigate to="/pos/login" replace />;
  if (staff.role && staff.role !== 'manager' && staff.role !== 'admin') {
    return <Navigate to="/pos" replace />;
  }
  return <DashboardInner />;
}

function DashboardInner() {
  const nav = useNavigate();
  const staff = getPosAuth();
  usePosDocumentTitle();
  const [toast, showToast] = useToast();

  const [stats, setStats] = useState(null);
  const [restaurantStats, setRestaurantStats] = useState(null);
  const [lowStockAt, setLowStockAt] = useState(10);
  const [lowStock, setLowStock] = useState([]);
  // monitoring report: today's sales by payment method + 7-day trend
  const [salesReport, setSalesReport] = useState({ byPayment: [], week: [] });
  const today = startOfLocalDay(new Date());
  const [salesRange, setSalesRange] = useState({
    key: '7days',
    label: 'Last 7 days',
    start: toLocalISODate(addLocalDays(today, -6)),
    end: toLocalISODate(today),
  });
  const [customOpen, setCustomOpen] = useState(false);
  const [customDates, setCustomDates] = useState({
    start: toLocalISODate(today),
    end: toLocalISODate(today),
  });
  const [salesLoading, setSalesLoading] = useState(false);

  // collapsible sections — default all closed so the dashboard lands short
  const [open, setOpen] = useState({ low: false, products: false, sales: false, labels: false });
  const lowRef = useRef(null);
  const prodRef = useRef(null);
  const salesRef = useRef(null);
  const labelsRef = useRef(null);
  const toggleSection = (key, refObj) => {
    setOpen((o) => {
      const next = { ...o, [key]: !o[key] };
      // open → smooth-scroll the panel into view
      if (next[key]) setTimeout(() => refObj?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      return next;
    });
  };
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  // low-stock table has its own search box (its datatable lives below)
  const [lsQuery, setLsQuery] = useState('');
  const [formTarget, setFormTarget] = useState(null); // null | 'new' | product
  const [restockTarget, setRestockTarget] = useState(null); // product
  const [lastEditedProductId, setLastEditedProductId] = useState(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [stockReport, setStockReport] = useState(false); // stock report overlay
  const [userManagement, setUserManagement] = useState(false);
  const [branchManagement, setBranchManagement] = useState(false);
  const [hrManagement, setHRManagement] = useState(false);
  const [hrAttendance, setHRAttendance] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const [dRes, cRes, pRes, rRes] = await Promise.all([
        posFetch('/api/pos/dashboard'),
        posFetch('/api/pos/categories'),
        posFetch('/api/pos/admin/products'),
        posFetch('/api/restaurant/dashboard').catch(() => null),
      ]);
      if (!dRes.ok || !cRes.ok || !pRes.ok) throw new Error('Server returned an error');
      const d = await dRes.json();
      const c = await cRes.json();
      const p = await pRes.json();
      if (rRes?.ok) setRestaurantStats(await rRes.json());
      else setRestaurantStats(null);
      setStats(d.stats);
      setLowStockAt(d.lowStockAt ?? 10);
      setLowStock(d.lowStock ?? []);
      setSalesReport({ byPayment: d.todayByPayment ?? [], week: d.week ?? [] });
      const now = startOfLocalDay(new Date());
      setSalesRange({
        key: '7days',
        label: 'Last 7 days',
        start: toLocalISODate(addLocalDays(now, -6)),
        end: toLocalISODate(now),
      });
      setCustomOpen(false);
      setCategories(c.categories ?? []);
      setProducts(p.products ?? []);
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = '/pos/login';
        return;
      }
      setApiError(e?.message || 'Cannot reach the server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const loadSalesReport = useCallback(async (range) => {
    setSalesLoading(true);
    try {
      const res = await posFetch(`/api/pos/dashboard?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`);
      if (!res.ok) throw new Error('Cannot load sales report');
      const d = await res.json();
      setSalesReport({ byPayment: d.todayByPayment ?? [], week: d.week ?? [] });
      setSalesRange(range);
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = '/pos/login';
        return;
      }
      showToast(e?.message || 'Cannot load sales report');
    } finally {
      setSalesLoading(false);
    }
  }, [showToast]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (catFilter === 'all' || p.category === catFilter) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.name_jp || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.manufacturer_barcodes || []).some((code) => code.toLowerCase().includes(q)) ||
          String(p.id) === q)
    );
  }, [products, query, catFilter]);

  /* ----- data tables: product management + low-stock alerts -----
   * both paginate at 10 rows/page by default with sortable columns */
  const prodTable = useDataTable(visible, { defaultSort: ['id', 'desc'] });

  const lowFiltered = useMemo(() => {
    const q = lsQuery.trim().toLowerCase();
    return lowStock.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        String(p.id) === q
    );
  }, [lowStock, lsQuery]);
  const lowTable = useDataTable(lowFiltered, { defaultSort: ['stock', 'asc'] }); // most urgent first

  const saveProduct = (saved) => {
    if (saved?.id) setLastEditedProductId(saved.id);
    setFormTarget(null);
    showToast(saved?.name ? `✓ Saved: ${saved.name}` : '✓ Product saved');
    loadAll(); // refresh list + stats + low stock
  };

  const saveRestock = (saved, quantity, barcodeCount) => {
    setRestockTarget(null);
    showToast(`✓ ${saved.name}: +${quantity} stock${barcodeCount ? ` · ${barcodeCount} barcode${barcodeCount === 1 ? '' : 's'} added` : ''}`);
    loadAll();
  };

  const logout = () => {
    clearPosAuth();
    nav('/pos/login', { replace: true });
  };

  // Fill missing dates so the trend chart always includes zero-sales days.
  const week7 = useMemo(() => {
    const byDate = new Map(
      salesReport.week.map((r) => [String(r.d ?? '').slice(0, 10), r])
    );
    const start = parseLocalISODate(salesRange.start);
    const end = parseLocalISODate(salesRange.end);
    const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
    const shortRange = days <= 14;
    return Array.from({ length: Math.min(days, 366) }, (_, i) => {
      const dt = addLocalDays(start, i);
      const key = toLocalISODate(dt);
      const row = byDate.get(key) || { d: key, n: 0, t: 0 };
      return {
        ...row,
        label: shortRange
          ? dt.toLocaleDateString('en-GB', { weekday: 'short' })
          : `${dt.getDate()}/${dt.getMonth() + 1}`,
      };
    });
  }, [salesReport.week, salesRange]);
  const weekMax = Math.max(1, ...week7.map((w) => Number(w.t) || 0));
  const PAY_LABELS = { cash: '💵 Cash', card: '💳 Card', emoney: '🎴 e-Money', qr: '📱 QR' };

  const applySalesPreset = (key) => {
    const now = startOfLocalDay(new Date());
    let start;
    let label;
    if (key === 'today') {
      start = now;
      label = 'Today';
    } else if (key === 'yesterday') {
      start = addLocalDays(now, -1);
      label = 'Yesterday';
    } else if (key === '7days') {
      start = addLocalDays(now, -6);
      label = 'Last 7 days';
    } else if (key === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      label = 'This month';
    } else {
      start = addLocalDays(now, -29);
      label = 'Last 30 days';
    }
    const end = key === 'yesterday' ? start : now;
    setCustomOpen(false);
    loadSalesReport({ key, label, start: toLocalISODate(start), end: toLocalISODate(end) });
  };

  const applyCustomSalesRange = () => {
    if (!customDates.start || !customDates.end) return showToast('Choose both start and end dates');
    if (customDates.start > customDates.end) return showToast('Start date must be before end date');
    setCustomOpen(false);
    loadSalesReport({
      key: 'custom',
      label: `${customDates.start} – ${customDates.end}`,
      start: customDates.start,
      end: customDates.end,
    });
  };

  /* ----- barcode label printing ----- */
  const [labelSel, setLabelSel] = useState(new Set()); // product ids
  const [labelQ, setLabelQ] = useState('');
  const [copies, setCopies] = useState(1);
  const [labelSize, setLabelSize] = useState('38x25'); // mm
  const [rollMode, setRollMode] = useState(false); // A4 sheet vs thermal roll
  const [withName, setWithName] = useState(true);
  const [withPrice, setWithPrice] = useState(true);

  const toggleLabelSel = (id) =>
    setLabelSel((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const openLabelsFor = (p) => {
    if (p && !p.barcode) return showToast(`“${p.name}” has no barcode — set one first (Edit)`);
    setLabelSel(new Set(p ? [p.id] : []));
    setOpen((o) => ({ ...o, labels: true }));
    setTimeout(() => labelsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const labelMatches = useMemo(() => {
    const q = labelQ.trim().toLowerCase();
    return products
      .filter((p) => (!q ||
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').includes(q) ||
        (p.manufacturer_barcodes || []).some((code) => code.includes(q)) ||
        String(p.id) === q))
      .slice(0, 40);
  }, [products, labelQ]);

  const selectedProducts = products.filter((p) => labelSel.has(p.id));
  const totalLabels = selectedProducts.length * (Number(copies) || 1);

  // live preview — the first few labels scaled to screen (1mm ≈ 3.78px)
  const previewLabels = useMemo(() => {
    const [w, h] = LABEL_SIZES[labelSize];
    return selectedProducts.slice(0, 4).map((p) => ({
      id: p.id,
      w, h,
      html: (withName ? `<div class="nm">${escHtml(p.name)}</div>` : '') +
        (p.barcode ? barcodeSvgHtml(p.barcode) || `<span class="nb">INVALID CODE</span>` : `<span class="nb">NO BARCODE</span>`) +
        (withPrice ? `<div class="pr">¥${Number(p.price).toLocaleString('ja-JP')}</div>` : ''),
    }));
  }, [selectedProducts, labelSize, withName, withPrice]);

  const printLabels = () => {
    const items = selectedProducts.filter((p) => p.barcode);
    const skipped = selectedProducts.length - items.length;
    if (!items.length) return showToast('Select at least one product with a barcode');
    const [w, h] = LABEL_SIZES[labelSize];
    const enriched = items.map((p) => ({ ...p, barcodeSvg: barcodeSvgHtml(p.barcode) || '' }));
    const html = buildLabelPrintHtml(enriched, { w, h, a4: !rollMode, copies: Number(copies) || 1, withName, withPrice });
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    frame.contentWindow.onafterprint = () => frame.remove();
    setTimeout(() => frame.contentWindow.focus(), 50);
    frame.contentWindow.print();
    showToast(`🖨️ Printing ${totalLabels} label${totalLabels === 1 ? '' : 's'}` +
      (skipped ? ` (${skipped} without barcode skipped)` : ''));
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 font-jp text-slate-800">
      {/* ===== top bar ===== */}
      <header className="flex flex-wrap items-center gap-3 bg-slate-900 px-4 py-3 text-white">
        {/* compact round badge logo — rounded-full clips its white corners
            so it sits cleanly on the dark header */}
        <img src={img('logo.png')} alt="Nagoya Cravings" title="Nagoya Cravings"
          className="h-10 w-10 shrink-0 rounded-full ring-1 ring-white/10" />
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-wide">{staff?.branchName || 'NAGOYA CRAVINGS'}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-sky-400/40 bg-sky-400/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-sky-300 shadow-sm">
              Manager Dashboard
            </span>
            <BranchBadge branchName={staff?.branchCode} />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 py-1.5 pl-1.5 pr-3 text-xs font-semibold text-white shadow-sm ring-1 ring-white/5">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-sky-400/20 text-white ring-1 ring-sky-300/40">
              <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4.5 21a7.5 7.5 0 0 1 15 0z" />
              </svg>
            </span>
            <span>
              <span className="font-bold text-white">{staff.name}</span>
              <span className="ml-1 text-sky-100">({staff.role})</span>
            </span>
          </span>
          <button onClick={() => nav('/pos')}
            className="rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white transition hover:bg-brand-dark">
            🧾 Open register
          </button>
          <button onClick={() => setConfirmLogout(true)}
            className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-red-400/50 hover:bg-slate-700 hover:text-red-300">
            ⏻ <span className="ml-1">Logout</span>
          </button>
        </div>
      </header>

      {/* fluid container — full width, only padded (no max-w centering) */}
      <main className="w-full flex-1 p-4">
        {/* ===== full-screen states ===== */}
        {loading && (
          <div className="grid place-items-center py-24 text-slate-400">
            <div className="animate-pulse text-4xl">📊</div>
            <div className="mt-2 text-sm font-bold">Loading dashboard…</div>
          </div>
        )}
        {!loading && apiError && (
          <div className="rounded-2xl bg-white p-8 text-center shadow">
            <div className="text-4xl">📡</div>
            <div className="mt-2 text-sm font-bold text-red-600">Server not reachable</div>
            <div className="mt-1 text-xs text-slate-500">{apiError}</div>
            <button onClick={loadAll}
              className="mt-4 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
              ⟳ Retry
            </button>
          </div>
        )}

        {!loading && !apiError && (
          <>
            {/* ===== count meters = card menu (click → opens its report below) ===== */}
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {[
                {
                  icon: '📦', label: 'Total products', value: stats?.totalProducts ?? 0,
                  sub: products.filter((p) => !p.is_active).length ? `${products.filter((p) => !p.is_active).length} hidden from EC/POS` : 'all visible on EC + POS',
                  cls: 'bg-white text-slate-800 hover:ring-2 hover:ring-slate-300',
                  labelCls: 'text-slate-500', pillCls: 'bg-slate-100 text-slate-600',
                  pill: 'View products', onClick: () => toggleSection('products', prodRef),
                },
                {
                  icon: '⚠️', label: `Low stock (≤ ${lowStockAt})`, value: stats?.lowStock ?? 0,
                  sub: (stats?.lowStock ?? 0) > 0 ? 'needs restocking' : 'all good',
                  cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:ring-amber-400',
                  labelCls: 'text-amber-700', pillCls: 'bg-white/80 text-amber-700 ring-1 ring-amber-300',
                  pill: (stats?.lowStock ?? 0) > 0 ? 'Review & restock' : 'View list',
                  onClick: () => toggleSection('low', lowRef),
                },
                {
                  icon: '🚫', label: 'Sold out', value: stats?.outOfStock ?? 0,
                  sub: (stats?.outOfStock ?? 0) > 0 ? 'restock urgently' : 'nothing sold out',
                  cls: 'bg-red-50 text-red-800 ring-1 ring-red-200 hover:ring-red-400',
                  labelCls: 'text-red-700', pillCls: 'bg-white/80 text-red-700 ring-1 ring-red-300',
                  pill: (stats?.outOfStock ?? 0) > 0 ? 'Fix now' : 'View list',
                  onClick: () => toggleSection('low', lowRef),
                },
                {
                  icon: '💰', label: "Today's sales", value: `${stats?.todaySales ?? 0} · ${yen(stats?.todayTotal ?? 0)}`,
                  sub: 'POS payment breakdown + 7-day trend',
                  cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:ring-emerald-400',
                  labelCls: 'text-emerald-700', pillCls: 'bg-white/80 text-emerald-700 ring-1 ring-emerald-300',
                  pill: 'View report',
                  onClick: () => toggleSection('sales', salesRef),
                },
                {
                  icon: '🍽️', label: "Today's restaurant sales", value: `${restaurantStats?.todayOrders ?? 0} · ${yen(restaurantStats?.todayTotal ?? 0)}`,
                  sub: `${restaurantStats?.activeOrders ?? 0} active orders · ${restaurantStats?.activeTables ?? 0} tables`,
                  cls: 'bg-orange-50 text-orange-900 ring-1 ring-orange-200 hover:ring-orange-400',
                  labelCls: 'text-orange-700', pillCls: 'bg-white/80 text-orange-700 ring-1 ring-orange-300',
                  pill: 'Open restaurant',
                  onClick: () => nav('/restaurant/dashboard'),
                },
              ].map((c) => (
                <button key={c.label} type="button" onClick={c.onClick}
                  className={`group rounded-2xl p-4 text-left shadow-sm transition ${c.cls}`}>
                  <div className="text-xl">{c.icon}</div>
                  <div className={`mt-1 text-[11px] font-black uppercase tracking-wide ${c.labelCls}`}>{c.label}</div>
                  <div className="text-xl font-black tabular-nums">{c.value}</div>
                  <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black tracking-wide transition group-hover:translate-x-0.5 ${c.pillCls}`}>
                    {c.pill} <span aria-hidden>›</span>
                  </span>
                </button>
              ))}
            </section>

            {/* ===== POS / Restaurant operations — visually separated ===== */}
            <section className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-lg text-white">🧾</span>
                  <div>
                    <div className="text-sm font-black text-slate-900">POS operations</div>
                    <div className="text-[10px] font-bold text-emerald-700">Register, products and POS reports</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => setFormTarget('new')} className="rounded-xl bg-brand px-3 py-2.5 text-xs font-black text-white shadow-sm">＋ Add product</button>
                  <button onClick={() => nav('/pos/returns')} className="rounded-xl bg-amber-500 px-3 py-2.5 text-xs font-black text-white shadow-sm">↩️ Returns</button>
                  <button onClick={() => nav('/pos/memos')} className="rounded-xl bg-sky-700 px-3 py-2.5 text-xs font-black text-white shadow-sm">🧾 Memos</button>
                  <button onClick={() => setStockReport(true)} className="rounded-xl bg-slate-800 px-3 py-2.5 text-xs font-black text-white shadow-sm">📦 Stock report</button>
                  {(staff?.role === 'manager' || staff?.role === 'admin') && (
                    <>
                      <button onClick={() => setHRManagement(true)} className="flex items-center gap-2 rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-2.5 text-xs font-black text-cyan-800 shadow-sm">
                        <span aria-hidden>👨‍💼</span> HR management
                      </button>
                      <button onClick={() => setHRAttendance(true)} className="flex items-center gap-2 rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-2.5 text-xs font-black text-cyan-800 shadow-sm">
                        <span aria-hidden>🕒</span> HR attendance
                      </button>
                    </>
                  )}
                  <button onClick={() => nav('/pos')} className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-xs font-black text-emerald-800 shadow-sm">
                    <span aria-hidden>🧾</span> Open register
                  </button>
                  {staff?.role === 'admin' && (
                    <>
                      <button onClick={() => setBranchManagement(true)} className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-black text-emerald-800 shadow-sm">
                        <span aria-hidden>🏢</span> Branch management
                      </button>
                      <button onClick={() => setUserManagement(true)} className="flex items-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2.5 text-xs font-black text-violet-800 shadow-sm">
                        <span aria-hidden>👥</span> User management
                      </button>
                    </>
                  )}
                  {(staff?.role === 'manager' || staff?.role === 'admin') && (
                    <>
                      <HRManagement open={hrManagement} onClose={() => setHRManagement(false)} />
                      <HRAttendance open={hrAttendance} onClose={() => setHRAttendance(false)} />
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 via-amber-50 to-white p-4 shadow-sm">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-red-500 text-lg text-white">🍽️</span>
                  <div>
                    <div className="text-sm font-black text-slate-900">Restaurant operations</div>
                    <div className="text-[10px] font-bold text-orange-700">Tables, menu, kitchen and restaurant sales</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => nav('/restaurant/dashboard')} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 px-4 py-2.5 text-xs font-black text-white shadow-sm">
                    <span aria-hidden>🍽️</span> Open restaurant dashboard
                  </button>
                  <button onClick={loadAll} className="rounded-xl border border-orange-300 bg-white px-3 py-2.5 text-xs font-black text-orange-800 shadow-sm">⟳ Refresh sales</button>
                </div>
              </div>
            </section>

            {/* ===== monitoring report (collapsible) ===== */}
            <Section
              refObj={salesRef}
              icon="📊"
              title="Monitoring report — sales"
              badge={
                (stats?.todaySales ?? 0) > 0 ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    today {stats.todaySales} sales · {yen(stats.todayTotal)}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">no sales yet today</span>
                )
              }
              hint="payment breakdown · 7-day trend"
              open={open.sales}
              onToggle={() => toggleSection('sales', salesRef)}
            >
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    ['today', 'Today'],
                    ['yesterday', 'Yesterday'],
                    ['7days', '7 Days'],
                    ['month', 'This Month'],
                    ['30days', 'Last 30 Days'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applySalesPreset(key)}
                      disabled={salesLoading}
                      className={`rounded-lg px-3 py-2 text-[11px] font-black transition ${
                        salesRange.key === key
                          ? 'bg-brand text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-600 hover:border-brand/50 hover:text-brand'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCustomOpen((v) => !v)}
                    className={`rounded-lg px-3 py-2 text-[11px] font-black transition ${
                      salesRange.key === 'custom'
                        ? 'bg-brand text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-brand/50 hover:text-brand'
                    }`}
                  >
                    Custom
                  </button>
                  {salesLoading && <span className="text-[10px] font-bold text-slate-400">Loading…</span>}
                </div>
                {customOpen && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="text-[10px] font-bold text-slate-500">
                      Start date
                      <input
                        type="date"
                        value={customDates.start}
                        onChange={(e) => setCustomDates((d) => ({ ...d, start: e.target.value }))}
                        className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
                      />
                    </label>
                    <label className="text-[10px] font-bold text-slate-500">
                      End date
                      <input
                        type="date"
                        value={customDates.end}
                        onChange={(e) => setCustomDates((d) => ({ ...d, end: e.target.value }))}
                        className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
                      />
                    </label>
                    <button type="button" onClick={applyCustomSalesRange} className="rounded-lg bg-brand px-3 py-2 text-xs font-black text-white">
                      Apply
                    </button>
                    <button type="button" onClick={() => setCustomOpen(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-black text-slate-600">
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {/* today by payment method */}
                <div>
                  <h3 className="text-[11px] font-black uppercase tracking-wide text-slate-400">
                    {salesRange.label} · payment method
                  </h3>
                  {salesReport.byPayment.length === 0 ? (
                    <p className="mt-2 rounded-xl bg-slate-50 px-4 py-3 text-xs font-bold text-slate-400">No sales recorded for this period.</p>
                  ) : (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {salesReport.byPayment.map((r) => (
                        <div key={r.payment_method} className="rounded-xl bg-slate-50 p-3">
                          <div className="text-[11px] font-bold text-slate-500">{PAY_LABELS[r.payment_method] || r.payment_method}</div>
                          <div className="text-base font-black tabular-nums text-slate-800">{yen(r.t)}</div>
                          <div className="text-[10px] text-slate-400">{r.n} transaction{Number(r.n) === 1 ? '' : 's'}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {/* 7-day trend (CSS bars) */}
                <div>
                  <h3 className="text-[11px] font-black uppercase tracking-wide text-slate-400">{salesRange.label} · sales trend</h3>
                  <div className="mt-2 overflow-x-auto rounded-xl bg-slate-50 p-3">
                    <div className="flex items-end gap-2" style={{ height: 150, minWidth: week7.length * 44 }}>
                      {week7.map((w) => (
                        <div key={w.d} className="flex h-full flex-1 flex-col items-center justify-end gap-1" style={{ minWidth: 36 }}>
                          <span className="text-[9px] font-bold text-slate-500">{Number(w.t) ? yen(w.t) : ''}</span>
                          <div className="w-full max-w-9 rounded-t-md bg-brand/20 relative flex items-end" style={{ height: '70%' }}>
                            <div className="w-full rounded-t-md bg-brand transition-all" style={{ height: `${Math.round(((Number(w.t) || 0) / weekMax) * 100)}%`, minHeight: Number(w.t) ? 4 : 0 }} />
                          </div>
                          <span className="text-[9px] font-bold text-slate-400">{w.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </Section>

            {/* ===== low stock alerts (collapsible) ===== */}
            <Section
              refObj={lowRef}
              icon="🔔"
              title={`Low stock alerts (≤ ${lowStockAt} units)`}
              badge={
                lowStock.length > 0 ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                    {lowStock.length} need restocking
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">well stocked</span>
                )
              }
              hint="restock modal"
              open={open.low}
              onToggle={() => toggleSection('low', lowRef)}
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={lsQuery}
                  onChange={(e) => { setLsQuery(e.target.value); lowTable.reset(); }}
                  placeholder="Search alerts…"
                  className="ml-auto w-44 rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
                />
              </div>
              {lowStock.length === 0 ? (
                <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700">
                  ✅ All products are well stocked.
                </p>
              ) : (
                <>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
                          <SortTh dt={lowTable} k="name">Product</SortTh>
                          <SortTh dt={lowTable} k="category_name">Category</SortTh>
                          <SortTh dt={lowTable} k="barcode">Barcode</SortTh>
                          <SortTh dt={lowTable} k="stock" right>Stock</SortTh>
                          <th className="py-2 pr-3 text-right font-bold">Restock</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lowTable.paged.map((p) => (
                          <tr key={p.id} className={p.stock <= 0 ? 'bg-red-50/60' : 'bg-amber-50/40'}>
                            <td className="py-2 pr-3">
                              <div className="flex items-center gap-2">
                                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                                  <ProductImg product={{ ...p, emoji: '📦' }} className="h-full w-full object-contain" />
                                </div>
                                <div className="max-w-[240px] truncate font-bold text-slate-700">{p.name}</div>
                              </div>
                            </td>
                            <td className="py-2 pr-3 text-slate-500">{p.category_name || '—'}</td>
                            <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{p.barcode || '—'}</td>
                            <td className="py-2 pr-3 text-right">
                              <span className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${
                                p.stock <= 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                                {p.stock}
                              </span>
                            </td>
                            <td className="py-2 pr-3">
                              <button onClick={() => setRestockTarget(p)}
                                className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-dark">
                                Restock
                              </button>
                            </td>
                          </tr>
                        ))}
                        {lowTable.paged.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-400">
                              No alerts match this search.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <TableFooter dt={lowTable} emptyLabel="No alerts" />
                </>
              )}
            </Section>

            {/* ===== product management (collapsible) ===== */}
            <Section
              refObj={prodRef}
              icon="🗂️"
              title="Product management"
              badge={
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                  {products.length} products
                </span>
              }
              hint="search · edit · barcode · photo"
              open={open.products}
              onToggle={() => toggleSection('products', prodRef)}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <input
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); prodTable.reset(); }}
                    placeholder="Search name / barcode…"
                    className="w-48 rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
                  />
                  <select
                    value={catFilter}
                    onChange={(e) => { setCatFilter(e.target.value); prodTable.reset(); }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-brand"
                  >
                    <option value="all">All categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>{c.name}</option>
                    ))}
                  </select>
                  <button onClick={() => setFormTarget('new')}
                    className="rounded-lg bg-brand px-4 py-2 text-xs font-black text-white transition hover:bg-brand-dark active:scale-95">
                    ＋ Add new product
                  </button>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
                      <SortTh dt={prodTable} k="name">Product</SortTh>
                      <SortTh dt={prodTable} k="category_name">Category</SortTh>
                      <SortTh dt={prodTable} k="price" right>Price</SortTh>
                      <SortTh dt={prodTable} k="stock" right>Stock</SortTh>
                      <SortTh dt={prodTable} k="barcode">Barcode</SortTh>
                      <th className="py-2 pr-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {prodTable.paged.map((p) => (
                      <tr key={p.id}
                        className={
                          lastEditedProductId === p.id
                            ? 'bg-amber-100 ring-2 ring-inset ring-amber-400'
                            : p.stock <= 0
                              ? 'bg-red-50/50'
                              : p.stock <= lowStockAt
                                ? 'bg-amber-50/50'
                                : ''
                        }>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                              <ProductImg product={{ ...p, emoji: '📦' }} className="h-full w-full object-contain" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {lastEditedProductId === p.id && (
                                  <span title="Last edited product" aria-label="Last edited product"
                                    className="text-base text-amber-600">📌</span>
                                )}
                                <div className="max-w-[220px] truncate font-bold text-slate-700">{p.name}</div>
                              </div>
                              {p.name_jp && <div className="max-w-[240px] truncate text-[10px] text-slate-400">{p.name_jp}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-slate-500">{p.category_name || '—'}</td>
                        <td className="py-2 pr-3 text-right font-bold tabular-nums">{yen(p.price)}</td>
                        <td className="py-2 pr-3 text-right">
                          <span className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${
                            p.stock <= 0 ? 'bg-red-100 text-red-700'
                            : p.stock <= lowStockAt ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-100 text-slate-600'}`}>
                            {p.stock}
                          </span>
                          {!p.is_active && <span className="ml-1 text-[10px] text-slate-400">(hidden)</span>}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{p.barcode || '—'}</td>
                        <td className="py-2 pr-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => setRestockTarget(p)}
                              title="Restock and add manufacturer barcodes"
                              className="rounded-lg border border-emerald-300 px-2 py-1.5 text-emerald-700 transition hover:border-emerald-500 hover:bg-emerald-50">
                              📦
                            </button>
                            <button onClick={() => openLabelsFor(p)} disabled={!p.barcode}
                              title={p.barcode ? 'Print barcode label' : 'No barcode — set one first'}
                              className="rounded-lg border border-slate-300 px-2 py-1.5 text-slate-600 transition hover:border-sky-500 hover:text-sky-600 disabled:opacity-35">
                              🏷️
                            </button>
                            <button onClick={() => setFormTarget(p)}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-600 transition hover:border-brand hover:text-brand">
                              ✏️ Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {prodTable.paged.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No products match — try another search, or add a new one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* ----- table footer: rows-per-page + pagination ----- */}
                <TableFooter dt={prodTable} />
              </div>
            </Section>

            {/* ===== barcode label printing (collapsible) ===== */}
            <Section
              refObj={labelsRef}
              icon="🏷️"
              title="Barcode label printing"
              badge={
                labelSel.size ? (
                  <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800">
                    {labelSel.size} selected · {totalLabels} label{totalLabels === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">single or bulk</span>
                )
              }
              hint="EAN-13 / Code 128 · thermal & A4"
              open={open.labels}
              onToggle={() => toggleSection('labels', labelsRef)}
            >
              {/* printer hints */}
              <div className="mb-3 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
                <div className="text-[11px] font-black uppercase tracking-wide text-sky-800">💡 Printer tips</div>
                <ul className="mt-1 space-y-0.5 text-[11px] font-semibold leading-relaxed text-sky-900/90">
                  <li>• <b>Best:</b> thermal label printer (Xprinter XP-365B, TSC TDP-225, Zebra GK420t, EPSON TM-L90) + self-adhesive roll labels — sharp barcodes, no ink, waterproof.</li>
                  <li>• <b>Budget:</b> laser/inkjet + A4 self-adhesive label sheet (e.g. Avery 38×25 grid), print once and peel.</li>
                  <li>• In the print dialog set <b>Scale 100%</b> and <b>margins None</b> — scanners read barcodes printed at 100% best.</li>
                  <li>• Codes are auto-detected: 13-digit → <b>EAN-13</b>, anything else → <b>Code 128</b>. Both scan at the register.</li>
                </ul>
              </div>

              {/* picker */}
              <div className="grid gap-3 lg:grid-cols-2">
                <div>
                  <div className="flex items-center gap-2">
                    <input
                      value={labelQ}
                      onChange={(e) => setLabelQ(e.target.value)}
                      placeholder="Search products to add…"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30"
                    />
                  </div>
                  <ul className="mt-2 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                    {labelMatches.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => p.barcode && toggleLabelSel(p.id)} disabled={!p.barcode}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition hover:bg-sky-50 disabled:opacity-40 ${
                            labelSel.has(p.id) ? 'bg-sky-50/70' : ''}`}>
                          <span className={`grid h-4 w-4 shrink-0 place-items-center rounded border text-[9px] font-black text-white ${
                            labelSel.has(p.id) ? 'border-sky-600 bg-sky-600' : 'border-slate-300 bg-white'}`}>
                            {labelSel.has(p.id) ? '✓' : ''}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-bold text-slate-700">{p.name}</span>
                          <span className="font-mono text-[10px] text-slate-400">{p.barcode || 'no barcode'}</span>
                        </button>
                      </li>
                    ))}
                    {labelMatches.length === 0 && (
                      <li className="px-3 py-4 text-center text-xs text-slate-400">No products match.</li>
                    )}
                  </ul>
                  <div className="mt-2 flex gap-2 text-[11px] font-bold">
                    <button type="button" onClick={() => setLabelSel(new Set(labelMatches.filter((p) => p.barcode).map((p) => p.id)))}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-600 hover:border-sky-500 hover:text-sky-600">
                      Select all shown
                    </button>
                    <button type="button" onClick={() => setLabelSel(new Set())}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-600 hover:border-red-400 hover:text-red-600">
                      Clear
                    </button>
                  </div>
                </div>

                {/* options + preview */}
                <div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-bold text-slate-600">
                    <label className="block">
                      Copies per product
                      <input type="number" min="1" max="99" value={copies}
                        onChange={(e) => setCopies(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30" />
                    </label>
                    <label className="block">
                      Label size (mm)
                      <select value={labelSize} onChange={(e) => setLabelSize(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-sky-500">
                        <option value="38x25">38 × 25 — thermal standard</option>
                        <option value="50x25">50 × 25 — wider</option>
                        <option value="70x36">70 × 36 — large</option>
                      </select>
                    </label>
                    <label className="block">
                      Paper
                      <select value={rollMode ? 'roll' : 'a4'} onChange={(e) => setRollMode(e.target.value === 'roll')}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-sky-500">
                        <option value="a4">A4 label sheet (cut lines)</option>
                        <option value="roll">Thermal roll (80mm)</option>
                      </select>
                    </label>
                    <div className="flex flex-col justify-center gap-1">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} className="h-4 w-4 accent-sky-600" />
                        Product name
                      </label>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input type="checkbox" checked={withPrice} onChange={(e) => setWithPrice(e.target.checked)} className="h-4 w-4 accent-sky-600" />
                        Price (¥)
                      </label>
                    </div>
                  </div>

                  {/* live preview */}
                  <div className="mt-3">
                    <div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Live preview (screen scale)</div>
                    <div className="mt-1 flex flex-wrap gap-1 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                      {previewLabels.length === 0 ? (
                        <span className="text-xs text-slate-400">Select products to see labels here.</span>
                      ) : (
                        previewLabels.map((l) => (
                          <div key={l.id}
                            style={{ width: l.w * 3.78, height: l.h * 3.78 }}
                            className="flex flex-col items-center justify-center overflow-hidden bg-white [&_svg]:block [&_svg]:max-w-full [&_svg]:h-auto [&_.nm]:w-full [&_.nm]:overflow-hidden [&_.nm]:text-center [&_.nm]:text-[9px] [&_.nm]:font-bold [&_.nm]:whitespace-nowrap [&_.nm]:text-ellipsis [&_.pr]:text-[10px] [&_.pr]:font-black">
                            <div dangerouslySetInnerHTML={{ __html: l.html }} />
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <button onClick={printLabels} disabled={!labelSel.size}
                    className="mt-3 w-full rounded-xl bg-sky-600 py-3 text-sm font-black text-white shadow transition hover:bg-sky-700 active:scale-[0.98] disabled:opacity-40">
                    🖨️ Print {totalLabels} label{totalLabels === 1 ? '' : 's'} {selectedProducts.length ? `(${selectedProducts.length} product${selectedProducts.length === 1 ? '' : 's'})` : ''}
                  </button>
                </div>
              </div>
            </Section>
          </>
        )}
      </main>

      {/* ===== footer ===== */}
      <footer className="mt-auto border-t border-slate-200 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-slate-300">
        <div className="flex w-full flex-col items-center gap-3 px-5 py-5 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex items-center gap-3">
            <img src={img('logo.png')} alt="Nagoya Cravings" className="h-9 w-9 rounded-full ring-2 ring-emerald-400/30" />
            <div>
              <div className="text-sm font-black text-white">Yume Global LLC POS</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Operations Dashboard</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] sm:justify-end">
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 font-bold text-emerald-300">● System online</span>
            <span className="text-slate-400">© {new Date().getFullYear()} Yume Global LLC</span>
            <span className="text-slate-600">•</span>
            <span>
              Developed by{' '}
              <a
                href="https://a2technologiesbd.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-black text-sky-300 underline decoration-sky-400/40 underline-offset-2 hover:text-sky-200"
              >
                A2 Technologies
              </a>
            </span>
          </div>
        </div>
      </footer>

      {/* toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* add / edit modal */}
      {restockTarget && (
        <RestockModal
          product={restockTarget}
          onClose={() => setRestockTarget(null)}
          onSaved={saveRestock}
        />
      )}
      {formTarget && (
        <ProductForm
          initial={formTarget === 'new' ? null : formTarget}
          categories={categories}
          onClose={() => setFormTarget(null)}
          onSaved={saveProduct}
        />
      )}

      {/* stock report — full-screen overlay with A4 print output */}
      {stockReport && (
        <StockReportModal open onClose={() => setStockReport(false)} />
      )}
      {staff?.role === 'admin' && (
        <>
          <BranchManagement open={branchManagement} onClose={() => setBranchManagement(false)} />
          <UserManagement open={userManagement} onClose={() => setUserManagement(false)} />
        </>
      )}

      {/* logout confirm */}
      {confirmLogout && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white p-5 text-center shadow-2xl">
            <div className="text-3xl">👋</div>
            <h3 className="mt-2 text-sm font-black text-slate-800">End manager session?</h3>
            <p className="mt-1 text-xs text-slate-500">You'll need to log in again with your Staff ID.</p>
            <div className="mt-4 flex justify-center gap-2">
              <button onClick={() => setConfirmLogout(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                Stay
              </button>
              <button onClick={logout}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700">
                ⏻ Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
