import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import Editor, { STATUS } from './Editor';

const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toLocaleDateString('en-CA'); };
const newApplication = c => ({ company: c._id, companyName: c.name, status: 'Applied', appliedDate: day(), followUpDays: 5, nextFollowUp: day(5) });
const TONE = { 'To Apply': 'bg-slate-100 text-slate-700', Applied: 'bg-sky-100 text-sky-800', 'HR Screen': 'bg-violet-100 text-violet-800', Interview: 'bg-amber-100 text-amber-900', Offer: 'bg-emerald-100 text-emerald-800', Rejected: 'bg-rose-100 text-rose-800', 'No Response': 'bg-stone-200 text-stone-700' };
const TABS = ['Today', 'Companies', 'Applications'];

function Login({ onDone }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault();
    try { await api('/login', { method: 'POST', body: { password } }); onDone(); }
    catch (err) { setError(err.message); }
  };
  return (
    <form onSubmit={submit} className="card mx-auto mt-32 max-w-sm space-y-4 p-8">
      <h1 className="text-3xl font-semibold">Job tracker</h1>
      <input type="password" className="in" aria-label="Password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} autoFocus />
      <button className="btn w-full">Log in</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

function List({ tab }) {
  const kind = tab === 'Companies' ? 'companies' : 'applications';
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(v => v + 1), []);
  const filter = (k, v) => { setFilters(f => ({ ...f, [k]: v })); setPage(1); };

  useEffect(() => {
    let live = true;
    const query = new URLSearchParams({ ...filters, page, ...(tab === 'Today' && { due: day() }) });
    const timer = setTimeout(() => api(`/${kind}?${query}`)
      .then(d => live && (setData(d), setError(''), page > d.pages && setPage(d.pages)))
      .catch(e => live && setError(e.message)), 300);
    return () => { live = false; clearTimeout(timer); };
  }, [kind, tab, filters, page, version]);

  const toggleFavorite = async c => {
    try {
      await api(`/companies/${c._id}`, { method: 'PUT', body: { favorite: !c.favorite } });
      reload();
    } catch (e) { setError(e.message); }
  };

  const followedUp = async a => {
    try {
      await api(`/applications/${a._id}`, { method: 'PUT', body: { nextFollowUp: day(a.followUpDays), timeline: [...a.timeline, { date: day(), type: 'Follow-up', note: 'Followed up' }] } });
      reload();
    } catch (e) { setError(e.message); }
  };

  return (
    <>
      {tab !== 'Today' && (
        <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
          <input className="in sm:!w-48" placeholder="Search company" onChange={e => filter('q', e.target.value)} />
          {kind === 'companies' ? <>
            <input className="in sm:!w-32" placeholder="City" onChange={e => filter('city', e.target.value)} />
            <button className={filters.favorite ? 'btn' : 'alt'} aria-pressed={!!filters.favorite} onClick={() => filter('favorite', filters.favorite ? '' : '1')}>★ Favorites</button>
            <label className="text-sm"><input type="checkbox" onChange={e => filter('unapplied', e.target.checked ? '1' : '')} /> Not applied yet</label>
            <button className="btn sm:ml-auto" onClick={() => setEdit({ kind, data: { priority: 'Medium' } })}>Add company</button>
          </> : <select className="in sm:!w-40" aria-label="Status" onChange={e => filter('status', e.target.value)}>
            <option value="">All statuses</option>{STATUS.map(s => <option key={s}>{s}</option>)}
          </select>}
          <a className="alt" href={`/api/export/${kind}`}>Export CSV</a>
        </div>
      )}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {!data ? <p>Loading. A sleeping server can take about a minute to wake up.</p> : !data.items.length ? (
        <p>{tab === 'Today' ? 'No follow-ups due today.' : kind === 'companies' ? 'No companies found. Add one with "Add company".' : 'No applications found. Use "Apply" on a company to add one.'}</p>
      ) : (
        <ul className="space-y-3">
          {data.items.map(item => {
            const isCo = kind === 'companies';
            const name = (isCo ? item.name : item.company?.name) || '?';
            const due = item.nextFollowUp && item.nextFollowUp <= day() && !['Offer', 'Rejected'].includes(item.status);
            return (
              <li key={item._id} className={`card flex flex-wrap items-center gap-4 p-4 ${due ? 'ring-2 ring-amber-400' : ''}`}>
                <span aria-hidden="true" className="grid size-12 shrink-0 self-start place-items-center rounded-2xl bg-indigo-100 text-xl font-bold text-indigo-800">{name[0].toUpperCase()}</span>
                <div className="min-w-0 flex-1 break-words">
                  <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                    {name}
                    {!isCo && <span className={`pill ${TONE[item.status]}`}>{item.status}</span>}
                    {isCo && <span className="pill bg-slate-100 text-slate-700">{item.city || 'No city'}</span>}
                  </p>
                  <p className="text-sm text-slate-600">{isCo ? `${item.priority} priority, ${item.contacts.length} contacts` : item.role}</p>
                  {!isCo && <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm lg:grid-cols-4">
                    {[['Applied', item.appliedDate], ['Resume', item.resumeVersion], ['Salary quoted', item.expectedSalary], ['Follow-up', item.nextFollowUp]].map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd>{v || 'Not set'}</dd></div>)}
                  </dl>}
                  {[['website', 'Website'], ['linkedin', 'LinkedIn'], ['jobUrl', 'Job post']].map(([k, label]) => /^https?:\/\//i.test(item[k]) && <a key={k} className="mr-3 text-sm font-medium text-indigo-700 underline" href={item[k]} target="_blank" rel="noreferrer">{label}</a>)}
                </div>
                <div className="flex w-full items-center justify-end gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
                {isCo && <button className={`cursor-pointer text-3xl ${item.favorite ? 'text-amber-500' : 'text-slate-300'}`} aria-label={`Favorite ${name}`} aria-pressed={!!item.favorite} onClick={() => toggleFavorite(item)}>★</button>}
                {tab === 'Today' && <button className="btn" onClick={() => followedUp(item)}>Mark followed up</button>}
                {isCo && <button className="btn" onClick={() => setEdit({ kind: 'applications', data: newApplication(item) })}>Apply</button>}
                <button className="alt" onClick={() => setEdit({ kind, data: item })}>Edit</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data?.pages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          <button className="alt" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          Page {page} of {data.pages}
          <button className="alt" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {edit && <Editor kind={edit.kind} initial={edit.data} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

export default function App() {
  const [auth, setAuth] = useState(null);
  const [tab, setTab] = useState('Today');
  useEffect(() => { api('/me').then(() => setAuth(true)).catch(() => setAuth(false)); }, []);
  if (auth === null) return <p className="p-6">Waking up the server. This can take about a minute.</p>;
  if (!auth) return <Login onDone={() => setAuth(true)} />;
  return (
    <>
      <header className="bg-indigo-950 px-4 pt-8 pb-16 text-white">
        <div className="mx-auto flex max-w-5xl items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold">Job tracker</h1>
            <p className="text-indigo-200">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
          <button className="cursor-pointer text-sm text-indigo-200 underline" onClick={() => api('/logout', { method: 'POST' }).then(() => setAuth(false))}>Log out</button>
        </div>
      </header>
      <main className="mx-auto -mt-8 max-w-5xl px-4 pb-10">
      <nav className="card mb-5 flex gap-1 p-1.5">
        {TABS.map(t => <button key={t} onClick={() => setTab(t)} className={`flex-1 cursor-pointer rounded-xl py-2 font-semibold ${tab === t ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-indigo-50'}`}>{t}</button>)}
      </nav>
      <List key={tab} tab={tab} />
      </main>
    </>
  );
}