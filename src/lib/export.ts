import Papa from 'papaparse'
import { outcome } from './validate'
import type { Decision, Member, Registrations, Result } from './types'

export const exportHeaders = [
  'Membership Validation', 'Automatic Validation', 'Validation Method', 'Validation Reason', 'Reason Codes',
  'Identity Confidence', 'Matched Member ID', 'Matched Member Name', 'Matched School Name', 'IEEE Status',
  'IEEE Renew Year', 'IEEE Grade', 'ID Match', 'Name Similarity', 'Email Match', 'College Match',
  'Duplicate Membership', 'Candidate Count', 'Review Notes', 'Reviewed At', 'Validated At', 'Verification Category',
]

export function exportCsv(data: Registrations, members: Member[], results: Result[], decisions: ReadonlyMap<number, Decision>,
  indexes: number[], validatedAt: string, safe: boolean) {
  const rows = indexes.map(index => {
    const registration = data.rows[index]
    const auto = results[index]
    const final = outcome(auto, decisions.get(index))
    const member = final.match === undefined ? undefined : members[final.match.member]
    return [
      ...data.headers.map((_, i) => registration.row[i] ?? ''),
      final.status, auto.status, final.manual ? 'MANUAL' : 'AUTOMATIC',
      final.reasons.map(r => r.text).join('; '), final.reasons.map(r => r.code).join('; '),
      final.match?.confidence ?? (auto.status === 'NOT_APPLICABLE' ? '' : auto.confidence),
      member?.id ?? '', member?.name ?? '', member?.college ?? '', member?.status ?? '', member?.year ?? '', member?.grade ?? '',
      final.match?.id ?? '', final.match?.name.score ?? '', final.match?.email ?? '', final.match?.college ?? '',
      auto.duplicate ? 'YES' : 'NO', auto.candidateCount, final.manual?.notes ?? '', final.manual?.at ?? '', validatedAt, final.category ?? '',
    ]
  })
  // Quoting handles delimiters. Excel-safe mode additionally treats formula-like cells as literal text.
  return '\uFEFF' + Papa.unparse([[...data.headers, ...exportHeaders], ...rows], {
    escapeFormulae: safe ? /^(?:[\s\uFEFF]*[=+\-@＝＋－＠]|[\t\r\n])/u : false,
  })
}

export function localDate() {
  const date = new Date()
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function download(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
