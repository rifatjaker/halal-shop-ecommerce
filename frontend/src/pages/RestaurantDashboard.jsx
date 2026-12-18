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
  const editTable = (table) => {
    const number = window.prompt('Table number', table.table_number);
    if (number === null || !number.trim()) return;
    action(`/api/restaurant/tables/${table.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableNumber: number.trim() }),
    });
  };
  const printTableQr = (table) => {
    const url = qrUrl(table.qr_token);
    const qrImage = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(url)}`;
    const html = `<!doctype html><html><head><title>Table ${table.table_number} QR</title><style>
      @page { size: 60mm 60mm; margin: 3mm; }
      body { margin:0; font-family:Arial,sans-serif; text-align:center; color:#111; }
      .sticker { width:54mm; height:54mm; display:flex; flex-direction:column; align-items:center; justify-content:center; box-sizing:border-box; border:1px solid #bbb; }
      h1 { margin:0 0 2mm; font-size:16pt; }
      img { width:38mm; height:38mm; }
      .hint { margin-top:1mm; font-size:8pt; }
    </style></head><body><div class="sticker"><h1>Table ${table.table_number}</h1><img src="${qrImage}"><div class="hint">Scan to order</div></div><script>window.onload=()=>window.print();</script></body></html>`;
    const win = window.open('', '_blank', 'width=520,height=620');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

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
  const today = new Date().toDateString();
  const todayRevenue = useMemo(() => orders
    .filter((o) => o.status === 'checked_out' && o.checked_out_at && new Date(o.checked_out_at).toDateString() === today)
    .reduce((sum, o) => sum + Number(o.subtotal || 0), 0), [orders, today]);
  const todayOrderCount = useMemo(() => orders
    .filter((o) => o.status === 'checked_out' && o.checked_out_at && new Date(o.checked_out_at).toDateString() === today)
    .length, [orders, today]);
  const occupiedTables = useMemo(() => new Set(activeOrders.map((o) => o.table_id)).size, [activeOrders]);
  const availableMenu = useMemo(() => menu.filter((item) => item.is_available).length, [menu]);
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
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(249,115,22,.18),_transparent_35%),linear-gradient(135deg,#09090b,#17130f)] text-white">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-orange-300/15 bg-slate-950/85 px-4 py-3 backdrop-blur">
        <div>
          <div className="text-xl font-black tracking-tight">Nagoya Restaurant <span className="text-orange-400">Command Center</span></div>
          <div className="text-[11px] text-slate-400">{auth.name} · {auth.role}</div>
        </div>
        <button
          onClick={() => nav('/pos/dashboard')}
          className="ml-auto min-w-fit rounded-xl border border-sky-300/40 bg-sky-500/20 px-4 py-2 text-sm font-black text-white shadow-sm transition hover:bg-sky-500"
          title="Open POS dashboard"
        >
          ← POS Dashboard
        </button>
        <button
          onClick={() => { clearPosAuth(); nav('/pos/login'); }}
          className="rounded-xl border border-red-400/30 bg-red-500/15 px-3 py-2 text-xs font-black text-red-200 transition hover:bg-red-500 hover:text-white"
          title="Logout"
        >
          ⏻ <span className="ml-1">Logout</span>
        </button>
      </header>

      <nav className="flex gap-2 border-b border-white/10 px-4 py-3">
        {['orders', ...(manager ? ['tables', 'menu'] : [])].map((name) => (
          <button key={name} onClick={() => setTab(name)} className={`rounded-xl px-5 py-2.5 text-xs font-black capitalize transition ${tab === name ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white shadow-lg shadow-orange-950/40' : 'bg-white/10 text-slate-300 hover:bg-white/15'}`}>{name}</button>
        ))}
      </nav>

      {error && <div className="mx-4 mt-4 rounded-xl bg-red-500/20 p-3 text-sm font-bold text-red-200">{error}</div>}

      {tab === 'orders' && (
        <div className="p-4">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              { icon: '🍽️', label: 'Active orders', value: activeOrders.length, cls: 'from-orange-500 to-red-500' },
              { icon: '🪑', label: 'Tables occupied', value: occupiedTables, cls: 'from-violet-500 to-indigo-600' },
              { icon: '🧾', label: "Today's orders", value: todayOrderCount, cls: 'from-sky-500 to-blue-600' },
              { icon: '💰', label: "Today's revenue", value: yen(todayRevenue), cls: 'from-emerald-500 to-teal-600' },
              { icon: '🍜', label: 'Available menu', value: availableMenu, cls: 'from-amber-400 to-orange-500' },
            ].map((card) => (
              <div key={card.label} className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${card.cls} p-4 shadow-xl shadow-black/20`}>
                <div className="absolute -right-4 -top-5 text-7xl opacity-10">{card.icon}</div>
                <div className="text-2xl">{card.icon}</div>
                <div className="mt-2 text-[10px] font-black uppercase tracking-[.18em] text-white/75">{card.label}</div>
                <div className="mt-1 text-2xl font-black tabular-nums text-white">{card.value}</div>
              </div>
            ))}
          </section>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {STATUSES.filter((s) => s !== 'checked_out').map((status) => (
              <section key={status} className="min-h-64 rounded-2xl border border-white/10 bg-slate-950/70 p-3 shadow-xl shadow-black/20 backdrop-blur">
                <h2 className="mb-3 flex items-center justify-between text-xs font-black uppercase tracking-[.16em] text-orange-300">
                  <span>{status}</span>
                  <span className="rounded-full bg-orange-500/20 px-2 py-1 text-white">{activeOrders.filter(o => o.status === status).length}</span>
                </h2>
                <div className="space-y-3">
                  {activeOrders.filter(o => o.status === status).map((order) => (
                    <article key={order.id} className="rounded-xl border-l-4 border-orange-500 bg-white p-3 text-slate-900 shadow-lg">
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
                <div className="mt-3 flex gap-2">
                  <button onClick={() => editTable(table)} className="rounded-lg bg-sky-100 px-3 py-2 text-xs font-black text-sky-700">Edit</button>
                  <button onClick={() => printTableQr(table)} className="rounded-lg bg-emerald-100 px-3 py-2 text-xs font-black text-emerald-700">Print QR</button>
                  <button onClick={() => deleteTable(table.id)} className="rounded-lg bg-red-100 px-3 py-2 text-xs font-black text-red-700">Delete</button>
                </div>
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
      <footer className="mt-8 border-t border-orange-300/15 bg-slate-950/70 px-4 py-5 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <div>
            <div className="text-sm font-black text-white">Nagoya Cravings Restaurant</div>
            <div className="text-[11px]">Restaurant operations · Kitchen · Tables · Sales</div>
          </div>
          <div className="text-[11px]">
            Logged in: <span className="font-bold text-orange-300">{auth.name}</span>
            <span className="mx-2 text-slate-600">•</span>
            © {new Date().getFullYear()} Nagoya Cravings
          </div>
        </div>
      </footer>
    </main>
  );
}
