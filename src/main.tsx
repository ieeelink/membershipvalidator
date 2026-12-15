import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ClipboardCheck, FolderUp, RotateCcw, ShieldCheck } from 'lucide-react'
import { Import } from './Import'
import { Results } from './Results'
import { Review } from './Review'
import { Confirm } from './ui'
import { makeDecision, outcome } from './lib/validate'
import { activeDecision, readSavedReviews, restoreReviews, reviewMemoryKey, updateSavedReviews, type ReviewMemoryContext } from './lib/review-memory'
import { count } from './lib/format'
import { fold, memberTicket, unique } from './lib/normalize'
import type { Config, Decision, Member, Registrations, Result } from './lib/types'
import type { MasterImport } from './lib/parse'
import type { Job } from './lib/processing.worker'
import './styles/tokens.css'
import './styles/app.css'

const configDefaults: Config = { ticketTypes: [], activeStatuses: [], year: 2026, coverage: 'unknown', aliases: {} }
type Batch = { results: Result[]; at: string; config: Config; memory?: ReviewMemoryContext; restored: number }
type Reply =
  | { kind: 'progress'; done: number }
  | { kind: 'csv'; data: Registrations }
  | { kind: 'workbook'; sheets: string[]; master?: MasterImport; error?: string }
  | { kind: 'sheet'; master: MasterImport }
  | { kind: 'validate'; results: Result[]; memory?: ReviewMemoryContext }
  | { kind: 'error'; error: string }

