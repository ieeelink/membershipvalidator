import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Status, ConfirmationCategory } from './lib/types'

export const labels: Record<Status, string> = {
  CONFIRMED: 'Confirmed', MANUAL_REVIEW: 'Manual review', NO_RECORD_FOUND: 'No record found',
  NOT_ELIGIBLE: 'Not eligible', NOT_APPLICABLE: 'Not applicable',
}
export const statuses = Object.keys(labels) as Status[]
export const categoryLabels: Record<ConfirmationCategory, string> = {
  DIRECT_MATCH: 'Direct match',
  NAME_VARIATION: 'Name variation',
  STRONG_CONTACT_MATCH: 'Strong contact match',
  ID_TYPO_RESOLVED: 'ID typo resolved',
  IDENTITY_RECOVERED: 'Identity recovered',
  MANUAL_APPROVAL: 'Manual approval',
}

export function StatusChip({ status }: { status: Status }) {
  return <span className={`chip chip--${status.toLowerCase()}`}><i />{labels[status]}</span>
}

export function Dialog({ title, children, close, wide = false }: {
  title: string; children: ReactNode; close: () => void; wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} className={wide ? 'dialog dialog--wide' : 'dialog'} aria-label={title}
    onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="dialog__body">
      <header className="card__head"><h2>{title}</h2><button className="icon" aria-label="Close dialog" onClick={close}><X size={20} /></button></header>
      {children}
    </div>
  </dialog>
}

export function Confirm({ title, description, accept, cancel, action }: {
  title: string; description: string; accept: () => void; cancel: () => void; action: string
}) {
  return <Dialog title={title} close={cancel}>
    <p>{description}</p>
    <div className="actions"><button onClick={cancel} autoFocus>Cancel</button><button className="ink-pill" onClick={accept}>{action}</button></div>
  </Dialog>
}
