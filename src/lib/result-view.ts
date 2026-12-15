import { fold, membershipId, phoneKey } from './normalize'
import type { Registration, Status } from './types'
import type { outcome } from './validate'

export const emptyFilters = {
  search: '', status: '', college: '', ticket: '', reason: '', category: '',
  blocker: '', duplicate: '', resolved: '', manual: '', ticketScope: '', pending: false,
}

export interface ResultRow {
  index: number
  row: Registration
  final: ReturnType<typeof outcome>
  duplicate: boolean
  searchable: string
  values: string[]
}

export function resultSearch(row: Registration, matchedId: string) {
  return fold([row.name, row.ticket, row.memberId, membershipId(row.memberId), matchedId, membershipId(matchedId),
    row.email, row.phone, phoneKey(row.phone), row.college].join(' '))
}

export function statusCounts(rows: ResultRow[] = []): Record<Status, number> {
  const counts = { CONFIRMED: 0, MANUAL_REVIEW: 0, NO_RECORD_FOUND: 0, NOT_ELIGIBLE: 0, NOT_APPLICABLE: 0 }
  for (const item of rows) counts[item.final.status]++
  return counts
}

export function filterResults<T extends ResultRow>(rows: T[], filter: typeof emptyFilters, sort?: { column: number; direction: number }) {
  const search = fold(filter.search)
  const phone = /^\+?[\d\s().-]+$/.test(search) ? phoneKey(search) : ''
  const filtered = rows.filter(({ row, final, searchable, duplicate }) =>
    (!search || searchable.includes(search) || Boolean(phone && phoneKey(row.phone) === phone)) &&
    (!filter.status || final.status === filter.status) && (!filter.ticketScope || final.status !== 'NOT_APPLICABLE') &&
    (!filter.college || (row.college || '__missing') === filter.college) &&
    (!filter.ticket || (row.type || '__missing') === filter.ticket) &&
    (!filter.category || final.category === filter.category) &&
    (!filter.reason || final.reasons.some(reason => reason.code === filter.reason)) &&
    (!filter.blocker || final.reasons.some(reason => reason.kind === 'issue' && reason.code === filter.blocker)) &&
    (!filter.duplicate || duplicate === (filter.duplicate === 'yes')) &&
    (!filter.resolved || (final.category === 'ID_TYPO_RESOLVED') === (filter.resolved === 'yes')) &&
    (!filter.pending || (final.status === 'MANUAL_REVIEW' && final.manual?.status !== 'REJECTED')) &&
    (!filter.manual || (filter.manual === 'AUTOMATIC' ? !final.manual : final.manual?.status === filter.manual)))
  if (sort) filtered.sort((a, b) => sort.direction * a.values[sort.column].localeCompare(b.values[sort.column], 'en-IN', { numeric: true }) || a.index - b.index)
  return filtered
}
