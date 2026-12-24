import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ProductImg from '../components/ProductImg';
import { img } from '../data/mockData'; // logo path → deploy base
// Stock report — full-screen overlay (manager only)
import StockReportModal from './StockReport';
// POS staff session — separate JWT login, NOT the ecommerce admin auth
import { getPosAuth, clearPosAuth, posFetch } from '../posAuth';
import BranchBadge from '../components/BranchBadge';
import usePosDocumentTitle from '../usePosDocumentTitle';
import '../pos.css'; // receipt modal animations + print rules

/* ================================================================
 * In-store POS — Sales form UI (v1)
 *
 * DATA SOURCE: live MySQL database via PHP API — NO mock fallback.
 *   GET  /api/pos/categories   → category tabs (empty DB → notice)
 *   GET  /api/pos/products     → catalog + stock  (empty DB → notice)
 *   POST /api/pos/sales        → transactional stock decrement + sale row
 *
 * Japan-standard conventions retained: tax-inclusive JPY pricing,
 * included-tax display, cash tender/change, keyboard-wedge scanner.
 * On auth failure (401) the register session is cleared → login page.
 * ================================================================ */

const TAX_RATE = 0.1; // 10% consumption tax

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');

const PAYMENTS = [
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card' },
  { id: 'emoney', label: 'e-Money' },
  { id: 'qr', label: 'QR' },
];

const playWarningTone = () => {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  const context = new AudioContext();
  const start = context.currentTime;
  [0, 0.16].forEach((offset) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(880, start + offset);
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.12, start + offset + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.12);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start + offset);
    oscillator.stop(start + offset + 0.13);
  });
  setTimeout(() => context.close(), 500);
};

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/* ---------------- small parts ---------------- */

function StockBadge({ stock }) {
  if (stock <= 0) {
    return (
      <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
        SOLD OUT
      </span>
    );
  }
  if (stock <= 5) {
    return (
      <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
        {stock} left
      </span>
    );
  }
  return null;
}

function ProductTile({ product, onAdd }) {
  const soldOut = product.stock <= 0;
  return (
    <button
      type="button"
      disabled={soldOut}
      onClick={() => onAdd(product)}
      className={`relative flex flex-col rounded-xl border bg-white p-2 text-left shadow-sm transition active:scale-95 ${
        soldOut
          ? 'cursor-not-allowed border-gray-200 opacity-60'
          : 'border-gray-200 hover:border-brand hover:shadow-md'
      }`}
    >
      <StockBadge stock={product.stock} />
      <div className="flex h-14 w-full items-center justify-center overflow-hidden">
        <ProductImg product={product} className="h-full w-full object-contain" />
      </div>
      <div className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-tight text-gray-700">
        {product.name}
      </div>
      <div className="mt-1 flex items-end justify-between">
        <span className="text-sm font-bold tabular-nums text-gray-800">{yen(product.price)}</span>
        <span className="text-[10px] text-gray-400">incl. tax</span>
      </div>
    </button>
  );
}

/* Blink a boolean for feedback when scanning */
function useFlash(initial = false) {
  const [on, setOn] = useState(initial);
  const t = useRef(null);
  const flash = () => {
    setOn(true);
    clearTimeout(t.current);
    t.current = setTimeout(() => setOn(false), 350);
  };
  useEffect(() => () => clearTimeout(t.current), []);
  return [on, flash];
}

/* ---------------- main page ---------------- */

