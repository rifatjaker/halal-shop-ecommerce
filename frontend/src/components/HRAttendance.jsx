import { useEffect, useState } from 'react';
import { posFetch } from '../posAuth';

const statusOptions = [
  ['present', 'Present'],
  ['absent', 'Absent'],
  ['leave', 'Leave'],
];

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const localMonth = () => localDate().slice(0, 7);

export default function HRAttendance({ open, onClose }) {
  const [tab, setTab] = useState('daily');
  const [date, setDate] = useState(localDate());
  const [month, setMonth] = useState(localMonth());
  const [rows, setRows] = useState([]);
  const [monthlyRows, setMonthlyRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDaily = async (selectedDate = date) => {
    setError('');
    try {
      const res = await posFetch(`/api/pos/admin/hr-attendance?date=${encodeURIComponent(selectedDate)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load daily attendance');
      const nextRows = data.rows || [];
      setRows(nextRows);
      setDrafts(Object.fromEntries(nextRows.map((row) => [row.profile_id, {
        status: row.status || '',
        inTime: row.in_time || '',
        outTime: row.out_time || '',
        notes: row.notes || '',
      }])));
    } catch (e) {
      setError(e.message);
    }
  };

  const loadMonthly = async (selectedMonth = month) => {
    setError('');
    try {
      const res = await posFetch(`/api/pos/admin/hr-attendance/report?month=${encodeURIComponent(selectedMonth)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load monthly report');
      setMonthlyRows(data.rows || []);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (open) loadDaily();
  }, [open]);

  const changeDate = (value) => {
    setDate(value);
    loadDaily(value);
  };

  const changeMonth = (value) => {
    setMonth(value);
    loadMonthly(value);
  };

  const updateDraft = (profileId, key, value) => {
    setDrafts((current) => ({
      ...current,
      [profileId]: { ...current[profileId], [key]: value },
    }));
  };

  const saveAttendance = async (profileId) => {
    const draft = drafts[profileId];
    if (!draft?.status) {
      setError('Attendance status is required');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await posFetch('/api/pos/admin/hr-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId,
          date,
          status: draft.status,
          inTime: draft.status === 'present' ? draft.inTime : '',
          outTime: draft.status === 'present' ? draft.outTime : '',
          notes: draft.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not save attendance');
      await loadDaily();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openMonthly = () => {
    setTab('monthly');
    loadMonthly();
  };

  if (!open) return null;

  const summary = rows.reduce((result, row) => {
    const status = row.status;
    if (status === 'present') result.present += 1;
    if (status === 'absent') result.absent += 1;
    if (status === 'leave') result.leave += 1;
    return result;
  }, { present: 0, absent: 0, leave: 0 });

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto h-full max-w-7xl overflow-hidden rounded-3xl bg-slate-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="text-lg font-black text-slate-900">🕒 HR Attendance</div>
            <div className="text-xs font-bold text-slate-500">Daily attendance and monthly salary report</div>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-2 text-xl text-slate-400 hover:bg-slate-100">×</button>
        </div>

        <div className="h-[calc(100%-73px)] overflow-auto p-4">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button onClick={() => setTab('daily')} className={`rounded-xl px-4 py-2 text-xs font-black ${tab === 'daily' ? 'bg-cyan-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>Daily attendance</button>
            <button onClick={openMonthly} className={`rounded-xl px-4 py-2 text-xs font-black ${tab === 'monthly' ? 'bg-cyan-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>Monthly report</button>
          </div>

          {error && <div className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>}

          {tab === 'daily' ? (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <label className="text-[11px] font-black text-slate-600">
                  Attendance date
                  <input type="date" value={date} onChange={(e) => changeDate(e.target.value)}
                    className="ml-2 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
                <Summary label="Present" value={summary.present} color="bg-emerald-100 text-emerald-700" />
                <Summary label="Absent" value={summary.absent} color="bg-red-100 text-red-700" />
                <Summary label="Leave" value={summary.leave} color="bg-amber-100 text-amber-700" />
              </div>
              <AttendanceTable rows={rows} drafts={drafts} busy={busy} onChange={updateDraft} onSave={saveAttendance} />
            </>
          ) : (
            <>
              <label className="mb-4 block text-[11px] font-black text-slate-600">
                Report month
                <input type="month" value={month} onChange={(e) => changeMonth(e.target.value)}
                  className="ml-2 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="mb-3 rounded-xl bg-cyan-50 px-3 py-2 text-[11px] font-bold text-cyan-800">
                Payable salary = base salary × (present + leave) ÷ recorded days
              </div>
              <MonthlyTable rows={monthlyRows} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Summary({ label, value, color }) {
  return <div className={`rounded-xl px-3 py-2 text-xs font-black ${color}`}>{label}: {value}</div>;
}

function AttendanceTable({ rows, drafts, busy, onChange, onSave }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
          <tr><th className="px-4 py-3">Employee</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">In time</th><th className="px-3 py-3">Out time</th><th className="px-3 py-3">Notes</th><th className="px-3 py-3 text-right">Action</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => {
            const draft = drafts[row.profile_id] || {};
            const present = draft.status === 'present';
            return (
              <tr key={row.profile_id}>
                <td className="px-4 py-3">
                  <div className="font-black text-slate-800">{row.full_name}</div>
                  <div className="font-mono text-[11px] text-slate-400">{row.employee_code}</div>
                </td>
                <td className="px-3 py-3">
                  <select value={draft.status || ''} onChange={(e) => onChange(row.profile_id, 'status', e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-2">
                    <option value="">Select</option>
                    {statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </td>
                <td className="px-3 py-3">
                  <input type="time" value={draft.inTime || ''} disabled={!present} onChange={(e) => onChange(row.profile_id, 'inTime', e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-2 disabled:bg-slate-100" />
                </td>
                <td className="px-3 py-3">
                  <input type="time" value={draft.outTime || ''} disabled={!present} onChange={(e) => onChange(row.profile_id, 'outTime', e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-2 disabled:bg-slate-100" />
                </td>
                <td className="px-3 py-3">
                  <input type="text" value={draft.notes || ''} onChange={(e) => onChange(row.profile_id, 'notes', e.target.value)}
                    className="w-36 rounded-lg border border-slate-300 px-2 py-2" />
                </td>
                <td className="px-3 py-3 text-right">
                  <button onClick={() => onSave(row.profile_id)} disabled={busy} className="rounded-lg bg-cyan-700 px-3 py-2 text-[10px] font-black text-white disabled:opacity-50">Save</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MonthlyTable({ rows }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
          <tr><th className="px-4 py-3">Employee</th><th className="px-3 py-3">Present</th><th className="px-3 py-3">Absent</th><th className="px-3 py-3">Leave</th><th className="px-3 py-3">Hours</th><th className="px-3 py-3">Base salary</th><th className="px-3 py-3">Payable salary</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.profile_id}>
              <td className="px-4 py-3"><div className="font-black text-slate-800">{row.full_name}</div><div className="font-mono text-[11px] text-slate-400">{row.employee_code}</div></td>
              <td className="px-3 py-3">{row.present_days}</td>
              <td className="px-3 py-3">{row.absent_days}</td>
              <td className="px-3 py-3">{row.leave_days}</td>
              <td className="px-3 py-3">{row.total_hours}</td>
              <td className="px-3 py-3">{yen(row.monthly_salary)}</td>
              <td className="px-3 py-3 font-black text-cyan-700">{yen(row.payable_salary)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function yen(value) {
  return `¥${Math.round(Number(value || 0)).toLocaleString('ja-JP')}`;
}
