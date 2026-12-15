import { add, identityEvidence, makeMatcher } from './matching'
import { membershipId, words } from './normalize'
import type { Candidate, Config, ConfirmationCategory, Decision, Member, Reason, Registration, Result } from './types'

const reason = (code: string, text: string, kind: Reason['kind'] = 'issue'): Reason => ({ code, text, kind })
const contactMatch = (candidate: Candidate) => candidate.email === 'Exact' || candidate.phone === 'Exact'
const bothContacts = (candidate: Candidate) => candidate.email === 'Exact' && candidate.phone === 'Exact'
const exactName = (candidate: Candidate) => candidate.name.match === 'Exact' && candidate.name.convincing

function candidateEvidence(candidate: Candidate) {
  const name = candidate.name.match === 'Missing' ? 'Name unavailable'
    : `Name ${candidate.name.match.toLowerCase()} (${candidate.name.score}/100)`
  return `${name} · Email ${candidate.email.toLowerCase()} · Phone ${candidate.phone.toLowerCase()} · College ${candidate.college.toLowerCase()}`
}

function unresolvedId(candidate: Candidate, uniqueEmail: boolean, uniquePhone: boolean) {
  if (candidate.id === 'Missing') return 'The suggested master record has no usable membership ID to recover.'
  if (!exactName(candidate)) return 'The entered ID has no exact match. Resolving it automatically requires a meaningful exact name.'
  if (candidate.id === 'Fuzzy') return 'The ID differs by one edit. The candidate needs a unique exact email or phone match to resolve the typo.'
  const gaps = [
    uniqueEmail ? '' : candidate.email === 'Exact' ? 'email is shared' : candidate.email === 'Missing' ? 'email is unavailable' : 'email differs',
    uniquePhone ? '' : candidate.phone === 'Exact' ? 'phone is shared' : candidate.phone === 'Missing' ? 'phone is unavailable' : 'phone differs',
  ].filter(Boolean).join(' and ')
  return `The entered ID has no exact match and falls outside the single-digit typo rule. Recovery requires two unique matching contacts. The ${gaps}.`
}