export default function POS() {
  usePosDocumentTitle();
  const now = useClock();
  const nav = useNavigate();
  const scanRef = useRef(null);
  const catScroller = useRef(null);
  const staff = getPosAuth() || { name: '—', role: '—' }; // set by POS login
  const [scanCode, setScanCode] = useState('');
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('all');
  const [cart, setCart] = useState([]); // [{id, qty}]
  const [payMethod, setPayMethod] = useState('cash');
  const [deposit, setDeposit] = useState('');
  const [paid, setPaid] = useState(null); // receipt data after checkout
  const [review, setReview] = useState(false); // pre-checkout item-counting preview
  const [counted, setCounted] = useState({}); // {productId: true} ticked off
  const [toastMsg, setToastMsg] = useState(null);
  const [confirmLogout, setConfirmLogout] = useState(false); // logout confirmation modal
  const [stockReport, setStockReport] = useState(false); // stock report overlay
  const [heldTransactions, setHeldTransactions] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('nagoya-pos-held-transactions') || '[]');
    } catch {
      return [];
    }
  });
  const [cartFlash, flashCart] = useFlash();
  const toastT = useRef(null);

  useEffect(() => {
    sessionStorage.setItem('nagoya-pos-held-transactions', JSON.stringify(heldTransactions));
  }, [heldTransactions]);

  /* ----- LIVE DATA (no mock fallback) ----- */
  const [products, setProducts] = useState([]);   // from GET /api/pos/products
  const [categories, setCategories] = useState([]); // from GET /api/pos/categories
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);   // network / server error message

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const [catRes, prodRes] = await Promise.all([
        posFetch('/api/pos/categories'),
        posFetch('/api/pos/products'),
      ]);
      const cats = (await catRes.json()).categories ?? [];
      const prods = (await prodRes.json()).products ?? [];
      setCategories(cats);
      setProducts(prods);
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = absolutePath('/pos/login');
        return;
      }
      setApiError(e?.message || 'Cannot reach the register server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const spinToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToastMsg(null), 2200);
  };

  /* ----- cart ops ----- */
  const addToCart = (product, showToast = true) => {
    setCart((prev) => {
      const found = prev.find((c) => c.id === product.id);
      if (found) return prev.map((c) => (c.id === product.id ? { ...c, qty: c.qty + 1 } : c));
      return [...prev, { id: product.id, qty: 1 }];
    });
    flashCart();
    if (showToast) spinToast(`Added ✓ ${product.name}`);
  };

  const changeQty = (id, delta) =>
    setCart((prev) =>
      prev.flatMap((c) =>
        c.id === id ? (c.qty + delta <= 0 ? [] : [{ ...c, qty: c.qty + delta }]) : [c]
      )
    );

  const removeItem = (id) => setCart((prev) => prev.filter((c) => c.id !== id));
  const clearCart = () => {
    setCart([]);
    setDeposit('');
    setCounted({});
    setReview(false);
  };

  const holdCart = () => {
    if (!cart.length) {
      if (!heldTransactions.length) return spinToast('No transaction on hold');
      const [transaction, ...remaining] = heldTransactions;
      setCart(transaction.cart);
      setPayMethod(transaction.payMethod);
      setDeposit(transaction.deposit);
      setHeldTransactions(remaining);
      spinToast('Held transaction recalled');
      return;
    }
    const transaction = {
      id: Date.now(),
      heldAt: new Date().toISOString(),
      cart,
      payMethod,
      deposit,
    };
    setHeldTransactions((prev) => [transaction, ...prev]);
    clearCart();
    spinToast('Transaction put on hold');
  };

  /* ----- scan handler: keyboard-wedge scanners hit Enter ----- */
  const handleScan = (e) => {
    e.preventDefault();
    const code = scanCode.trim();
    setScanCode('');
    if (!code) return;
    const hit =
      products.find((p) =>
        p.barcode === code || (p.manufacturer_barcodes || []).includes(code)
      ) || products.find((p) => String(p.id) === code);
    if (!hit) return spinToast(`Scan failed: no match for ${code}`);
    if (hit.stock <= 0) return spinToast(`Sold out: ${hit.name}`);
    addToCart(hit, false);
    spinToast(`Scanned ✓ ${hit.name}`);
  };

  /* ----- totals (JPY, tax-inclusive) ----- */
  const cartItems = cart
    .map((c) => ({ ...c, product: products.find((p) => p.id === c.id) }))
    .filter((c) => c.product);
  const total = cartItems.reduce((n, c) => n + c.product.price * c.qty, 0); // incl. tax
  const qtyCount = cartItems.reduce((n, c) => n + c.qty, 0);
  const taxIncl = Math.round(total - total / (1 + TAX_RATE)); // tax portion (内税 style)
  const depositNum = parseInt(deposit, 10) || 0;
  const change = depositNum - total;

  /* ----- checkout → POST /api/pos/sales (transactional stock decrement) ----- */
  const [posting, setPosting] = useState(false);
  const checkout = async () => {
    if (!cartItems.length) return spinToast('Cart is empty');
    if (payMethod === 'cash' && depositNum < total) {
      playWarningTone();
      return spinToast('Enter enough cash to cover the total');
    }

    setPosting(true);
    try {
      const res = await posFetch('/api/pos/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cartItems.map((c) => ({ id: c.id, qty: c.qty })),
          paymentMethod: payMethod,
          deposit: payMethod === 'cash' ? depositNum : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          spinToast(data.message || 'Stock conflict — cart refreshed');
          await loadCatalog();
          clearCart();
        } else if (res.status === 401) {
          clearPosAuth();
          location.href = absolutePath('/pos/login');
        } else {
          spinToast(data.message || 'Sale failed — try again');
        }
        return;
      }

      const receipt = {
        no: data.receiptNo,
        issued: new Date(now.getTime()),
        items: cartItems,
        payments: PAYMENTS.find((p) => p.id === payMethod),
        total: data.total,
        taxIncl: data.taxIncl,
        qtyCount,
        deposit: payMethod === 'cash' ? depositNum : data.total,
        change: payMethod === 'cash' ? depositNum - data.total : 0,
      };
      // sync live stock returned by the transaction
      setProducts((prev) =>
        prev.map((p) =>
          data.stocks?.[p.id] !== undefined ? { ...p, stock: data.stocks[p.id] } : p
        )
      );
      setPaid(receipt);
      setReview(false);
      clearCart();
    } catch (e) {
      if (e?.authFailed) {
        clearPosAuth();
        location.href = absolutePath('/pos/login');
        return;
      }
      spinToast(e?.message || 'Cannot reach the register server');
    } finally {
      setPosting(false);
    }
  };

  /* ----- filtering (client-side over the live catalog) ----- */
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (activeCat === 'all' || p.category === activeCat) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.name_jp || '').toLowerCase().includes(q) ||
          (p.barcode || '').includes(q) ||
          (p.manufacturer_barcodes || []).some((code) => code.includes(q)) ||
          String(p.id) === q)
    );
  }, [products, query, activeCat]);

  /* keep the scanner input focused — cashiers never touch the mouse first.
   * (1) refocus after each render triggered by the receipt closing,
   * (2) refocus whenever the cashier clicks anywhere — a stray click
   *     (product tile, qty ±, etc.) moves focus and the NEXT scan would
   *     land there and get lost. Pointer events bubble to the document,
   *     so one listener keeps the scanner input always ready. */
  useEffect(() => {
    if (!paid) scanRef.current?.focus();
  }, [paid]);
  useEffect(() => {
    const refocus = () => {
      if (!paid) scanRef.current?.focus();
    };
    document.addEventListener('pointerdown', refocus, true); // capture: runs before React handlers
    return () => document.removeEventListener('pointerdown', refocus, true);
  }, [paid]);

  /* ----- receipt print scope -----
   * pos.css only hides the app (so the receipt prints alone) while
   * <body> carries the "receipt-print" class. Toggle it with the
   * receipt modal so both the 🖨 button and Ctrl+P print the receipt
   * — and so OTHER print features (stock report) stay unaffected. */
  useEffect(() => {
    document.body.classList.toggle('receipt-print', !!paid);
    return () => document.body.classList.remove('receipt-print');
  }, [paid]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100 font-jp text-slate-800">
      {/* ===== full-screen states: loading / server error ===== */}
      {loading && (
        <div className="grid h-screen place-items-center bg-slate-900 text-slate-300">
          <div className="text-center">
            <img src={img('logo.png')} alt="Nagoya Cravings"
              className="mx-auto mb-3 h-14 w-14 animate-pulse rounded-full ring-1 ring-white/10" />
            <div className="text-sm font-bold tracking-widest">CONNECTING TO REGISTER SERVER…</div>
            <div className="mt-1 text-[11px] text-slate-500">Loading catalog from the database</div>
          </div>
        </div>
      )}
      {!loading && apiError && (
        <div className="grid h-screen place-items-center bg-slate-900 text-slate-300">
          <div className="max-w-sm rounded-2xl bg-white/5 p-8 text-center ring-1 ring-white/10">
            <div className="mb-3 text-5xl">📡</div>
            <div className="text-sm font-bold text-red-300">Register server not reachable</div>
            <div className="mt-2 text-xs leading-relaxed text-slate-400">{apiError}</div>
            <button
              onClick={loadCatalog}
              className="mt-5 rounded-xl bg-brand px-6 py-3 text-sm font-bold text-white hover:bg-brand-dark"
            >
              ⟳ Retry connection
            </button>
          </div>
        </div>
      )}
      {!loading && !apiError && (
      <>
      {/* ================= top bar ================= */}
      <header className="flex items-center gap-3 bg-slate-900 px-4 py-2 text-white">
        {/* round badge logo — same as the manager dashboard */}
        <img src={img('logo.png')} alt="Nagoya Cravings"
          className="h-10 w-10 shrink-0 rounded-full ring-1 ring-white/10" />
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-wide">{staff?.branchName || 'YUME GLOBAL LLC POS'}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-emerald-400/40 bg-emerald-400/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300 shadow-sm">
              In-store Register
            </span>
            <BranchBadge branchName={staff?.branchCode} />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span className="rounded-md bg-white/10 px-3 py-1">
            {now.toLocaleDateString('en-GB')}{' '}
            <span className="text-emerald-300">
              {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <span className="text-lg">🧑‍💼</span> Staff: {staff.name} ({staff.role})
          </span>
          {/* Manager/staff with product rights can jump to the dashboard */}
          {(staff.role === 'manager' || staff.role === 'admin') && (
            <>
              <button
                onClick={() => nav('/pos/dashboard')}
                className="hidden rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-emerald-400/50 hover:bg-slate-700 hover:text-emerald-300 md:block"
                title="Manager dashboard (products, stock alerts)"
              >
                📊 Dashboard
              </button>
              <button
                onClick={() => nav('/pos/memos')}
                className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-sky-400/50 hover:text-sky-300"
                title="Find and reprint previous POS memos"
              >
                🧾 Memos
              </button>
              <button
                onClick={() => nav('/pos/returns')}
                className="hidden rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-amber-400/50 hover:bg-slate-700 hover:text-amber-300 md:block"
                title="Customer product return (manager only)"
              >
                ↩️ Returns
              </button>
              <button
                onClick={() => setStockReport(true)}
                className="hidden rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-sky-400/50 hover:bg-slate-700 hover:text-sky-300 md:block"
                title="Stock report (manager only)"
              >
                📦 Stock report
              </button>
            </>
          )}
          {/* Pre-checkout review: physically count items with the customer */}
          <button
            onClick={() => {
              setCounted({});
              setReview(true);
            }}
            disabled={!cartItems.length}
            title="Count all items physically with the customer before final checkout"
            className="hidden rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/30 md:block disabled:cursor-not-allowed disabled:opacity-40"
          >
            🔍 Preview cart
          </button>
          <button
            onClick={() => setConfirmLogout(true)}
            className="rounded-lg border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-red-400/50 hover:bg-slate-700 hover:text-red-300"
            title="End POS session (separate from the EC admin login)"
          >
            ⏻ <span className="ml-1">Logout</span>
          </button>
        </div>
      </header>

      {/* ================= body ================= */}
      <div className="flex min-h-0 flex-1">
        {/* ---------- LEFT: scanner + products ---------- */}
        <section className="flex min-w-0 flex-1 flex-col p-3">
          {/* scanner input */}
          <form
            onSubmit={handleScan}
            className="flex items-center gap-2 rounded-xl border-2 border-dashed border-brand bg-white px-3 py-2 shadow-sm"
          >
            <span className="text-2xl">📷</span>
            <div className="min-w-0 flex-1">
              <label className="block text-[11px] font-bold text-slate-500">
                Barcode scan (use the scanner gun)
              </label>
              <input
                ref={scanRef}
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                inputMode="numeric"
                placeholder="45… JAN code / product ID"
                className="font-mono-jp w-full border-0 text-lg tracking-widest outline-none placeholder:tracking-normal placeholder:text-slate-300"
              />
            </div>
            <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-dark">
              Find
            </button>
          </form>

          {/* search + categories (same line, categories scroll by arrows) */}
          <div className="mt-3 flex items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products (name / Japanese / ID)"
              className="w-56 shrink-0 self-stretch rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand"
            />
            <div className="flex min-w-0 flex-1 items-center gap-1">
              {/* arrow left */}
              <button
                type="button"
                aria-label="Scroll categories left"
                onClick={() => catScroller.current?.scrollBy({ left: -240 })}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-white text-brand shadow-sm transition hover:bg-brand hover:text-white"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
              <div
                ref={catScroller}
                className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {[{ id: 'all', name: 'All' }, ...categories].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveCat(c.id)}
                    className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      activeCat === c.id
                        ? 'bg-brand text-white'
                        : 'bg-white text-slate-600 hover:bg-brand-light'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              {/* arrow right */}
              <button
                type="button"
                aria-label="Scroll categories right"
                onClick={() => catScroller.current?.scrollBy({ left: 240 })}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-white text-brand shadow-sm transition hover:bg-brand hover:text-white"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>
          </div>

          {/* product grid */}
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
              {visible.map((p) => (
                <ProductTile key={p.id} product={p} onAdd={addToCart} />
              ))}
            </div>
            {!visible.length && (
              <div className="grid place-items-center py-20 text-center text-slate-400">
                {products.length === 0 ? (
                  <div>
                    <div className="mb-2 text-4xl">📦</div>
                    <div className="font-bold text-slate-500">No products found in database</div>
                    <div className="mt-1 text-xs">Ask the admin to add products first</div>
                  </div>
                ) : (
                  <div>
                    <div className="text-4xl">🔍</div> No products match this filter / search
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ---------- RIGHT: sales cart (register side) ---------- */}
        <aside className="flex w-[380px] flex-none flex-col border-l-2 border-slate-200 bg-slate-900 text-white">
          {/* cart header */}
          <div className="flex items-center justify-between px-4 py-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <span>🧾</span> Sale items
              <span className={`rounded-full px-2 py-0.5 text-xs ${cartFlash ? 'bg-emerald-400 text-emerald-900' : 'bg-white/10'}`}>
                {qtyCount} pcs
              </span>
            </div>
            <button
              onClick={clearCart}
              className="rounded-md bg-red-600/80 px-3 py-1 text-xs font-bold hover:bg-red-600"
            >
              Clear all
            </button>
          </div>

          {/* items */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2">
            {!cartItems.length && (
              <div className="grid h-full place-items-center px-6 text-center text-sm text-slate-400">
                <div>
                  <div className="mb-2 text-5xl">🛒</div>
                  Scan a barcode or tap a product on the left
                </div>
              </div>
            )}
            {cartItems.map(({ product, qty }) => (
              <div
                key={product.id}
                className="my-1 flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
                  <ProductImg product={product} className="h-full w-full object-contain p-0.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold">{product.name}</div>
                  <div className="text-[10px] text-slate-400">{yen(product.price)}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => changeQty(product.id, -1)} className="grid h-6 w-6 place-items-center rounded-md border border-white/15 bg-slate-700 text-white hover:border-emerald-400/40 hover:bg-slate-600">−</button>
                  <span className="w-7 text-center text-sm font-bold tabular-nums">{qty}</span>
                  <button
                    onClick={() => changeQty(product.id, +1)}
                    disabled={!products.find((p) => p.id === product.id) || products.find((p) => p.id === product.id).stock <= qty}
                    className="grid h-6 w-6 place-items-center rounded-md border border-white/15 bg-slate-700 text-white hover:border-emerald-400/40 hover:bg-slate-600 disabled:opacity-30"
                  >
                    ＋
                  </button>
                </div>
                <div className="w-14 text-right text-sm font-bold tabular-nums">
                  {yen(product.price * qty)}
                </div>
                <button onClick={() => removeItem(product.id)} className="text-slate-500 hover:text-red-400">✕</button>
              </div>
            ))}
          </div>

          {/* totals */}
          <div className="border-t border-white/10 px-4 py-2 text-sm">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal ({qtyCount} pcs)</span>
              <span className="tabular-nums">{yen(total)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>incl. consumption tax 10%</span>
              <span className="tabular-nums">{yen(taxIncl)}</span>
            </div>
          </div>

          {/* total display */}
          <div className="flex items-end justify-between px-4 pb-1">
            <span className="text-xs font-bold text-slate-300">TOTAL (tax incl.)</span>
            <span className="text-4xl font-black tabular-nums text-emerald-400 drop-shadow">
              {total.toLocaleString('ja-JP')}
              <span className="ml-1 text-lg">¥</span>
            </span>
          </div>

          {/* payment method tabs */}
          <div className="mx-3 mt-2 grid grid-cols-4 gap-1 rounded-lg bg-white/5 p-1 text-center text-[11px] font-bold">
            {PAYMENTS.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setPayMethod(m.id);
                  if (m.id !== 'cash') setDeposit('');
                }}
                className={`rounded-md py-2 transition ${payMethod === m.id ? 'bg-brand text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-white/10'}`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* cash deposit */}
          {payMethod === 'cash' ? (
            <div className="px-3 pt-2">
              <div className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5">
                <span className="text-[11px] font-bold text-slate-300">Tendered</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Cash received"
                  className="min-w-0 flex-1 bg-transparent text-right text-xl font-bold tabular-nums text-amber-300 caret-amber-300 outline-none placeholder:text-slate-400 focus:bg-white/5 rounded"
                />
                <span className="font-bold">¥</span>
              </div>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {[1000, 5000, 10000].map((v) => (
                  <button
                    key={v}
                    onClick={() => setDeposit((d) => String((parseInt(d, 10) || 0) + v))}
                    className="rounded-lg border border-white/15 bg-slate-700 py-2 text-xs font-bold tabular-nums text-white transition hover:border-emerald-400/40 hover:bg-slate-600"
                  >
                    ＋{v.toLocaleString()}
                  </button>
                ))}
                <button
                  onClick={() => setDeposit(String(total))}
                  className="rounded-lg border border-emerald-400/30 bg-brand/20 py-2 text-xs font-bold tabular-nums text-emerald-300 transition hover:bg-brand/40"
                >
                  Exact
                </button>
                <button
                  onClick={() => setDeposit('')}
                  className="rounded-lg border border-white/15 bg-slate-700 py-2 text-xs font-bold text-white transition hover:border-red-400/40 hover:bg-slate-600 hover:text-red-300"
                >
                  Clear
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between rounded-lg bg-emerald-950/60 px-3 py-1.5 text-sm">
                <span className="font-bold text-emerald-300">Change</span>
                <span className={`text-2xl font-black tabular-nums ${change < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                  {change < 0 ? `Short -${yen(-change)}` : yen(change)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mx-3 mt-2 rounded-lg bg-white/5 px-3 py-4 text-center text-xs text-slate-400">
              Waiting for {PAYMENTS.find((m) => m.id === payMethod)?.label} terminal…
              <div className="mt-1 font-bold text-slate-300">Press Checkout after the terminal confirms</div>
            </div>
          )}

          {/* checkout button */}
          <div className="flex gap-2 p-3">
            <button
              onClick={holdCart}
              className="rounded-xl bg-white/10 px-4 py-4 text-sm font-bold text-slate-300 hover:bg-white/20"
              title={cart.length ? 'Hold the transaction' : 'Recall the most recent held transaction'}
            >
              Hold{heldTransactions.length ? ` (${heldTransactions.length})` : ''}
            </button>
            <button
              onClick={checkout}
              disabled={!cartItems.length || posting}
              className="flex-1 rounded-xl bg-brand py-4 text-lg font-black tracking-widest text-white shadow-lg transition hover:bg-brand-dark active:scale-95 disabled:opacity-30"
            >
              {posting ? 'SAVING…' : (
                <>
                  CHECKOUT
                  <span className="ml-1 text-[10px] font-bold opacity-70">
                    {payMethod === 'cash' ? '💵 opens drawer' : ''}
                  </span>
                </>
              )}
            </button>
          </div>
        </aside>
      </div>

      {/* ================= toast / flash ================= */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white shadow-xl">
          {toastMsg}
        </div>
      )}

      {/* ============ pre-checkout counting preview modal ============ */}
      {review && paid == null && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4"
          onClick={() => setReview(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white text-slate-800 shadow-2xl font-jp"
          >
            <div className="flex items-center gap-2 bg-amber-500 px-4 py-3 text-white">
              <span className="text-xl">🔍</span>
              <div className="flex-1">
                <div className="text-sm font-black tracking-wide">PRE-EXIT COUNT</div>
                <div className="text-[11px] opacity-90">Match every item physically with the customer before paying</div>
              </div>
              <button onClick={() => setReview(false)} className="grid h-8 w-8 place-items-center rounded-lg bg-white/20 hover:bg-white/30">✕</button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {cartItems.map(({ product, qty }) => (
                <button
                  key={product.id}
                  onClick={() => setCounted((c) => ({ ...c, [product.id]: !c[product.id] }))}
                  className={`my-1 flex w-full items-center gap-3 rounded-xl border-2 p-2 text-left transition ${
                    counted[product.id]
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-slate-200 bg-white hover:border-amber-400'
                  }`}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100">
                    <ProductImg product={product} className="h-full w-full object-contain p-0.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm font-bold ${counted[product.id] ? 'text-emerald-700 line-through' : ''}`}>
                      {product.name}
                    </div>
                    <div className="text-[11px] text-slate-500">{yen(product.price)} × {qty}</div>
                  </div>
                  <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs font-bold text-white">×{qty}</span>
                  <span className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold ${
                    counted[product.id] ? 'bg-emerald-500 text-white' : 'border-2 border-dashed border-slate-300 text-transparent'
                  }`}>✓</span>
                </button>
              ))}
            </div>

            <div className="border-t bg-slate-50 px-4 py-3">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-bold text-slate-600">
                  Counted {cartItems.filter((c) => counted[c.id]).reduce((n, c) => n + c.qty, 0)} / {qtyCount} pcs
                </span>
                <span className="font-black text-slate-800">Total {yen(total)}</span>
              </div>
              {cartItems.every((c) => counted[c.id]) ? (
                <button
                  onClick={() => setReview(false)}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-black tracking-widest text-white hover:bg-emerald-700"
                >
                  ✅ ALL COUNTED — Go to payment
                </button>
              ) : (
                <div className="rounded-xl bg-slate-200 py-3 text-center text-sm font-bold text-slate-500">
                  Tick items as you count them…
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= logout confirmation modal ================= */}
      {confirmLogout && (
        <div
          className="rcpt-backdrop fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setConfirmLogout(false)}
        >
          <div
            className="rcpt-pop w-[360px] rounded-xl bg-slate-900 p-6 text-center shadow-2xl ring-1 ring-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-500/15 text-2xl">
              🚪
            </div>
            <h3 className="mt-3 text-lg font-bold text-white">Log out of the register?</h3>
            <p className="mt-1 text-xs text-slate-400">
              The POS session will end on this device.
              {cartItems.length > 0 && (
                <>
                  <br />
                  <span className="font-bold text-amber-400">
                    ⚠ Cart will be cleared — {qtyCount} item{qtyCount > 1 ? 's' : ''} ({yen(total)})
                  </span>
                </>
              )}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setConfirmLogout(false)}
                className="flex-1 rounded-lg bg-slate-700 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-600"
              >
                ← Cancel
              </button>
              <button
                onClick={() => {
                  setConfirmLogout(false);
                  clearPosAuth();
                  nav('/pos/login', { replace: true }); // SPA navigation — no full reload
                }}
                className="flex-1 rounded-lg bg-red-600 py-2.5 text-xs font-bold text-white shadow transition hover:bg-red-500"
              >
                ⏻ Log out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= receipt modal ================= */}
      {paid && (
        <div
          className="rcpt-backdrop fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setPaid(null)}
        >
          <div className="rcpt-pop w-[340px]" onClick={(e) => e.stopPropagation()}>
            {/* success banner — big, eye-catching */}
            <div className="rcpt-success rounded-t-xl px-4 pb-4 pt-5 text-center shadow-lg">
              <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-white/20 text-xl font-black">
                ✓
              </div>
              <div className="mt-1.5 text-[11px] font-bold tracking-[0.2em] opacity-90">
                CHECKOUT COMPLETE · 売上完了
              </div>
              <div className="mt-1 text-3xl font-black tabular-nums">{yen(paid.total)}</div>
              <div className="text-[11px] opacity-85">
                Change {yen(paid.change)} · {paid.qtyCount} items · {paid.payments.label}
              </div>
            </div>

            {/* receipt paper (perforated edges) — ONLY this prints */}
            <div
              className="print-area rcpt-paper px-4 pb-4 pt-5 text-slate-800"
              style={{ fontFamily: 'monospace, serif' }}
            >
              <div className="text-center">
                <img src={img('logo.png')} alt="Nagoya Cravings"
                  className="mx-auto mb-1 h-16 w-16 rounded-full" />
              </div>
              <div className="text-center font-black tracking-wide" style={{ fontFamily: 'Arial, sans-serif', fontSize: '18pt', lineHeight: 1.1 }}>
                {staff.branchName || 'Nagoya Cravings'}
              </div>
              <div className="mt-1 text-center text-[11px] text-slate-500">
                {staff.branchAddress && <><div>{staff.branchAddress}</div></>}
                {staff.branchPhone && <div>TEL {staff.branchPhone}</div>}
                <div>RECEIPT</div>
              </div>
              <hr className="my-2 border-dashed border-slate-300" />
              <div className="text-[11px]">
                {paid.issued.toLocaleString('en-GB')} · {paid.no}
              </div>
              <div className="mt-2 text-[11px] text-slate-500">Tax-inclusive pricing (10%)</div>
              <table className="w-full text-xs">
                <tbody>
                  {paid.items.map((c) => (
                    <tr key={c.id}>
                      <td className="py-0.5">{c.product.name}</td>
                      <td className="text-right tabular-nums whitespace-nowrap">
                        {c.qty}×{yen(c.product.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <hr className="my-2 border-dashed border-slate-300" />
              <div className="flex justify-between text-xs">
                <span>Items</span>
                <span className="tabular-nums">{paid.qtyCount} pcs</span>
              </div>
              <div className="flex justify-between text-sm font-bold">
                <span>TOTAL (tax incl.)</span>
                <span className="tabular-nums">{yen(paid.total)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>incl. consumption tax 10%</span>
                <span className="tabular-nums">{yen(paid.taxIncl)}</span>
              </div>
              <div className="mt-1 flex justify-between text-xs">
                <span>Paid ({paid.payments.label})</span>
                <span className="tabular-nums">{yen(paid.deposit)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold">
                <span>Change</span>
                <span className="tabular-nums">{yen(paid.change)}</span>
              </div>
              <hr className="my-2 border-dashed border-slate-300" />
              <div className="text-center text-[10px] text-slate-400">
                Thank you for shopping at Nagoya Cravings!
                <br />
                Please come again.
              </div>
            </div>
            <div className="rcpt-cut text-center">✂ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─</div>

            <div className="mt-3 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 rounded-lg bg-slate-800 py-2.5 text-xs font-bold text-white shadow hover:bg-slate-700"
              >
                🖨 Print
              </button>
              <button
                onClick={() => setPaid(null)}
                className="flex-1 rounded-lg bg-brand py-2.5 text-xs font-bold text-white shadow hover:bg-brand-dark"
              >
                Next customer →
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}

      {/* stock report overlay — rendered inside the register layout but
       * portaled to <body>, so it can take the whole screen and print
       * as a standalone A4 document */}
      {stockReport && (
        <StockReportModal open onClose={() => setStockReport(false)} />
      )}
    </div>
  );
}
