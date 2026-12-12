import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { count } from './lib/format'
import { download, exportCsv, localDate } from './lib/export'
import { fold } from './lib/normalize'
import { outcome } from './lib/validate'
import type { Decision, Member, Registrations, Result, Status } from './lib/types'
import { Dialog, labels, StatusChip, statuses } from './ui'

const pageSize = 25
const columns = ['Ticket ID', 'Student name', 'College', 'Ticket type', 'Entered IEEE ID', 'Matched IEEE ID', 'Validation status', 'Validation reason']
const emptyFilters = { search: '', status: '', college: '', ticket: '', reason: '' }
const scopes = [
  ['all', 'Complete validated dataset'], ['VERIFIED', 'Verified members only'],
  ['NOT_VERIFIED', 'Not verified members only'], ['MANUAL_REVIEW', 'Manual review pending'],
  ['filtered', 'Currently filtered results'],
] as const

function Filter({ label, all, value, options, change }: {
  label: string; all: string; value: string; options: [string, string][]; change: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  if (options.length <= 12) return <select aria-label={label} value={value} onChange={e => change(e.target.value)}>
    <option value="">{all}</option>
    {options.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
  </select>
  return <>
    <button className="button--filter" onClick={() => { setQuery(''); setOpen(true) }}>{options.find(([key]) => key === value)?.[1] ?? all}<ChevronDown size={16} /></button>
    {open && <Dialog title={label} close={() => setOpen(false)}>
      <input type="search" autoFocus aria-label={`Search ${label.toLowerCase()}`} placeholder="Search options" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="picker">{([['', all], ...options] as [string, string][]).filter(([key, title]) => [key, title].some(value => value.toLowerCase().includes(query.toLowerCase())))
        .map(([key, title]) => <button key={key} aria-pressed={key === value} onClick={() => { change(key); setOpen(false) }}>{title}</button>)}</div>
    </Dialog>}
  </>
}

export function Results({ data, members, results, decisions, validatedAt, inspect, stale }: {
  data: Registrations; members: Member[]; results: Result[]; decisions: ReadonlyMap<number, Decision>
  validatedAt: string; inspect: (index: number) => void; stale: boolean
}) {
  const [filter, setFilter] = useState(emptyFilters)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ column: number; direction: number }>()
  const [exportOpen, setExportOpen] = useState(false)
  const [scope, setScope] = useState<(typeof scopes)[number][0]>('all')
  const [safe, setSafe] = useState(true)
  const indexes = useMemo(() => data.rows.map((_, index) => index), [data])
  const base = useMemo(() => data.rows.map((row, index) => ({
    row, index, auto: results[index], search: fold([row.name, row.ticket, row.memberId, row.email, row.college].join(' ')),
  })), [data, results])
  const model = useMemo(() => base.map(item => {
    const final = outcome(item.auto, decisions.get(item.index))
    const matched = final.match === undefined ? '' : members[final.match.member].id
    const issue = final.manual ? undefined : final.reasons.find(reason => reason.kind === 'issue')
    const values = [item.row.ticket, item.row.name, item.row.college, item.row.type, item.row.memberId,
      matched, labels[final.status], (issue ?? final.reasons[0])?.text ?? '']
    return { ...item, final, values, searchable: item.search + ' ' + fold(matched) }
  }), [base, decisions, members])
  const metrics = useMemo(() => {
    const summary: Record<Status, number> = { VERIFIED: 0, NOT_VERIFIED: 0, MANUAL_REVIEW: 0, NOT_APPLICABLE: 0 }
    const colleges = new Map<string, Record<Status, number>>()
    let duplicate = 0
    for (const item of model) {
      summary[item.final.status]++
      if (item.auto.duplicate) duplicate++
      const key = item.row.college
      const group = colleges.get(key) ?? { VERIFIED: 0, NOT_VERIFIED: 0, MANUAL_REVIEW: 0, NOT_APPLICABLE: 0 }
      group[item.final.status]++
      colleges.set(key, group)
    }
    return { summary, colleges, duplicate }
  }, [model])
  const options = useMemo(() => ({
    college: [...metrics.colleges.keys()].sort().map(v => [v || '__missing', v || 'No college recorded'] as [string, string]),
    ticket: [...new Set(base.map(item => item.row.type))].sort().map(v => [v || '__missing', v || 'No ticket type recorded'] as [string, string]),
    reason: [...new Set(model.flatMap(item => item.final.reasons.map(reason => reason.code)))].sort()
      .map(code => [code, code.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())] as [string, string]),
  }), [base, model, metrics])

  const filtered = useMemo(() => {
    const search = fold(filter.search)
    const matching = model.filter(({ row, final, searchable }) =>
      (!search || searchable.includes(search)) && (!filter.status || final.status === filter.status) &&
      (!filter.college || (row.college || '__missing') === filter.college) &&
      (!filter.ticket || (row.type || '__missing') === filter.ticket) &&
      (!filter.reason || final.reasons.some(reason => reason.code === filter.reason)))
    if (sort) matching.sort((a, b) => sort.direction * a.values[sort.column].localeCompare(b.values[sort.column], 'en-IN', { numeric: true }) || a.index - b.index)
    return matching
  }, [filter, model, sort])
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1))
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const update = (key: keyof typeof filter, value: string) => { setFilter(state => ({ ...state, [key]: value })); setPage(0) }
  const exportRows = scope === 'all' ? indexes : scope === 'filtered' ? filtered.map(item => item.index)
    : model.filter(item => item.final.status === scope).map(item => item.index)
  const filenames = {
    all: `yess-membership-validation-${localDate()}.csv`, VERIFIED: 'yess-verified-members.csv',
    NOT_VERIFIED: 'yess-not-verified-members.csv', MANUAL_REVIEW: 'yess-manual-review.csv', filtered: 'yess-filtered-results.csv',
  }
  const statRows: [string, number][] = [
    ['Total registrations', data.rows.length], ['IEEE member tickets', data.rows.length - metrics.summary.NOT_APPLICABLE],
    ['Verified', metrics.summary.VERIFIED], ['Not verified', metrics.summary.NOT_VERIFIED],
    ['Manual review', metrics.summary.MANUAL_REVIEW], ['Non-member tickets', metrics.summary.NOT_APPLICABLE],
    ['Duplicate membership claims', metrics.duplicate],
  ]

  return <div className="stack results">
    <dl className="stats">{statRows.map(([label, total]) => <div key={label}><dt>{label}</dt><dd className="num">{count(total)}</dd></div>)}</dl>
    {stale && <p className="notice">These results use the settings from the last run.</p>}
    <section className="card">
      <header className="card__head"><h2>Validation results</h2><button onClick={() => setExportOpen(true)}><Download size={16} /> Export CSV</button></header>
      <div className="toolbar">
        <label className="search"><Search size={16} /><input type="search" aria-label="Search registrations" placeholder="Search registrations" value={filter.search} onChange={e => update('search', e.target.value)} /></label>
        <Filter label="Validation status" all="All statuses" value={filter.status} change={v => update('status', v)} options={statuses.map(status => [status, labels[status]])} />
        <Filter label="College" all="All colleges" value={filter.college} change={v => update('college', v)} options={options.college} />
        <Filter label="Ticket type" all="All ticket types" value={filter.ticket} change={v => update('ticket', v)} options={options.ticket} />
        <Filter label="Reason code" all="All reasons" value={filter.reason} change={v => update('reason', v)} options={options.reason} />
        <button className="quiet" onClick={() => { setFilter(emptyFilters); setPage(0) }}>Clear filters</button>
      </div>
      <div className="toolbar mobile-list">
        <label className="inline-field">Sort by <select value={sort?.column ?? ''} onChange={e => {
          setSort(e.target.value === '' ? undefined : { column: Number(e.target.value), direction: 1 }); setPage(0)
        }}><option value="">Original order</option>{columns.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
        {sort && <button onClick={() => { setSort({ ...sort, direction: -sort.direction }); setPage(0) }}>{sort.direction === 1 ? 'Ascending' : 'Descending'}</button>}
      </div>
      {visible.length ? <>
        <div className="table-scroll desktop-table"><table>
          <thead><tr>{columns.map((name, i) => <th key={name} scope="col"
            aria-sort={sort?.column === i ? sort.direction === 1 ? 'ascending' : 'descending' : undefined}>
            <button className="sort" onClick={() => {
              setSort({ column: i, direction: sort?.column === i ? -sort.direction : 1 }); setPage(0)
            }}>{name}{sort?.column === i && (sort.direction === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button>
          </th>)}<th scope="col">Action</th></tr></thead>
          <tbody>{visible.map(item => <tr key={item.index} onClick={() => inspect(item.index)}>
            {item.values.map((value, i) => <td key={columns[i]} className={[0, 4, 5].includes(i) ? 'mono' : undefined}>
              {i === 6 ? <StatusChip status={item.final.status} /> : value || '—'}
            </td>)}
            <td><button className="small" onClick={e => { e.stopPropagation(); inspect(item.index) }}>{item.final.status === 'MANUAL_REVIEW' ? 'Review' : 'Inspect'}</button></td>
          </tr>)}</tbody>
        </table></div>
        <div className="mobile-list">{visible.map(item => <div className="list-row stack" key={item.index}>
          <div className="spread"><h3>{item.row.name || 'Unnamed registration'}</h3><StatusChip status={item.final.status} /></div>
          <dl className="details-grid">{item.values.map((value, i) => i === 1 || i === 6 ? null : <div key={columns[i]}>
            <dt>{columns[i]}</dt><dd className={[0, 4, 5].includes(i) ? 'mono' : ''}>{value || '—'}</dd>
          </div>)}</dl>
          <button onClick={() => inspect(item.index)}>{item.final.status === 'MANUAL_REVIEW' ? 'Review' : 'Inspect'}</button>
        </div>)}</div>
      </> : <div className="empty"><Search size={20} /><p>No registrations match these filters.</p></div>}
      <footer className="spread table-footer">
        <span className="muted num" aria-live="polite">{visible.length ? `${count(currentPage * pageSize + 1)}–${count(currentPage * pageSize + visible.length)} of ${count(filtered.length)}` : '0'} matching · {count(data.rows.length)} total</span>
        <div className="actions"><button aria-label="Previous page" className="icon" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={20} /></button>
          <button aria-label="Next page" className="icon" disabled={(currentPage + 1) * pageSize >= filtered.length} onClick={() => setPage(currentPage + 1)}><ChevronRight size={20} /></button></div>
      </footer>
    </section>
    <details className="card advanced"><summary>College-wise breakdown <ChevronDown size={16} /></summary>
      <div className="breakdown">{[...metrics.colleges.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([college, totals]) =>
        <div className="list-row spread" key={college}><h3>{college || 'No college recorded'}</h3><div className="actions">
          {statuses.map(status => <span className="muted" key={status}>{labels[status]} <span className="num">{count(totals[status])}</span></span>)}
        </div></div>)}</div>
    </details>
    {exportOpen && <Dialog title="Export CSV" close={() => setExportOpen(false)}>
      <label className="field">Rows to export<select value={scope} onChange={e => setScope(e.target.value as typeof scope)}>
        {scopes.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" checked={safe} onChange={e => setSafe(e.target.checked)} /> Excel-safe export</label>
      <p className="muted">Excel-safe mode prefixes formula-like cells with an apostrophe. Standard export preserves original values exactly. To keep leading zeros in Excel, import ID and phone columns as text.</p>
      <div className="actions"><button className="ink-pill" onClick={() => {
        download(exportCsv(data, members, results, decisions, exportRows, validatedAt, safe), filenames[scope])
        setExportOpen(false)
      }}><Download size={16} /> Download CSV <span className="num">({count(exportRows.length)})</span></button></div>
    </Dialog>}
  </div>
}
