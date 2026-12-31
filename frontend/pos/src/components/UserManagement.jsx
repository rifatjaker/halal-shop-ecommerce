import { useEffect, useState } from 'react';
import { posFetch } from '../posAuth';

const roles = [
  ['cashier', 'Cashier'],
  ['restaurant_staff', 'Restaurant staff'],
  ['manager', 'Manager'],
  ['admin', 'Admin'],
];

export default function UserManagement({ open, onClose }) {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ staffCode: '', fullName: '', role: 'cashier', password: '' });
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({ staffCode: '', fullName: '', role: 'cashier', isActive: true });

  const load = async () => {
    setError('');
    try {
      const res = await posFetch('/api/pos/admin/users');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load users');
      setUsers(data.users || []);
    } catch (e) { setError(e.message); }
  };

  useEffect(() => { if (open) load(); }, [open]);

  const request = async (url, options) => {
    setBusy(true);
    setError('');
    try {
      const res = await posFetch(url, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Request failed');
      await load();
      return true;
    } catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  };

  const createUser = async () => {
    if (!form.staffCode.trim() || !form.fullName.trim() || !form.password) {
      setError('Staff ID, full name and password are required');
      return;
    }
    const ok = await request('/api/pos/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (ok) setForm({ staffCode: '', fullName: '', role: 'cashier', password: '' });
  };

  const updateUser = (user, patch) => request(`/api/pos/admin/users/${user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });

  const openEdit = (user) => {
    setError('');
    setEditingUser(user);
    setEditForm({
      staffCode: user.staff_code,
      fullName: user.full_name,
      role: user.role,
      isActive: !!user.is_active,
    });
  };

  const saveUserDetails = async () => {
    if (!editForm.staffCode.trim() || !editForm.fullName.trim()) {
      setError('Staff ID and full name are required');
      return;
    }
    const ok = await updateUser(editingUser, editForm);
    if (ok) setEditingUser(null);
  };

  const resetPassword = (user) => {
    const password = window.prompt(`New password for ${user.full_name}`);
    if (!password) return;
    if (password.length < 4) { setError('Password must be at least 4 characters'); return; }
    updateUser(user, { password });
  };

  const deleteUser = (user) => {
    if (!window.confirm(`Delete ${user.full_name} (${user.staff_code})?`)) return;
    request(`/api/pos/admin/users/${user.id}`, { method: 'DELETE' });
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto h-full max-w-6xl overflow-hidden rounded-3xl bg-slate-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="text-lg font-black text-slate-900">👥 POS User Management</div>
            <div className="text-xs font-bold text-slate-500">Create users and manage roles, status and passwords</div>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-2 text-xl text-slate-400 hover:bg-slate-100">×</button>
        </div>

        <div className="grid h-[calc(100%-73px)] gap-4 overflow-auto p-4 lg:grid-cols-[360px_1fr]">
          <aside className="h-fit rounded-2xl border border-sky-100 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-600 text-xl text-white">＋</div>
              <div>
                <div className="font-black text-slate-900">Create POS user</div>
                <div className="text-[11px] text-slate-500">Staff login and permissions</div>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {[
                ['staffCode', 'Staff ID', 'text'],
                ['fullName', 'Full name', 'text'],
                ['password', 'Password', 'password'],
              ].map(([key, label, type]) => (
                <label key={key} className="block text-[11px] font-black text-slate-600">
                  {label}
                  <input type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sky-500" />
                </label>
              ))}
              <label className="block text-[11px] font-black text-slate-600">
                Role
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                  {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <button onClick={createUser} disabled={busy} className="w-full rounded-xl bg-sky-600 px-4 py-3 text-sm font-black text-white hover:bg-sky-700 disabled:opacity-50">Create user</button>
            </div>
          </aside>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3">
              <div className="font-black text-slate-900">POS users</div>
              <div className="text-[11px] text-slate-500">{users.length} account(s)</div>
            </div>
            {error && <div className="mx-4 mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Staff</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Status</th><th className="px-3 py-3 text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td className="px-4 py-3"><div className="font-black text-slate-800">{user.full_name}</div><div className="font-mono text-[11px] text-slate-400">{user.staff_code}</div></td>
                      <td className="px-3 py-3">
                        <select value={user.role} disabled={busy} onChange={(e) => updateUser(user, { role: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-1.5">
                          {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <button onClick={() => updateUser(user, { isActive: !user.is_active })} className={`rounded-full px-2.5 py-1 text-[10px] font-black ${user.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                          {user.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => openEdit(user)} disabled={busy} className="rounded-lg bg-sky-100 px-2.5 py-1.5 text-[10px] font-black text-sky-700 disabled:opacity-50">Edit</button>
                          <button onClick={() => resetPassword(user)} className="rounded-lg bg-amber-100 px-2.5 py-1.5 text-[10px] font-black text-amber-700">🔑 Password</button>
                          <button onClick={() => deleteUser(user)} className="rounded-lg bg-red-100 px-2.5 py-1.5 text-[10px] font-black text-red-700">Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {editingUser && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setEditingUser(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-lg font-black text-slate-900">Edit user details</div>
                <div className="text-xs text-slate-500">Update staff login and account information</div>
              </div>
              <button onClick={() => setEditingUser(null)} className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100">×</button>
            </div>

            {error && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>}
            <div className="mt-4 space-y-3">
              <label className="block text-[11px] font-black text-slate-600">
                Staff ID
                <input type="text" value={editForm.staffCode} onChange={(e) => setEditForm({ ...editForm, staffCode: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sky-500" />
              </label>
              <label className="block text-[11px] font-black text-slate-600">
                Full name
                <input type="text" value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sky-500" />
              </label>
              <label className="block text-[11px] font-black text-slate-600">
                Role
                <select value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                  {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs font-black text-slate-700">
                <input type="checkbox" checked={editForm.isActive} onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })} />
                Active account
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setEditingUser(null)} disabled={busy} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-black text-slate-600">Cancel</button>
              <button onClick={saveUserDetails} disabled={busy} className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-black text-white hover:bg-sky-700 disabled:opacity-50">Save changes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
