import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { apiUrl, BASENAME } from '../base';
import { clearPosAuth, getPosAuth, posFetch } from '../posAuth';

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');
const STATUSES = ['new', 'preparing', 'ready', 'served', 'checked_out'];

export default function RestaurantDashboard() {
  const auth = getPosAuth();
  const nav = useNavigate();
  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [menu, setMenu] = useState([]);
  const [tab, setTab] = useState('orders');
  const [error, setError] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [menuForm, setMenuForm] = useState({ name: '', nameJp: '', description: '', price: '', category: '', isAvailable: true });

  const manager = auth?.role === 'manager' || auth?.role === 'admin';

  const load = useCallback(async () => {
    setError('');
    try {
      const [ordersRes, tablesRes, menuRes] = await Promise.all([
        posFetch('/api/restaurant/orders'),
        posFetch('/api/restaurant/tables'),
        posFetch('/api/restaurant/menu/manage'),
      ]);
      const [ordersData, tablesData, menuData] = await Promise.all([ordersRes.json(), tablesRes.json(), menuRes.json()]);
      setOrders(ordersData.orders || []);
      setTables(tablesData.tables || []);
      setMenu(menuData.items || []);
    } catch (e) {
      if (e?.authFailed) { clearPosAuth(); nav('/pos/login'); return; }
      setError(e.message);
    }
  }, [nav]);

  useEffect(() => { if (auth) load(); }, [auth, load]);

  if (!auth) return <Navigate to="/pos/login" replace />;

  const action = async (url, options = {}) => {
    try {
      const res = await posFetch(url, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Request failed');
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const setStatus = (id, status) => action(`/api/restaurant/orders/${id}/status`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
  });

  const checkout = (id) => action(`/api/restaurant/orders/${id}/checkout`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentMethod: 'cash' }),
  });

  const createTable = () => action('/api/restaurant/tables', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tableNumber: tableNumber.trim() }),
  }).then(() => setTableNumber(''));

  const deleteTable = (id) => action(`/api/restaurant/tables/${id}`, { method: 'DELETE' });

  const createMenu = () => action('/api/restaurant/menu/manage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...menuForm, price: Number(menuForm.price), isAvailable: menuForm.isAvailable ? 1 : 0 }),
  }).then(() => setMenuForm({ name: '', nameJp: '', description: '', price: '', category: '', isAvailable: true }));

  const deleteMenu = (id) => action(`/api/restaurant/menu/manage/${id}`, { method: 'DELETE' });
  const editMenu = (item) => {
    const name = window.prompt('Menu item name', item.name);
    if (name === null) return;
    const price = window.prompt('Price', item.price);
    if (price === null) return;
    action(`/api/restaurant/menu/manage/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        nameJp: item.name_jp || '',
        description: item.description || '',
        price: Number(price),
        imageUrl: item.image_url || '',
        category: item.category || '',
        isAvailable: item.is_available,
        sortOrder: item.sort_order || 0,
      }),
    });
  };

  const activeOrders = useMemo(() => orders.filter((o) => o.status !== 'checked_out' && o.status !== 'cancelled'), [orders]);
  const qrUrl = (token) => {
    const base = window.location.origin + (BASENAME || '');
    return `${base}/restaurant/table/${encodeURIComponent(token)}`;
  };
  const printOrder = (order) => {
    const html = `<html><head><title>Order ${order.order_no}</title><style>@page{margin:8mm}body{font-family:sans-serif;width:72mm}h2{margin:0}.line{border-top:1px dashed #000;margin:8px 0}td{padding:3px}</style></head><body><h2>Table ${order.table_number}</h2><div>Order ${order.order_no}</div><div>${new Date(order.created_at).toLocaleString()}</div><div class="line"></div><table width="100%">${order.items.map(i => `<tr><td>${i.qty} x ${i.name}</td><td align="right">${yen(i.line_total)}</td></tr>`).join('')}</table><div class="line"></div><b>Total ${yen(order.subtotal)}</b>${order.customer_note ? `<p>Note: ${order.customer_note}</p>` : ''}<script>print();</script></body></html>`;
    const win = window.open('', '_blank', 'width=420,height=700');
    if (win) { win.document.write(html); win.document.close(); }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-slate-950/95 px-4 py-3 backdrop-blur">
        <div>
          <div className="text-lg font-black">Nagoya Restaurant Dashboard</div>
          <div className="text-[11px] text-slate-400">{auth.name} · {auth.role}</div>
        </div>
        <button onClick={() => nav('/pos/dashboard')} className="ml-auto rounded-lg border border-white/15 px-3 py-2 text-xs font-bold">POS dashboard</button>
      </header>

      <nav className="flex gap-2 border-b border-white/10 px-4 py-3">
        {['orders', ...(manager ? ['tables', 'menu'] : [])].map((name) => (
          <button key={name} onClick={() => setTab(name)} className={`rounded-lg px-4 py-2 text-xs font-black capitalize ${tab === name ? 'bg-orange-500 text-white' : 'bg-white/10 text-slate-300'}`}>{name}</button>
        ))}
      </nav>

      {error && <div className="mx-4 mt-4 rounded-xl bg-red-500/20 p-3 text-sm font-bold text-red-200">{error}</div>}

      {tab === 'orders' && (
        <div className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {STATUSES.filter((s) => s !== 'checked_out').map((status) => (
              <section key={status} className="rounded-2xl border border-white/10 bg-slate-900 p-3">
                <h2 className="mb-3 text-xs font-black uppercase tracking-wide text-orange-300">{status} ({activeOrders.filter(o => o.status === status).length})</h2>
                <div className="space-y-3">
                  {activeOrders.filter(o => o.status === status).map((order) => (
                    <article key={order.id} className="rounded-xl bg-white p-3 text-slate-900">
                      <div className="flex items-center justify-between">
                        <b>Table {order.table_number}</b>
                        <span className="text-[10px] text-slate-400">{order.order_no}</span>
                      </div>
                      <div className="mt-2 space-y-1 text-xs">
                        {order.items.map((item, i) => <div key={i}>{item.qty} × {item.name}</div>)}
                      </div>
                      {order.customer_note && <div className="mt-2 text-xs font-bold text-amber-700">Note: {order.customer_note}</div>}
                      <div className="mt-2 font-black">{yen(order.subtotal)}</div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {status === 'new' && <button onClick={() => setStatus(order.id, 'preparing')} className="rounded-lg bg-amber-500 px-2 py-1.5 text-[10px] font-black">Cooking</button>}
                        {status === 'preparing' && <button onClick={() => setStatus(order.id, 'ready')} className="rounded-lg bg-sky-600 px-2 py-1.5 text-[10px] font-black text-white">Ready</button>}
                        {status === 'ready' && <button onClick={() => setStatus(order.id, 'served')} className="rounded-lg bg-emerald-600 px-2 py-1.5 text-[10px] font-black text-white">Served</button>}
                        {status === 'served' && <button onClick={() => checkout(order.id)} className="rounded-lg bg-slate-900 px-2 py-1.5 text-[10px] font-black text-white">Checkout</button>}
                        <button onClick={() => printOrder(order)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-[10px] font-black">Print</button>
                        <button onClick={() => setStatus(order.id, 'cancelled')} className="rounded-lg px-2 py-1.5 text-[10px] font-black text-red-600">Cancel</button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {tab === 'tables' && manager && (
        <div className="p-4">
          <div className="flex gap-2">
            <input value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} placeholder="Table number" className="rounded-lg px-3 py-2 text-slate-900" />
            <button onClick={createTable} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-black">Create table</button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {tables.map((table) => (
              <article key={table.id} className="rounded-2xl bg-white p-4 text-slate-900">
                <div className="text-lg font-black">Table {table.table_number}</div>
                <img className="mx-auto mt-3 h-44 w-44" alt={`QR for table ${table.table_number}`} src={`https://api.qrserver.com/v1/create-qr-code/?size=176x176&data=${encodeURIComponent(qrUrl(table.qr_token))}`} />
                <div className="mt-2 break-all text-[10px] text-slate-500">{qrUrl(table.qr_token)}</div>
                <button onClick={() => deleteTable(table.id)} className="mt-3 rounded-lg bg-red-100 px-3 py-2 text-xs font-black text-red-700">Delete</button>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'menu' && manager && (
        <div className="p-4">
          <div className="grid gap-2 rounded-2xl bg-white p-4 text-slate-900 md:grid-cols-2">
            {[
              ['name', 'Name'], ['nameJp', 'Japanese name'], ['description', 'Description'], ['price', 'Price'], ['category', 'Category'],
            ].map(([key, label]) => (
              <label key={key} className="text-xs font-bold">
                {label}
                <input type={key === 'price' ? 'number' : 'text'} value={menuForm[key]} onChange={(e) => setMenuForm({ ...menuForm, [key]: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
            ))}
            <label className="flex items-center gap-2 text-xs font-bold md:col-span-2">
              <input type="checkbox" checked={menuForm.isAvailable} onChange={(e) => setMenuForm({ ...menuForm, isAvailable: e.target.checked })} /> Available
            </label>
            <button onClick={createMenu} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-black text-white md:col-span-2">Add menu item</button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {menu.map((item) => (
              <article key={item.id} className="rounded-xl bg-white p-4 text-slate-900">
                <div className="font-black">{item.name}</div>
                <div className="text-xs text-slate-500">{item.category || 'Uncategorized'} · {yen(item.price)}</div>
                <div className="mt-2 text-xs">{item.is_available ? 'Available' : 'Unavailable'}</div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => editMenu(item)} className="rounded-lg bg-sky-100 px-3 py-2 text-xs font-black text-sky-700">Edit</button>
                  <button onClick={() => deleteMenu(item.id)} className="rounded-lg bg-red-100 px-3 py-2 text-xs font-black text-red-700">Delete</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
