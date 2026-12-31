import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiUrl } from '../base';
import BranchBadge from '../components/BranchBadge';

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');

export default function RestaurantMenu() {
  const { token } = useParams();
  const [table, setTable] = useState(null);
  const [items, setItems] = useState([]);
  const [cart, setCart] = useState({});
  const [menuSearch, setMenuSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [billRequested, setBillRequested] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(apiUrl(`/api/restaurant/table/${encodeURIComponent(token)}`));
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Table QR is invalid');
        setTable(data.table);
        setItems(data.items || []);
      } catch (e) { setError(e.message); }
    })();
  }, [token]);

  const categories = useMemo(() => [...new Set(
    items.map((item) => String(item.category ?? '').trim()).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b)), [items]);
  const filteredItems = useMemo(() => {
    const term = menuSearch.trim().toLowerCase();
    return items.filter((item) => {
      const category = String(item.category ?? '').trim();
      const matchesCategory = !categoryFilter
        || (categoryFilter === '__uncategorized__' ? !category : category === categoryFilter);
      const matchesSearch = !term || [
        item.name,
        item.name_jp,
        item.description,
        item.category,
        item.price,
      ].some((value) => String(value ?? '').toLowerCase().includes(term));
      return matchesCategory && matchesSearch;
    });
  }, [items, menuSearch, categoryFilter]);

  const cartItems = useMemo(() => items
    .filter((item) => cart[item.id])
    .map((item) => ({ ...item, qty: cart[item.id] })),
  [items, cart]);
  const total = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);

  const changeQty = (item, delta) => setCart((prev) => {
    const qty = Math.max(0, (prev[item.id] || 0) + delta);
    const next = { ...prev };
    if (qty) next[item.id] = qty;
    else delete next[item.id];
    return next;
  });

  const submitOrder = async () => {
    if (!cartItems.length && !note.trim()) {
      setError(items.length ? 'Select a menu item or enter a kitchen note.' : 'No menu items are available. Please enter a kitchen note or ask staff.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(apiUrl('/api/restaurant/orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableToken: token,
          note,
          items: cartItems.map((item) => ({ id: item.id, qty: item.qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Order failed');
      setSuccess(`Order ${data.orderNo} sent to the kitchen.`);
      setCart({});
      setNote('');
    } catch (e) { setError(e.message); }
    finally { setSubmitting(false); }
  };

  const requestBill = async () => {
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(apiUrl('/api/restaurant/sessions/request-bill'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableToken: token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not request bill');
      setBillRequested(true);
      setSuccess(`Bill requested for Table ${data.tableNumber}. Please go to the counter.`);
    } catch (e) { setError(e.message); }
    finally { setSubmitting(false); }
  };

  if (error && !table) return <div className="grid min-h-screen place-items-center bg-slate-100 p-6 text-center font-bold text-red-600">{error}</div>;
  if (!table) return <div className="grid min-h-screen place-items-center bg-slate-100 text-slate-500">Loading table menu...</div>;

  return (
    <main className="min-h-screen bg-orange-50 pb-28">
      <header className="sticky top-0 z-20 border-b border-orange-100 bg-white/95 px-4 py-4 shadow-sm backdrop-blur">
        <div className="mx-auto max-w-3xl">
          <div className="text-xl font-black text-slate-900">Nagoya Cravings Restaurant</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-orange-600">Table {table.table_number}</span>
            <BranchBadge branchName={table.branch_name} />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl p-4">
        <div className="mb-4 rounded-2xl border border-orange-200 bg-orange-50 p-3 text-xs font-bold text-orange-900">
          📷 Open your phone Camera and point it at the table QR. Tap the link when it appears; no QR app is required.
        </div>
        {error && <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
        {success && <div className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-700">{success}</div>}

        {items.length > 0 && (
          <section className="mb-4 rounded-2xl border border-orange-100 bg-white p-3 shadow-sm" aria-label="Filter restaurant menu">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
              <label className="block">
                <span className="sr-only">Search menu by name or description</span>
                <span className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-100">
                  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0 text-slate-400">
                    <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="1.7" />
                    <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                  </svg>
                  <input
                    value={menuSearch}
                    onChange={(event) => setMenuSearch(event.target.value)}
                    placeholder="Search dishes..."
                    className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />
                  {menuSearch && (
                    <button type="button" onClick={() => setMenuSearch('')} className="rounded px-1 text-lg leading-none text-slate-400 hover:text-slate-700" aria-label="Clear menu search">×</button>
                  )}
                </span>
              </label>
              <label>
                <span className="sr-only">Filter menu by category</span>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                >
                  <option value="">All categories</option>
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                  {items.some((item) => !String(item.category ?? '').trim()) && <option value="__uncategorized__">Uncategorized</option>}
                </select>
              </label>
            </div>
            <div aria-live="polite" className="mt-2 text-xs text-slate-500">
              Showing <span className="font-bold text-slate-700">{filteredItems.length}</span> of {items.length} dishes
            </div>
          </section>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {items.length === 0 && (
            <div className="sm:col-span-2 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
              <div className="text-4xl">🍽️</div>
              <div className="mt-2 text-lg font-black text-amber-900">No menu has been added yet</div>
              <div className="mt-1 text-sm font-bold text-amber-700">Please ask restaurant staff, or send a kitchen note below.</div>
            </div>
          )}
          {filteredItems.map((item) => (
            <article key={item.id} className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
              {item.image_url && <img src={apiUrl(item.image_url)} alt={item.name} className="mb-3 h-40 w-full rounded-xl object-cover" />}
              <div className="font-black text-slate-800">{item.name}</div>
              {item.name_jp && <div className="text-xs text-slate-400">{item.name_jp}</div>}
              {item.description && <div className="mt-2 text-xs text-slate-500">{item.description}</div>}
              <div className="mt-3 flex items-center justify-between">
                <div className="font-black text-orange-600">{yen(item.price)}</div>
                <div className="flex items-center gap-2">
                  <button onClick={() => changeQty(item, -1)} className="h-8 w-8 rounded-full bg-slate-100 font-black">−</button>
                  <span className="w-5 text-center font-bold">{cart[item.id] || 0}</span>
                  <button onClick={() => changeQty(item, 1)} className="h-8 w-8 rounded-full bg-orange-500 font-black text-white">+</button>
                </div>
              </div>
            </article>
          ))}
          {items.length > 0 && filteredItems.length === 0 && (
            <div className="sm:col-span-2 rounded-2xl border border-dashed border-orange-200 bg-white p-8 text-center">
              <h2 className="font-black text-slate-800">No matching dishes</h2>
              <p className="mt-1 text-sm text-slate-500">Try a different name or category.</p>
              <button type="button" onClick={() => { setMenuSearch(''); setCategoryFilter(''); }} className="mt-4 rounded-xl bg-orange-100 px-4 py-2 text-sm font-bold text-orange-800 hover:bg-orange-200">
                Clear filters
              </button>
            </div>
          )}
        </div>

        <label className="mt-5 block">
          <span className="text-xs font-black text-slate-600">Kitchen note (optional)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 p-3" rows={3} />
        </label>
        <button onClick={requestBill} disabled={submitting || billRequested} className="mt-4 w-full rounded-xl border-2 border-orange-500 bg-white px-4 py-3 text-sm font-black text-orange-700 disabled:opacity-50">
          {billRequested ? '✓ Bill requested — please go to counter' : '🧾 Request bill / checkout'}
        </button>
      </div>

      {(cartItems.length > 0 || note.trim()) && (
        <div className="fixed inset-x-0 bottom-0 border-t border-orange-100 bg-white p-3 shadow-[0_-8px_30px_rgba(0,0,0,.12)]">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-500">{cartItems.length ? `${cartItems.reduce((sum, item) => sum + item.qty, 0)} item(s)` : 'Kitchen note request'}</div>
              <div className="text-xl font-black text-slate-900">{cartItems.length ? yen(total) : 'Send note'}</div>
            </div>
            <button onClick={submitOrder} disabled={submitting} className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-black text-white disabled:opacity-50">
              {submitting ? 'Sending...' : 'Send order'}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
