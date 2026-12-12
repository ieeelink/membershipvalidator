import assert from 'node:assert/strict'
import { test } from 'node:test'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { exportCsv, exportHeaders } from '../src/lib/export'
import { memberTicket, membershipId, phoneKey } from '../src/lib/normalize'
import { parseRegistrations, readWorkbook } from '../src/lib/parse'
import { collegeMatcher, nameSimilarity } from '../src/lib/similarity'
import { makeDecision, validate } from '../src/lib/validate'
import type { Config, Member, Registration } from '../src/lib/types'

const member: Member = {
  id: '00123456', name: 'Mohammed Basith K', names: ['Mohammed Basith K'], email: 'basith@example.test',
  phone: '9876543210', college: 'Vimal Jyothi Engineering College', status: 'Active', year: '2026', grade: 'Senior Member',
}
const registration: Registration = {
  ticket: '0001', name: 'Mohammed Basith K', row: [], email: 'yess@example.test', phone: '+91 9876543210',
  college: 'VJEC', type: 'IEEE member', memberId: '00123456',
}
const config: Config = { ticketTypes: ['IEEE member'], activeStatuses: ['Active'], year: 2026, coverage: 'unknown', aliases: {} }
const run = (row: Partial<Registration> = {}, master = [member], settings = config) =>
  validate([{ ...registration, ...row }], master, settings)[0]
const codes = (result: ReturnType<typeof run>) => result.reasons.map(reason => reason.code)

test('exact ID and name pass with a different email and any grade', () => {
  const result = run()
  assert.equal(result.status, 'VERIFIED')
  assert.equal(result.matched?.phone, 'Exact')
  assert.ok(codes(result).includes('EMAIL_DIFFERENT'))
})

test('college abbreviations and custom aliases support validation', () => {
  assert.equal(run().matched?.college, 'Fuzzy')
  const compare = collegeMatcher(['College of Engineering Trivandrum', 'CET TVM'], { Custom: 'College of Engineering Trivandrum' }).compare
  assert.equal(compare('CET TVM', 'College of Engineering Trivandrum'), 'Fuzzy')
  assert.equal(compare('Custom', 'College of Engineering Trivandrum'), 'Fuzzy')
  assert.equal(collegeMatcher(['Central Engineering Technology', 'College of Engineering Trivandrum']).compare('CET', 'College of Engineering Trivandrum'), 'Different')
})

test('college differences warn and do not block a convincing exact name', () => {
  const result = run({ college: 'Different Institute' })
  assert.equal(result.status, 'VERIFIED')
  assert.ok(codes(result).includes('COLLEGE_MISMATCH'))
})

test('handles name variations and requires evidence beyond an ID', () => {
  assert.equal(run({ name: 'Muhammed Basith K', phone: '' }).status, 'VERIFIED')
  assert.equal(run({ name: 'Muhammed Basith K', college: 'Unknown', phone: '' }).status, 'MANUAL_REVIEW')
  assert.equal(run({ name: 'Basith K Mohammed' }).status, 'VERIFIED')
  assert.equal(run({ name: 'A' }).status, 'MANUAL_REVIEW')
  assert.equal(nameSimilarity('Anjali S', ['Anjali Suresh']).strong, true)
  assert.equal(nameSimilarity('K. M. Basith', ['Basith K M']).match, 'Exact')
  assert.equal(nameSimilarity('Abhinavkrishna', ['Abhinav Krishna']).strong, true)
  assert.equal(nameSimilarity('Mhoammed Basith', ['Mohammed Basith']).strong, true)
})

test('exact name and contact details verify when the master school is blank', () => {
  const result = run({ email: member.email }, [{ ...member, college: '' }])
  assert.equal(result.status, 'VERIFIED')
  assert.equal(result.matched?.name.score, 100)
  assert.equal(result.matched?.college, 'Missing')
  assert.equal(result.confidence, 'HIGH')
  assert.ok(codes(result).includes('ID_PHONE_MATCH'))
})

test('omitted middle initial verifies at 96 even with a different email and blank master school', () => {
  const master = { ...member, name: 'Felix K Mathew', names: ['Felix K Mathew'], college: '' }
  const result = run({ name: 'Felix Mathew' }, [master])
  assert.equal(result.status, 'VERIFIED')
  assert.equal(result.matched?.name.score, 96)
  assert.equal(result.matched?.email, 'Different')
  assert.equal(result.matched?.phone, 'Exact')
  assert.equal(result.confidence, 'HIGH')
  assert.ok(codes(result).includes('NAME_COMPONENTS_MATCH'))
  assert.ok(codes(result).includes('ID_PHONE_MATCH'))

  const noContact = run({ name: 'Mathew Felix', email: '', phone: '', college: '' }, [
    { ...master, name: 'Felix Joseph Mathew', names: ['Felix Joseph Mathew'] },
  ])
  assert.equal(noContact.status, 'VERIFIED')
  assert.equal(noContact.confidence, 'HIGH')
  assert.equal(run({ phone: '7000000001', college: '' }).status, 'VERIFIED')
})

