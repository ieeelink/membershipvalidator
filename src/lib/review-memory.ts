import { emailKey, fold, membershipId, phoneKey, words } from './normalize'
import type { Config, Decision, Member, Registration, Result } from './types'

export const reviewMemoryKey = 'yess.membership-validator.reviews.v1'
type SavedReview = Omit<Decision, 'match' | 'undone'> & { evidence: string; member?: string }
type SavedReviews = Record<string, SavedReview>
export interface ReviewMemoryContext {
  tickets: ({ key: string; evidence: string } | undefined)[]
  members: Record<number, string>
}

const encoder = new TextEncoder()
const registrationEvidence = (row: Registration) => [
  words(row.name), emailKey(row.email), phoneKey(row.phone), words(row.college), fold(row.type), membershipId(row.memberId),
]
async function fingerprint(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function buildReviewMemory(rows: Registration[], members: Member[], results: Result[], config: Config): Promise<ReviewMemoryContext> {
  const ticketCounts = new Map<string, number>()
  for (const row of rows) if (row.ticket) ticketCounts.set(row.ticket, (ticketCounts.get(row.ticket) ?? 0) + 1)
  const keys: Record<number, string> = {}
  const memberIndexes = new Set(results.flatMap(result => [
    ...result.candidates.map(candidate => candidate.member), ...(result.matched ? [result.matched.member] : []),
  ]))
  await Promise.all([...memberIndexes].map(async index => {
    const member = members[index]
    keys[index] = await fingerprint([membershipId(member.id), words(member.name), member.names.map(words).toSorted(),
      emailKey(member.email), phoneKey(member.phone), words(member.college), fold(member.status), fold(member.year), fold(member.grade)])
  }))
  const policy = [config.year, config.activeStatuses.map(fold).toSorted(), config.coverage]
  const tickets = await Promise.all(rows.map(async (row, index) => {
    const result = results[index]
    if (!row.ticket || ticketCounts.get(row.ticket) !== 1 || result.status === 'NOT_APPLICABLE') return undefined
    const candidates = result.candidates.filter(candidate => candidate.credible).map(candidate =>
      JSON.stringify([keys[candidate.member], candidate.id, candidate.name.match, candidate.name.score,
        candidate.email, candidate.phone, candidate.college, candidate.eligibility])).toSorted()
    const related = result.duplicate ? result.related.map(other =>
      JSON.stringify([rows[other].ticket, ...registrationEvidence(rows[other])])).toSorted() : []
    const [key, evidence] = await Promise.all([
      fingerprint(row.ticket),
      fingerprint([policy, registrationEvidence(row), result.status, related, result.duplicate, result.credibleCount, result.competingCount,
        result.matched && keys[result.matched.member],
        result.reasons.filter(reason => reason.kind === 'issue').map(reason => reason.code).toSorted(), candidates]),
    ])
    return { key, evidence }
  }))
  return { tickets, members: keys }
}

export function activeDecision(events: Decision[]) {
  const stack: Decision[] = []
  for (const event of events) event.undone ? stack.pop() : stack.push(event)
  return stack.at(-1)
}

export function restoreReviews(context: ReviewMemoryContext, results: Result[], saved: SavedReviews) {
  const history = new Map<number, Decision[]>()
  context.tickets.forEach((ticket, index) => {
    if (!ticket) return
    const entry = saved[ticket.key]
    if (entry?.evidence !== ticket.evidence) return
    const result = results[index]
    const match = entry.member && [result.matched, ...result.candidates]
      .find(candidate => candidate && context.members[candidate.member] === entry.member)
    if (entry.status === 'CONFIRMED' && !match) return
    history.set(index, [{ status: entry.status, notes: entry.notes, at: entry.at, match: match || undefined }])
  })
  return history
}

export function updateSavedReviews(context: ReviewMemoryContext, saved: SavedReviews, changes: ReadonlyMap<number, Decision | undefined>) {
  const next = { ...saved }
  for (const [index, decision] of changes) {
    const ticket = context.tickets[index]
    if (!ticket) continue
    if (!decision) {
      if (next[ticket.key]?.evidence === ticket.evidence) delete next[ticket.key]
      continue
    }
    const member = decision.match && context.members[decision.match.member]
    if (decision.status === 'CONFIRMED' && !member) continue
    next[ticket.key] = { evidence: ticket.evidence, member, status: decision.status, notes: decision.notes, at: decision.at }
  }
  return next
}

export function readSavedReviews(storage: Pick<Storage, 'getItem'>): SavedReviews {
  const raw = storage.getItem(reviewMemoryKey)
  if (raw === null) return {}
  const value: unknown = JSON.parse(raw)
  const digest = /^[a-f0-9]{64}$/
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Saved reviews could not be read.')
  for (const [key, entry] of Object.entries(value)) {
    if (!digest.test(key) || !entry || !['CONFIRMED', 'REJECTED', 'MANUAL_REVIEW'].includes(entry.status) ||
      typeof entry.notes !== 'string' || typeof entry.at !== 'string' || !Number.isFinite(Date.parse(entry.at)) ||
      typeof entry.evidence !== 'string' || !digest.test(entry.evidence) ||
      (entry.member !== undefined && (typeof entry.member !== 'string' || !digest.test(entry.member)))) {
      throw new Error('Saved reviews could not be read.')
    }
  }
  return value as SavedReviews
}
