import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { BulkReview } from './BulkReview'
import { count } from './lib/format'
import { download, exportCsv, localDate } from './lib/export'
import { emptyFilters, filterResults, resultSearch, statusCounts, type ResultRow } from './lib/result-view'
import { outcome } from './lib/validate'
import type { ConfirmationCategory, Decision, Member, Registrations, Result, Status } from './lib/types'
import { categoryLabels, Dialog, labels, StatusChip, statuses } from './ui'

const pageSize = 25
const columns = ['Ticket ID', 'Student name', 'College', 'Ticket type', 'Entered IEEE ID', 'Matched IEEE ID', 'Validation status', 'Validation reason', 'Confirmation category', 'Manual decision']
const reasonLabel = (code: string) => code.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
  .replace(/\b(id|ieee)\b/gi, value => value.toUpperCase())
const manualLabels = { CONFIRMED: 'Manual confirmation', REJECTED: 'Manually rejected', MANUAL_REVIEW: 'Returned to review' }
const pending = (item: ResultRow) => item.final.status === 'MANUAL_REVIEW' && item.final.manual?.status !== 'REJECTED'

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
  validatedAt: string; inspect: (index: number) => void; applyBulk: (indexes: number[], status: Decision['status'], notes: string) => void; stale: boolean
}) {
  const [filter, setFilter] = useState(emptyFilters)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ column: number; direction: number }>()
  const [exportOpen, setExportOpen] = useState(false)
  const [scope, setScope] = useState<Status>('CONFIRMED')
  const [safe, setSafe] = useState(true)
  const [selection, setSelection] = useState<Set<number>>(() => new Set())
  const [bulkOpen, setBulkOpen] = useState(false)
  const indexes = useMemo(() => data.rows.map((_, index) => index), [data])
  const base = useMemo(() => data.rows.map((row, index) => ({
    row, index, auto: results[index],
  })), [data, results])
  const model = useMemo(() => base.map(item => {
    const final = outcome(item.auto, decisions.get(item.index))
    const matched = final.match === undefined ? '' : members[final.match.member].id
    const issue = final.manual ? undefined : final.reasons.find(reason =>
      reason.kind === 'issue' || reason.kind === 'eligibility' || reason.kind === 'no-record')
    const values = [item.row.ticket, item.row.name, item.row.college, item.row.type, item.row.memberId,
      matched, labels[final.status], (issue ?? final.reasons[0])?.text ?? '', final.category ? categoryLabels[final.category] : '', final.manual ? manualLabels[final.manual.status] : '']
    return { ...item, final, values, duplicate: item.auto.duplicate, searchable: resultSearch(item.row, matched) }
  }), [base, decisions, members])
  const metrics = useMemo(() => {
    const summary = statusCounts(model)
    const categories = new Map<ConfirmationCategory, number>()
    const eligibility = new Map<string, number>()
    const colleges = new Map<string, Record<Status, number>>()
    const blockers = new Map<string, number>()
    let duplicate = 0
    for (const item of model) {
      if (item.final.category) categories.set(item.final.category, (categories.get(item.final.category) ?? 0) + 1)
      if (item.final.status === 'NOT_ELIGIBLE') {
        for (const code of new Set(item.final.reasons.filter(reason => reason.kind === 'eligibility').map(reason => reason.code))) {
          eligibility.set(code, (eligibility.get(code) ?? 0) + 1)
        }
      }
      if (item.final.status === 'MANUAL_REVIEW') {
        const codes = new Set(item.final.reasons.filter(reason => reason.kind === 'issue').map(reason => reason.code))
        for (const code of codes) blockers.set(code, (blockers.get(code) ?? 0) + 1)
      }
      if (item.auto.duplicate) duplicate++
      const key = item.row.college
      const group = colleges.get(key) ?? statusCounts()
      group[item.final.status]++
      colleges.set(key, group)
    }
    return { summary, colleges, duplicate, categories, eligibility, blockers: [...blockers].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) }
  }, [model])
  const options = useMemo(() => ({
    college: [...metrics.colleges.keys()].sort().map(v => [v || '__missing', v || 'No college recorded'] as [string, string]),
    ticket: [...new Set(base.map(item => item.row.type))].sort().map(v => [v || '__missing', v || 'No ticket type recorded'] as [string, string]),
    reason: [...new Set(model.flatMap(item => item.final.reasons.map(reason => reason.code)))].sort()
      .map(code => [code, reasonLabel(code)] as [string, string]),
  }), [base, model, metrics])

  const filtered = useMemo(() => filterResults(model, filter, sort), [filter, model, sort])
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1))
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const selected = [...selection].filter(index => pending(model[index]))
  const selectable = visible.filter(pending).map(item => item.index)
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
  const update = (key: Exclude<keyof typeof filter, 'pending'>, value: string) => { setFilter(state => ({ ...state, ...(key === 'status' || key === 'manual' ? { pending: false } : {}), [key]: value })); setPage(0) }
  const filteredIndexes = filtered.map(item => item.index)
  const statusIndexes = model.filter(item => item.final.status === scope).map(item => item.index)
  const saveCsv = (rows: number[], filename: string) =>
    download(exportCsv(data, members, results, decisions, rows, validatedAt, safe), filename)
  const focus = (values: Partial<typeof filter>) => { setFilter({ ...emptyFilters, ...values }); setPage(0) }
  const pendingCount = model.filter(pending).length
  const statRows: [string, number, Partial<typeof filter>][] = [
    ['Total registrations', data.rows.length, {}],
    ['IEEE member tickets', data.rows.length - metrics.summary.NOT_APPLICABLE, { ticketScope: 'member' }],
    ...statuses.map(status => [labels[status], metrics.summary[status], { status }] as [string, number, { status: Status }]),
  ]

  return <div className="stack results">
    <div className="stats" role="group" aria-label="Validation summary">{statRows.map(([label, total, values]) =>
      <button className="stat-button" key={label} onClick={() => focus(values)}>
        <span>{label}</span><strong className="num">{count(total)}</strong>
      </button>)}</div>
    {stale && <p className="notice">These results use the settings from the last run.</p>}
    <section className="card">
      <header className="card__head"><h2>Validation results</h2><div className="actions">
        <button onClick={() => saveCsv(indexes, `yess-membership-validation-all-${localDate()}.csv`)}><Download size={16} /> Export all registrations ({count(indexes.length)})</button>
        <button onClick={() => saveCsv(filteredIndexes, 'yess-filtered-results.csv')} disabled={!filteredIndexes.length}><Download size={16} /> Export filtered results ({count(filteredIndexes.length)})</button>
        <button onClick={() => setExportOpen(true)}>Export by status</button>
      </div></header>
      <label className="check export-option"><input type="checkbox" checked={safe} onChange={e => setSafe(e.target.checked)} /> Excel-safe CSV</label>
      <p className="muted export-option">Excel-safe CSV prefixes formula-like cells with an apostrophe. Standard CSV preserves original values.</p>
      {!!metrics.blockers.length && <section className="review-breakdown" aria-label="Manual review breakdown">
        <h3>Manual review blockers</h3>
        <div className="actions">{metrics.blockers.map(([code, total]) =>
          <button key={code} aria-pressed={filter.status === 'MANUAL_REVIEW' && filter.blocker === code} onClick={() => focus({ status: 'MANUAL_REVIEW', blocker: code })}>{reasonLabel(code)} <span className="num">{count(total)}</span></button>)}
        </div>
      </section>}
      {(metrics.categories.size > 0 || metrics.summary.NO_RECORD_FOUND > 0 || metrics.eligibility.size > 0) &&
        <section className="review-breakdown" aria-label="Outcome breakdown">
          <h3>Outcome breakdown</h3>
          <div className="actions">
            {[...metrics.categories].map(([category, total]) => <button key={category} onClick={() => focus({ category })}>
              {categoryLabels[category]} <span className="num">{count(total)}</span>
            </button>)}
            {metrics.summary.NO_RECORD_FOUND > 0 && <button onClick={() => focus({ status: 'NO_RECORD_FOUND' })}>
              No record found <span className="num">{count(metrics.summary.NO_RECORD_FOUND)}</span>
            </button>}
            {[...metrics.eligibility].map(([code, total]) => <button key={code} onClick={() => focus({ status: 'NOT_ELIGIBLE', reason: code })}>
              {reasonLabel(code)} <span className="num">{count(total)}</span>
            </button>)}
          </div>
        </section>}
      <div className="toolbar">
        <button aria-pressed={filter.pending} onClick={() => {
          setFilter(current => ({ ...current, status: '', manual: '', pending: !current.pending }))
          setPage(0)
        }}>Pending reviews ({count(pendingCount)})</button>
        <label className="search"><Search size={16} /><input type="search" aria-label="Search registrations" placeholder="Search registrations" value={filter.search} onChange={e => update('search', e.target.value)} /></label>
        <Filter label="Validation status" all="All statuses" value={filter.status} change={v => update('status', v)} options={statuses.map(status => [status, labels[status]])} />
        <Filter label="College" all="All colleges" value={filter.college} change={v => update('college', v)} options={options.college} />
        <Filter label="Ticket type" all="All ticket types" value={filter.ticket} change={v => update('ticket', v)} options={options.ticket} />
        <Filter label="Confirmation category" all="All categories" value={filter.category} change={v => update('category', v)}
          options={Object.entries(categoryLabels)} />
        <Filter label="Reason code" all="All reasons" value={filter.reason} change={v => update('reason', v)} options={options.reason} />
        <Filter label="Review blocker" all="All blockers" value={filter.blocker} change={v => update('blocker', v)}
          options={metrics.blockers.map(([code]) => [code, reasonLabel(code)])} />
        <Filter label="Duplicate claims" all="Duplicate claims" value={filter.duplicate} change={v => update('duplicate', v)} options={[['yes', 'Duplicates only'], ['no', 'Exclude duplicates']]} />
        <Filter label="Resolved ID errors" all="Resolved ID errors" value={filter.resolved} change={v => update('resolved', v)} options={[['yes', 'Resolved ID typos only'], ['no', 'Exclude resolved ID typos']]} />
        <Filter label="Manual decisions" all="All decision methods" value={filter.manual} change={v => update('manual', v)}
          options={[[ 'AUTOMATIC', 'Automatic only' ], ...Object.entries(manualLabels)]} />
        {filter.ticketScope && <button aria-label="Remove IEEE member tickets filter" onClick={() => update('ticketScope', '')}>IEEE member tickets ×</button>}
        <button className="quiet" onClick={() => focus({})}>Clear filters</button>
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
            {metrics.summary.MANUAL_REVIEW > 0 && <td>{pending(item) && checkbox(item.index)}</td>}
            {item.values.map((value, i) => <td key={columns[i]} className={[0, 4, 5].includes(i) ? 'mono' : undefined}>
              {i === 6 ? <StatusChip status={item.final.status} /> : value || '—'}
            </td>)}
            <td><button className="small" onClick={e => { e.stopPropagation(); inspect(item.index) }}>{item.final.status === 'MANUAL_REVIEW' ? 'Review' : 'Inspect'}</button></td>
          </tr>)}</tbody>
        </table></div>
        <div className="mobile-list">{visible.map(item => <div className="list-row stack" key={item.index}>
          <div className="spread"><div className="actions">{pending(item) && checkbox(item.index)}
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
    {bulkOpen && selected.length > 0 && <BulkReview records={selected.map(index => ({ ...results[index], matched: model[index].final.match }))} close={() => setBulkOpen(false)} apply={(status, notes) => {
      applyBulk(selected, status, notes)
      setBulkOpen(false)
      setSelection(new Set())
    }} />}
    {exportOpen && <Dialog title="Export by status" close={() => setExportOpen(false)}>
      <label className="field">Validation status<select value={scope} onChange={e => setScope(e.target.value as Status)}>
        {statuses.map(status => <option key={status} value={status}>{labels[status]}</option>)}
      </select></label>
      <button className="ink-pill" disabled={!statusIndexes.length} onClick={() =>
        saveCsv(statusIndexes, `yess-${scope.toLowerCase().replaceAll('_', '-')}.csv`)}>
        <Download size={16} /> Download CSV ({count(statusIndexes.length)})
      </button>
    </Dialog>}
  </div>
}
