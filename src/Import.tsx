import { useId, useMemo, useState } from 'react'
import { AlertCircle, ChevronDown, FileSpreadsheet, FileText, Play, Upload } from 'lucide-react'
import { count } from './lib/format'
import { unique, words } from './lib/normalize'
import { collegeMatcher } from './lib/similarity'
import type { MasterImport } from './lib/parse'
import type { Config, Coverage, Member, Registrations } from './lib/types'

function DropFile({ title, extension, name, size, error, disabled, select }: {
  title: string; extension: string; name?: string; size?: number; error?: string; disabled: boolean; select: (file: File) => void
}) {
  const [drag, setDrag] = useState(false)
  const id = useId()
  const Icon = extension === '.csv' ? FileText : FileSpreadsheet
  return <div className="file">
    <h3><Icon size={20} /> {title}</h3>
    <div className={`drop ${drag ? 'drop--active' : ''}`}
      onDragOver={event => { event.preventDefault(); if (!disabled) setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={event => {
        event.preventDefault()
        setDrag(false)
        const file = event.dataTransfer.files[0]
        if (file && !disabled) select(file)
      }}>
      <span className="drop__icon"><Upload size={20} /></span>
      <span className="file__name">{name ?? `Drop a ${extension.toUpperCase().slice(1)} file here`}</span>
      <span className="muted">{size === undefined ? `${extension.toUpperCase().slice(1)} file` : `${count(size)} rows imported`}</span>
      <input id={id} type="file" className="sr-only" aria-label={`Choose ${title.toLowerCase()} file`} accept={extension}
        disabled={disabled} onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) select(file)
        }} />
      <label className="button file__button" htmlFor={id} aria-disabled={disabled}>{name ? 'Replace file' : 'Choose file'}</label>
    </div>
    {error && <p className="error" role="alert"><AlertCircle size={16} /> {error}</p>}
  </div>
}

function Choices({ title, options, selected, change, disabled }: {
  title: string; options: string[]; selected: string[]; change: (values: string[]) => void; disabled: boolean
}) {
  const [query, setQuery] = useState('')
  return <fieldset disabled={disabled}>
    <legend>{title}</legend>
    {options.length > 6 && <input type="search" aria-label={`Search ${title.toLowerCase()}`} value={query} onChange={e => setQuery(e.target.value)} />}
    {!options.length && <p className="muted">No values available.</p>}
    <div className="choices">{options.filter(v => v.toLowerCase().includes(query.toLowerCase())).map(value =>
      <label className="check" key={value}><input type="checkbox" checked={selected.includes(value)}
        onChange={e => change(e.target.checked ? [...selected, value] : selected.filter(item => item !== value))} />{value}</label>)}</div>
  </fieldset>
}