test('expanded initials and minor spelling changes use matching contact evidence', () => {
  const master = { ...member, name: 'Felix Mathew', names: ['Felix Mathew'], college: '' }
  const initials = run({ name: 'Felix M' }, [master])
  assert.equal(initials.status, 'VERIFIED')
  assert.ok(codes(initials).includes('NAME_INITIALS_MATCH'))
  assert.equal(run({ name: 'Felix M', phone: '', email: master.email }, [master]).status, 'VERIFIED')
  assert.equal(run({ name: 'Felix M', phone: '' }, [{ ...master, college: member.college }]).status, 'MANUAL_REVIEW')

  const spelling = run({ name: 'Felix Matthew' }, [master])
  assert.equal(spelling.status, 'VERIFIED')
  assert.ok(spelling.matched!.name.score >= 90)
  assert.equal(spelling.confidence, 'HIGH')
  assert.ok(spelling.reasons.some(reason => reason.code === 'NAME_FUZZY_MATCH' && reason.text.includes('exact phone match')))
  assert.equal(run({ name: 'Felix Matthew', phone: '' }, [master]).status, 'MANUAL_REVIEW')
  const shortSpelling = run({ name: 'Ria Mathew' }, [{ ...master, name: 'Riya Mathew', names: ['Riya Mathew'] }])
  assert.equal(shortSpelling.status, 'VERIFIED')
  assert.equal(shortSpelling.matched?.name.score, 91)
  for (const name of ['F M', 'Felix', 'Felix George']) {
    assert.equal(run({ name, email: master.email }, [master]).status, 'MANUAL_REVIEW')
  }
  assert.equal(run({ name: 'Felix Matthew' }, [{ ...master, status: 'Inactive' }]).status, 'NOT_VERIFIED')
})

test('normalizes Indian mobile numbers and ignores repeated-digit placeholders', () => {
  const number = '6000000001'
  for (const value of [number, '+91 60000-00001', '0091 (60000) 00001', '0 6000000001']) {
    assert.equal(phoneKey(value), number)
  }
  assert.equal(phoneKey('+91 0000000000'), '')
  assert.equal(phoneKey('0000000000'), '')
  assert.equal(phoneKey('+91 9999999999'), '')
})

test('shared phone numbers are neutral unless a second identity also has convincing name evidence', () => {
  const other = { ...member, id: '98765432', name: 'Another Student', names: ['Another Student'], email: '' }
  assert.equal(run({}, [member, other]).status, 'VERIFIED')
  const alternate = run({}, [member, { ...other, name: member.name, names: member.names, college: '' }])
  assert.equal(alternate.status, 'MANUAL_REVIEW')
  assert.ok(codes(alternate).includes('MULTIPLE_CANDIDATES'))
  assert.equal(alternate.confidence, 'LOW')
})

test('wrong and missing IDs require manual review even with an exact email', () => {
  for (const id of ['', '00124356', '0012345', '00000000']) {
    const result = run({ memberId: id, email: member.email })
    assert.equal(result.status, 'MANUAL_REVIEW')
    assert.equal(result.matched, undefined)
    assert.equal(result.candidates[0].member, 0)
  }
  assert.ok(codes(run({ memberId: '00124356' })).includes('ID_POSSIBLE_TYPO'))
  assert.equal(membershipId(' 00123456.0 '), '00123456')
  assert.equal(membershipId('1.23456E+05'), '123456')
})

test('flags all duplicate claimants and links related tickets', () => {
  const results = validate([registration, { ...registration, name: 'Different Person' }], [member], config)
  for (const [index, result] of results.entries()) {
    assert.equal(result.status, 'MANUAL_REVIEW')
    assert.deepEqual(result.related, [1 - index])
    assert.ok(codes(result).includes('DUPLICATE_MEMBER_ID'))
    assert.ok(codes(result).includes('DUPLICATE_TICKET_ID'))
  }
  const inferred = validate([registration, { ...registration, ticket: '0002', memberId: '', email: member.email }], [member], config)
  assert.ok(inferred.every(r => codes(r).includes('DUPLICATE_IDENTITY')))
  const phoneDuplicate = validate([registration, { ...registration, ticket: '0003', memberId: '' }], [member], config)
  assert.ok(phoneDuplicate.every(r => r.status === 'MANUAL_REVIEW' && codes(r).includes('DUPLICATE_IDENTITY')))
})

test('confirmed inactive memberships and old renewal years fail, while unclear eligibility goes to review', () => {
  assert.equal(run({}, [{ ...member, status: 'Inactive' }]).status, 'NOT_VERIFIED')
  assert.equal(run({}, [{ ...member, year: '2025' }]).status, 'NOT_VERIFIED')
  assert.equal(run({}, [{ ...member, year: '' }]).status, 'MANUAL_REVIEW')
  assert.equal(run({}, [{ ...member, status: 'Unknown' }]).status, 'MANUAL_REVIEW')
  assert.equal(run({ name: 'Different Person' }, [{ ...member, status: 'Inactive' }]).status, 'MANUAL_REVIEW')
})

