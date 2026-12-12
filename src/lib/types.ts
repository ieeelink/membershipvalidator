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

export type Status = 'VERIFIED' | 'NOT_VERIFIED' | 'MANUAL_REVIEW' | 'NOT_APPLICABLE'
export type VerificationCategory = 'DIRECT_MATCH' | 'NAME_VARIATION' | 'ID_TYPO_RESOLVED' | 'IDENTITY_RECOVERED' | 'MANUAL_APPROVAL'
export type Confidence = 'HIGH' | 'MEDIUM' | 'LOW'
export type Eligibility = 'Eligible' | 'Ineligible' | 'Unknown'
export type Comparison = 'Exact' | 'Fuzzy' | 'Different' | 'Missing'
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
    variation?: 'reordered' | 'omission' | 'initials' | 'joined' | 'spelling'
  }
  email: Comparison
  college: Comparison
  phone: Comparison
  eligibility: Eligibility
  confidence: Confidence
}

export interface Reason {
  code: string
  text: string
  kind: 'evidence' | 'warning' | 'issue'
}

export interface Result {
  status: Status
  category?: VerificationCategory
  reasons: Reason[]
  candidates: Candidate[]
  candidateCount: number
  matched?: Candidate
  related: number[]
  duplicate: boolean
  confidence: Confidence
}

export interface Decision {
  status: Exclude<Status, 'NOT_APPLICABLE'>
  notes: string
  at: string
  match?: Candidate
  undone?: true
}