function App() {
  const [section, setSection] = useState<'import' | 'results'>('import')
  const [registrationName, setRegistrationName] = useState<string>()
  const [registrations, setRegistrations] = useState<Registrations>()
  const [masterFile, setMasterFile] = useState<File>()
  const [members, setMembers] = useState<Member[]>([])
  const [schoolImport, setSchoolImport] = useState<Omit<MasterImport, 'members'>>()
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [config, setConfig] = useState(configDefaults)
  const [errors, setErrors] = useState<{ csv?: string; workbook?: string; run?: string }>({})
  const [job, setJob] = useState<Job['kind']>()
  const [progress, setProgress] = useState<number>()
  const worker = useRef<Worker | undefined>(undefined)
  const [batch, setBatch] = useState<Batch>()
  const [history, setHistory] = useState(new Map<number, Decision[]>())
  const [savedCount, setSavedCount] = useState(0)
  const [memoryError, setMemoryError] = useState(false)
  const [unsaved, setUnsaved] = useState(new Set<number>())
  const [selected, setSelected] = useState<number>()
  const [confirm, setConfirm] = useState<{ title: string; description: string; action: string; accept: () => void }>()
  const decisions = useMemo(() => {
    const current = new Map<number, Decision>()
    for (const [index, events] of history) {
      const latest = activeDecision(events)
      if (latest) current.set(index, latest)
    }
    return current
  }, [history])
  const stale = Boolean(batch && batch.config !== config)

  useEffect(() => {
    try {
      setSavedCount(Object.keys(readSavedReviews(window.localStorage)).length)
    } catch {
      setMemoryError(true)
    }
    const preventFileNavigation = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventFileNavigation)
    window.addEventListener('drop', preventFileNavigation)
    return () => {
      window.removeEventListener('dragover', preventFileNavigation)
      window.removeEventListener('drop', preventFileNavigation)
      worker.current?.terminate()
    }
  }, [])

  function clearResults() {
    setBatch(undefined)
    setHistory(new Map())
    setUnsaved(new Set())
    setSelected(undefined)
  }
  function guard(title: string, action: string, operation: () => void) {
    if (unsaved.size) {
      setConfirm({ title, action, accept: operation, description: 'This will discard review changes that could not be saved in this browser.' })
    } else operation()
  }
  function start(next: Job) {
    if (worker.current) return
    const process = new Worker(new URL('./lib/processing.worker.ts', import.meta.url), { type: 'module' })
    worker.current = process
    setJob(next.kind)
    setProgress(next.kind === 'validate' ? 0 : undefined)
    const errorKey = next.kind === 'csv' ? 'csv' : next.kind === 'validate' ? 'run' : 'workbook'
    setErrors(errors => ({ ...errors, [errorKey]: undefined }))
    const stop = () => { process.terminate(); worker.current = undefined; setJob(undefined); setProgress(undefined) }
    const fail = (error: string) => { stop(); setErrors(errors => ({ ...errors, [errorKey]: error })) }
    const storeMembers = (master?: MasterImport) => {
      const records = master?.members ?? []
      setMembers(records)
      setSchoolImport(master && { schoolColumnFound: master.schoolColumnFound, usableSchoolCount: master.usableSchoolCount })
      setConfig(state => ({
        ...state, coverage: 'unknown',
        activeStatuses: unique(records.map(m => m.status)).filter(value => fold(value) === 'active'),
      }))
    }
    process.onerror = () => fail('Processing failed. Try the file or validation again.')
    process.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.kind === 'progress' && next.kind === 'validate') {
        setProgress(Math.round(data.done / next.rows.length * 100))
        return
      }
      if (data.kind === 'error') { fail(data.error); return }
      stop()
      if (data.kind === 'csv' && next.kind === 'csv') {
        clearResults()
        setRegistrationName(next.file.name)
        setRegistrations(data.data)
        setConfig(state => ({ ...state, ticketTypes: unique(data.data.rows.map(row => row.type)).filter(memberTicket) }))
      }
      if (data.kind === 'workbook' && next.kind === 'workbook') {
        clearResults()
        setMasterFile(next.file)
        setSheets(data.sheets)
        setSheet(data.sheets[0])
        storeMembers(data.master)
        if (data.error) setErrors(state => ({ ...state, workbook: data.error }))
      }
      if (data.kind === 'sheet' && next.kind === 'sheet') {
        clearResults()
        setSheet(next.sheet)
        storeMembers(data.master)
      }
      if (data.kind === 'validate' && next.kind === 'validate') {
        clearResults()
        let restored = 0
        try {
          const saved = readSavedReviews(window.localStorage)
          setSavedCount(Object.keys(saved).length)
          const previous = data.memory && restoreReviews(data.memory, data.results, saved)
          if (previous) { setHistory(previous); restored = previous.size }
          setMemoryError(!data.memory)
        } catch {
          setMemoryError(true)
        }
        setBatch({ results: data.results, at: new Date().toISOString(), config: next.config, memory: data.memory, restored })
        navigate('results')
      }
    }
    process.postMessage(next)
  }
  function file(kind: 'csv' | 'workbook', file: File) {
    const extension = kind === 'csv' ? '.csv' : '.xlsx'
    if (!file.name.toLowerCase().endsWith(extension)) {
      setErrors(state => ({ ...state, [kind]: `Choose a ${extension} file.` }))
      return
    }
    guard('Replace file?', 'Replace file', () => start({ kind, file }))
  }
  function navigate(view: 'import' | 'results') {
    setSection(view)
    window.scrollTo(0, 0)
  }
  function reset() {
    worker.current?.terminate()
    worker.current = undefined
    setJob(undefined)
    setProgress(undefined)
    clearResults()
    setRegistrationName(undefined)
    setRegistrations(undefined)
    setMasterFile(undefined)
    setMembers([])
    setSchoolImport(undefined)
    setSheets([])
    setSheet('')
    setConfig(configDefaults)
    setErrors({})
    navigate('import')
  }
  function forgetSavedReviews() {
    try {
      window.localStorage.removeItem(reviewMemoryKey)
      setSavedCount(0)
      setMemoryError(false)
      setHistory(new Map())
      setUnsaved(new Set())
      setBatch(current => current && { ...current, restored: 0 })
    } catch {
      setMemoryError(true)
    }
  }
  function recordChanges(entries: ReadonlyMap<number, Decision>) {
    const updated = new Map(history)
    const pendingSave = new Set(unsaved)
    const changes = new Map<number, Decision | undefined>()
    for (const [index, entry] of entries) {
      const events = [...history.get(index) ?? [], entry]
      updated.set(index, events)
      const active = activeDecision(events)
      if (batch?.memory?.tickets[index]) changes.set(index, active)
      if (active || changes.has(index)) pendingSave.add(index)
      else pendingSave.delete(index)
    }
    if (batch?.memory && changes.size) {
      try {
        const storage = window.localStorage
        const saved = updateSavedReviews(batch.memory, readSavedReviews(storage), changes)
        storage.setItem(reviewMemoryKey, JSON.stringify(saved))
        for (const index of changes.keys()) pendingSave.delete(index)
        setSavedCount(Object.keys(saved).length)
        setMemoryError(false)
      } catch {
        setMemoryError(true)
      }
    }
    setUnsaved(pendingSave)
    setHistory(updated)
  }
  function record(index: number, entry: Decision) {
    recordChanges(new Map([[index, entry]]))
  }
  function recordBulk(indexes: number[], status: Decision['status'], notes: string) {
    if (!batch) return
    const entries = new Map<number, Decision>()
    for (const index of indexes) {
      const final = outcome(batch.results[index], decisions.get(index))
      if (final.status === 'MANUAL_REVIEW' && final.manual?.status !== 'REJECTED' && (status !== 'CONFIRMED' || final.match)) {
        entries.set(index, makeDecision(status, notes, final.match))
      }
    }
    recordChanges(entries)
  }
  const pending = batch?.results.flatMap((result, index) => {
    const final = outcome(result, decisions.get(index))
    return final.status === 'MANUAL_REVIEW' && final.manual?.status !== 'REJECTED' ? [index] : []
  }) ?? []
  const next = selected === undefined ? undefined : pending.find(index => index > selected) ?? pending.find(index => index !== selected)
  const currentDecision = selected === undefined ? undefined : decisions.get(selected)
  const nav = <nav className="nav" aria-label="Workspace">
    <button className={section === 'import' ? 'active' : ''} aria-current={section === 'import' ? 'page' : undefined} onClick={() => navigate('import')}><FolderUp size={20} /> Import</button>
    <button className={section === 'results' ? 'active' : ''} aria-current={section === 'results' ? 'page' : undefined} disabled={!batch || Boolean(job)} onClick={() => navigate('results')}><ClipboardCheck size={20} /> Results</button>
  </nav>

  return <div className="frame"><div className="container">
    <header className="top">
      <div className="wordmark">IEEE YESS <span>Membership tools</span></div>
      {nav}
      <div className="top__tools"><span className="local"><ShieldCheck size={16} /> Local only</span>
        <button className="quiet" disabled={!registrations && !masterFile && !job && !Object.values(errors).some(Boolean) && config === configDefaults}
          onClick={() => setConfirm({
            title: 'Reset session?', action: 'Reset session', accept: reset,
            description: 'Loaded files, validation results and settings will be cleared. Saved reviews will remain in this browser.',
          })}><RotateCcw size={16} /> Reset session</button>
      </div>
    </header>
    <main>
      <header className="page-head"><h1>IEEE YESS Membership Validator</h1>
        {section === 'import' && <p className="muted">Check YESS registrations against the IEEE membership master.</p>}
      </header>
      <div className="spread export-option">
        <p className="muted" role="status">{count(savedCount)} saved {savedCount === 1 ? 'review' : 'reviews'} in this browser
          {batch && batch.restored > 0 && ` · ${count(batch.restored)} restored on this run`}. Manual decisions and notes are saved locally.</p>
        {(savedCount > 0 || memoryError) && <button className="quiet" disabled={Boolean(job)} onClick={() => setConfirm({
          title: 'Clear saved reviews?', action: 'Clear saved reviews', accept: forgetSavedReviews,
          description: 'This deletes saved reviews from this browser and clears current manual decisions.',
        })}>Clear saved reviews</button>}
      </div>
      {memoryError && <p className="notice export-option" role="alert">Review memory is unavailable. Check browser storage settings and use the same localhost address and browser profile.</p>}
      {unsaved.size > 0 && <p className="notice export-option" role="status">{count(unsaved.size)} review changes are available only in this run. Reviews need a unique ticket ID and working browser storage to be remembered.</p>}
      <div hidden={section !== 'import'}><Import registrations={registrations} members={members}
        registrationName={registrationName} masterName={masterFile?.name} schoolImport={schoolImport} sheets={sheets} sheet={sheet}
        errors={errors} busy={Boolean(job)} progress={progress} config={config} changeConfig={setConfig}
        loadFile={file} selectSheet={name => {
          if (masterFile) guard('Change worksheet?', 'Change worksheet', () => start({ kind: 'sheet', file: masterFile, sheet: name }))
        }} run={() => {
          if (registrations) guard('Run validation again?', 'Run validation', () => start({ kind: 'validate', rows: registrations.rows, members, config }))
        }} stale={stale} /></div>
      {batch && registrations && <div hidden={section !== 'results'}><Results key={batch.at} data={registrations} members={members}
        results={batch.results} decisions={decisions} validatedAt={batch.at} inspect={setSelected} applyBulk={recordBulk} stale={stale} /></div>}
    </main>
    {selected !== undefined && batch && registrations && <Review key={selected} index={selected} registrations={registrations}
      members={members} auto={batch.results[selected]} decision={currentDecision} history={history.get(selected) ?? []}
      close={() => setSelected(undefined)} select={setSelected} next={next === undefined ? undefined : () => setSelected(next)}
      save={entry => record(selected, entry)} undo={() => {
        if (currentDecision) record(selected, { status: currentDecision.status, notes: '', at: new Date().toISOString(), undone: true })
      }} />}
    {confirm && <Confirm {...confirm} cancel={() => setConfirm(undefined)} accept={() => { setConfirm(undefined); confirm.accept() }} />}
  </div></div>
}

createRoot(document.getElementById('root')!).render(<App />)
