export interface Registration {
  row: string[]
  ticket: string
  name: string
  email: string
  phone: string
  college: string
  type: string
  memberId: string
}

export interface Member {
  id: string
  name: string
  names: string[]
  email: string
  college: string
  phone: string
  status: string
  year: string
  grade: string
}

export interface Registrations {
  headers: string[]
  rows: Registration[]
}

export type Status = 'CONFIRMED' | 'MANUAL_REVIEW' | 'NO_RECORD_FOUND' | 'NOT_ELIGIBLE' | 'NOT_APPLICABLE'
export type ConfirmationCategory = 'DIRECT_MATCH' | 'NAME_VARIATION' | 'STRONG_CONTACT_MATCH' | 'ID_TYPO_RESOLVED' | 'IDENTITY_RECOVERED' | 'MANUAL_APPROVAL'
export type Confidence = 'HIGH' | 'MEDIUM' | 'LOW'
export type Eligibility = 'Eligible' | 'Ineligible' | 'Unknown'
export type Comparison = 'Exact' | 'Fuzzy' | 'Different' | 'Missing' | 'Ambiguous'
export type Coverage = 'unknown' | 'limited' | 'complete'
export interface Config {
  ticketTypes: string[]
  activeStatuses: string[]
  year: number
  coverage: Coverage
  aliases: Record<string, string>
}

export interface Candidate {
  member: number
  id: Comparison
  name: {
    score: number
    match: Comparison
    strong: boolean
    convincing: boolean
    exactFull?: true
    fullComponents?: number
    sharedComponent?: boolean
    variation?: 'reordered' | 'omission' | 'initials' | 'joined' | 'spelling'
  }
  email: Comparison
  college: Comparison
  phone: Comparison
  credible: boolean
  eligibility: Eligibility
  eligibilityFailure?: 'MEMBERSHIP_INACTIVE' | 'MEMBERSHIP_STATUS_INELIGIBLE' | 'RENEW_YEAR_BELOW_MINIMUM'
  confidence: Confidence
}

export interface Reason {
  code: string
  text: string
  kind: 'evidence' | 'warning' | 'issue' | 'eligibility' | 'no-record'
}

export interface Result {
  status: Status
  category?: ConfirmationCategory
  reasons: Reason[]
  candidates: Candidate[]
  candidateCount: number
  credibleCount: number
  competingCount: number
  suggested?: Candidate
  matched?: Candidate
  related: number[]
  duplicate: boolean
  confidence: Confidence
}

export interface Decision {
  status: 'CONFIRMED' | 'REJECTED' | 'MANUAL_REVIEW'
  notes: string
  at: string
  match?: Candidate
  undone?: true
}
