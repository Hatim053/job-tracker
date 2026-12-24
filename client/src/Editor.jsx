import { useState } from 'react';
import { api } from './api';

export const STATUS = ['To Apply', 'Applied', 'HR Screen', 'Interview', 'Offer', 'Rejected', 'No Response'];
// [key, label, type or options]
const FIELDS = {
  companies: [['name', 'Company name'], ['city', 'City', 'city'], ['priority', 'Priority', ['High', 'Medium', 'Low']],
    ['website', 'Website', 'url'], ['linkedin', 'LinkedIn', 'url'], ['notes', 'Notes', 'area']],
  applications: [['role', 'Role'], ['status', 'Status', STATUS], ['appliedDate', 'Date applied', 'date'],
    ['resumeVersion', 'Resume version'], ['expectedSalary', 'Expected salary quoted'], ['followUpDays', 'Follow up every (days)', 'number'],
    ['nextFollowUp', 'Next follow-up', 'date'], ['source', 'Found on (LinkedIn, Naukri…)'], ['referrer', 'Referred by'],
    ['jobUrl', 'Job post link', 'url'], ['jobDescription', 'Job description', 'area']],
};
const LISTS = {
  companies: ['contacts', 'contact', [['name', 'Name'], ['type', 'Type', ['HR', 'Employee']], ['email', 'Email', 'email'], ['phone', 'Phone', 'tel'], ['linkedin', 'LinkedIn', 'url']]],
  applications: ['timeline', 'timeline entry', [['date', 'Date', 'date'], ['type', 'Type', ['Call', 'Email', 'Interview', 'Follow-up', 'Note']], ['note', 'Note']]],
};

function Field({ spec: [key, label, type = 'text'], value, onChange }) {
  const props = { className: 'in', value: value ?? '', onChange: e => onChange(key, e.target.value), required: key === 'name' || key === 'role' };
  return (
    <label className={`block text-xs text-slate-600 ${type === 'area' ? 'sm:col-span-2' : ''}`}>{label}
      {Array.isArray(type) ? <select {...props}>{type.map(o => <option key={o}>{o}</option>)}</select>
        : type === 'area' ? <textarea rows="4" {...props} />
        : type === 'city' ? <><input list="cities" {...props} /><datalist id="cities">{['Mumbai', 'Indore', 'Bhopal', 'Remote'].map(c => <option key={c} value={c} />)}</datalist></>
        : <input type={type} min={type === 'number' ? 1 : undefined} {...props} />}
    </label>
  );
}

export default function Editor({ kind, initial, onClose, onSaved }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [listKey, noun, listFields] = LISTS[kind];
  const rows = data[listKey] || [];
  const set = (k, v) => setData(d => ({ ...d, [k]: v }));
  const setRows = r => set(listKey, r);
  const run = async (method, body) => {
    setBusy(true); setError('');
    try {
      await api(`/${kind}${initial._id ? `/${initial._id}` : ''}`, { method, body });
      onSaved();
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-10 overflow-y-auto bg-slate-900/50 p-2 sm:p-6">
      <form className="mx-auto max-w-2xl space-y-4 rounded-2xl bg-white p-4 sm:p-6 shadow-xl" onSubmit={e => { e.preventDefault(); run(initial._id ? 'PUT' : 'POST', data); }}>
        <h2 className="text-xl font-semibold">{initial._id ? 'Edit' : 'Add'} {kind === 'companies' ? 'company' : `application${initial.companyName ? ` to ${initial.companyName}` : ''}`}</h2>
        <div className="grid gap-3 sm:grid-cols-2">{FIELDS[kind].map(f => <Field key={f[0]} spec={f} value={data[f[0]]} onChange={set} />)}</div>
        {rows.map((row, i) => (
          <fieldset key={row._id || row.key} className="grid gap-2 border-t border-slate-200 pt-3 sm:grid-cols-2">
            {listFields.map(f => <Field key={f[0]} spec={f} value={row[f[0]]} onChange={(k, v) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r))} />)}
            <button type="button" className="justify-self-start text-sm text-red-700" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove {noun}</button>
          </fieldset>
        ))}
        <button type="button" className="alt" onClick={() => setRows([...rows, { key: crypto.randomUUID(), type: listFields.find(f => f[0] === 'type')[2][0] }])}>Add {noun}</button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button className="btn" disabled={busy}>Save</button>
          <button type="button" className="alt" onClick={onClose}>Cancel</button>
          {initial._id && <button type="button" className="ml-auto text-sm text-red-700" disabled={busy} onClick={() => confirm('Delete this permanently?') && run('DELETE')}>Delete</button>}
        </div>
      </form>
    </div>
  );
}