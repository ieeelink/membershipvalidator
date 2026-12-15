import { useState } from 'react'
import { count } from './lib/format'
import type { Decision, Result } from './lib/types'
import { Dialog } from './ui'

export function BulkReview({ records, close, apply }: {
  records: Result[]; close: () => void; apply: (status: Decision['status'], notes: string) => void
}) {
  const [action, setAction] = useState<'CONFIRMED' | 'REJECTED'>('REJECTED')
  const [notes, setNotes] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const flags = {
    duplicates: records.filter(record => record.duplicate).length,
    conflicts: records.filter(record => record.reasons.some(reason =>
      ['EMAIL_CONFLICT', 'PHONE_CONFLICT', 'MASTER_RECORD_CONFLICT', 'MULTIPLE_CANDIDATES'].includes(reason.code))).length,
    eligibility: records.filter(record =>
      (record.matched ?? record.candidates[0])?.eligibility !== 'Eligible').length,
    unresolved: records.filter(record => !record.matched).length,
  }
  const needsAcknowledgment = action === 'CONFIRMED' && Object.values(flags).some(Boolean)
  const verb = action === 'CONFIRMED' ? 'Approve' : 'Reject'
  const selection = `${count(records.length)} selected ${records.length === 1 ? 'registration' : 'registrations'}`
  return <Dialog title={confirming ? 'Confirm bulk decision' : 'Bulk review'} close={close}>
    {confirming ? <>
      <p>{verb} {selection}?</p>
      <p className="original-value">{notes.trim()}</p>
      {Object.values(flags).some(Boolean) && <div className="notice">
        <ul className="reason-list">
          {!!flags.duplicates && <li>{count(flags.duplicates)} with duplicate membership claims</li>}
          {!!flags.conflicts && <li>{count(flags.conflicts)} with conflicting or ambiguous identity evidence</li>}
          {!!flags.eligibility && <li>{count(flags.eligibility)} without confirmed eligible membership</li>}
          {!!flags.unresolved && <li>{count(flags.unresolved)} without a resolved master record. Confirm these individually after selecting a member.</li>}
        </ul>
        {needsAcknowledgment && <label className="check"><input type="checkbox" checked={acknowledged}
          onChange={e => setAcknowledged(e.target.checked)} />I reviewed these flags and want to approve the selected registrations.</label>}
      </div>}
      <div className="actions">
        <button onClick={() => setConfirming(false)}>Back</button>
        <button className="ink-pill" disabled={action === 'CONFIRMED' && (flags.unresolved > 0 || needsAcknowledgment && !acknowledged)}
          onClick={() => apply(action, notes)}>{verb} {count(records.length)}</button>
      </div>
    </> : <>
      <p>{selection}</p>
      <label className="field">Decision<select value={action} onChange={e => setAction(e.target.value as typeof action)}>
        <option value="REJECTED">Reject membership</option>
        <option value="CONFIRMED">Approve membership</option>
      </select></label>
      <label className="field">Review reason<textarea required rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></label>
      <button className="ink-pill" disabled={!notes.trim()} onClick={() => {
        setAcknowledged(false)
        setConfirming(true)
      }}>Continue to confirmation</button>
    </>}
  </Dialog>
}
