import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { BulkReview } from './BulkReview'
import { count } from './lib/format'
import { download, exportCsv, localDate } from './lib/export'
import { fold } from './lib/normalize'
import { outcome } from './lib/validate'
import type { Decision, Member, Registrations, Result, Status } from './lib/types'
import { categoryLabels, Dialog, labels, StatusChip, statuses } from './ui'

const pageSize = 25
const columns = ['Ticket ID', 'Student name', 'College', 'Ticket type', 'Entered IEEE ID', 'Matched IEEE ID', 'Validation status', 'Validation reason', 'Verification category']
const emptyFilters = { search: '', status: '', college: '', ticket: '', reason: '', category: '' }
const reasonLabel = (code: string) => code.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
  .replace(/\b(id|ieee)\b/gi, value => value.toUpperCase())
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

export function Results({ data, members, results, decisions, validatedAt, inspect, applyBulk, stale }: {
  data: Registrations; members: Member[]; results: Result[]; decisions: ReadonlyMap<number, Decision>
  validatedAt: string; inspect: (index: number) => void; applyBulk: (indexes: number[], decision: Decision) => void; stale: boolean
}) {
  const [filter, setFilter] = useState(emptyFilters)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ column: number; direction: number }>()
  const [exportOpen, setExportOpen] = useState(false)
  const [scope, setScope] = useState<(typeof scopes)[number][0]>('all')
  const [safe, setSafe] = useState(true)
  const [selection, setSelection] = useState<Set<number>>(() => new Set())
  const [bulkOpen, setBulkOpen] = useState(false)
  const indexes = useMemo(() => data.rows.map((_, index) => index), [data])
  const base = useMemo(() => data.rows.map((row, index) => ({
    row, index, auto: results[index], search: fold([row.name, row.ticket, row.memberId, row.email, row.college].join(' ')),
  })), [data, results])
  const model = useMemo(() => base.map(item => {
    const final = outcome(item.auto, decisions.get(item.index))
    const matched = final.match === undefined ? '' : members[final.match.member].id
    const issue = final.manual ? undefined : final.reasons.find(reason => reason.kind === 'issue')
    const values = [item.row.ticket, item.row.name, item.row.college, item.row.type, item.row.memberId,
      matched, labels[final.status], (issue ?? final.reasons[0])?.text ?? '', final.category ? categoryLabels[final.category] : '']
    return { ...item, final, values, searchable: item.search + ' ' + fold(matched) }
  }), [base, decisions, members])
  const metrics = useMemo(() => {
    const summary: Record<Status, number> = { VERIFIED: 0, NOT_VERIFIED: 0, MANUAL_REVIEW: 0, NOT_APPLICABLE: 0 }
    const colleges = new Map<string, Record<Status, number>>()
    const blockers = new Map<string, number>()
    let duplicate = 0
    for (const item of model) {
      summary[item.final.status]++
      if (item.final.status === 'MANUAL_REVIEW') {
        const codes = new Set(item.final.reasons.filter(reason => reason.kind === 'issue').map(reason => reason.code))
        for (const code of codes) blockers.set(code, (blockers.get(code) ?? 0) + 1)
      }
      if (item.auto.duplicate) duplicate++
      const key = item.row.college
      const group = colleges.get(key) ?? { VERIFIED: 0, NOT_VERIFIED: 0, MANUAL_REVIEW: 0, NOT_APPLICABLE: 0 }
      group[item.final.status]++
      colleges.set(key, group)
    }
    return { summary, colleges, duplicate, blockers: [...blockers].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) }
  }, [model])
  const options = useMemo(() => ({
    college: [...metrics.colleges.keys()].sort().map(v => [v || '__missing', v || 'No college recorded'] as [string, string]),
    ticket: [...new Set(base.map(item => item.row.type))].sort().map(v => [v || '__missing', v || 'No ticket type recorded'] as [string, string]),
    reason: [...new Set(model.flatMap(item => item.final.reasons.map(reason => reason.code)))].sort()
      .map(code => [code, reasonLabel(code)] as [string, string]),
  }), [base, model, metrics])

  const filtered = useMemo(() => {
    const search = fold(filter.search)
    const matching = model.filter(({ row, final, searchable }) =>
      (!search || searchable.includes(search)) && (!filter.status || final.status === filter.status) &&
      (!filter.college || (row.college || '__missing') === filter.college) &&
      (!filter.ticket || (row.type || '__missing') === filter.ticket) &&
      (!filter.category || final.category === filter.category) &&
      (!filter.reason || final.reasons.some(reason => reason.code === filter.reason)))
    if (sort) matching.sort((a, b) => sort.direction * a.values[sort.column].localeCompare(b.values[sort.column], 'en-IN', { numeric: true }) || a.index - b.index)
    return matching
  }, [filter, model, sort])
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1))
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const selected = [...selection].filter(index => model[index]?.final.status === 'MANUAL_REVIEW')
  const selectable = visible.filter(item => item.final.status === 'MANUAL_REVIEW').map(item => item.index)
  const pageSelected = selectable.length > 0 && selectable.every(index => selection.has(index))
  const toggle = (items: number[], checked: boolean) => setSelection(previous => {
    const next = new Set(previous)
    for (const index of items) checked ? next.add(index) : next.delete(index)
    return next
  })
  const checkbox = (index: number) => <label className="check result-select" onClick={event => event.stopPropagation()}>
    <input type="checkbox" checked={selection.has(index)}
      aria-label={`Select ${model[index].row.name || 'registration'} · row ${count(index + 1)}`}
      onChange={event => toggle([index], event.target.checked)} />
  </label>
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
      {!!metrics.blockers.length && <section className="review-breakdown" aria-label="Manual review breakdown">
        <h3>Manual review reasons</h3>
        <div className="actions">{metrics.blockers.map(([code, total]) =>
          <button key={code} aria-pressed={filter.status === 'MANUAL_REVIEW' && filter.reason === code} onClick={() => {
            setFilter({ ...emptyFilters, status: 'MANUAL_REVIEW', reason: code })
            setPage(0)
          }}>{reasonLabel(code)} <span className="num">{count(total)}</span></button>)}
        </div>
      </section>}
      <div className="toolbar">
        <label className="search"><Search size={16} /><input type="search" aria-label="Search registrations" placeholder="Search registrations" value={filter.search} onChange={e => update('search', e.target.value)} /></label>
        <Filter label="Validation status" all="All statuses" value={filter.status} change={v => update('status', v)} options={statuses.map(status => [status, labels[status]])} />
        <Filter label="College" all="All colleges" value={filter.college} change={v => update('college', v)} options={options.college} />
        <Filter label="Ticket type" all="All ticket types" value={filter.ticket} change={v => update('ticket', v)} options={options.ticket} />
        <Filter label="Verification category" all="All categories" value={filter.category} change={v => update('category', v)}
          options={Object.entries(categoryLabels)} />
        <Filter label="Reason code" all="All reasons" value={filter.reason} change={v => update('reason', v)} options={options.reason} />
        <button className="quiet" onClick={() => { setFilter(emptyFilters); setPage(0) }}>Clear filters</button>
      </div>
      <div className="toolbar mobile-list">
        <label className="inline-field">Sort by <select value={sort?.column ?? ''} onChange={e => {
          setSort(e.target.value === '' ? undefined : { column: Number(e.target.value), direction: 1 }); setPage(0)
        }}><option value="">Original order</option>{columns.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
        {sort && <button onClick={() => { setSort({ ...sort, direction: -sort.direction }); setPage(0) }}>{sort.direction === 1 ? 'Ascending' : 'Descending'}</button>}
      </div>
      {(selectable.length > 0 || selected.length > 0) && <div className="toolbar">
        <span className="muted num" aria-live="polite">{count(selected.length)} selected</span>
        {!!selectable.length && <button onClick={() => toggle(selectable, !pageSelected)}>
          {pageSelected ? 'Deselect page' : 'Select pending on page'}
        </button>}
        {!!selected.length && <>
          <button onClick={() => setBulkOpen(true)}>Review selected</button>
          <button className="quiet" onClick={() => setSelection(new Set())}>Clear selection</button>
        </>}
      </div>}
      {visible.length ? <>
        <div className="table-scroll desktop-table"><table>
          <thead><tr>{metrics.summary.MANUAL_REVIEW > 0 && <th scope="col">Select</th>}
          {columns.map((name, i) => <th key={name} scope="col"
            aria-sort={sort?.column === i ? sort.direction === 1 ? 'ascending' : 'descending' : undefined}>
            <button className="sort" onClick={() => {
              setSort({ column: i, direction: sort?.column === i ? -sort.direction : 1 }); setPage(0)
            }}>{name}{sort?.column === i && (sort.direction === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button>
          </th>)}<th scope="col">Action</th></tr></thead>
          <tbody>{visible.map(item => <tr key={item.index} onClick={() => inspect(item.index)}>
            {metrics.summary.MANUAL_REVIEW > 0 && <td>{item.final.status === 'MANUAL_REVIEW' && checkbox(item.index)}</td>}
            {item.values.map((value, i) => <td key={columns[i]} className={[0, 4, 5].includes(i) ? 'mono' : undefined}>
              {i === 6 ? <StatusChip status={item.final.status} /> : value || '—'}
            </td>)}
            <td><button className="small" onClick={e => { e.stopPropagation(); inspect(item.index) }}>{item.final.status === 'MANUAL_REVIEW' ? 'Review' : 'Inspect'}</button></td>
          </tr>)}</tbody>
        </table></div>
        <div className="mobile-list">{visible.map(item => <div className="list-row stack" key={item.index}>
          <div className="spread"><div className="actions">{item.final.status === 'MANUAL_REVIEW' && checkbox(item.index)}
            <h3>{item.row.name || 'Unnamed registration'}</h3></div><StatusChip status={item.final.status} /></div>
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
    {bulkOpen && selected.length > 0 && <BulkReview records={selected.map(index => results[index])} close={() => setBulkOpen(false)} apply={decision => {
      applyBulk(selected, decision)
      setBulkOpen(false)
      setSelection(new Set())
    }} />}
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
