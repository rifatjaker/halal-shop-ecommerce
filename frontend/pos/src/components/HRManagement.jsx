import { useEffect, useRef, useState } from 'react';
import { getPosAuth, posFetch } from '../posAuth';

const emptyForm = {
  fullName: '',
  japaneseName: '',
  nationality: '',
  phone: '',
  address: '',
  residenceStatus: '',
  residenceCardExpiry: '',
  passportNumber: '',
  passportExpiry: '',
  employmentType: 'full_time',
  monthlySalary: '',
  payDay: '',
  jaruCardUrl: '',
  residenceCardUrl: '',
  passportCopyUrl: '',
};

const employmentTypes = [
  ['full_time', 'Full time'],
  ['part_time', 'Part time'],
  ['contract', 'Contract'],
];

const residenceStatuses = [
  'Engineer / Specialist in Humanities / International Services',
  'Highly Skilled Professional',
  'Technical Intern Training',
  'Specified Skilled Worker',
  'Student',
  'Dependent',
  'Permanent Resident',
  'Long-Term Resident',
  'Spouse or Child of Japanese National',
  'Spouse or Child of Permanent Resident',
  'Business Manager',
  'Other',
];

export default function HRManagement({ open, onClose }) {
  const staff = getPosAuth();
  const [profiles, setProfiles] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [fileNames, setFileNames] = useState({ jaruCardUrl: '', residenceCardUrl: '', passportCopyUrl: '' });
  const [error, setError] = useState('');
  const errorRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState('');
  const nextEmployeeCode = getNextEmployeeCode(staff?.branchName, profiles);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  const load = async () => {
    setError('');
    try {
      const res = await posFetch('/api/pos/admin/hr-profiles');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load HR profiles');
      setProfiles(data.profiles || []);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const request = async (url, options) => {
    setBusy(true);
    setError('');
    try {
      const res = await posFetch(url, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Request failed');
      await load();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const uploadDocument = async (key, file) => {
    if (!file) return;
    setUploading(key);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await posFetch('/api/pos/admin/hr-documents/upload', { method: 'POST', body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Document upload failed');
      updateField(key, data.url);
      setFileNames((current) => ({ ...current, [key]: file.name }));
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading('');
    }
  };

  const createProfile = async () => {
    if (!form.fullName.trim()) {
      setError('Full name is required');
      return;
    }
    const ok = await request('/api/pos/admin/hr-profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (ok) {
      setForm(emptyForm);
      setFileNames({ jaruCardUrl: '', residenceCardUrl: '', passportCopyUrl: '' });
    }
  };

  const deleteProfile = (profile) => {
    if (!window.confirm(`Delete HR profile for ${profile.full_name}?`)) return;
    request(`/api/pos/admin/hr-profiles/${profile.id}`, { method: 'DELETE' });
  };

  const downloadDocument = async (url, fileName) => {
    try {
      const res = await posFetch(url);
      if (!res.ok) throw new Error('Could not open document');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (e) {
      setError(e.message);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto h-full max-w-7xl overflow-hidden rounded-3xl bg-slate-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="text-lg font-black text-slate-900">👨‍💼 HR Management</div>
            <div className="text-xs font-bold text-slate-500">Japan-based basic employee profile and salary information</div>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-2 text-xl text-slate-400 hover:bg-slate-100">×</button>
        </div>

        <div className="grid h-[calc(100%-73px)] gap-4 overflow-auto p-4 xl:grid-cols-[420px_1fr]">
          <aside className="h-fit rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
            <div className="font-black text-slate-900">Add HR profile</div>
            <div className="text-[11px] text-slate-500">Basic profile, Japan residence and salary</div>
            {error && (
              <div ref={errorRef} role="alert" aria-live="assertive"
                className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {error}
              </div>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-black text-slate-600 sm:col-span-2">
                Employee ID
                <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono text-slate-700">
                  {nextEmployeeCode}
                </div>
              </label>
              <Field label="Full name *" value={form.fullName} onChange={(v) => updateField('fullName', v)} />
              <Field label="Japanese name" value={form.japaneseName} onChange={(v) => updateField('japaneseName', v)} />
              <Field label="Nationality" value={form.nationality} onChange={(v) => updateField('nationality', v)} />
              <Field label="Phone" value={form.phone} onChange={(v) => updateField('phone', v)} />
              <label className="block text-[11px] font-black text-slate-600">
                Residence status
                <select value={form.residenceStatus} onChange={(e) => updateField('residenceStatus', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                  <option value="">Select residence status</option>
                  {residenceStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </label>
              <Field label="Residence card expiry" type="date" value={form.residenceCardExpiry} onChange={(v) => updateField('residenceCardExpiry', v)} />
              <Field label="Passport number" value={form.passportNumber} onChange={(v) => updateField('passportNumber', v)} />
              <Field label="Passport expiry" type="date" value={form.passportExpiry} onChange={(v) => updateField('passportExpiry', v)} />
              <label className="block text-[11px] font-black text-slate-600">
                Employment type
                <select value={form.employmentType} onChange={(e) => updateField('employmentType', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                  {employmentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <Field label="Monthly salary (JPY)" type="number" value={form.monthlySalary} onChange={(v) => updateField('monthlySalary', v)} />
              <Field label="Pay day (1-31)" type="number" value={form.payDay} onChange={(v) => updateField('payDay', v)} />
              <div className="sm:col-span-2">
                <Field label="Address" value={form.address} onChange={(v) => updateField('address', v)} />
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <UploadField label="Jaru / Residence Card" field="jaruCardUrl" fileName={fileNames.jaruCardUrl} uploading={uploading} onUpload={uploadDocument} />
              <UploadField label="Residence Card copy" field="residenceCardUrl" fileName={fileNames.residenceCardUrl} uploading={uploading} onUpload={uploadDocument} />
              <UploadField label="Passport copy" field="passportCopyUrl" fileName={fileNames.passportCopyUrl} uploading={uploading} onUpload={uploadDocument} />
            </div>

            <button onClick={createProfile} disabled={busy || !!uploading}
              className="mt-4 w-full rounded-xl bg-cyan-700 px-4 py-3 text-sm font-black text-white hover:bg-cyan-800 disabled:opacity-50">
              Add HR profile
            </button>
          </aside>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3">
              <div className="font-black text-slate-900">HR profiles</div>
              <div className="text-[11px] text-slate-500">{profiles.length} employee(s)</div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Employee</th><th className="px-3 py-3">Japan details</th><th className="px-3 py-3">Salary</th><th className="px-3 py-3">Documents</th><th className="px-3 py-3 text-right">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profiles.map((profile) => (
                    <tr key={profile.id}>
                      <td className="px-4 py-3">
                        <div className="font-black text-slate-800">{profile.full_name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{profile.employee_code}</div>
                        <div className="text-[11px] text-slate-500">{profile.phone || '-'}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div>{profile.nationality || '-'}</div>
                        <div className="text-[11px] text-slate-500">{profile.residence_status || 'Residence status not set'}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-black text-slate-700">{profile.monthly_salary ? `¥${Number(profile.monthly_salary).toLocaleString('ja-JP')}` : '-'}</div>
                        <div className="text-[11px] text-slate-500">{profile.pay_day ? `Pay day ${profile.pay_day}` : 'Pay day not set'}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {profile.jaru_card_url && <DocButton label="Jaru" url={profile.jaru_card_url} onClick={downloadDocument} />}
                          {profile.residence_card_url && <DocButton label="Residence" url={profile.residence_card_url} onClick={downloadDocument} />}
                          {profile.passport_copy_url && <DocButton label="Passport" url={profile.passport_copy_url} onClick={downloadDocument} />}
                          {!profile.jaru_card_url && !profile.residence_card_url && !profile.passport_copy_url && <span className="text-slate-400">-</span>}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button onClick={() => deleteProfile(profile)} disabled={busy} className="rounded-lg bg-red-100 px-2.5 py-1.5 text-[10px] font-black text-red-700 disabled:opacity-50">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <label className="block text-[11px] font-black text-slate-600">
      {label}
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-cyan-600" />
    </label>
  );
}

function branchPrefix(branchName) {
  const words = String(branchName || '').trim().split(/[\s_-]+/).filter(Boolean);
  if (!words.length) return 'EMP';
  const prefix = words.map((word) => word.charAt(0)).join('').toUpperCase();
  return prefix.replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'EMP';
}

function getNextEmployeeCode(branchName, profiles) {
  const prefix = branchPrefix(branchName);
  const highest = profiles.reduce((max, profile) => {
    const code = String(profile.employee_code || '');
    if (!code.startsWith(`${prefix}-`)) return max;
    const sequence = Number(code.slice(prefix.length + 1));
    return Number.isInteger(sequence) ? Math.max(max, sequence) : max;
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

function UploadField({ label, field, fileName, uploading, onUpload }) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 px-3 py-2 text-[11px] font-black text-slate-600 hover:border-cyan-500">
      <span>{uploading === field ? 'Uploading…' : fileName || label}</span>
      <span className="text-cyan-700">Choose file</span>
      <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="hidden"
        disabled={!!uploading} onChange={(e) => onUpload(field, e.target.files?.[0])} />
    </label>
  );
}

function DocButton({ label, url, onClick }) {
  return (
    <button onClick={() => onClick(url, `${label.toLowerCase()}-document`)} className="rounded-lg bg-cyan-100 px-2 py-1 text-[10px] font-black text-cyan-700">
      {label}
    </button>
  );
}