function assess(row: Registration, matcher: ReturnType<typeof makeMatcher>) {
  const id = membershipId(row.memberId)
  const { candidates, discoveredCount, exact, emailOwners, phoneOwners, nameOwners } = matcher.find(row)
  const credible = candidates.filter(candidate => candidate.credible)
  const direct = exact.length === 1 ? credible.find(candidate => candidate.member === exact[0]) : undefined
  const uniqueEmail = (candidate: Candidate) => candidate.email === 'Exact' && emailOwners.length === 1
  const uniquePhone = (candidate: Candidate) => candidate.phone === 'Exact' && phoneOwners.length === 1
  const reliableContacts = (candidate: Candidate) => bothContacts(candidate) &&
    !credible.some(other => other.member !== candidate.member && bothContacts(other))
  const parts = words(row.name).split(' ').filter(part => part.length >= 3 && /^\p{L}[\p{L}\p{M}]+$/u.test(part))
  const distinctive = nameOwners.length === 1 && new Set(parts).size >= 2 &&
    parts.join('').length >= 10 && parts.some(part => part.length >= 5)
  const recovered = !exact.length ? credible.find(candidate => {
    if (!matcher.normalized[candidate.member].id) return false
    if (id) return exactName(candidate) && (candidate.id === 'Fuzzy'
      ? uniqueEmail(candidate) || uniquePhone(candidate)
      : uniqueEmail(candidate) && uniquePhone(candidate))
    return exactName(candidate) &&
      ((reliableContacts(candidate) && (uniqueEmail(candidate) || uniquePhone(candidate))) ||
        (candidate.name.exactFull && distinctive && uniqueEmail(candidate)))
  }) : undefined
  const target = direct ?? recovered
  const evidence = direct && identityEvidence(direct)
  const strongContacts = direct && !evidence && direct.name.sharedComponent && reliableContacts(direct)
  const rule: ConfirmationCategory | undefined = direct
    ? evidence ? direct.name.match === 'Exact' && !direct.name.variation ? 'DIRECT_MATCH' : 'NAME_VARIATION'
      : strongContacts ? 'STRONG_CONTACT_MATCH' : undefined
    : recovered ? id && recovered.id === 'Fuzzy' ? 'ID_TYPO_RESOLVED' : 'IDENTITY_RECOVERED' : undefined

  const competing = target ? credible.filter(candidate => {
    if (candidate.member === target.member) return false
    if (bothContacts(candidate) && candidate.name.sharedComponent) return true
    if (contactMatch(candidate) && candidate.name.strong) return true
    // A neighboring ID and name are weaker than an ID backed by two contacts.
    return candidate.id === 'Fuzzy' && candidate.name.convincing && !target.name.convincing &&
      !uniqueEmail(target) && !uniquePhone(target)
  }) : []
  const issues: Reason[] = []
  const duplicateMaster = (candidate: Candidate | undefined) => candidate &&
    (matcher.ids.get(matcher.normalized[candidate.member].id)?.length ?? 0) > 1
  if (exact.length > 1 || duplicateMaster(target ?? credible[0])) {
    issues.push(reason('MASTER_RECORD_CONFLICT', 'Different master records share a relevant membership ID.'))
  }
  const decisivePhone = direct && evidence === 'name' && uniquePhone(direct) &&
    !competing.some(candidate => candidate.email === 'Exact')
  if (target && emailOwners.length && !emailOwners.includes(target.member) && !decisivePhone) {
    issues.push(reason('EMAIL_CONFLICT', 'The registration email points to a different master record.'))
  }
  if (target && competing.some(candidate => candidate.phone === 'Exact' && target.phone !== 'Exact')) {
    issues.push(reason('PHONE_CONFLICT', 'The registration phone supports a competing identity.'))
  }
  const contenders = target ? (competing.length ? [target, ...competing] : [])
    : credible.filter(candidate => contactMatch(candidate) && candidate.name.strong || candidate.name.exactFull)
  const memberKey = (index: number) => matcher.normalized[index].id || `row:${index}`
  const distinctContenders = new Set(contenders.map(candidate => memberKey(candidate.member)))
  if (distinctContenders.size > 1) {
    issues.push(reason('MULTIPLE_CANDIDATES', contenders.filter(exactName).length > 1
      ? 'The exact name matches multiple master members with competing evidence.'
      : 'More than one distinct master identity has competing evidence.'))
  }
  if (target && issues.some(item => item.code === 'EMAIL_CONFLICT')) {
    distinctContenders.add(memberKey(target.member))
    emailOwners.forEach(index => distinctContenders.add(memberKey(index)))
  }
  const competingCount = distinctContenders.size > 1 ? distinctContenders.size : 0

  if (direct && !rule && competing.length) {
    issues.push(reason('ENTERED_ID_OTHER_MEMBER', 'The entered ID points to a different master record from the corroborating identity evidence.'))
  }
  const established = rule && !issues.length ? target : undefined
  const inferred = !target && !issues.length ? credible.filter(candidate =>
    candidate.name.strong && (uniqueEmail(candidate) || uniquePhone(candidate))) : []
  const identity = established ?? (inferred.length === 1 ? inferred[0] : undefined)
  const resolvedId = identity && matcher.normalized[identity.member].id
  const reasons = [...issues]

  if (established) {
    if (rule === 'ID_TYPO_RESOLVED') {
      reasons.push(reason('ID_TYPO_AUTO_RESOLVED', 'Exact name and a unique contact establish identity after a single digit edit to the entered ID.', 'evidence'))
    } else if (rule === 'IDENTITY_RECOVERED') {
      reasons.push(id
        ? reason('INCORRECT_ID_RECOVERED', 'The entered ID is absent from the master. Exact name, unique email and unique phone identify the same member.', 'evidence')
        : reason('MEMBERSHIP_ID_RECOVERED', 'Exact name and corroborating contact details establish identity without an entered membership ID.', 'evidence'))
    } else if (rule === 'STRONG_CONTACT_MATCH') {
      reasons.push(reason('STRONG_CONTACT_MATCH', 'The exact ID, email, phone and a shared full name component establish identity despite different name components.', 'evidence'))
    } else if (rule === 'DIRECT_MATCH') {
      reasons.push(reason('ID_NAME_MATCH', 'The membership ID and normalized name match exactly.', 'evidence'))
    } else {
      const support = evidence === 'email' ? ' with matching email' : evidence === 'phone' ? ' with matching phone'
        : evidence === 'college' ? ' with matching college' : ''
      const code = established.name.variation === 'initials' ? 'NAME_INITIALS_MATCH'
        : established.name.variation === 'omission' ? 'NAME_COMPONENTS_MATCH' : 'NAME_FUZZY_MATCH'
      reasons.push(reason(code, `The exact membership ID and compatible name${support} establish identity.`, 'evidence'))
    }
    if (established.email === 'Exact') reasons.push(reason('ID_EMAIL_MATCH', 'The email addresses match.', 'evidence'))
    if (established.phone === 'Exact') reasons.push(reason('ID_PHONE_MATCH', 'The normalized phone numbers match.', 'evidence'))
    if (established.name.variation === 'initials' || established.name.variation === 'omission') {
      reasons.push(reason('NAME_COMPONENT_VARIATION', 'The names use different initials or omit a name component.', 'warning'))
    }
    if (rule === 'STRONG_CONTACT_MATCH') reasons.push(reason('NAME_COMPONENT_DIFFERENT', 'Additional name components differ and were resolved by independent identity evidence.', 'warning'))
    if (rule === 'ID_TYPO_RESOLVED') reasons.push(reason('ENTERED_ID_TYPO', 'The original entered ID differs from the resolved master ID.', 'warning'))
  } else if (credible.length) {
    const suggestion = target ?? credible[0]
    reasons.push(reason('CANDIDATE_EVIDENCE', candidateEvidence(suggestion), 'evidence'))
    if (!exact.length && !rule) reasons.push(id
      ? reason('ID_NOT_FOUND', unresolvedId(suggestion, uniqueEmail(suggestion), uniquePhone(suggestion)))
      : reason('ID_MISSING', 'The missing ID needs a meaningful exact name and both matching contacts, or a distinctive exact name and unique email.'))
    if (direct && !rule && direct.name.match === 'Different') {
      reasons.push(reason('NAME_MISMATCH', 'The entered ID matches, but the names are incompatible and the contact evidence does not resolve the difference.'))
    }
    if (!reasons.some(item => item.kind === 'issue')) {
      reasons.push(reason('INSUFFICIENT_IDENTITY_EVIDENCE', 'The candidate has plausible evidence, but the name and independent matches do not establish identity.'))
    }
    if (!exact.length && candidates.some(candidate => candidate.id === 'Fuzzy')) {
      reasons.push(reason('ID_POSSIBLE_TYPO', 'A nearby master ID was found without enough evidence to resolve it.', 'warning'))
    }
  }

  if (target) {
    if (target.email === 'Different') reasons.push(reason('EMAIL_DIFFERENT', 'The email addresses differ.', 'warning'))
    if (target.phone === 'Different') reasons.push(reason('PHONE_DIFFERENT', 'The phone numbers differ.', 'warning'))
    if (target.college === 'Different') reasons.push(reason('COLLEGE_MISMATCH', 'The registration college differs from the master school.', 'warning'))
    if (target.college === 'Missing') {
      const missing = !words(row.college) && !matcher.normalized[target.member].school ? 'both records'
        : !words(row.college) ? 'the registration' : 'the master record'
      reasons.push(reason('COLLEGE_MISSING', `College information is missing from ${missing}.`, 'warning'))
    }
    if (target.college === 'Ambiguous') reasons.push(reason('COLLEGE_AMBIGUOUS', 'A college abbreviation could refer to more than one institution.', 'warning'))
  }
  return { id, resolvedId, candidates, discoveredCount, credible, competingCount, established, rule, reasons, suggested: established ?? target ?? credible[0] ?? candidates[0] }
}