function Aliases({ registrations, members, aliases, change }: {
  registrations: Registrations; members: Member[]; aliases: Config['aliases']; change: (aliases: Config['aliases']) => void
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const id = useId()
  const regSchools = useMemo(() => unique(registrations.rows.map(r => r.college)), [registrations])
  const masterSchools = useMemo(() => unique(members.map(m => m.college)), [members])
  const matcher = useMemo(() => collegeMatcher([...regSchools, ...masterSchools], aliases), [regSchools, masterSchools, aliases])
  const suggestions = useMemo(() => {
    if (!from.trim()) return []
    const exact = masterSchools.filter(name => matcher.key(name) === matcher.key(from) && words(name) !== words(from))
    if (exact.length) return exact.slice(0, 5)
    return masterSchools.filter(name => matcher.compare(from, name) === 'Fuzzy').slice(0, 5)
  }, [from, masterSchools, matcher])
  return <div className="stack">
    <p className="muted">Common college aliases are built in. Add a mapping when you know which master school a registration name refers to.</p>
    <div className="form-grid">
      <label className="field">Registration college<input list={id + '-reg'} value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="field">Master school<input list={id + '-master'} value={to} onChange={e => setTo(e.target.value)} /></label>
      <datalist id={id + '-reg'}>{regSchools.map(name => <option key={name} value={name} />)}</datalist>
      <datalist id={id + '-master'}>{masterSchools.map(name => <option key={name} value={name} />)}</datalist>
    </div>
    {!!suggestions.length && <div className="actions"><span className="muted">Suggested schools</span>{suggestions.map(name =>
      <button key={name} onClick={() => setTo(name)}>{name}</button>)}</div>}
    <div><button disabled={!words(from) || !words(to) || !masterSchools.includes(to.trim())} onClick={() => {
      const updated = Object.fromEntries(Object.entries(aliases).filter(([alias]) => words(alias) !== words(from)))
      change({ ...updated, [from.trim()]: to.trim() })
      setFrom('')
      setTo('')
    }}>Save alias</button></div>
    {Object.entries(aliases).map(([alias, school]) => <div className="list-row spread" key={alias}>
      <span>{alias} → {school}</span><div className="actions">
        <button onClick={() => { setFrom(alias); setTo(school) }}>Edit</button>
        <button onClick={() => change(Object.fromEntries(Object.entries(aliases).filter(([key]) => key !== alias)))}>Remove</button>
      </div>
    </div>)}
  </div>
}

export function Import({ registrations, members, registrationName, masterName, schoolImport, sheets, sheet, errors, busy, progress, config,
  changeConfig, loadFile, selectSheet, run, stale }: {
  registrations?: Registrations; members: Member[]; registrationName?: string; masterName?: string
  schoolImport?: Omit<MasterImport, 'members'>; sheets: string[]; sheet: string; errors: { csv?: string; workbook?: string; run?: string }
  busy: boolean; progress?: number; config: Config; changeConfig: (config: Config) => void
  loadFile: (kind: 'csv' | 'workbook', file: File) => void; selectSheet: (sheet: string) => void; run: () => void; stale: boolean
}) {
  const types = useMemo(() => unique(registrations?.rows.map(r => r.type) ?? []), [registrations])
  const values = useMemo(() => ({
    statuses: unique(members.map(m => m.status)),
    years: unique(members.map(m => m.year)),
    blank: members.some(m => !m.year),
    blankStatus: members.some(m => !m.status),
  }), [members])
  const eligibleYear = Number.isInteger(config.year) && config.year >= 1000 && config.year <= 9999
  return <div className="stack layout">
    <section className="card import-card" aria-labelledby="import-title">
      <header className="card__head"><h2 id="import-title">Import files</h2></header>
      <div className="upload-grid">
        <DropFile title="YESS registrations" extension=".csv" name={registrationName} size={registrations?.rows.length}
          error={errors.csv} disabled={busy} select={file => loadFile('csv', file)} />
        <div className="stack">
          <DropFile title="IEEE membership master" extension=".xlsx" name={masterName} size={members.length || undefined}
            error={errors.workbook} disabled={busy} select={file => loadFile('workbook', file)} />
          {sheets.length > 1 && <label className="field">Worksheet<select value={sheet} disabled={busy} onChange={e => selectSheet(e.target.value)}>
            {sheets.map(name => <option key={name}>{name}</option>)}
          </select></label>}
          {sheets.length === 1 && <p className="muted">Worksheet · {sheet}</p>}
          {schoolImport && <p className="muted">{schoolImport.schoolColumnFound
            ? `School Name mapped · ${count(schoolImport.usableSchoolCount)} of ${count(members.length)} rows have usable school data`
            : 'School Name column missing in this worksheet'}</p>}
        </div>
      </div>
    </section>
    <section className="card scope-card" aria-labelledby="scope-title">
      <header className="card__head"><h2 id="scope-title">Validation settings</h2></header>
      <div className="stack">
        {registrations ? <Choices title="Member ticket types" options={types} selected={config.ticketTypes} disabled={busy}
          change={ticketTypes => changeConfig({ ...config, ticketTypes })} />
          : <p className="muted">Import registrations to choose which ticket types require membership validation.</p>}
        {registrations && !config.ticketTypes.length && <p className="muted">No member ticket types selected. All rows will be marked not applicable.</p>}
        {members.length > 0 && <Choices title="Eligible IEEE statuses" options={values.statuses} selected={config.activeStatuses} disabled={busy}
          change={activeStatuses => changeConfig({ ...config, activeStatuses })} />}
        <div className="form-grid">
          <label className="field">Eligibility year<input type="number" min="1000" max="9999" step="1" value={config.year || ''}
            disabled={busy} onChange={e => changeConfig({ ...config, year: +e.target.value })} /></label>
          <label className="field">Master coverage<select value={config.coverage} disabled={busy}
            onChange={e => changeConfig({ ...config, coverage: e.target.value as Coverage })}>
            <option value="unknown">Unknown</option><option value="limited">Limited</option><option value="complete">Complete</option>
          </select></label>
        </div>
        {values.blankStatus && <p className="muted">The master contains blank IEEE statuses.</p>}
        {members.length > 0 && <p className="muted">Master renewal years · {values.years.join(', ') || 'None'}{values.blank ? ' · Blank values present' : ''}</p>}
        <p className="muted">Eligible memberships need a selected status and a renewal year at or after the configured year. Unclear values go to manual review.</p>
        <details className="advanced"><summary>College aliases <ChevronDown size={16} /></summary>
          {registrations && members.length ? <Aliases registrations={registrations} members={members} aliases={config.aliases}
            change={aliases => changeConfig({ ...config, aliases })} /> : <p className="muted">Import both datasets to configure college aliases.</p>}
        </details>
      </div>
    </section>
    <div className="run-bar">
      <div className="stack">
        {errors.run && <p role="alert" className="error"><AlertCircle size={16} /> {errors.run}</p>}
        {busy && <div className="processing" role="status"><span>{progress === undefined ? 'Reading file' : `Validating registrations · ${count(progress)}%`}</span>
          <progress aria-label="Processing progress" max={100} value={progress} /></div>}
        {!busy && <p className="muted">{stale ? 'Settings changed since the last validation.' : 'Both files are required to run validation.'}</p>}
      </div>
      <button className="ink-pill" disabled={busy || !registrations || !members.length || !eligibleYear} onClick={run}><Play size={16} />Run validation</button>
    </div>
  </div>
}
