import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { apiUrl, BASENAME } from '../base';
import { clearPosAuth, getPosAuth, posFetch } from '../posAuth';
import BranchBadge from '../components/BranchBadge';
import { img } from '../data/mockData';
import usePosDocumentTitle from '../usePosDocumentTitle';

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');
const STATUSES = ['new', 'preparing', 'ready', 'served', 'checked_out'];

export default function RestaurantDashboard() {
  usePosDocumentTitle();
  const auth = useMemo(() => getPosAuth(), []);
  const nav = useNavigate();
  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [menu, setMenu] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [billTableNumber, setBillTableNumber] = useState('');
  const [counterBill, setCounterBill] = useState(null);
  const [tab, setTab] = useState('orders');
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [tableNumber, setTableNumber] = useState('');
  const [menuForm, setMenuForm] = useState({ name: '', nameJp: '', description: '', price: '', category: '', imageUrl: '', isAvailable: true });
  const [editingMenuId, setEditingMenuId] = useState(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [menuDeleteTarget, setMenuDeleteTarget] = useState(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [summaryDetail, setSummaryDetail] = useState(null);
  const [openingPosDashboard, setOpeningPosDashboard] = useState(false);
  const [menuSuccess, setMenuSuccess] = useState('');
  const [takeawayCart, setTakeawayCart] = useState({});
  const [takeawayCustomer, setTakeawayCustomer] = useState('');
  const [takeawayPhone, setTakeawayPhone] = useState('');
  const [takeawayNote, setTakeawayNote] = useState('');
  const [takeawayPayment, setTakeawayPayment] = useState('cash');
  const [takeawayBusy, setTakeawayBusy] = useState(false);

  const manager = auth?.role === 'manager' || auth?.role === 'admin';
  const openPosDashboard = () => {
    if (openingPosDashboard) return;
    setOpeningPosDashboard(true);
    setTimeout(() => nav('/pos/dashboard'), 700);
  };
  const filteredMenu = useMemo(() => {
    const term = menuSearch.trim().toLowerCase();
    if (!term) return menu;
    return menu.filter((item) => [
      item.name,
      item.name_jp,
      item.description,
      item.category,
      item.price,
    ].some((value) => String(value ?? '').toLowerCase().includes(term)));
  }, [menu, menuSearch]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [ordersRes, tablesRes, menuRes, sessionsRes] = await Promise.all([
        posFetch('/api/restaurant/orders'),
        posFetch('/api/restaurant/tables'),
        posFetch('/api/restaurant/menu/manage'),
        posFetch('/api/restaurant/sessions'),
      ]);
      const [ordersData, tablesData, menuData, sessionsData] = await Promise.all([ordersRes.json(), tablesRes.json(), menuRes.json(), sessionsRes.json()]);
      setOrders(ordersData.orders || []);
      setTables(tablesData.tables || []);
      setMenu(menuData.items || []);
      setSessions(sessionsData.sessions || []);
    } catch (e) {
      if (e?.authFailed) { clearPosAuth(); nav('/pos/login'); return; }
      setError(e.message);
    }
  }, [nav]);

  useEffect(() => { if (auth) load(); }, [auth, load]);
  useEffect(() => {
    if (!toast) return undefined;
    const timeout = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!menuSuccess) return undefined;
    const timeout = setTimeout(() => setMenuSuccess(''), 2600);
    return () => clearTimeout(timeout);
  }, [menuSuccess]);

  useEffect(() => {
    if (!summaryDetail) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSummaryDetail(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [summaryDetail]);

  const showToast = (message, type = 'success') => setToast({ message, type });

  if (!auth) return <Navigate to="/pos/login" replace />;

  const action = async (url, options = {}, successMessage = '') => {
    try {
      const res = await posFetch(url, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Request failed');
      await load();
      if (successMessage) showToast(successMessage);
      return true;
    } catch (e) {
      setError(e.message);
      showToast(e.message || 'Request failed', 'error');
      return false;
    }
  };

  const setStatus = (id, status) => action(`/api/restaurant/orders/${id}/status`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
  });

  const takeawayItems = menu
    .filter((item) => item.is_available && (takeawayCart[item.id] || 0) > 0)
    .map((item) => ({
      ...item,
      qty: takeawayCart[item.id],
      lineTotal: Number(item.price) * takeawayCart[item.id],
    }));
  const takeawayTotal = takeawayItems.reduce((sum, item) => sum + item.lineTotal, 0);

  const createTakeawayOrder = async () => {
    if (!takeawayItems.length) {
      showToast('Select at least one takeaway item.', 'error');
      return;
    }
    setTakeawayBusy(true);
    try {
      const res = await posFetch('/api/restaurant/takeaway/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: takeawayCustomer,
          customerPhone: takeawayPhone,
          note: takeawayNote,
          paymentMethod: takeawayPayment,
          items: takeawayItems.map((item) => ({ id: item.id, qty: item.qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Takeaway order failed');
      printOrder(data.order);
      setTakeawayCart({});
      setTakeawayCustomer('');
      setTakeawayPhone('');
      setTakeawayNote('');
      await load();
      showToast(`Takeaway order ${data.order.order_no} created and paid.`);
    } catch (e) {
      showToast(e.message || 'Takeaway order failed', 'error');
    } finally {
      setTakeawayBusy(false);
    }
  };

  const checkout = (id) => action(`/api/restaurant/orders/${id}/checkout`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentMethod: 'cash' }),
  });

  const createTable = async () => {
    if (!tableNumber.trim()) {
      showToast('Please enter a table number.', 'error');
      return;
    }
    const ok = await action('/api/restaurant/tables', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tableNumber: tableNumber.trim() }),
    }, 'Table added successfully.');
    if (ok) setTableNumber('');
  };

  const deleteTable = (id) => action(`/api/restaurant/tables/${id}`, { method: 'DELETE' }, 'Table deleted successfully.');
  const editTable = (table) => {
    const number = window.prompt('Table number', table.table_number);
    if (number === null) return;
    if (!number.trim()) {
      showToast('Table number cannot be empty.', 'error');
      return;
    }
    action(`/api/restaurant/tables/${table.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableNumber: number.trim() }),
    }, 'Table updated successfully.');
  };
  const printTableQr = (table) => {
    const qrImage = tableQrImages[table.id];
    if (!qrImage) { showToast('QR is still generating. Try again in a moment.', 'error'); return; }
    const html = `<!doctype html><html><head><title>Table ${table.table_number} QR</title><style>
      @page { size: 60mm 60mm; margin: 3mm; }
      body { margin:0; font-family:Arial,sans-serif; text-align:center; color:#111; }
      .sticker { width:54mm; height:54mm; display:flex; flex-direction:column; align-items:center; justify-content:center; box-sizing:border-box; border:1px solid #bbb; }
      h1 { margin:0 0 2mm; font-size:16pt; }
      img { width:38mm; height:38mm; }
      .hint { margin-top:1mm; font-size:8pt; }
    </style></head><body><div class="sticker"><h1>Table ${table.table_number}</h1><img src="${qrImage}"><div class="hint">Scan to order</div></div><script>window.onload=()=>{const img=document.querySelector('img');if(img.complete)window.print();else img.onload=()=>window.print();};</script></body></html>`;
    const win = window.open('', '_blank', 'width=520,height=620');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  const createMenu = async () => {
    if (!menuForm.name.trim()) {
      showToast('Please enter a menu item name.', 'error');
      return;
    }
    if (menuForm.price === '' || Number.isNaN(Number(menuForm.price)) || Number(menuForm.price) < 0) {
      showToast('Please enter a valid menu price.', 'error');
      return;
    }
    const ok = await action(editingMenuId ? `/api/restaurant/menu/manage/${editingMenuId}` : '/api/restaurant/menu/manage', {
      method: editingMenuId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...menuForm, price: Number(menuForm.price), isAvailable: menuForm.isAvailable ? 1 : 0 }),
    }, editingMenuId ? 'Menu item updated successfully.' : 'Menu item added successfully.');
    if (!ok) return;
    setMenuSuccess(editingMenuId ? 'Menu item updated successfully.' : 'Menu item added successfully.');
    setEditingMenuId(null);
    setMenuForm({ name: '', nameJp: '', description: '', price: '', category: '', imageUrl: '', isAvailable: true });
  };

  const confirmDeleteMenu = async () => {
    if (!menuDeleteTarget) return;
    const ok = await action(
      `/api/restaurant/menu/manage/${menuDeleteTarget.id}`,
      { method: 'DELETE' },
      'Menu item deleted successfully.'
    );
    if (ok) setMenuDeleteTarget(null);
  };
  const uploadMenuImage = async (file) => {
    if (!file) return;
    setImageUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await posFetch('/api/pos/admin/media/upload?type=restaurant', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Image upload failed');
      setMenuForm((current) => ({ ...current, imageUrl: data.url }));
      showToast('Menu image uploaded successfully.');
    } catch (e) {
      showToast(e.message || 'Image upload failed', 'error');
    } finally {
      setImageUploading(false);
    }
  };
  const editMenu = (item) => {
    setEditingMenuId(item.id);
    setMenuForm({
      name: item.name || '',
      nameJp: item.name_jp || '',
      description: item.description || '',
      price: String(item.price ?? ''),
      category: item.category || '',
      imageUrl: item.image_url || '',
      isAvailable: !!item.is_available,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeOrders = useMemo(() => orders.filter((o) => o.status !== 'checked_out' && o.status !== 'cancelled'), [orders]);
  const today = new Date().toDateString();
  const todayOrders = useMemo(() => orders
    .filter((o) => o.status === 'checked_out' && o.checked_out_at && new Date(o.checked_out_at).toDateString() === today)
    .sort((a, b) => new Date(b.checked_out_at) - new Date(a.checked_out_at)), [orders, today]);
  const todayRevenue = useMemo(() => todayOrders.reduce((sum, o) => sum + Number(o.subtotal || 0), 0), [todayOrders]);
  const todayOrderCount = todayOrders.length;
  const revenueSegments = useMemo(() => {
    const segments = { cash: 0, card: 0, qr: 0 };
    todayOrders.forEach((order) => {
      const method = String(order.payment_method || 'cash').toLowerCase();
      if (method === 'card') segments.card += Number(order.subtotal || 0);
      else if (method === 'qr' || method === 'emoney') segments.qr += Number(order.subtotal || 0);
      else segments.cash += Number(order.subtotal || 0);
    });
    return segments;
  }, [todayOrders]);
  const occupiedTableDetails = useMemo(() => {
    const byTable = new Map();
    activeOrders.forEach((order) => {
      if (!byTable.has(order.table_id)) byTable.set(order.table_id, order);
    });
    return [...byTable.values()];
  }, [activeOrders]);
  const occupiedTables = occupiedTableDetails.length;
  const availableMenuItems = useMemo(() => menu.filter((item) => item.is_available), [menu]);
  const availableMenu = availableMenuItems.length;
  const qrUrl = (token) => {
    const base = window.location.origin + (BASENAME || '');
    const prefix = base.replace(/\/$/, '');
    return `${prefix}/t/${encodeURIComponent(token)}`;
  };
  const [tableQrImages, setTableQrImages] = useState({});
  useEffect(() => {
    let active = true;
    Promise.all(tables.map(async (table) => [
      table.id,
      await QRCode.toDataURL(qrUrl(table.qr_token), {
        width: 480,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      }),
    ])).then((entries) => {
      if (active) setTableQrImages(Object.fromEntries(entries));
    }).catch(() => {});
    return () => { active = false; };
  }, [tables]);
  const printOrder = (order) => {
    const escapeHtml = (value) => String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
    const branchName = escapeHtml(auth?.branchName || 'Nagoya Cravings');
    const branchAddress = escapeHtml(auth?.branchAddress || '');
    const branchPhone = escapeHtml(auth?.branchPhone || '');
    const logoUrl = escapeHtml(img('logo.png'));
    const status = escapeHtml(order.status || 'new').toUpperCase();
    const items = (order.items || []).map((item) => `
      <tr>
        <td class="qty">${escapeHtml(item.qty)}×</td>
        <td class="item">
          ${escapeHtml(item.name)}
          ${item.description ? `<div class="description">${escapeHtml(item.description)}</div>` : ''}
        </td>
        <td class="amount">${yen(item.line_total)}</td>
      </tr>
    `).join('');
    const noItems = !(order.items || []).length
      ? '<tr><td colspan="3" class="empty">NO MENU ITEM - KITCHEN NOTE REQUEST</td></tr>'
      : '';
    const note = order.customer_note
      ? `<section class="note"><div class="note-title">KITCHEN NOTE</div><div class="note-text">${escapeHtml(order.customer_note)}</div></section>`
      : '';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Order ${escapeHtml(order.order_no)}</title>
      <style>
        @page { size: 80mm auto; margin: 3mm 4mm; }
        * { box-sizing: border-box; }
        body { width:72mm; margin:0 auto; color:#111; font-family:Arial,sans-serif; font-size:11pt; }
        .memo { width:72mm; }
        .brand { text-align:center; padding:2mm 0 3mm; border-bottom:2px solid #111; }
        .brand-logo { width:18mm; height:18mm; object-fit:contain; margin:0 auto 1.5mm; display:block; border-radius:50%; }
        .brand-name { font-size:18pt; font-weight:900; letter-spacing:.5px; line-height:1; }
        .brand-address { margin-top:1mm; font-size:8pt; line-height:1.25; }
        .brand-phone { font-size:8pt; font-weight:800; margin-top:.5mm; }
        .brand-sub { margin-top:1.5mm; font-size:8pt; font-weight:700; letter-spacing:1.5px; }
        .table-row { display:flex; align-items:center; justify-content:space-between; gap:3mm; padding:3mm 0 2mm; }
        .table-box { border:2px solid #111; padding:2mm 3mm; text-align:center; min-width:25mm; max-width:48mm; }
        .table-label { font-size:7pt; font-weight:800; letter-spacing:1px; }
        .table-number { font-size:22pt; font-weight:900; line-height:1; overflow-wrap:anywhere; word-break:break-word; }
        .table-number.takeaway-name { font-size:15pt; line-height:1.05; letter-spacing:.2px; text-transform:uppercase; }
        .status { border:2px solid #111; border-radius:12mm; padding:2mm 3mm; font-size:9pt; font-weight:900; }
        .meta { font-size:9pt; line-height:1.35; border-top:1px dashed #111; border-bottom:1px dashed #111; padding:2mm 0; }
        .meta-row { display:flex; justify-content:space-between; gap:2mm; }
        .meta-label { font-weight:800; }
        .items { width:100%; border-collapse:collapse; margin-top:2mm; }
        .items th { border-bottom:2px solid #111; padding:1.5mm 0; font-size:8pt; letter-spacing:.8px; }
        .items td { border-bottom:1px dashed #777; padding:2mm 0; vertical-align:top; }
        .items .qty { width:10mm; font-weight:900; font-size:12pt; }
        .items .item { font-weight:800; }
        .items .description { margin-top:1mm; font-size:8pt; font-weight:500; line-height:1.35; white-space:pre-wrap; }
        .items .amount { width:18mm; text-align:right; font-weight:900; }
        .items .empty { text-align:center; padding:4mm 1mm; font-weight:900; border-bottom:1px dashed #777; }
        .note { margin-top:3mm; border:2px solid #111; padding:2mm; }
        .note-title { font-size:8pt; font-weight:900; letter-spacing:1px; border-bottom:1px dashed #111; padding-bottom:1mm; }
        .note-text { padding-top:1.5mm; font-size:12pt; font-weight:900; overflow-wrap:anywhere; }
        .total { display:flex; justify-content:space-between; align-items:center; border-top:2px solid #111; border-bottom:2px solid #111; margin-top:3mm; padding:2mm 0; }
        .total-label { font-size:10pt; font-weight:900; letter-spacing:1px; }
        .total-value { font-size:16pt; font-weight:900; }
        .footer { text-align:center; padding:3mm 0 1mm; font-size:8pt; }
        @media print { body{-webkit-print-color-adjust:exact; print-color-adjust:exact;} }
      </style></head>
      <body><div class="memo">
        <div class="brand">
          <img class="brand-logo" src="${logoUrl}" alt="Nagoya Cravings">
          <div class="brand-name">${branchName}</div>
          ${branchAddress ? `<div class="brand-address">${branchAddress}</div>` : ''}
          ${branchPhone ? `<div class="brand-phone">TEL ${branchPhone}</div>` : ''}
          <div class="brand-sub">RESTAURANT ORDER MEMO</div>
        </div>
        <div class="table-row">
          <div class="table-box">
            <div class="table-label">${order.order_type === 'takeaway' ? 'TAKEAWAY / PARCEL' : 'TABLE'}</div>
            <div class="table-number ${order.order_type === 'takeaway' ? 'takeaway-name' : ''}">
              ${escapeHtml(order.order_type === 'takeaway' ? (order.customer_name || 'Customer') : order.table_number)}
            </div>
          </div>
          <div class="status">${status}</div>
        </div>
        <div class="meta">
          <div class="meta-row"><span class="meta-label">Order</span><span>${escapeHtml(order.order_no)}</span></div>
          <div class="meta-row"><span class="meta-label">Time</span><span>${escapeHtml(new Date(order.created_at).toLocaleString())}</span></div>
          ${order.order_type === 'takeaway' && order.customer_phone ? `<div class="meta-row"><span class="meta-label">Phone</span><span>${escapeHtml(order.customer_phone)}</span></div>` : ''}
        </div>
        <table class="items"><thead><tr><th>QTY</th><th align="left">ITEM</th><th align="right">AMOUNT</th></tr></thead>
          <tbody>${items}${noItems}</tbody>
        </table>
        ${note}
        <div class="total"><span class="total-label">ORDER TOTAL</span><span class="total-value">${yen(order.subtotal)}</span></div>
        <div class="footer">Please send to kitchen / serving counter<br>Thank you - Nagoya Cravings</div>
      </div>
      <script>window.onload = function () { setTimeout(function () { window.print(); }, 150); };</script></body></html>`;
    const win = window.open('', '_blank', 'width=420,height=700');
    if (win) { win.document.open(); win.document.write(html); win.document.close(); }
  };

  const printTableBill = (bill) => {
    const escapeHtml = (value) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
    const branchName = escapeHtml(auth?.branchName || 'Nagoya Cravings');
    const branchAddress = escapeHtml(auth?.branchAddress || '');
    const branchPhone = escapeHtml(auth?.branchPhone || '');
    const logoUrl = escapeHtml(img('logo.png'));
    const rows = (bill.items || []).map((item) => `
      <tr><td class="qty">${escapeHtml(item.qty)}×</td><td>${escapeHtml(item.name)}</td><td class="amount">${yen(item.line_total)}</td></tr>
    `).join('');
    const notes = (bill.notes || []).map((note) => `<div>${escapeHtml(note)}</div>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Table ${escapeHtml(bill.table.table_number)} bill</title>
      <style>@page{size:80mm auto;margin:3mm 4mm}*{box-sizing:border-box}body{width:72mm;margin:auto;font-family:Arial,sans-serif;color:#111}.brand{text-align:center;border-bottom:2px solid #111;padding-bottom:3mm}.brand-logo{width:18mm;height:18mm;object-fit:contain;margin:0 auto 1.5mm;display:block;border-radius:50%}.brand-name{font-size:18pt;font-weight:900}.brand-address{font-size:8pt;line-height:1.25;margin-top:1mm}.brand-phone{font-size:8pt;font-weight:800;margin-top:.5mm}.brand-sub{font-size:8pt;font-weight:800;letter-spacing:1px;margin-top:1.5mm}.table{display:flex;justify-content:space-between;align-items:center;margin:3mm 0;border-bottom:1px dashed #111;padding-bottom:2mm}.table-no{font-size:22pt;font-weight:900}.items{width:100%;border-collapse:collapse}.items th{border-bottom:2px solid #111;font-size:8pt;padding:2mm 0}.items td{border-bottom:1px dashed #777;padding:2mm 0}.qty{width:10mm;font-weight:900}.amount{text-align:right;font-weight:900}.notes{border:2px solid #111;margin-top:3mm;padding:2mm}.total{display:flex;justify-content:space-between;border-top:2px solid #111;border-bottom:2px solid #111;margin-top:3mm;padding:2mm 0;font-size:15pt;font-weight:900}.footer{text-align:center;font-size:8pt;padding-top:3mm}</style></head>
      <body><div class="brand"><img class="brand-logo" src="${logoUrl}" alt="Nagoya Cravings"><div class="brand-name">${branchName}</div>${branchAddress ? `<div class="brand-address">${branchAddress}</div>` : ''}${branchPhone ? `<div class="brand-phone">TEL ${branchPhone}</div>` : ''}<div class="brand-sub">CONSOLIDATED TABLE BILL</div></div>
      <div class="table"><div>TABLE</div><div class="table-no">${escapeHtml(bill.table.table_number)}</div></div>
      <table class="items"><thead><tr><th>QTY</th><th align="left">ITEM</th><th align="right">AMOUNT</th></tr></thead><tbody>${rows}</tbody></table>
      ${notes ? `<div class="notes"><b>NOTES</b><div>${notes}</div></div>` : ''}
      <div class="total"><span>TOTAL</span><span>${yen(bill.total)}</span></div>
      <div class="footer">${bill.orders.length} order(s) · Thank you</div>
      <script>window.onload=()=>setTimeout(()=>window.print(),150)</script></body></html>`;
    const win = window.open('', '_blank', 'width=420,height=700');
    if (win) { win.document.open(); win.document.write(html); win.document.close(); }
  };

  return (
    <main className="flex min-h-screen flex-col bg-[radial-gradient(circle_at_top_left,_rgba(249,115,22,.18),_transparent_35%),linear-gradient(135deg,#09090b,#17130f)] text-white">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-orange-300/15 bg-slate-950/85 px-4 py-3 backdrop-blur">
        <img src={img('logo.png')} alt="Nagoya Cravings"
          className="h-10 w-10 shrink-0 rounded-full ring-1 ring-orange-300/30" />
        <div>
          <div className="text-xl font-black tracking-tight">{auth.branchName || 'YUME GLOBAL LLC'}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="rounded-md border border-orange-400/40 bg-orange-400/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-orange-300">
              Restaurant Command Center
            </span>
            <BranchBadge branchName={auth.branchCode} />
          </div>
        </div>
        <span className="ml-auto rounded-md bg-white/10 px-3 py-2 text-xs font-bold text-slate-200">
          🧑‍💼 {auth.name} · {auth.role}
        </span>
        <button
          onClick={openPosDashboard}
          disabled={openingPosDashboard}
          className="min-w-fit rounded-xl border border-sky-300/40 bg-sky-500/20 px-4 py-2 text-sm font-black text-white shadow-sm transition hover:bg-sky-500"
          title="Open POS dashboard"
        >
          ← POS Dashboard
        </button>
        <button
          onClick={() => setConfirmLogout(true)}
          className="rounded-xl border border-red-400/30 bg-red-500/15 px-3 py-2 text-xs font-black text-red-200 transition hover:bg-red-500 hover:text-white"
          title="Logout"
        >
          ⏻ <span className="ml-1">Logout</span>
        </button>
      </header>

      {openingPosDashboard && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/80 backdrop-blur-sm"
          role="status" aria-live="polite">
          <div className="flex flex-col items-center rounded-2xl border border-sky-300/30 bg-slate-900 px-8 py-7 text-center shadow-2xl">
            <div className="relative h-14 w-14">
              <div className="absolute inset-0 rounded-full border-4 border-sky-400/20" />
              <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-sky-400" />
              <div className="absolute inset-2 animate-pulse rounded-full bg-sky-400/20" />
            </div>
            <div className="mt-4 text-sm font-black text-white">Opening POS Dashboard…</div>
            <div className="mt-1 text-[11px] font-bold text-sky-300">Loading branch operations</div>
          </div>
        </div>
      )}

      {confirmLogout && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && setConfirmLogout(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center text-slate-900 shadow-2xl">
            <div className="text-3xl">👋</div>
            <h3 className="mt-2 text-sm font-black">End restaurant session?</h3>
            <p className="mt-1 text-xs text-slate-500">You will be signed out of the restaurant dashboard.</p>
            <div className="mt-5 flex justify-center gap-3">
              <button onClick={() => setConfirmLogout(false)} className="rounded-xl border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-600">Cancel</button>
              <button onClick={() => { clearPosAuth(); nav('/pos/login', { replace: true }); }} className="rounded-xl bg-red-600 px-5 py-2.5 text-xs font-black text-white">⏻ Logout</button>
            </div>
          </div>
        </div>
      )}

      {menuDeleteTarget && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setMenuDeleteTarget(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center text-slate-900 shadow-2xl">
            <div className="text-3xl">🗑️</div>
            <h3 className="mt-2 text-sm font-black">Delete menu item?</h3>
            <p className="mt-2 text-xs text-slate-500">
              <span className="font-black text-slate-700">{menuDeleteTarget.name}</span> will be permanently deleted.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button onClick={() => setMenuDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button onClick={confirmDeleteMenu}
                className="rounded-xl bg-red-600 px-5 py-2.5 text-xs font-black text-white">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="flex gap-2 border-b border-white/10 px-4 py-3">
        {['orders', 'takeaway', 'bills', ...(manager ? ['tables', 'menu'] : [])].map((name) => (
          <button key={name} onClick={() => setTab(name)} className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black capitalize transition ${tab === name ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white shadow-lg shadow-orange-950/40' : 'bg-white/10 text-slate-300 hover:bg-white/15'}`}>
            <span aria-hidden>{name === 'orders' ? '📋' : name === 'takeaway' ? '🥡' : name === 'bills' ? '🧾' : name === 'tables' ? '🪑' : '🍽️'}</span>
            {name}
          </button>
        ))}
      </nav>

      {error && <div className="mx-4 mt-4 rounded-xl bg-red-500/20 p-3 text-sm font-bold text-red-200">{error}</div>}
      {toast && (
        <div className={`fixed right-4 top-24 z-[80] flex min-w-72 items-center gap-3 rounded-xl border px-4 py-3 text-sm font-black shadow-2xl ${toast.type === 'error' ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
          <span className="text-xl">{toast.type === 'error' ? '⚠️' : '✅'}</span>
          <span>{toast.message}</span>
        </div>
      )}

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
              <button
                key={card.label}
                type="button"
                onClick={() => setSummaryDetail(card.label)}
                className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${card.cls} p-4 text-left shadow-xl shadow-black/20 transition hover:-translate-y-1 hover:shadow-2xl focus:outline-none focus:ring-2 focus:ring-white/80`}
              >
                <div className="absolute -right-4 -top-5 text-7xl opacity-10">{card.icon}</div>
                <div className="grid h-11 w-11 place-items-center rounded-xl border border-white/30 bg-white/20 text-3xl shadow-sm backdrop-blur">
                  {card.icon}
                </div>
                <div className="mt-2 text-[10px] font-black uppercase tracking-[.18em] text-white/75">{card.label}</div>
                <div className="mt-1 text-2xl font-black tabular-nums text-white">{card.value}</div>
                <div className="mt-3 text-[10px] font-bold text-white/70">Click for details →</div>
              </button>
            ))}
          </section>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {STATUSES.filter((s) => s !== 'checked_out').map((status) => (
              <section key={status} className="min-h-64 rounded-2xl border border-white/10 bg-slate-950/70 p-3 shadow-xl shadow-black/20 backdrop-blur">
                <h2 className="mb-3 flex items-center justify-between text-xs font-black uppercase tracking-[.16em] text-orange-300">
                  <span className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-orange-300/20 bg-orange-500/15 text-lg">
                      {status === 'new' ? '🆕' : status === 'preparing' ? '👨‍🍳' : status === 'ready' ? '✅' : '🍽️'}
                    </span>
                    {status}
                  </span>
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

      {tab === 'takeaway' && (
        <div className="p-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <section className="rounded-2xl border border-orange-300/20 bg-slate-950/70 p-4">
              <div className="mb-4">
                <div className="text-lg font-black">🥡 Takeaway / Parcel Order</div>
                <div className="text-xs text-slate-400">
                  Select menu items and print ingredient descriptions for packet stickers.
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {menu.filter((item) => item.is_available).map((item) => (
                  <article key={item.id} className="rounded-xl border border-white/10 bg-white p-3 text-slate-900">
                    <div className="font-black">{item.name}</div>
                    {item.name_jp && <div className="text-[11px] text-slate-500">{item.name_jp}</div>}
                    {item.description && (
                      <div className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-slate-600">
                        {item.description}
                      </div>
                    )}
                    <div className="mt-3 flex items-center justify-between">
                      <span className="font-black text-orange-600">{yen(item.price)}</span>
                      <div className="flex items-center gap-2">
                        <button type="button"
                          onClick={() => setTakeawayCart((cart) => ({
                            ...cart,
                            [item.id]: Math.max(0, (cart[item.id] || 0) - 1),
                          }))}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-300 font-black">
                          −
                        </button>
                        <span className="w-6 text-center font-black">{takeawayCart[item.id] || 0}</span>
                        <button type="button"
                          onClick={() => setTakeawayCart((cart) => ({
                            ...cart,
                            [item.id]: (cart[item.id] || 0) + 1,
                          }))}
                          className="grid h-8 w-8 place-items-center rounded-lg bg-orange-500 font-black text-white">
                          +
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <aside className="h-fit rounded-2xl border border-orange-300/20 bg-slate-900 p-4">
              <div className="text-lg font-black">Billing & parcel details</div>
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-bold text-slate-300">
                  Customer name
                  <input value={takeawayCustomer} onChange={(e) => setTakeawayCustomer(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl border border-slate-600 bg-white px-3 py-2.5 text-slate-900" />
                </label>
                <label className="block text-xs font-bold text-slate-300">
                  Phone
                  <input value={takeawayPhone} onChange={(e) => setTakeawayPhone(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl border border-slate-600 bg-white px-3 py-2.5 text-slate-900" />
                </label>
                <label className="block text-xs font-bold text-slate-300">
                  Parcel / kitchen note
                  <textarea value={takeawayNote} onChange={(e) => setTakeawayNote(e.target.value)}
                    rows={3} placeholder="Optional packing note"
                    className="mt-1 w-full rounded-xl border border-slate-600 bg-white px-3 py-2.5 text-slate-900" />
                </label>
                <label className="block text-xs font-bold text-slate-300">
                  Payment method
                  <select value={takeawayPayment} onChange={(e) => setTakeawayPayment(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-600 bg-white px-3 py-2.5 text-slate-900">
                    {['cash','card','emoney','qr'].map((method) => (
                      <option key={method} value={method}>{method.toUpperCase()}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-4 divide-y divide-white/10 border-y border-white/10">
                {takeawayItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 py-2 text-xs">
                    <span className="w-8 font-black">{item.qty}×</span>
                    <span className="flex-1">{item.name}</span>
                    <span className="font-black">{yen(item.lineTotal)}</span>
                  </div>
                ))}
                {!takeawayItems.length && (
                  <div className="py-4 text-center text-xs text-slate-500">No takeaway items selected.</div>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-sm font-black text-slate-300">Total</span>
                <span className="text-2xl font-black text-orange-400">{yen(takeawayTotal)}</span>
              </div>
              <button type="button" onClick={createTakeawayOrder}
                disabled={takeawayBusy || !takeawayItems.length}
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-orange-500 to-red-500 px-4 py-3 text-sm font-black text-white disabled:opacity-50">
                {takeawayBusy ? 'Creating & printing…' : 'Create & print takeaway bill'}
              </button>
              <div className="mt-2 text-[10px] leading-relaxed text-slate-500">
                The printed label includes each menu item's description for packet sticker use.
              </div>
            </aside>
          </div>
        </div>
      )}

      {tab === 'bills' && (
        <div className="p-4">
          <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
            <aside className="h-fit rounded-2xl border border-orange-300/20 bg-slate-900 p-4">
              <div className="text-lg font-black">🧾 Counter bill lookup</div>
              <div className="mt-1 text-xs text-slate-400">Customer may say the table number at the counter.</div>
              <label className="mt-4 block text-xs font-bold text-slate-300">
                Table number
                <input value={billTableNumber} onChange={(e) => setBillTableNumber(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-600 bg-white px-3 py-3 text-slate-900" placeholder="Example: 2" />
              </label>
              <button onClick={async () => {
                if (!billTableNumber.trim()) { showToast('Enter a table number.', 'error'); return; }
                try {
                  const res = await posFetch(`/api/restaurant/bills/by-table/${encodeURIComponent(billTableNumber.trim())}`);
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.message || 'Bill not found');
                  setCounterBill(data);
                } catch (e) { setCounterBill(null); showToast(e.message, 'error'); }
              }} className="mt-3 w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-black">Find table bill</button>

              <div className="mt-5 space-y-2">
                <div className="text-xs font-black uppercase tracking-wide text-orange-300">Bill requests</div>
                {sessions.filter((s) => s.status === 'bill_requested').map((session) => (
                  <button key={session.id} onClick={() => setBillTableNumber(session.table_number)} className="w-full rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-3 text-left">
                    <div className="text-base font-black text-white drop-shadow-sm">Table {session.table_number}</div>
                    <div className="text-xs text-amber-200">{yen(session.subtotal)} · {session.order_count} order(s)</div>
                  </button>
                ))}
                {!sessions.some((s) => s.status === 'bill_requested') && <div className="text-xs text-slate-500">No pending bill requests.</div>}
              </div>
            </aside>

            {counterBill ? (
              <section className="rounded-2xl bg-white p-5 text-slate-900">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-500">Consolidated table bill</div>
                    <div className="text-3xl font-black">Table {counterBill.table.table_number}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">{counterBill.orders.length} order(s)</div>
                    <div className="text-2xl font-black text-orange-600">{yen(counterBill.total)}</div>
                  </div>
                </div>
                <div className="mt-5 divide-y divide-slate-100 border-y border-slate-200">
                  {counterBill.items.map((item, index) => (
                    <div key={index} className="flex items-center gap-3 py-3">
                      <span className="w-10 font-black">{item.qty}×</span>
                      <span className="flex-1 font-bold">{item.name}</span>
                      <span className="font-black">{yen(item.line_total)}</span>
                    </div>
                  ))}
                </div>
                {counterBill.notes?.length > 0 && (
                  <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm">
                    <div className="font-black text-amber-800">Kitchen notes</div>
                    {counterBill.notes.map((note, i) => <div key={i}>{note}</div>)}
                  </div>
                )}
                <div className="mt-5 flex flex-wrap gap-2">
                  <button onClick={() => printTableBill(counterBill)} className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white">🖨️ Print consolidated bill</button>
                  {['cash','card','emoney','qr'].map((method) => (
                    <button key={method} onClick={async () => {
                      try {
                        const res = await posFetch(`/api/restaurant/bills/by-table/${encodeURIComponent(counterBill.table.table_number)}/checkout`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ paymentMethod: method }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.message || 'Checkout failed');
                        printTableBill(counterBill);
                        setCounterBill(null);
                        await load();
                        showToast(`Table ${counterBill.table.table_number} checked out (${method}).`, 'success');
                      } catch (e) { showToast(e.message, 'error'); }
                    }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-black capitalize hover:border-orange-400">{method}</button>
                  ))}
                </div>
              </section>
            ) : (
              <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-600 text-slate-400">Enter a table number or select a bill request.</div>
            )}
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
                {tableQrImages[table.id]
                  ? <img className="mx-auto mt-3 h-44 w-44" alt={`QR for table ${table.table_number}`} src={tableQrImages[table.id]} />
                  : <div className="mx-auto mt-3 grid h-44 w-44 place-items-center rounded-lg bg-slate-100 text-xs text-slate-400">Generating QR...</div>}
                <div className="mt-2 break-all text-[10px] text-slate-500">{qrUrl(table.qr_token)}</div>
                <div className="mt-2 text-center text-[10px] font-bold text-slate-500">📷 Scan with phone Camera — no QR app needed</div>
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
          <div className="mb-4 rounded-2xl border border-orange-300/20 bg-gradient-to-r from-orange-500/20 to-red-500/10 p-4">
            <div className="text-lg font-black">🍽️ Restaurant Menu Management</div>
            <div className="text-xs text-orange-100/70">Add, edit and organize dishes shown on table QR menus.</div>
          </div>
          <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
            <aside className="h-fit rounded-2xl border border-orange-200/20 bg-white p-5 text-slate-900 shadow-2xl lg:sticky lg:top-24">
              <div className="mb-4 flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-red-500 text-xl text-white">
                  {editingMenuId ? '✎' : '＋'}
                </div>
                {menuSuccess && (
                  <div className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700">
                    ✅ {menuSuccess}
                  </div>
                )}
                <div>
                  <div className="text-lg font-black">{editingMenuId ? 'Edit menu item' : 'Add menu item'}</div>
                  <div className="text-[11px] text-slate-500">{editingMenuId ? 'Update selected dish' : 'Create a new restaurant dish'}</div>
                </div>
              </div>
              <div className="grid gap-3">
                {[
                  ['name', 'Name', '🍴', 'text'],
                  ['nameJp', 'Japanese name', '🇯🇵', 'text'],
                  ['description', 'Description', '📝', 'text'],
                  ['price', 'Price', '¥', 'number'],
                  ['category', 'Category', '🏷️', 'text'],
                ].map(([key, label, icon, type]) => (
                  <label key={key} className="text-[11px] font-black text-slate-600">
                    <span className="mb-1 block">{label}</span>
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-100">
                      <span className="text-base">{icon}</span>
                      {key === 'description'
                        ? <textarea value={menuForm[key]} onChange={(e) => setMenuForm({ ...menuForm, [key]: e.target.value })} rows={3} className="w-full resize-none bg-transparent py-2 outline-none" />
                        : <input type={type} value={menuForm[key]} onChange={(e) => setMenuForm({ ...menuForm, [key]: e.target.value })} className="w-full bg-transparent py-2.5 outline-none" />}
                    </div>
                  </label>
                ))}
                <label className="block rounded-xl border border-dashed border-orange-300 bg-orange-50 p-3 text-[11px] font-black text-slate-600">
                  <span className="mb-2 flex items-center gap-2 text-sm">🖼️ Menu item image</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => uploadMenuImage(e.target.files?.[0])}
                    className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-500 file:px-3 file:py-2 file:text-xs file:font-black file:text-white" />
                  {imageUploading && <div className="mt-2 text-orange-700">Uploading image...</div>}
                  {menuForm.imageUrl && (
                    <img src={menuForm.imageUrl.startsWith('/') ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${menuForm.imageUrl}` : menuForm.imageUrl} alt="Menu preview" className="mt-3 h-32 w-full rounded-lg object-cover" />
                  )}
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-xs font-black text-emerald-800">
                  <input type="checkbox" checked={menuForm.isAvailable} onChange={(e) => setMenuForm({ ...menuForm, isAvailable: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
                  Available on QR menu
                </label>
                <button onClick={createMenu} className="rounded-xl bg-gradient-to-r from-orange-500 to-red-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-orange-200">
                  {editingMenuId ? '💾 Save changes' : '＋ Add menu item'}
                </button>
                {editingMenuId && (
                  <button onClick={() => { setEditingMenuId(null); setMenuForm({ name: '', nameJp: '', description: '', price: '', category: '', imageUrl: '', isAvailable: true }); }} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-black text-slate-600">
                    Cancel edit
                  </button>
                )}
              </div>
            </aside>

            <section>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-lg font-black">Current menu</div>
                  <div className="text-xs text-slate-400">{filteredMenu.length} of {menu.length} item(s)</div>
                </div>
                <label className="block w-full max-w-sm">
                  <span className="sr-only">Search current menu</span>
                  <span className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 shadow-sm">
                    <span aria-hidden>🔍</span>
                    <input
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search menu..."
                      className="min-w-0 flex-1 text-sm outline-none"
                    />
                    {menuSearch && (
                      <button type="button" onClick={() => setMenuSearch('')} className="text-slate-400 hover:text-slate-700" aria-label="Clear menu search">×</button>
                    )}
                  </span>
                </label>
              </div>
              <div className="grid gap-3 xl:grid-cols-2">
                {filteredMenu.map((item) => (
                  <article key={item.id} className={`rounded-2xl border p-4 shadow-lg ${editingMenuId === item.id ? 'border-orange-400 bg-orange-50' : 'border-white/10 bg-white'} text-slate-900`}>
                    {item.image_url && <img src={item.image_url.startsWith('/') ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${item.image_url}` : item.image_url} alt={item.name} className="mb-3 h-36 w-full rounded-xl object-cover" />}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-base font-black">{item.name}</div>
                        {item.name_jp && <div className="text-xs text-slate-400">{item.name_jp}</div>}
                      </div>
                      <div className="rounded-lg bg-orange-100 px-2 py-1 text-sm font-black text-orange-700">{yen(item.price)}</div>
                    </div>
                    {item.description && <div className="mt-2 line-clamp-2 text-xs text-slate-500">{item.description}</div>}
                    <div className="mt-3 flex items-center justify-between">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${item.is_available ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                        {item.is_available ? '● Available' : '○ Unavailable'}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">{item.category || 'Uncategorized'}</span>
                    </div>
                    <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                      <button onClick={() => editMenu(item)} className="flex-1 rounded-lg bg-sky-100 px-3 py-2 text-xs font-black text-sky-700 hover:bg-sky-200">✎ Edit</button>
                      <button onClick={() => setMenuDeleteTarget(item)} className="flex-1 rounded-lg bg-red-100 px-3 py-2 text-xs font-black text-red-700 hover:bg-red-200">🗑 Delete</button>
                    </div>
                  </article>
                ))}
                {filteredMenu.length === 0 && (
                  <div className="col-span-full rounded-2xl bg-white p-8 text-center text-sm font-bold text-slate-400">
                    No menu items match “{menuSearch}”
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
      {summaryDetail && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onMouseDown={(event) => event.target === event.currentTarget && setSummaryDetail(null)}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="summary-detail-title" className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl">
            <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="text-xs font-black uppercase tracking-widest text-orange-600">Dashboard details</div>
                <h2 id="summary-detail-title" className="mt-1 text-xl font-black">{summaryDetail}</h2>
              </div>
              <button onClick={() => setSummaryDetail(null)} className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-xl text-slate-500 hover:bg-slate-200" aria-label="Close details">×</button>
            </header>

            <div className="max-h-[68vh] overflow-y-auto p-5">
              {summaryDetail === 'Active orders' && (
                <div className="space-y-3">
                  {activeOrders.map((order) => (
                    <article key={order.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-black">
                          {order.order_type === 'takeaway' ? 'Takeaway / Parcel' : `Table ${order.table_number}`} · {order.order_no}
                        </div>
                        <span className="rounded-full bg-orange-100 px-2 py-1 text-[10px] font-black uppercase text-orange-700">{order.status}</span>
                      </div>
                      <div className="mt-2 text-xs text-slate-600">{order.items.map((item) => `${item.qty} × ${item.name}`).join(', ')}</div>
                      {order.customer_note && <div className="mt-2 text-xs font-bold text-amber-700">Note: {order.customer_note}</div>}
                      <div className="mt-2 text-sm font-black">{yen(order.subtotal)}</div>
                    </article>
                  ))}
                  {!activeOrders.length && <div className="py-10 text-center text-sm font-bold text-slate-400">No active orders</div>}
                </div>
              )}

              {summaryDetail === 'Tables occupied' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {occupiedTableDetails.map((order) => {
                    const tableOrders = activeOrders.filter((item) => item.table_id === order.table_id);
                    return (
                      <article key={order.table_id} className="rounded-xl border border-violet-200 bg-violet-50 p-4">
                        <div className="text-lg font-black text-violet-900">Table {order.table_number}</div>
                        <div className="mt-1 text-xs font-bold text-violet-700">{tableOrders.length} active order(s)</div>
                        <div className="mt-3 space-y-1 text-xs text-slate-600">
                          {tableOrders.map((item) => <div key={item.id}>{item.order_no} · {yen(item.subtotal)}</div>)}
                        </div>
                      </article>
                    );
                  })}
                  {!occupiedTableDetails.length && <div className="col-span-full py-10 text-center text-sm font-bold text-slate-400">No occupied tables</div>}
                </div>
              )}

              {(summaryDetail === "Today's orders" || summaryDetail === "Today's revenue") && (
                <div className="space-y-3">
                  {summaryDetail === "Today's revenue" && (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        { label: 'Cash', value: revenueSegments.cash, cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
                        { label: 'Card', value: revenueSegments.card, cls: 'border-sky-200 bg-sky-50 text-sky-800' },
                        { label: 'QR / e-money', value: revenueSegments.qr, cls: 'border-violet-200 bg-violet-50 text-violet-800' },
                      ].map((segment) => (
                        <div key={segment.label} className={`rounded-xl border p-4 ${segment.cls}`}>
                          <div className="text-xs font-black uppercase tracking-wide">{segment.label}</div>
                          <div className="mt-1 text-xl font-black tabular-nums">{yen(segment.value)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {todayOrders.map((order) => (
                    <article key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                      <div>
                        <div className="font-black">
                          {order.order_type === 'takeaway' ? 'Takeaway / Parcel' : `Table ${order.table_number}`} · {order.order_no}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {new Date(order.checked_out_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {' · '}
                          <span className="font-bold capitalize">{order.payment_method === 'emoney' ? 'QR / e-money' : order.payment_method || 'Cash'}</span>
                        </div>
                      </div>
                      <div className="text-lg font-black text-emerald-700">{yen(order.subtotal)}</div>
                    </article>
                  ))}
                  {!todayOrders.length && <div className="py-10 text-center text-sm font-bold text-slate-400">No completed orders today</div>}
                </div>
              )}

              {summaryDetail === 'Available menu' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {availableMenuItems.map((item) => (
                    <article key={item.id} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-black">{item.name}</div>
                          {item.name_jp && <div className="text-xs text-slate-500">{item.name_jp}</div>}
                        </div>
                        <div className="font-black text-orange-700">{yen(item.price)}</div>
                      </div>
                      <div className="mt-2 text-[10px] font-bold text-slate-500">{item.category || 'Uncategorized'}</div>
                    </article>
                  ))}
                  {!availableMenuItems.length && <div className="col-span-full py-10 text-center text-sm font-bold text-slate-400">No available menu items</div>}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
      <footer className="mt-auto border-t border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-slate-300">
        <div className="flex w-full flex-col items-center gap-3 px-5 py-5 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex items-center gap-3">
            <img src={img('logo.png')} alt="Nagoya Cravings"
              className="h-9 w-9 rounded-full ring-2 ring-emerald-400/30" />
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
              <a href="https://a2technologiesbd.com" target="_blank" rel="noopener noreferrer"
                className="font-black text-sky-300 underline decoration-sky-400/40 underline-offset-2 hover:text-sky-200">
                A2 Technologies
              </a>
            </span>
          </div>
        </div>
      </footer>
    </main>
  );
}