test('ID and email disagreements and conflicting master records require review', () => {
  const other = { ...member, id: '88776654', name: 'Another Student', names: ['Another Student'], email: registration.email }
  const result = run({}, [member, other])
  assert.equal(result.status, 'MANUAL_REVIEW')
  assert.ok(codes(result).includes('EMAIL_CONFLICT'))
  assert.equal(run({}, [member, { ...other, id: member.id }]).status, 'MANUAL_REVIEW')
  assert.equal(run({ email: 'basith+tag@example.test' }).status, 'VERIFIED')
})

test('coverage and member ticket suggestions are conservative', () => {
  assert.equal(run({}, []).status, 'MANUAL_REVIEW')
  assert.equal(run({}, [], { ...config, coverage: 'complete' }).status, 'NOT_VERIFIED')
  assert.equal(run({ memberId: '' }, [], { ...config, coverage: 'complete' }).status, 'MANUAL_REVIEW')
  assert.equal(run({ type: 'Non-IEEE member' }).status, 'NOT_APPLICABLE')
  for (const name of ['Non-IEEE member', 'Non IEEE member ticket', 'Non-member', 'IEEE non-member']) assert.equal(memberTicket(name), false)
  assert.equal(memberTicket('YESS 2026 IEEE Member Ticket'), true)
})

test('manual decisions require a reason and CSV export preserves automatic outcome and original data', () => {
  assert.throws(() => makeDecision('VERIFIED', '   '), /reason/i)
  assert.throws(() => makeDecision('NOT_VERIFIED', ''), /reason/i)
  const headers = [' Ticket ID ', 'First name', 'Last name', 'Ticket type', 'IEEE member ID', 'Unrelated']
  const rows = [
    ['0001', 'Mohammed', 'Basith K', 'IEEE member', '00124356', 'Unicode ✓, with "quotes"\nand a newline'],
    ['0002', 'Anjali', 'Suresh', 'Non-IEEE member', '', '  =1+1'],
  ]
  const data = parseRegistrations('\uFEFFreport preamble\r\n' + Papa.unparse([headers, ...rows]) + '\r\n')
  assert.deepEqual(data.headers, headers)
  assert.deepEqual(data.rows.map(row => row.row), rows)
  const results = validate(data.rows, [member], config)
  const before = exportCsv(data, [member], results, new Map(), [0, 1], '2026-12-12', false)
  assert.equal(Papa.parse<string[]>(before).data[1][headers.length + 6], '')
  const decisions = new Map([[0, makeDecision('VERIFIED', 'Typing error confirmed', results[0].candidates[0])]])
  const csv = exportCsv(data, [member], results, decisions, [0, 1], '2026-12-12', false)
  assert.ok(csv.startsWith('\uFEFF'))
  const parsed = Papa.parse<string[]>(csv).data
  assert.deepEqual(parsed[0], [...headers, ...exportHeaders])
  assert.deepEqual(parsed.slice(1).map(row => row.slice(0, headers.length)), rows)
  assert.deepEqual(parsed[1].slice(headers.length, headers.length + 3), ['VERIFIED', 'MANUAL_REVIEW', 'MANUAL'])
  assert.equal(parsed[1][headers.length + 6], '00123456')
  assert.equal(parsed[1][headers.length + 18], 'Typing error confirmed')
  assert.equal(parsed[2][headers.length], 'NOT_APPLICABLE')
  const safe = exportCsv(data, [member], results, decisions, [0, 1], '2026-12-12', true)
  assert.equal(Papa.parse<string[]>(safe).data[2][5], "'  =1+1")
})

test('imports formatted Excel identifiers and detects headers on a selected worksheet', async () => {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Notes']]), 'Notes')
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Master export'], [],
    ['First Name', 'Last Name', 'MEMBER/CUSTOMER NUMBER ', 'IEEE Status', 'Renew Year', 'Home Number', 'Address 1'],
    ['Alex', 'Rao', 123456, 'Active', 2026, 9876543210, 'Discard this'],
    ['Casey', 'Rao', 34567890, 'Active', 2026, '', 'Discard this too'],
  ])
  sheet.C4.z = '00000000'
  sheet.F4.z = '0.00E+00'
  sheet.C5.z = '0.00E+00'
  XLSX.utils.book_append_sheet(book, sheet, 'Master')
  const imported = await readWorkbook(XLSX.write(book, { type: 'array', bookType: 'xlsx' }))
  assert.deepEqual(imported.sheets, ['Notes', 'Master'])
  assert.throws(() => imported.extract('Notes'), /Missing required columns/)
  const members = imported.extract('Master')
  assert.equal(members[0].id, '00123456')
  assert.equal(members[0].phone, '9876543210')
  assert.equal(members[1].id, '34567890')
  assert.ok(!JSON.stringify(members).includes('Discard'))
})
