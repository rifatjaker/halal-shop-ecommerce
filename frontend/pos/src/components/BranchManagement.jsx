import { useEffect, useState } from 'react';
import { posFetch } from '../posAuth';

export default function BranchManagement({ open, onClose }) {
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({
    branchCode: '',
    name: '',
    address: '',
    phone: '',
    adminStaffCode: '',
    adminName: '',
    adminPassword: '',
    isMain: false,
  });

  const load = async () => {
    setError('');
    try {
      const res = await posFetch('/api/pos/admin/branches');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load branches');
      setBranches(data.branches || []);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const createBranch = async () => {
    if (!form.branchCode.trim() || !form.name.trim()) {
      setError('Branch code and branch name are required');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await posFetch('/api/pos/admin/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not create branch');
      setForm({
        branchCode: '', name: '', address: '', phone: '',
        adminStaffCode: '', adminName: '', adminPassword: '', isMain: false,
      });
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveBranch = async () => {
    if (!editTarget?.branchCode.trim() || !editTarget?.name.trim()) {
      setError('Branch code and branch name are required');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await posFetch(`/api/pos/admin/branches/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchCode: editTarget.branchCode,
          name: editTarget.name,
          address: editTarget.address,
          phone: editTarget.phone,
          isActive: editTarget.is_active,
          isMain: !!editTarget.isMain,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update branch');
      setEditTarget(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;
  return (
    <>
    <div className="fixed inset-0 z-[70] bg-slate-950/70 p-3 sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto h-full max-w-5xl overflow-hidden rounded-3xl bg-slate-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="text-lg font-black text-slate-900">🏢 Branch Management</div>
            <div className="text-xs font-bold text-slate-500">Maximum 3 branches · Main branch stock fulfills online orders</div>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-2 text-xl text-slate-400 hover:bg-slate-100">×</button>
        </div>
        <div className="grid h-[calc(100%-73px)] gap-4 overflow-auto p-4 lg:grid-cols-[340px_1fr]">
          <aside className="h-fit rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
            <div className="font-black text-slate-900">Create new branch</div>
            <div className="mt-1 text-[11px] text-slate-500">{branches.length}/3 branches created</div>
            <div className="mt-4 space-y-3">
              {[
                ['branchCode', 'Branch code', 'BRANCH-2'],
                ['name', 'Branch name', 'Dhaka Branch'],
                ['address', 'Address', 'Branch address'],
                ['phone', 'Phone', '+81...'],
                ['adminStaffCode', 'Branch admin staff ID', 'ADMIN2'],
                ['adminName', 'Branch admin name', 'Branch 2 Admin'],
                ['adminPassword', 'Branch admin password', '••••••'],
              ].map(([key, label, placeholder]) => (
                <label key={key} className="block text-[11px] font-black text-slate-600">
                  {label}
                  {key === 'adminPassword' ? (
                    <div className="relative mt-1">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        value={form[key]} disabled={branches.length >= 3}
                        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                        placeholder={placeholder}
                        autoComplete="new-password"
                        className={`w-full rounded-xl border px-3 py-2.5 pr-11 text-sm outline-none ${
                          'border-slate-300 focus:border-emerald-500'
                        }`} />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((visible) => !visible)}
                        aria-label={showAdminPassword ? 'Hide branch admin password' : 'Show branch admin password'}
                        title={showAdminPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                        {showAdminPassword ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </svg>
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                  ) : (
                    <input type="text"
                      value={form[key]} disabled={branches.length >= 3}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                      placeholder={placeholder}
                      className={`mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none ${
                        ['branchCode', 'name'].includes(key)
                          ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
                          : 'border-slate-300 focus:border-emerald-500'
                      }`} />
                  )}
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-2 text-xs font-black text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isMain}
                  onChange={(e) => setForm({ ...form, isMain: e.target.checked })}
                  disabled={branches.length >= 3}
                  className="h-4 w-4 accent-emerald-600"
                />
                Make this the main branch for online orders
              </label>
              {error && (
                <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>
              )}
              <button onClick={createBranch}
                disabled={busy || branches.length >= 3}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50">
                {branches.length >= 3 ? 'Maximum 3 branches' : busy ? 'Creating…' : 'Create branch'}
              </button>
            </div>
          </aside>
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3">
              <div className="font-black text-slate-900">Branches</div>
              <div className="text-[11px] text-slate-500">Each branch has independent products, users, sales and restaurant data</div>
            </div>
            <div className="divide-y divide-slate-100">
              {branches.map((branch) => (
                <div key={branch.id} className="flex items-center gap-3 px-4 py-4">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-lg">🏢</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-slate-800">{branch.name}</div>
                    <div className="font-mono text-[11px] text-slate-400">{branch.branch_code}</div>
                    {branch.is_main && (
                      <div className="mt-1 text-[10px] font-black text-emerald-700">Main branch · Online orders</div>
                    )}
                    {branch.address && <div className="truncate text-[11px] text-slate-500">{branch.address}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${
                      branch.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {branch.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <button onClick={() => setEditTarget({
                      ...branch,
                      branchCode: branch.branch_code,
                      address: branch.address || '',
                      phone: branch.phone || '',
                      isMain: !!branch.is_main,
                    })}
                      className="rounded-lg border border-emerald-300 px-3 py-1.5 text-[11px] font-black text-emerald-700 hover:bg-emerald-50">
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
    {editTarget && (
      <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/70 p-4"
        onMouseDown={(e) => e.target === e.currentTarget && setEditTarget(null)}>
        <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-lg font-black text-slate-900">Edit branch</div>
              <div className="text-xs text-slate-500">{editTarget.branch_code}</div>
            </div>
            <button onClick={() => setEditTarget(null)}
              className="rounded-lg px-3 py-2 text-xl text-slate-400 hover:bg-slate-100">×</button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ['branchCode', 'Branch code'],
              ['name', 'Branch name'],
              ['address', 'Address'],
              ['phone', 'Phone'],
            ].map(([key, label]) => (
              <label key={key} className={`block text-[11px] font-black text-slate-600 ${
                key === 'address' ? 'sm:col-span-2' : ''
              }`}>
                {label}
                <input value={editTarget[key] || ''}
                  onChange={(e) => setEditTarget({ ...editTarget, [key]: e.target.value })}
                  className={`mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none ${
                    ['branchCode', 'name'].includes(key)
                      ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
                      : 'border-slate-300 focus:border-emerald-500'
                  }`} />
              </label>
            ))}
          </div>
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-black text-slate-700">
            <input type="checkbox" checked={!!editTarget.is_active}
              onChange={(e) => setEditTarget({ ...editTarget, is_active: e.target.checked ? 1 : 0 })}
              className="h-4 w-4 accent-emerald-600" />
            Branch is active
          </label>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-black text-slate-700">
            <input
              type="checkbox"
              checked={!!editTarget.isMain}
              disabled={!!editTarget.isMain || !editTarget.is_active}
              onChange={(e) => setEditTarget({ ...editTarget, isMain: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
            Main branch for online orders
          </label>
          {error && (
            <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setEditTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">
              Cancel
            </button>
            <button onClick={saveBranch} disabled={busy}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
