import Papa from 'papaparse'
import { clean, header, words } from './normalize'
import type { Member, Registrations } from './types'

const registrationFields = {
  ticket: 'Ticket ID', first: 'First name', last: 'Last name', email: 'Email',
  phone: 'Phone', college: 'College', type: 'Ticket type', memberId: 'IEEE member ID',
}
const masterFields = {
  id: 'Member/Customer Number', last: 'Last Name', first: 'First Name', middle: 'Middle Name',
  preferred: 'Preferred Name', email: 'Email Address', college: 'School Name', phone: 'Home Number',
  status: 'IEEE Status', year: 'Renew Year', grade: 'Grade',
}

function findHeader<T extends string>(rows: string[][], fields: Record<T, string>, required: NoInfer<T>[]) {
  let best: { row: number; get: (name: T) => number; missing: T[] } | undefined
  for (let row = 0; row < rows.length; row++) {
    const keys = rows[row].map(header)
    const get = (name: T) => keys.indexOf(header(fields[name]))
    const missing = required.filter(name => get(name) < 0)
    if (!missing.length) {
      const expected = Object.values<string>(fields).map(header)
      if (keys.some((key, index) => expected.includes(key) && keys.indexOf(key) !== index)) {
        throw new Error('The header contains duplicate validation columns.')
      }
      return { row, get }
    }
    if (!best || missing.length < best.missing.length) best = { row, get, missing }
  }
  throw new Error(`Missing required columns: ${(best?.missing ?? required).map(key => fields[key]).join(', ')}.`)
}

export function parseRegistrations(text: string): Registrations {
  if (!text.trim()) throw new Error('The CSV is empty.')
  // Papa Parse preserves blank records. Remove only the artificial row after a final record separator.
  const source = text.replace(/^\uFEFF/, '')
  const parsed = Papa.parse<string[]>(source, { delimiter: ',', dynamicTyping: false })
  if (parsed.errors.length) throw new Error(`Invalid CSV near record ${(parsed.errors[0].row ?? 0) + 1}.`)
  if (/[\r\n]$/.test(source) && parsed.data.at(-1)?.length === 1 && parsed.data.at(-1)?.[0] === '') parsed.data.pop()
  const { row: headerRow, get } = findHeader(parsed.data, registrationFields, ['ticket', 'first', 'last', 'type', 'memberId'])
  const headers = parsed.data[headerRow]
  const data = parsed.data.slice(headerRow + 1)
  if (!data.length) throw new Error('The CSV contains a header but no registrations.')
  const width = data.reduce((max, row) => Math.max(max, row.length), headers.length)
  const columns = [...headers, ...Array<string>(width - headers.length).fill('')]
  return {
    headers: columns,
    rows: data.map(row => {
      const read = (key: keyof typeof registrationFields) => clean(row[get(key)] ?? '')
      return {
        row, ticket: read('ticket'), name: [read('first'), read('last')].filter(Boolean).join(' '),
        email: read('email'), phone: read('phone'), college: read('college'), type: read('type'), memberId: read('memberId'),
      }
    }),
  }
}

export async function readWorkbook(buffer: ArrayBuffer) {
  const XLSX = await import('xlsx')
  const signature = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength))
  if (signature.join(',') !== '80,75,3,4') throw new Error('Choose a valid .xlsx workbook.')
  const book = XLSX.read(buffer, { type: 'array', cellFormula: false, cellHTML: false, bookVBA: false })
  if (!book.SheetNames.length) throw new Error('The workbook contains no worksheets.')
  return {
    sheets: book.SheetNames,
    extract(sheet: string) {
      if (!book.SheetNames.includes(sheet)) throw new Error('Worksheet not found.')
      const worksheet = book.Sheets[sheet]
      const rows = XLSX.utils.sheet_to_json<string[]>(worksheet, { header: 1, raw: false, defval: '', blankrows: true })
      const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1')
      return parseMembers(rows, (row, column, formatted) => {
        if (column < 0) return ''
        const cell = worksheet[XLSX.utils.encode_cell({ r: range.s.r + row, c: range.s.c + column })]
        if (cell?.t !== 'n') return formatted
        if (!Number.isSafeInteger(cell.v) || cell.v < 0) return ''
        // Keep custom zero padding. Use the underlying safe integer when the display adds separators or rounds.
        return /^\d+(?:\.0+)?$/.test(formatted) ? formatted : String(cell.v)
      })
    },
  }
}

export interface MasterImport {
  members: Member[]
  schoolColumnFound: boolean
  usableSchoolCount: number
}

export function parseMembers(rows: string[][],
  numericText = (_row: number, _column: number, formatted: string) => formatted): MasterImport {
  const { row: start, get } = findHeader(rows, masterFields, ['id', 'first', 'last', 'status', 'year'])
  const members: Member[] = []
  for (let index = start + 1; index < rows.length; index++) {
    const row = rows[index]
    const read = (key: keyof typeof masterFields) => {
      const column = get(key)
      const value = clean(String(row[column] ?? ''))
      return key === 'id' || key === 'phone' ? numericText(index, column, value) : value
    }
    const name = (...keys: (keyof typeof masterFields)[]) => keys.map(read).filter(Boolean).join(' ')
    const names = [name('first', 'middle', 'last'), name('preferred', 'middle', 'last')]
    if (!read('preferred')) names.pop()
    const member = {
      id: read('id'), name: names[0] || names[1] || '', names,
      email: read('email'), college: read('college'), phone: read('phone'),
      status: read('status'), year: read('year'), grade: read('grade'),
    }
    if ([member.id, member.name, member.email].some(Boolean)) members.push(member)
  }
  if (!members.length) throw new Error('The worksheet contains no membership records.')
  return { members, schoolColumnFound: get('college') >= 0, usableSchoolCount: members.filter(member => words(member.college)).length }
}