function classify(assessment: ReturnType<typeof assess>, related: number[], duplicates: Reason[], coverage: Config['coverage']): Result {
  const { established, credible, candidates, rule } = assessment
  const reasons = [...duplicates, ...assessment.reasons]
  const preview = candidates.slice(0, 8)
  if (assessment.suggested && !preview.includes(assessment.suggested)) preview[7] = assessment.suggested
  const result: Result = {
    status: 'MANUAL_REVIEW', reasons, candidates: preview, candidateCount: assessment.discoveredCount,
    credibleCount: credible.length, competingCount: assessment.competingCount, suggested: assessment.suggested, related, duplicate: duplicates.length > 0, confidence: duplicates.length || (!established && assessment.rule) ? 'LOW' : credible[0]?.confidence ?? 'LOW',
  }
  if (established?.eligibility === 'Unknown') reasons.push(reason('MEMBERSHIP_STATUS_UNKNOWN', 'The identity is established, but the master membership status or renewal year does not establish eligibility.'))
  if (established?.eligibilityFailure) {
    const failures = {
      MEMBERSHIP_INACTIVE: 'The master shows an inactive or expired membership status.',
      MEMBERSHIP_STATUS_INELIGIBLE: 'The master status is excluded by the configured eligibility settings.',
      RENEW_YEAR_BELOW_MINIMUM: 'The master renewal year is earlier than the configured minimum.',
    }
    reasons.push(reason(established.eligibilityFailure, failures[established.eligibilityFailure], 'eligibility'))
  }
  if (result.duplicate) return result
  if (established) {
    result.matched = established
    result.confidence = 'HIGH'
    if (established.eligibility === 'Eligible') {
      result.status = 'CONFIRMED'
      result.category = rule
      reasons.push(reason('MEMBERSHIP_ELIGIBLE', 'The master status and renewal year meet the eligibility settings.', 'evidence'))
    } else if (established.eligibility === 'Ineligible') result.status = 'NOT_ELIGIBLE'
  } else if (!credible.length && !assessment.reasons.some(item => item.kind === 'issue')) {
    result.status = 'NO_RECORD_FOUND'
    reasons.push(reason('MASTER_RECORD_NOT_FOUND', 'No credible record was found after searching the supplied master by ID, name, email, phone and college.', 'no-record'))
    if (coverage !== 'complete') reasons.push(reason('MASTER_SCOPE_LIMITED', 'Master coverage is limited or unknown. The person may be an IEEE member outside this dataset.', 'warning'))
  }
  return result
}

