import { add, identityEvidence, makeMatcher } from './matching'
import { membershipId, words } from './normalize'
import type { Candidate, Config, Decision, Member, Reason, Registration, Result, Status, VerificationCategory } from './types'

const reason = (code: string, text: string, kind: Reason['kind'] = 'issue'): Reason => ({ code, text, kind })
const hasContactMatch = (candidate: Candidate) => candidate.email === 'Exact' || candidate.phone === 'Exact'

export function validate(rows: Registration[], members: Member[], config: Config, progress = (_done: number) => {}) {
  const match = makeMatcher(members, rows, config)
  const tickets = new Map<string, number[]>()
  const claims = new Map<string, number[]>()
  const resolvedClaims = new Map<string, number[]>()
  const types = new Set(config.ticketTypes)
  const resolvedByRow = new Map<number, string>()
  rows.forEach((row, index) => {
    if (row.ticket) add(tickets, row.ticket, index)
    const id = membershipId(row.memberId)
    if (id && types.has(row.type)) add(claims, id, index)
  })
  const results = rows.map((row, i): Result => {
    if (i % 100 === 0) progress(i)
    if (!types.has(row.type)) return {
      status: 'NOT_APPLICABLE', reasons: [reason('NON_MEMBER_TICKET', 'Ticket type does not require membership validation.', 'evidence')],
      candidates: [], candidateCount: 0, related: [], duplicate: false, confidence: 'LOW',
    }
    const id = membershipId(row.memberId)
    const { candidates, exact, emailOwners, phoneOwners, nameOwners } = match.find(row)
    const top = candidates[0]
    const direct = exact.length === 1 ? candidates.find(c => c.member === exact[0]) : undefined
    const reasons: Reason[] = []
    const note = (code: string, text: string, kind?: Reason['kind']) => reasons.push(reason(code, text, kind))
    const evidence = direct && identityEvidence(direct)
    const nameParts = words(row.name).split(' ').filter(part => /^\p{L}{3,}$/u.test(part))
    const distinctiveName = nameOwners.length === 1 && new Set(nameParts).size >= 2 &&
      nameParts.join('').length >= 10 && nameParts.some(part => part.length >= 5)
    const recovered = !exact.length ? candidates.find(candidate => {
      if (!candidate.name.exactFull || !match.normalized[candidate.member].id) return false
      const uniqueEmail = candidate.email === 'Exact' && emailOwners.length === 1
      const uniquePhone = candidate.phone === 'Exact' && phoneOwners.length === 1
      if (id) return candidate.id === 'Fuzzy' && (uniqueEmail || uniquePhone)
      const bothContacts = candidate.email === 'Exact' && candidate.phone === 'Exact'
      return (bothContacts && (uniqueEmail || uniquePhone)) || (uniqueEmail && distinctiveName)
    }) : undefined
    const target = direct ?? recovered
    const leading = target ?? top
    const conflict = exact.length > 1 || Boolean(leading && (match.ids.get(match.normalized[leading.member].id)?.length ?? 0) > 1)
    const emailConflict = target
      ? emailOwners.length > 0 && !emailOwners.includes(target.member)
      : emailOwners.length > 1
    const rival = (candidate: Candidate) =>
      (hasContactMatch(candidate) && Boolean(identityEvidence(candidate))) ||
      (candidate.name.convincing && candidate.id === 'Fuzzy') ||
      (candidate.id === 'Fuzzy' && identityEvidence(candidate) === 'college')
    const alternatives = target ? candidates.filter(candidate => candidate.member !== target.member && rival(candidate)) : []
    const phoneConflict = Boolean(target && target.phone !== 'Exact' && alternatives.some(candidate => candidate.phone === 'Exact'))
    const multiple = target ? alternatives.length > 0 && Boolean(evidence || recovered || alternatives.length > 1)
      : candidates.filter(candidate => rival(candidate) || (!exact.length && candidate.name.convincing)).length > 1
    const confirmed = !conflict && !emailConflict && !phoneConflict && !multiple
      ? (evidence ? direct : recovered) : undefined
    if (conflict) note('MASTER_RECORD_CONFLICT', 'The master contains multiple records for a relevant membership ID.')
    if (emailConflict) note('EMAIL_CONFLICT', 'The registration email points to another master record or is shared by unresolved candidates.')
    if (phoneConflict) note('PHONE_CONFLICT', 'The registration phone also supports a different plausible identity.')
    if (multiple) note('MULTIPLE_CANDIDATES', 'More than one master record has plausible identity evidence.')
    if (!confirmed && !id) note('ID_MISSING', 'No membership ID was entered.')
    else if (!confirmed && !exact.length) note('ID_NOT_FOUND', 'The entered membership ID has no exact match.')
    if (!confirmed && !exact.length && candidates.some(candidate => candidate.id === 'Fuzzy')) {
      note('ID_POSSIBLE_TYPO', 'A nearby membership ID may help identify this registration.', 'warning')
    }
    if (confirmed === recovered && recovered) {
      if (id) {
        const contact = recovered.email === 'Exact' && emailOwners.length === 1 ? 'email' : 'phone'
        note('ID_TYPO_RESOLVED', `A single edit to the entered ID, exact full name and a unique exact ${contact} match identify this member.`, 'evidence')
      } else {
        const contacts = recovered.email === 'Exact' && recovered.phone === 'Exact' ? 'exact email and phone' : 'unique exact email'
        note('IDENTITY_RECOVERED', `The exact full name and ${contacts} identify this member without an entered membership ID.`, 'evidence')
      }
    }
    if (direct) {
      const variation = direct.name.variation
      const nameReasons = {
        reordered: 'The membership ID and full name match after reordering the name components.',
        omission: 'The membership ID and full name components agree despite omitted name components.',
        joined: 'The membership ID and full name match after joining separated name components.',
      }
      if (evidence === 'name') {
        if (variation === 'omission') note('NAME_COMPONENTS_MATCH', nameReasons.omission, 'evidence')
        else if (variation === 'initials') note('NAME_INITIALS_MATCH', 'The exact membership ID and full name components agree, including compatible initials.', 'evidence')
        else if (variation === 'joined') note('NAME_FUZZY_MATCH', nameReasons.joined, 'evidence')
        else note('ID_NAME_MATCH', variation === 'reordered' ? nameReasons.reordered : 'The membership ID and normalized name match.', 'evidence')
      } else if (evidence) {
        const support = { email: 'an exact email match', phone: 'an exact phone match', college: 'a matching college' }
        const name = variation === 'initials' ? 'Compatible name initials' : 'A consistent name variation'
        note(variation === 'initials' ? 'NAME_INITIALS_MATCH' : 'NAME_FUZZY_MATCH',
          `${name} with ${support[evidence]} corroborates the exact membership ID.`, 'evidence')
      }
      if (direct.email === 'Exact') note('ID_EMAIL_MATCH', 'The membership ID and email match.', 'evidence')
      if (direct.phone === 'Exact') note('ID_PHONE_MATCH', 'The membership ID and normalized phone number match.', 'evidence')
      if (!evidence) {
        if (direct.name.match === 'Different') note('NAME_MISMATCH', 'The name differs substantially from the record for this ID.')
        else note('INSUFFICIENT_IDENTITY_EVIDENCE', 'The name and supporting fields do not establish identity.')
      }
      if (direct.email === 'Different' && !emailConflict) note('EMAIL_DIFFERENT', 'The registration and master use different email addresses.', 'warning')
      if (direct.college === 'Different') note('COLLEGE_MISMATCH', 'The registration college differs from the master school.', 'warning')
    }
    const compared = confirmed ?? direct
    if (compared === recovered && recovered) {
      if (recovered.email === 'Different') note('EMAIL_DIFFERENT', 'The registration and master use different email addresses.', 'warning')
      if (recovered.college === 'Different') note('COLLEGE_MISMATCH', 'The registration college differs from the master school.', 'warning')
    }
    if (compared?.phone === 'Different') note('PHONE_DIFFERENT', 'The registration and master use different phone numbers.', 'warning')
    const inferred = !target && !exact.length && !conflict && !emailConflict && !multiple &&
      top && identityEvidence(top) && hasContactMatch(top) ? top : undefined
    const identity = confirmed ?? inferred
    const resolvedId = identity && match.normalized[identity.member].id
    if (resolvedId && resolvedId !== id) {
      add(resolvedClaims, resolvedId, i)
      resolvedByRow.set(i, resolvedId)
    }
    let status: Status = 'MANUAL_REVIEW'
    if (confirmed) {
      if (confirmed.eligibility === 'Eligible') {
        status = 'VERIFIED'
        note('MEMBERSHIP_ELIGIBLE', 'The master status and renewal year meet the eligibility settings.', 'evidence')
      } else if (confirmed.eligibility === 'Ineligible') {
        status = 'NOT_VERIFIED'
        note('MEMBERSHIP_INACTIVE', 'The status or renewal year does not meet the eligibility settings.')
      } else note('MEMBERSHIP_STATUS_UNKNOWN', 'The master status or renewal year does not establish eligibility.')
    } else if (!candidates.length) {
      note('MASTER_RECORD_NOT_FOUND', 'No matching record was found in the master.')
      if (config.coverage !== 'complete') note('MASTER_SCOPE_LIMITED', 'Master coverage is limited or unknown.')
      else if (id) status = 'NOT_VERIFIED'
    }
    if (!direct && top?.name.strong) note(top.name.match === 'Exact' ? 'CANDIDATE_NAME_MATCH' : 'NAME_FUZZY_MATCH',
      'A candidate has a consistent name.', 'evidence')
    if (!direct && top?.email === 'Exact') note('CANDIDATE_EMAIL_MATCH', 'A candidate has the same email address.', 'evidence')
    if (!direct && top?.phone === 'Exact') note('CANDIDATE_PHONE_MATCH', 'A candidate has the same normalized phone number.', 'evidence')
    if (!confirmed && top && top.eligibility === 'Unknown') note('MEMBERSHIP_STATUS_UNKNOWN', 'The leading candidate has an unclear status or renewal year.')
    const category: VerificationCategory | undefined = status === 'VERIFIED' && confirmed
      ? confirmed === recovered ? id ? 'ID_TYPO_RESOLVED' : 'IDENTITY_RECOVERED'
        : confirmed.name.match === 'Exact' && !confirmed.name.variation ? 'DIRECT_MATCH' : 'NAME_VARIATION'
      : undefined
    return {
      status, category, reasons, candidates: candidates.slice(0, 8), candidateCount: candidates.length, matched: confirmed,
      related: [], duplicate: false, confidence: conflict || emailConflict || phoneConflict || multiple ? 'LOW' : confirmed?.confidence ?? top?.confidence ?? 'LOW',
    }
  })
  rows.forEach((row, i) => {
    const result = results[i]
    const ticketGroup = row.ticket ? tickets.get(row.ticket) ?? [] : []
    if (ticketGroup.length > 1) result.reasons.push(reason('DUPLICATE_TICKET_ID', 'The ticket ID appears on multiple registrations.', 'warning'))
    if (result.status === 'NOT_APPLICABLE') {
      result.related = ticketGroup.filter(index => index !== i)
      return
    }
    const entered = membershipId(row.memberId)
    const resolved = resolvedByRow.get(i)
    const claimGroup = claims.get(entered) ?? []
    const othersResolvingHere = resolvedClaims.get(entered)
    const identityGroup = [...new Set([
      ...(othersResolvingHere ? [...claimGroup, ...othersResolvingHere] : []),
      ...(resolved ? [...claims.get(resolved) ?? [], ...resolvedClaims.get(resolved) ?? []] : []),
    ])]
    if (claimGroup.length > 1) result.reasons.unshift(reason('DUPLICATE_MEMBER_ID', 'Multiple member tickets claim this membership ID.'))
    if (identityGroup.length > 1) result.reasons.unshift(reason('DUPLICATE_IDENTITY', 'Multiple registrations confidently point to this master member.'))
    result.related = [...new Set([...claimGroup, ...identityGroup, ...ticketGroup])].filter(index => index !== i).sort((a, b) => a - b)
    result.duplicate = claimGroup.length > 1 || identityGroup.length > 1
    if (result.duplicate) {
      result.status = 'MANUAL_REVIEW'
      result.matched = undefined
      result.category = undefined
    }
  })
  progress(rows.length)
  return results
}

