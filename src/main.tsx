import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ClipboardCheck, FolderUp, RotateCcw, ShieldCheck } from 'lucide-react'
import { Import } from './Import'
import { Results } from './Results'
import { Review } from './Review'
import { Confirm } from './ui'
import { outcome } from './lib/validate'
import { fold, memberTicket, unique } from './lib/normalize'
import type { Config, Decision, Member, Registrations, Result } from './lib/types'
import type { Job } from './lib/processing.worker'
import './styles/tokens.css'
import './styles/app.css'

const configDefaults: Config = { ticketTypes: [], activeStatuses: [], year: 2026, coverage: 'unknown', aliases: {} }
type Batch = { results: Result[]; at: string; config: Config }
type Reply =
  | { kind: 'progress'; done: number }
  | { kind: 'csv'; data: Registrations }
  | { kind: 'workbook'; sheets: string[]; members?: Member[]; error?: string }
  | { kind: 'sheet'; members: Member[] }
  | { kind: 'validate'; results: Result[] }
  | { kind: 'error'; error: string }

function App() {
  const [section, setSection] = useState<'import' | 'results'>('import')
  const [registrationName, setRegistrationName] = useState<string>()
  const [registrations, setRegistrations] = useState<Registrations>()
  const [masterFile, setMasterFile] = useState<File>()
  const [members, setMembers] = useState<Member[]>([])
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [config, setConfig] = useState(configDefaults)
  const [errors, setErrors] = useState<{ csv?: string; workbook?: string; run?: string }>({})
  const [job, setJob] = useState<Job['kind']>()
  const [progress, setProgress] = useState<number>()
  const worker = useRef<Worker | undefined>(undefined)
  const [batch, setBatch] = useState<Batch>()
  const [history, setHistory] = useState(new Map<number, Decision[]>())
  const [selected, setSelected] = useState<number>()
  const [confirm, setConfirm] = useState<{ title: string; description: string; action: string; accept: () => void }>()
  const decisions = useMemo(() => {
    const current = new Map<number, Decision>()
    for (const [index, events] of history) {
      const stack: Decision[] = []
      for (const event of events) event.undone ? stack.pop() : stack.push(event)
      const latest = stack.at(-1)
      if (latest) current.set(index, latest)
    }
    return current
  }, [history])
  const stale = Boolean(batch && batch.config !== config)

  useEffect(() => {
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
    setSelected(undefined)
  }
  function guard(title: string, action: string, operation: () => void) {
    if (history.size) {
      setConfirm({ title, action, accept: operation, description: 'This will discard the manual decisions and review history from the current validation run.' })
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
    const storeMembers = (records: Member[]) => {
      setMembers(records)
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
        storeMembers(data.members ?? [])
        if (data.error) setErrors(state => ({ ...state, workbook: data.error }))
      }
      if (data.kind === 'sheet' && next.kind === 'sheet') {
        clearResults()
        setSheet(next.sheet)
        storeMembers(data.members)
      }
      if (data.kind === 'validate' && next.kind === 'validate') {
        clearResults()
        setBatch({ results: data.results, at: new Date().toISOString(), config: next.config })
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
    setSheets([])
    setSheet('')
    setConfig(configDefaults)
    setErrors({})
    navigate('import')
  }
  function record(index: number, entry: Decision) {
    setHistory(state => new Map(state).set(index, [...state.get(index) ?? [], entry]))
  }
  function recordBulk(indexes: number[], entry: Decision) {
    if (!batch) return
    setHistory(state => {
      const updated = new Map(state)
      for (const index of indexes) {
        const auto = batch.results[index]
        const final = outcome(auto, decisions.get(index))
        if (final.status === 'MANUAL_REVIEW') {
          updated.set(index, [...state.get(index) ?? [], { ...entry, match: final.match }])
        }
      }
      return updated
    })
  }
  const pending = batch?.results.flatMap((result, index) => (decisions.get(index)?.status ?? result.status) === 'MANUAL_REVIEW' ? [index] : []) ?? []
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
            description: 'Loaded files, validation results, settings and review history will be cleared from this session.',
          })}><RotateCcw size={16} /> Reset session</button>
      </div>
    </header>
    <main>
      <header className="page-head"><h1>IEEE YESS Membership Validator</h1>
        {section === 'import' && <p className="muted">Check YESS registrations against the IEEE membership master.</p>}
      </header>
      <div hidden={section !== 'import'}><Import registrations={registrations} members={members}
        registrationName={registrationName} masterName={masterFile?.name} sheets={sheets} sheet={sheet}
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