export function validate(rows: Registration[], members: Member[], config: Config, progress = (_done: number) => {}) {
  const matcher = makeMatcher(members, rows, config)
  const tickets = new Map<string, number[]>()
  const claims = new Map<string, number[]>()
  const resolutions = new Map<string, number[]>()
  const types = new Set(config.ticketTypes)
  rows.forEach((row, index) => {
    if (row.ticket) add(tickets, row.ticket, index)
    const id = membershipId(row.memberId)
    if (id && types.has(row.type)) add(claims, id, index)
  })
  const assessments = rows.map((row, index) => {
    if (index % 100 === 0) progress(index)
    if (!types.has(row.type)) return undefined
    const assessment = assess(row, matcher)
    if (assessment.resolvedId && assessment.resolvedId !== assessment.id) add(resolutions, assessment.resolvedId, index)
    return assessment
  })
  const results = assessments.map((assessment, index): Result => {
    const ticketGroup = tickets.get(rows[index].ticket) ?? []
    const related = new Set(ticketGroup)
    const duplicates: Reason[] = []
    if (assessment) {
      const entered = claims.get(assessment.id) ?? []
      entered.forEach(other => related.add(other))
      if (entered.length > 1) duplicates.push(reason('DUPLICATE_MEMBER_ID', 'Multiple member tickets claim the entered ID.'))
      for (const id of new Set([assessment.id, assessment.resolvedId])) {
        const resolved = id ? resolutions.get(id) : undefined
        if (!resolved || !id) continue
        const group = [...claims.get(id) ?? [], ...resolved]
        group.forEach(other => related.add(other))
        if (group.length > 1 && !duplicates.some(item => item.code === 'DUPLICATE_IDENTITY')) {
          duplicates.push(reason('DUPLICATE_IDENTITY', 'Multiple registrations claim or resolve to this master member.'))
        }
      }
    }
    related.delete(index)
    const links = [...related].sort((a, b) => a - b)
    const result: Result = assessment ? classify(assessment, links, duplicates, config.coverage) : {
      status: 'NOT_APPLICABLE', candidates: [], candidateCount: 0, credibleCount: 0, competingCount: 0, related: links, duplicate: false, confidence: 'LOW',
      reasons: [reason('NON_MEMBER_TICKET', 'Ticket type does not require membership validation.', 'evidence')],
    }
    if (ticketGroup.length > 1) result.reasons.push(reason('DUPLICATE_TICKET_ID', 'The ticket ID appears on multiple registrations.', 'warning'))
    return result
  })
  progress(rows.length)
  return results
}

export function makeDecision(status: Decision['status'], notes: string, match?: Candidate): Decision {
  const trimmed = notes.trim()
  if (status !== 'MANUAL_REVIEW' && !trimmed) throw new Error('Enter a reason for confirmation or rejection.')
  if (status === 'CONFIRMED' && !match) throw new Error('Select the master member to confirm.')
  return { status, notes: trimmed, at: new Date().toISOString(), match: status === 'CONFIRMED' ? match : undefined }
}

export function outcome(auto: Result, decision?: Decision) {
  const manual = decision && !decision.undone ? decision : undefined
  const approved = manual?.status === 'CONFIRMED' && manual.match
  const rejected = manual?.status === 'REJECTED'
  const reopened = manual?.status === 'MANUAL_REVIEW'
  const actions = {
    CONFIRMED: ['MANUAL_APPROVED', 'Membership manually confirmed.'],
    REJECTED: ['MANUAL_REJECTED', 'Membership claim manually rejected.'],
    MANUAL_REVIEW: ['MANUAL_REOPENED', 'Returned to manual review.'],
  }
  const action = manual && actions[manual.status]
  const status = approved ? 'CONFIRMED'
    : reopened || (rejected && auto.status === 'CONFIRMED') ? 'MANUAL_REVIEW' : auto.status
  const reasons = auto.reasons.map(item => approved && item.kind !== 'evidence' ? { ...item, kind: 'warning' as const } : item)
  if (action) reasons.unshift(reason(action[0], manual?.notes || action[1], status === 'MANUAL_REVIEW' && (reopened || rejected) ? 'issue' : 'evidence'))
  return {
    status, category: approved ? 'MANUAL_APPROVAL' as const : manual ? undefined : auto.category,
    match: approved || (reopened || rejected && auto.status === 'CONFIRMED' ? undefined : auto.matched),
    reasons, manual,
  }
}
