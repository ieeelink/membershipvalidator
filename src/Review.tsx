import { useState } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { membershipIdDistance } from './lib/matching'
import { count, dateTime } from './lib/format'
import { makeDecision, outcome } from './lib/validate'
import type { Candidate, Decision, Member, Registrations, Result } from './lib/types'
import { categoryLabels, Dialog, labels, StatusChip } from './ui'

export function Review({ index, registrations, members, auto, decision, history, close, select, next, save, undo }: {
  index: number; registrations: Registrations; members: Member[]; auto: Result; decision?: Decision; history: Decision[]
  close: () => void; select: (index: number) => void; next?: () => void; save: (decision: Decision) => void; undo: () => void
}) {
  const row = registrations.rows[index]
  const final = outcome(auto, decision)
  const [picked, setPicked] = useState<number | undefined>()
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [action, setAction] = useState<'CONFIRMED' | 'REJECTED'>('CONFIRMED')
  const chosen = auto.candidates.find(c => c.member === picked)
  const pending = final.status === 'MANUAL_REVIEW'
  const candidate = chosen ?? (pending ? auto.suggested ?? final.match : final.match ?? auto.suggested)
  const established = final.match && members[final.match.member]
  const member = candidate && members[candidate.member]
  const idDistance = member && membershipIdDistance(row.memberId, member.id)
  const comparisonLabel = chosen ? 'Selected candidate (unverified)'
    : pending || !final.match ? candidate?.credible ? 'Suggested member (unverified)' : 'Weak search suggestion (unverified)'
      : 'Established master identity'
  const fields: [string, string | undefined, string | undefined, string | undefined][] = [
    ['Full name', row.name, member?.name, candidate ? `${candidate.name.match} · ${count(candidate.name.score)}/100` : undefined],
    ['Membership ID', row.memberId, member?.id, candidate && (idDistance === undefined
      ? `${candidate.id} · Edit distance unavailable` : `${candidate.id} · Edit distance ${count(idDistance)}`)],
    ['Email', row.email, member?.email, candidate?.email],
    ['College', row.college, member?.college, candidate?.college],
    ['Phone', row.phone, member?.phone, candidate?.phone],
    ['IEEE status', undefined, member?.status, undefined],
    ['Renew year', undefined, member?.year, undefined],
    ['Grade', undefined, member?.grade, undefined],
  ]
  function submit(status: Decision['status']) {
    try {
      save(makeDecision(status, notes, chosen ?? final.match))
      setNotes('')
      setError('')
    } catch (issue) { setError((issue as Error).message) }
  }
  return <Dialog title={row.name || 'Registration details'} close={close} wide>
    <div className="spread"><span className="mono">{row.ticket || 'No ticket ID'}</span><StatusChip status={final.status} /></div>
    {final.category && <p>Confirmation category · {categoryLabels[final.category]}</p>}
    <p className="muted">Automatic result · {labels[auto.status]}{final.manual ? final.manual.status === 'REJECTED' ? ' · Manually rejected' : ' · Manual decision applied' : ''}</p>
    {auto.status !== 'NOT_APPLICABLE' && <>
      {pending && established && <p>Established identity · {established.name} · <span className="mono">{established.id || 'No master ID'}</span>. Membership confirmation is pending.</p>}
      <div className="comparison">
        <div className="comparison__header"><span>Field</span><span>Registration</span><span>{candidate ? comparisonLabel : 'No suggested member'}</span></div>
        {fields.map(([label, entered, stored, comparison]) => <div className="comparison__row" key={label}>
          <div className="muted">{label}</div><div>{entered || '—'}</div><div>{stored || '—'}{comparison && <small>{comparison}</small>}</div>
        </div>)}
      </div>
      <dl className="details-grid">
        <div><dt>Identity confidence</dt><dd>{(chosen?.confidence ?? final.match?.confidence ?? auto.confidence).toLowerCase()}</dd></div>
        <div><dt>Membership eligibility</dt><dd>{candidate?.eligibility ?? 'Unknown'}</dd></div>
      </dl>
      {candidate && <p className="muted">Name similarity is a heuristic score, not a probability.</p>}
    </>}
    {([
      ['evidence', 'Confirmation evidence'], ['issue', 'Review blockers'],
      ['eligibility', 'Eligibility failures'], ['no-record', 'No-record explanation'],
    ] as const).map(([kind, title]) => {
      const items = final.reasons.filter(reason => reason.kind === kind)
      return items.length ? <section key={kind}>
        <h3>{title}</h3><ul className="reason-list">{items.map(r => <li key={r.code}>{r.text} <code>{r.code}</code></li>)}</ul>
      </section> : null
    })}
    {final.reasons.some(r => r.kind === 'warning') && <section>
      <h3>Warnings</h3><ul className="reason-list">{final.reasons.filter(r => r.kind === 'warning').map(r =>
        <li key={r.code}>{r.text} <code>{r.code}</code></li>)}</ul>
    </section>}
    {auto.status !== 'NOT_APPLICABLE' && <section>
      <h3>Candidate search</h3>
      <p className="muted num">{count(auto.candidateCount)} discovered · {count(auto.credibleCount)} credible · {count(auto.competingCount)} competing identities</p>
      {auto.candidates.length > 0 && <fieldset className="candidates">
        <legend className="sr-only">Select master record for a manual decision</legend>
        <label className="check"><input type="radio" name="candidate" checked={picked === undefined} onChange={() => setPicked(undefined)} />{final.match ? 'Keep current match' : 'No confirmed master record'}</label>
        {auto.candidates.map(item => {
          const record = members[item.member]
          return <label className="check list-row" key={item.member}><input type="radio" name="candidate" checked={picked === item.member} onChange={() => setPicked(item.member)} />
            <span>{record.name || 'Unnamed member'} · <span className="mono">{record.id || 'No ID'}</span>
              <small>{[record.college, `Name ${count(item.name.score)}/100`, `ID ${item.id.toLowerCase()}`, `Email ${item.email.toLowerCase()}`, `Phone ${item.phone.toLowerCase()}`, item.eligibility, item.credible ? 'Plausible candidate' : 'Weak suggestion'].filter(Boolean).join(' · ')}</small>
            </span>
          </label>
        })}
      </fieldset>}
    </section>}
    {!!auto.related.length && <section>
      <h3>Related registrations</h3>
      <div className="picker">{auto.related.map(other => <button key={other} onClick={() => select(other)}>
        {registrations.rows[other].name || 'Unnamed registration'} · {registrations.rows[other].ticket || `Row ${other + 1}`}
      </button>)}</div>
    </section>}
    <details className="advanced"><summary>Original registration details <ChevronDown size={16} /></summary>
      <dl className="details-grid">{registrations.headers.map((header, i) => <div key={i}>
        <dt>{header || `Untitled column ${count(i + 1)}`}</dt><dd className="original-value">{row.row[i] || '—'}</dd>
      </div>)}</dl>
    </details>
    {!!history.length && <details className="advanced" open><summary>Review history <ChevronDown size={16} /></summary>
      <ul className="reason-list">{history.map((event, i) => <li key={i}>{event.undone ? 'Decision undone' : event.status === 'REJECTED' ? 'Manually rejected' : labels[event.status]} · {dateTime(event.at)}{event.notes && ` · ${event.notes}`}
        {!event.undone && event.match && ` · ${members[event.match.member].id || members[event.match.member].name}`}
      </li>)}</ul>
    </details>}
    {auto.status !== 'NOT_APPLICABLE' && <section className="review-actions stack">
      <h3>Manual decision</h3>
      <label className="field">Decision<select value={action} onChange={e => setAction(e.target.value as typeof action)}>
        <option value="CONFIRMED">Approve membership</option><option value="REJECTED">Reject membership</option>
      </select></label>
      <label className="field">Review reason<textarea value={notes} onChange={e => { setNotes(e.target.value); setError('') }} rows={2} placeholder="Required for approval or rejection" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="ink-pill" onClick={() => submit(action)}>{action === 'CONFIRMED' ? 'Approve membership' : 'Reject membership'}</button>
        {final.status !== 'MANUAL_REVIEW' && <button onClick={() => submit('MANUAL_REVIEW')}>Return to manual review</button>}
        {decision && <button onClick={undo}>Undo manual decision</button>}
        {next && <button onClick={next}>Next pending review <ArrowRight size={16} /></button>}
      </div>
    </section>}
  </Dialog>
}