export function makeDecision(status: Decision['status'], notes: string, match?: Candidate): Decision {
  const trimmed = notes.trim()
  if (status !== 'MANUAL_REVIEW' && !trimmed) throw new Error('Enter a reason for approval or rejection.')
  return { status, notes: trimmed, at: new Date().toISOString(), match: status === 'MANUAL_REVIEW' ? undefined : match }
}

export function outcome(auto: Result, decision?: Decision) {
  const manual = decision && !decision.undone ? decision : undefined
  const actions = {
    VERIFIED: ['MANUAL_APPROVED', 'Membership manually approved.'],
    NOT_VERIFIED: ['MANUAL_REJECTED', 'Membership manually rejected.'],
    MANUAL_REVIEW: ['MANUAL_REOPENED', 'Returned to manual review.'],
  }
  const action = manual && actions[manual.status]
  return {
    status: manual?.status ?? auto.status,
    category: manual ? manual.status === 'VERIFIED' ? 'MANUAL_APPROVAL' as const : undefined : auto.category,
    match: manual ? manual.status === 'MANUAL_REVIEW' ? undefined : manual.match ?? auto.matched : auto.matched,
    reasons: action ? [reason(action[0], manual?.notes || action[1], manual?.status === 'MANUAL_REVIEW' ? 'issue' : 'evidence'), ...auto.reasons] : auto.reasons,
    manual,
  }
}
