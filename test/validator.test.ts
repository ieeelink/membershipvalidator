import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Review } from '../src/Review'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { exportCsv, exportHeaders } from '../src/lib/export'
import { emailKey, memberTicket, membershipId, phoneKey } from '../src/lib/normalize'
import { parseMembers, parseRegistrations, readWorkbook } from '../src/lib/parse'
import { collegeMatcher, nameSimilarity } from '../src/lib/similarity'
import { makeDecision, outcome, validate } from '../src/lib/validate'
import { emptyFilters, filterResults, resultSearch, statusCounts } from '../src/lib/result-view'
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
  assert.equal(result.status, 'CONFIRMED')
  assert.equal(result.category, 'DIRECT_MATCH')
  assert.equal(result.matched?.phone, 'Exact')
  assert.ok(codes(result).includes('EMAIL_DIFFERENT'))
})

test('college abbreviations and custom aliases support validation', () => {
  assert.equal(run().matched?.college, 'Fuzzy')
  const compare = collegeMatcher(['College of Engineering Trivandrum', 'CET TVM'], { Custom: 'College of Engineering Trivandrum' }).compare
  assert.equal(compare('CET TVM', 'College of Engineering Trivandrum'), 'Fuzzy')
  assert.equal(compare('Custom', 'College of Engineering Trivandrum'), 'Fuzzy')
  assert.equal(collegeMatcher(['Central Engineering Technology', 'College of Engineering Trivandrum']).compare('CET', 'College of Engineering Trivandrum'), 'Ambiguous')
})

test('college differences warn and do not block a convincing exact name', () => {
  const result = run({ college: 'Different Institute' })
  assert.equal(result.status, 'CONFIRMED')
  assert.ok(codes(result).includes('COLLEGE_MISMATCH'))
})

test('handles name variations and requires evidence beyond an ID', () => {
  assert.equal(run({ name: 'Muhammed Basith K', phone: '' }).status, 'CONFIRMED')
  assert.equal(run({ name: 'Muhammed Basith K', college: 'Unknown', phone: '' }).status, 'MANUAL_REVIEW')
  assert.equal(run({ name: 'Basith K Mohammed' }).status, 'CONFIRMED')
  assert.equal(run({ name: 'A' }).status, 'MANUAL_REVIEW')
  assert.equal(nameSimilarity('Anjali S', ['Anjali Suresh']).strong, true)
  assert.equal(nameSimilarity('K. M. Basith', ['Basith K M']).match, 'Exact')
  assert.equal(nameSimilarity('Abhinavkrishna', ['Abhinav Krishna']).strong, true)
  assert.equal(nameSimilarity('Mhoammed Basith', ['Mohammed Basith']).strong, true)
})

test('exact name and contact details verify when the master school is blank', () => {
  const result = run({ email: member.email }, [{ ...member, college: '' }])
  assert.equal(result.status, 'CONFIRMED')
  assert.equal(result.matched?.name.score, 100)
  assert.equal(result.matched?.college, 'Missing')
  assert.equal(result.confidence, 'HIGH')
  assert.ok(codes(result).includes('ID_PHONE_MATCH'))
})

test('omitted middle initial verifies at 96 even with a different email and blank master school', () => {
  const master = { ...member, name: 'Felix K Mathew', names: ['Felix K Mathew'], college: '' }
  const result = run({ name: 'Felix Mathew' }, [master])
  assert.equal(result.status, 'CONFIRMED')
  assert.equal(result.matched?.name.score, 96)
  assert.equal(result.matched?.email, 'Different')
  assert.equal(result.matched?.phone, 'Exact')
  assert.equal(result.confidence, 'HIGH')
  assert.ok(codes(result).includes('NAME_COMPONENTS_MATCH'))
  assert.ok(codes(result).includes('ID_PHONE_MATCH'))

  const noContact = run({ name: 'Mathew Felix', email: '', phone: '', college: '' }, [
    { ...master, name: 'Felix Joseph Mathew', names: ['Felix Joseph Mathew'] },
  ])
  assert.equal(noContact.status, 'CONFIRMED')
  assert.equal(noContact.confidence, 'HIGH')
  assert.equal(run({ phone: '7000000001', college: '' }).status, 'CONFIRMED')
})

test('expanded initials and minor spelling changes use matching contact evidence', () => {
  const master = { ...member, name: 'Felix Mathew', names: ['Felix Mathew'], college: '' }
  const initials = run({ name: 'Felix M' }, [master])
  assert.equal(initials.status, 'CONFIRMED')
  assert.ok(codes(initials).includes('NAME_INITIALS_MATCH'))
  assert.equal(run({ name: 'Felix M', phone: '', email: master.email }, [master]).status, 'CONFIRMED')
  assert.equal(run({ name: 'Felix M', phone: '' }, [{ ...master, college: member.college }]).status, 'CONFIRMED')

  const spelling = run({ name: 'Felix Matthew' }, [master])
  assert.equal(spelling.status, 'CONFIRMED')
  assert.equal(spelling.category, 'NAME_VARIATION')
  assert.ok(spelling.matched!.name.score >= 90)
  assert.equal(spelling.confidence, 'HIGH')
  assert.ok(spelling.reasons.some(reason => reason.code === 'NAME_FUZZY_MATCH' && reason.text.includes('matching phone')))
  assert.equal(run({ name: 'Felix Matthew', phone: '' }, [master]).status, 'MANUAL_REVIEW')
  const shortSpelling = run({ name: 'Ria Mathew' }, [{ ...master, name: 'Riya Mathew', names: ['Riya Mathew'] }])
  assert.equal(shortSpelling.status, 'CONFIRMED')
  assert.equal(shortSpelling.matched?.name.score, 91)
  for (const name of ['F M', 'Different Person']) {
    assert.equal(run({ name, email: master.email }, [master]).status, 'MANUAL_REVIEW')
  }
  assert.equal(run({ name: 'Felix Matthew' }, [{ ...master, status: 'Inactive' }]).status, 'NOT_ELIGIBLE')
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
  assert.equal(run({}, [member, other]).status, 'CONFIRMED')
  const alternate = run({}, [member, { ...other, name: member.name, names: member.names, college: '' }])
  assert.equal(alternate.status, 'MANUAL_REVIEW')
  assert.ok(codes(alternate).includes('MULTIPLE_CANDIDATES'))
  assert.equal(alternate.confidence, 'LOW')
})

test('resolves all four single ID edits with exact full name and a unique contact', () => {
  for (const id of ['001234556', '0012345', '00193456', '00124356']) {
    const result = run({ memberId: id, phone: '', email: member.email })
    assert.equal(result.status, 'CONFIRMED')
    assert.equal(result.category, 'ID_TYPO_RESOLVED')
    assert.equal(result.matched?.member, 0)
    assert.ok(!codes(result).includes('ID_NOT_FOUND'))
  }
  assert.equal(run({ memberId: '00124356' }).category, 'ID_TYPO_RESOLVED')
  assert.ok(codes(run({ memberId: '00124356', phone: '' })).includes('ID_POSSIBLE_TYPO'))
  assert.equal(run({ memberId: '00124356', name: 'Muhammed Basith K' }).status, 'MANUAL_REVIEW')
  assert.equal(run({ memberId: '00000000', email: member.email, phone: '' }).status, 'MANUAL_REVIEW')
  const owner = { ...member, id: '00124356', name: 'Different Person', names: ['Different Person'], email: '', phone: '' }
  assert.equal(run({ memberId: owner.id, email: member.email }, [member, owner]).status, 'MANUAL_REVIEW')
})

test('recovers a missing ID with exact contacts or a distinctive name and unique email', () => {
  for (const phone of [registration.phone, '']) {
    const result = run({ memberId: 'N/A', email: member.email, phone })
    assert.equal(result.status, 'CONFIRMED')
    assert.equal(result.category, 'IDENTITY_RECOVERED')
    assert.ok(!codes(result).includes('ID_MISSING'))
  }
  const common = { ...member, name: 'Ravi Kumar', names: ['Ravi Kumar'] }
  assert.equal(run({ memberId: '', name: common.name, email: common.email, phone: '' }, [common]).status, 'MANUAL_REVIEW')
  assert.equal(run({ memberId: '', name: common.name, email: common.email }, [common]).category, 'IDENTITY_RECOVERED')
  const namesake = { ...member, id: '80111888', email: '', phone: '' }
  assert.equal(run({ memberId: '', email: member.email, phone: '' }, [member, namesake]).status, 'MANUAL_REVIEW')
  assert.equal(run({ memberId: '', email: member.email }, [member, namesake]).status, 'CONFIRMED')
  const sharedContacts = { ...namesake, name: 'Other Person', names: ['Other Person'], email: member.email, phone: member.phone }
  assert.equal(run({ memberId: '', email: member.email }, [member, sharedContacts]).status, 'MANUAL_REVIEW')
  assert.equal(run({ memberId: '', email: member.email }, [{ ...member, status: 'Inactive' }]).status, 'NOT_ELIGIBLE')
  assert.equal(run({ memberId: '', email: member.email }, [{ ...member, year: '' }]).status, 'MANUAL_REVIEW')
})

test('normalizes invisible text, placeholders and phone formatting without conflating country codes', () => {
  assert.equal(membershipId(' 00123456.0 '), '00123456')
  assert.equal(membershipId('1.23456E+05'), '123456')
  assert.equal(membershipId('００１\u200b２３４５６'), '00123456')
  assert.equal(membershipId('00,123,456.0'), '00123456')
  for (const value of ['+', '-', 'N/A', 'NULL', '']) {
    assert.equal(membershipId(value), '')
    assert.equal(phoneKey(value), '')
    assert.equal(emailKey(value), '')
  }
  assert.equal(run({ name: 'Moha\u200bmmed Basith K', email: 'NULL', college: 'N/A', phone: '-' }).status, 'CONFIRMED')
  const codeWithSameSuffix = '+44 9876543210'
  assert.notEqual(phoneKey(codeWithSameSuffix), phoneKey('+91 9876543210'))
  assert.equal(phoneKey(codeWithSameSuffix), phoneKey('0044 9876543210'))
  assert.equal(run({ phone: codeWithSameSuffix }).matched?.phone, 'Different')
  assert.equal(run({ name: 'Mohammed B K', phone: '', college: '' }).status, 'CONFIRMED')
  assert.equal(run({ name: 'Mohammed K Basith', phone: '', college: '' },
    [{ ...member, names: ['Mohammed Khalid Basith'] }]).category, 'NAME_VARIATION')
})

test('blocks genuine phone identity conflicts during typo and exact ID verification', () => {
  const other = { ...member, id: '80111888', email: '', phone: '7000000001', college: '' }
  for (const memberId of [member.id, '00124356']) {
    const result = run({ memberId, email: member.email, phone: other.phone }, [member, other])
    assert.equal(result.status, 'MANUAL_REVIEW')
    assert.ok(codes(result).includes('PHONE_CONFLICT'))
    assert.equal(result.category, undefined)
  }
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
  const differentTypos = validate([
    { ...registration, memberId: '00124356' },
    { ...registration, ticket: '0002', memberId: '0012345' },
    { ...registration, ticket: '0003', memberId: member.id, name: 'Different Person', phone: '' },
  ], [member], config)
  assert.ok(differentTypos.every(r => r.status === 'MANUAL_REVIEW' && r.category === undefined &&
    r.related.length === 2 && codes(r).includes('DUPLICATE_IDENTITY')))
})

test('confirmed inactive memberships and old renewal years fail, while unclear eligibility goes to review', () => {
  assert.equal(run({}, [{ ...member, status: 'Inactive' }]).status, 'NOT_ELIGIBLE')
  const oldYear = run({}, [{ ...member, year: '2025' }])
  assert.equal(oldYear.status, 'NOT_ELIGIBLE')
  assert.ok(oldYear.reasons.some(reason => reason.code === 'RENEW_YEAR_BELOW_MINIMUM' && reason.kind === 'eligibility'))
  assert.equal(run({}, [{ ...member, status: 'Inactive' }], { ...config, activeStatuses: ['Inactive'] }).status, 'NOT_ELIGIBLE')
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
  assert.equal(run({ email: 'basith+tag@example.test' }).status, 'CONFIRMED')
})

test('coverage and member ticket suggestions are conservative', () => {
  assert.equal(run({}, []).status, 'NO_RECORD_FOUND')
  assert.equal(run({}, [], { ...config, coverage: 'complete' }).status, 'NO_RECORD_FOUND')
  assert.equal(run({ memberId: '' }, [], { ...config, coverage: 'complete' }).status, 'NO_RECORD_FOUND')
  assert.equal(run({ type: 'Non-IEEE member' }).status, 'NOT_APPLICABLE')
  for (const name of ['Non-IEEE member', 'Non IEEE member ticket', 'Non-member', 'IEEE non-member']) assert.equal(memberTicket(name), false)
  assert.equal(memberTicket('YESS 2026 IEEE Member Ticket'), true)
})

test('manual decisions require a reason and CSV export preserves automatic outcome and original data', () => {
  assert.throws(() => makeDecision('CONFIRMED', '   '), /reason/i)
  assert.throws(() => makeDecision('REJECTED', ''), /reason/i)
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
  const decisions = new Map([[0, makeDecision('CONFIRMED', 'Typing error confirmed', results[0].candidates[0])]])
  const csv = exportCsv(data, [member], results, decisions, [0, 1], '2026-12-12', false)
  assert.ok(csv.startsWith('\uFEFF'))
  const parsed = Papa.parse<string[]>(csv).data
  assert.deepEqual(parsed[0], [...headers, ...exportHeaders])
  assert.deepEqual(parsed.slice(1).map(row => row.slice(0, headers.length)), rows)
  assert.deepEqual(parsed[1].slice(headers.length, headers.length + 3), ['CONFIRMED', 'MANUAL_REVIEW', 'MANUAL'])
  assert.equal(parsed[1][headers.length + 6], '00123456')
  assert.equal(parsed[1][headers.length + 18], 'Typing error confirmed')
  assert.equal(parsed[1][parsed[0].indexOf('Confirmation Category')], 'MANUAL_APPROVAL')
  assert.equal(parsed[2][headers.length], 'NOT_APPLICABLE')
  const safe = exportCsv(data, [member], results, decisions, [0, 1], '2026-12-12', true)
  assert.equal(Papa.parse<string[]>(safe).data[2][5], "'  =1+1")
})

test('CSV keeps the entered ID and adds the resolved ID and automatic category', () => {
  const headers = ['Ticket ID', 'First name', 'Last name', 'Ticket type', 'IEEE member ID', 'Email']
  const original = ['0001', 'Mohammed', 'Basith K', 'IEEE member', ' 00124356 ', member.email]
  const data = parseRegistrations(Papa.unparse([headers, original]))
  const results = validate(data.rows, [member], config)
  const csv = exportCsv(data, [member], results, new Map(), [0], '2026-12-12', false)
  const [head, exported] = Papa.parse<string[]>(csv).data
  assert.ok(head.includes('Confirmation Category'))
  assert.deepEqual(exported.slice(0, headers.length), original)
  assert.equal(exported[head.indexOf('Matched Member ID')], member.id)
  assert.equal(exported[head.indexOf('Confirmation Category')], 'ID_TYPO_RESOLVED')
})

test('imports formatted Excel identifiers and detects headers on a selected worksheet', async () => {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Notes']]), 'Notes')
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Master export'], [],
    ['First Name', 'Last Name', 'MEMBER/CUSTOMER NUMBER ', 'IEEE Status', 'Renew Year', 'Home Number', 'Address 1', ' School  Name '],
    ['Alex', 'Rao', 123456, 'Active', 2026, 9876543210, 'Discard this', 'Synthetic Institute'],
    ['Casey', 'Rao', 34567890, 'Active', 2026, '', 'Discard this too', 'N/A'],
  ])
  sheet.C4.z = '00000000'
  sheet.F4.z = '0.00E+00'
  sheet.C5.z = '0.00E+00'
  XLSX.utils.book_append_sheet(book, sheet, 'Master')
  const imported = await readWorkbook(XLSX.write(book, { type: 'array', bookType: 'xlsx' }))
  assert.deepEqual(imported.sheets, ['Notes', 'Master'])
  assert.throws(() => imported.extract('Notes'), /Missing required columns/)
  const { members, schoolColumnFound, usableSchoolCount } = imported.extract('Master')
  assert.equal(schoolColumnFound, true)
  assert.equal(usableSchoolCount, 1)
  assert.equal(members[0].college, 'Synthetic Institute')
  assert.equal(members[0].id, '00123456')
  assert.equal(members[0].phone, '9876543210')
  assert.equal(members[1].id, '34567890')
  assert.ok(!JSON.stringify(members).includes('Discard'))
})

test('exact IDs confirm meaningful mononyms and structural initial variations without optional fields', () => {
  const examples = [
    ['Devika B', 'Devika B'], ['Devika', 'Devika B'], ['Devika K K M', 'K M Devika'],
    ['km Devika', 'Devika M K'], ['Maya', 'Maya'], ['Mathew', 'K Mathew'],
    ['Felix Mathew', 'Felix Joseph Mathew'], ['DevikaPillai', 'Devika Pillai'],
  ]
  for (const [entered, stored] of examples) {
    const result = run({ name: entered, email: 'other@example.test', phone: '', college: '' },
      [{ ...member, name: stored, names: [stored], phone: '', college: '' }])
    assert.equal(result.status, 'CONFIRMED', `${entered} / ${stored}`)
    assert.ok(!result.reasons.some(reason => reason.kind === 'issue'))
  }
  assert.notEqual(nameSimilarity('അനു', ['അനാ']).match, 'Exact')
  assert.equal(run({ name: 'K' }, [{ ...member, name: 'K', names: ['K'] }]).status, 'MANUAL_REVIEW')
})

test('strong contact match works with low name similarity and never verifies unrelated names', () => {
  const master = { ...member, name: 'Felix Narayanan', names: ['Felix Narayanan'], college: '' }
  const result = run({ name: 'Felix Dsouza', email: master.email }, [master])
  assert.equal(result.status, 'CONFIRMED')
  assert.equal(result.category, 'STRONG_CONTACT_MATCH')
  assert.ok(result.matched!.name.score < 85)
  assert.ok(!result.reasons.some(reason => reason.kind === 'issue'))
  assert.equal(run({ name: 'Felix Dsouza', email: master.email, phone: '' }, [master]).status, 'MANUAL_REVIEW')
  assert.equal(run({ name: 'Mira Fernandes', email: master.email }, [master]).status, 'MANUAL_REVIEW')
})

test('deduplicates equivalent master rows and ignores weak alternatives during confirmation', () => {
  const unrelated = ['0012345', '00124356', '001234567'].map((id, index) => ({
    ...member, id, name: 'Unrelated Person', names: ['Unrelated Person'],
    email: `unrelated${index}@example.test`, phone: '',
  }))
  const result = run({ email: member.email }, [member, { ...member, email: member.email.toUpperCase() }, ...unrelated])
  assert.equal(result.status, 'CONFIRMED')
  assert.ok(result.candidateCount > 1)
  assert.equal(result.candidates.filter(candidate => candidate.credible).length, 1)
  assert.equal(run({}, [member, { ...member, status: 'Inactive' }]).status, 'MANUAL_REVIEW')
})

test('no-record classification ignores weak suggestions and explains incomplete coverage', () => {
  const unrelated = { ...member, name: 'Mira Gopal', names: ['Mira Gopal'], phone: '' }
  for (const id of ['', '88189999', '00124356']) {
    const result = run({ name: 'Felix Narayanan', email: 'someone@example.test', phone: '', memberId: id }, [unrelated])
    assert.equal(result.status, 'NO_RECORD_FOUND')
    assert.equal(result.matched, undefined)
    assert.ok(codes(result).includes('MASTER_SCOPE_LIMITED'))
    assert.ok(result.reasons.find(reason => reason.code === 'MASTER_RECORD_NOT_FOUND')?.text.includes('phone'))
    assert.ok(!result.reasons.some(reason => reason.kind === 'issue'))
  }
  const weak = run({ name: 'Felix Narayanan', email: '', phone: '', memberId: '00124356' }, [unrelated])
  assert.equal(weak.candidateCount, 1)
  assert.equal(weak.candidates[0].credible, false)
  assert.equal(run({}, [], { ...config, coverage: 'complete' }).reasons.some(reason => reason.code === 'MASTER_SCOPE_LIMITED'), false)
})

test('manual confirmation requires an identified member and rejection preserves the automated classification', () => {
  const noRecord = run({}, [])
  const eligible = run()
  assert.throws(() => makeDecision('CONFIRMED', 'Checked the supporting records'), /select the master/i)
  assert.equal(outcome(noRecord, makeDecision('REJECTED', 'Claim withdrawn')).status, 'NO_RECORD_FOUND')
  assert.equal(outcome(eligible, makeDecision('REJECTED', 'Registration was submitted by another person')).status, 'MANUAL_REVIEW')
  const inactive = run({}, [{ ...member, status: 'Inactive' }])
  assert.equal(outcome(inactive, makeDecision('REJECTED', 'Membership expired')).status, 'NOT_ELIGIBLE')
  const pending = run({ memberId: '00000299', email: member.email, phone: '' })
  const approved = makeDecision('CONFIRMED', 'Membership verified against source', pending.candidates[0])
  assert.equal(outcome(pending, approved).category, 'MANUAL_APPROVAL')
  assert.equal(outcome(pending, { ...approved, undone: true }).status, 'MANUAL_REVIEW')
})

test('combined filters and sorted CSV export cover every matching page and current decisions', () => {
  const headers = ['Ticket ID', 'First name', 'Last name', 'Ticket type', 'IEEE member ID', 'Email', 'Phone', 'College', 'Extra']
  const original = Array.from({ length: 64 }, (_, index) => [
    String(index + 1).padStart(3, '0'), index === 63 ? 'Other' : 'Synthetic', 'Applicant', 'IEEE member', '',
    '', index === 62 ? '7000000001' : '', index === 61 ? 'Another College' : 'Test College', '  CSV, value  ',
  ])
  original.push(['065', 'Mohammed', 'Basith K', 'IEEE member', '00000001', member.email, '', 'Test College', 'reviewed'])
  original.push(['066', 'Guest', 'Applicant', 'Guest', '', '', '', 'Test College', 'guest'])
  const data = parseRegistrations(Papa.unparse([headers, ...original]))
  const results = validate(data.rows, [member], config)
  const decisions = new Map([
    [0, makeDecision('REJECTED', 'Claim withdrawn')],
    [64, makeDecision('CONFIRMED', 'Confirmed after checking the source', results[64].candidates[0])],
  ])
  const view = data.rows.map((row, index) => {
    const final = outcome(results[index], decisions.get(index))
    return { row, index, final, duplicate: results[index].duplicate, values: [row.ticket],
      searchable: resultSearch(row, final.match ? member.id : '') }
  })
  assert.deepEqual(statusCounts(view), { CONFIRMED: 1, MANUAL_REVIEW: 0, NO_RECORD_FOUND: 64, NOT_ELIGIBLE: 0, NOT_APPLICABLE: 1 })
  const filtered = filterResults(view, { ...emptyFilters, status: 'NO_RECORD_FOUND', college: 'Test College', search: 'synthetic applicant' },
    { column: 0, direction: -1 })
  assert.equal(filtered.length, 62)
  assert.equal(filtered[0].row.ticket, '063')
  assert.equal(filtered.at(-1)?.row.ticket, '001')
  assert.equal(filterResults(view, { ...emptyFilters, search: '+91 70000-00001' })[0].row.ticket, '063')
  assert.equal(filterResults(view, { ...emptyFilters, category: 'MANUAL_APPROVAL', manual: 'CONFIRMED', search: member.id }).length, 1)
  const csv = exportCsv(data, [member], results, decisions, filtered.map(item => item.index), '2026-12-12', false)
  const [head, ...exported] = Papa.parse<string[]>(csv).data
  assert.deepEqual(exported.map(row => row[0]), filtered.map(item => item.row.ticket))
  assert.ok(exported.every(row => row[head.indexOf('Matched Member ID')] === ''))
  assert.equal(exported.at(-1)?.[head.indexOf('Manual Decision')], 'REJECTED')
  assert.equal(exported.at(-1)?.[head.indexOf('Membership Validation')], 'NO_RECORD_FOUND')
  const complete = exportCsv(data, [member], results, decisions, view.map(item => item.index), '2026-12-12', false)
  assert.deepEqual(Papa.parse<string[]>(complete).data.slice(1).map(row => row.slice(0, headers.length)), original)
  assert.ok(head.includes('Phone Match') && head.includes('Review Blockers') && head.includes('Validation Warnings'))
})

test('recovers substantially incorrect IDs only when exact name and both contacts uniquely agree', () => {
  const input = { memberId: '88393412', email: member.email, phone: registration.phone }
  const result = run(input)
  assert.equal(result.status, 'CONFIRMED')
  assert.equal(result.category, 'IDENTITY_RECOVERED')
  assert.ok(codes(result).includes('INCORRECT_ID_RECOVERED'))
  assert.equal(result.matched?.member, 0)
  const missingPhone = run({ ...input, phone: '' })
  assert.equal(missingPhone.status, 'MANUAL_REVIEW')
  assert.equal(missingPhone.confidence, 'HIGH')
  assert.match(missingPhone.reasons.find(reason => reason.code === 'ID_NOT_FOUND')!.text, /phone is unavailable/i)
  assert.match(missingPhone.reasons.find(reason => reason.code === 'CANDIDATE_EVIDENCE')!.text, /name exact.*email exact/i)
  assert.equal(missingPhone.suggested?.member, 0)
  assert.equal(missingPhone.matched, undefined)
  assert.equal(run({ ...input, name: 'Muhammed Basith K' }).status, 'MANUAL_REVIEW')

  const differentOwner = { ...member, id: input.memberId, name: 'Jamie Ellison', names: ['Jamie Ellison'], email: '', phone: '' }
  const conflict = run(input, [member, differentOwner])
  assert.equal(conflict.status, 'MANUAL_REVIEW')
  assert.ok(codes(conflict).includes('ENTERED_ID_OTHER_MEMBER'))
  assert.equal(conflict.competingCount, 2)
  assert.ok(!codes(conflict).includes('INCORRECT_ID_RECOVERED'))

  const shared = { ...differentOwner, id: '77330123', phone: member.phone }
  assert.equal(run(input, [member, shared]).status, 'MANUAL_REVIEW')
  const unknown = run(input, [{ ...member, year: '' }])
  assert.equal(unknown.status, 'MANUAL_REVIEW')
  assert.equal(unknown.confidence, 'HIGH')
  assert.equal(unknown.suggested?.eligibility, 'Unknown')
  assert.ok(codes(unknown).includes('MEMBERSHIP_STATUS_UNKNOWN'))
  assert.equal(run(input, [{ ...member, status: 'Inactive' }]).status, 'NOT_ELIGIBLE')
})

test('weak initial variants and neighboring IDs remain suggestions when no evidence corroborates them', () => {
  const weakMaster = Array.from({ length: 18 }, (_, i) => ({
    ...member, id: '00123456'.slice(0, i < 9 ? 0 : 1) + String(i % 9 + 1) + '00123456'.slice(i < 9 ? 1 : 2),
    name: 'Unrelated Person', names: ['Unrelated Person'], email: '', phone: '', college: '',
  }))
  const variants = [...weakMaster, { ...member, id: '99123456', names: ['Felix'], name: 'Felix', email: '', phone: '', college: '' }]
  const result = run({ name: 'Felix K', phone: '', college: '', email: '' }, variants)
  assert.equal(result.status, 'NO_RECORD_FOUND')
  assert.equal(result.candidateCount, 19)
  assert.equal(result.credibleCount, 0)
  assert.equal(result.competingCount, 0)
  assert.ok(result.suggested && !result.suggested.credible)
})

test('duplicate checking catches distinct mistyped IDs and exact claims after identity recovery', () => {
  const entries = [
    { ...registration, memberId: '88393412', email: member.email },
    { ...registration, memberId: '77662391', email: member.email, ticket: '0002' },
    { ...registration, ticket: '0003' },
  ]
  const results = validate(entries, [member], config)
  for (const entry of results) {
    assert.equal(entry.status, 'MANUAL_REVIEW')
    assert.equal(entry.related.length, 2)
    assert.ok(codes(entry).includes('DUPLICATE_IDENTITY'))
    assert.equal(entry.suggested?.member, 0)
  }
})

test('filtered review CSV exports unverified comparison details without inventing a matched identity', () => {
  const headers = ['Ticket ID', 'First name', 'Last name', 'Ticket type', 'IEEE member ID', 'Email', 'College']
  const original = [
    ['0001', 'Mohammed', 'Basith K', 'IEEE member', ' 88393412 ', member.email, 'Example College'],
    ['0002', 'Example', 'Guest', 'Guest', '', '', 'Example College'],
  ]
  const registrations = parseRegistrations(Papa.unparse([headers, ...original]))
  const results = validate(registrations.rows, [member], config)
  const view = registrations.rows.map((row, index) => ({
    row, index, final: outcome(results[index]), duplicate: results[index].duplicate,
    searchable: resultSearch(row, ''), values: [row.ticket],
  }))
  const filtered = filterResults(view, { ...emptyFilters, status: 'MANUAL_REVIEW', search: 'mohammed' })
  const csv = exportCsv(registrations, [member], results, new Map(), filtered.map(item => item.index), '2026-12-12', false)
  const [head, exported, extras] = Papa.parse<string[]>(csv).data
  assert.equal(extras, undefined)
  assert.deepEqual(exported.slice(0, headers.length), original[0])
  const field = (name: string) => exported[head.indexOf(name)]
  assert.equal(field('Matched Member ID'), '')
  assert.equal(field('Suggested Member ID'), member.id)
  assert.equal(field('Suggested Member Name'), member.name)
  assert.equal(field('Suggested Match Status'), 'UNVERIFIED')
  assert.ok(Number(field('Suggested ID Edit Distance')) > 1)
  assert.equal(field('Suggested Name Similarity'), '100')
  assert.equal(field('Suggested Email Match'), 'Exact')
  assert.equal(field('Suggested Phone Match'), 'Missing')
  assert.equal(field('Suggested College Match'), 'Different')
  assert.equal(field('Suggested Membership Eligibility'), 'Eligible')
  assert.match(field('Review Blockers'), /phone is unavailable/i)
  assert.equal(field('Credible Candidate Count'), '1')
  assert.equal(field('Competing Identity Count'), '0')
})

test('review comparison renders the suggested member and blocker as unverified', () => {
  const row = { ...registration, memberId: '88393412', email: member.email, phone: '' }
  const registrations = { headers: [], rows: [row] }
  const auto = validate(registrations.rows, [member], config)[0]
  const noop = () => {}
  const html = renderToStaticMarkup(createElement(Review, {
    auto, index: 0, registrations, members: [member], history: [], close: noop, select: noop, save: noop, undo: noop,
  }))
  for (const text of ['Suggested member (unverified)', row.memberId, member.id, member.name, 'Edit distance',
    'Identity confidence', 'Membership eligibility', 'Review blockers', 'phone is unavailable', '1 credible', '0 competing identities']) {
    assert.ok(html.includes(text), text)
  }
  assert.ok(!html.includes('Established identity'))
})

test('master import distinguishes a missing school header from mapped blank school values', () => {
  const headers = ['First Name', 'Last Name', 'Member/Customer Number', 'IEEE Status', 'Renew Year']
  const memberRow = ['Example', 'Person', '00012345', 'Active', '2026']
  const absent = parseMembers([headers, memberRow])
  assert.equal(absent.schoolColumnFound, false)
  assert.equal(absent.usableSchoolCount, 0)
  const blank = parseMembers([[...headers, 'School Name'], [...memberRow, '']])
  assert.equal(blank.schoolColumnFound, true)
  assert.equal(blank.usableSchoolCount, 0)
  assert.equal(blank.members[0].college, '')
})

test('saved manual decisions follow the same tickets and master identities across a full reimport', async () => {
  const { buildReviewMemory, readSavedReviews, restoreReviews, updateSavedReviews } = await import('../src/lib/review-memory')
  const old = { ...registration, memberId: '77712345', email: member.email, phone: '' }
  const rejected = { ...registration, ticket: '0002', name: 'Synthetic Other', email: '', phone: '', memberId: '88912345' }
  const newTicket = { ...rejected, ticket: '0003', memberId: '55412300' }
  const otherMaster = { ...member, id: '00999000', name: 'Jaya Iyer', names: ['Jaya Iyer'], email: '', phone: '' }
  const rows = [old, rejected]
  const results = validate(rows, [member, otherMaster], config)
  const context = await buildReviewMemory(rows, [member, otherMaster], results, config)
  const approve = makeDecision('CONFIRMED', 'Manually verified', results[0].candidates[0])
  const reject = makeDecision('REJECTED', 'Claim withdrawn')
  const saved = updateSavedReviews(context, {}, new Map([[0, approve], [1, reject]]))
  const serialized = JSON.stringify(saved)
  assert.ok(!serialized.includes(member.email) && !serialized.includes(member.id))
  const loaded = readSavedReviews({ getItem: () => serialized })

  const reimported = [newTicket, rejected, old]
  const master = [otherMaster, member]
  const rerun = validate(reimported, master, config)
  const next = await buildReviewMemory(reimported, master, rerun, config)
  const restored = restoreReviews(next, rerun, loaded)
  assert.equal(restored.size, 2)
  assert.equal(outcome(rerun[2], restored.get(2)?.[0]).status, 'CONFIRMED')
  assert.equal(restored.get(2)?.[0].match?.member, 1)
  assert.equal(restored.get(1)?.[0].status, 'REJECTED')
  assert.equal(restored.get(1)?.[0].notes, 'Claim withdrawn')
  assert.equal(restored.has(0), false)

  const afterUndo = updateSavedReviews(next, loaded, new Map([[2, undefined]]))
  assert.deepEqual([...restoreReviews(next, rerun, afterUndo).keys()], [1])
})

test('review memory requires an unchanged registration and matching evidence', async () => {
  const { buildReviewMemory, restoreReviews, updateSavedReviews } = await import('../src/lib/review-memory')
  const row = { ...registration, memberId: '77712345', email: member.email, phone: '' }
  const results = validate([row], [member], config)
  const context = await buildReviewMemory([row], [member], results, config)
  const saved = updateSavedReviews(context, {}, new Map([[0, makeDecision('CONFIRMED', 'Verified manually', results[0].candidates[0])]]))
  for (const [rows, master, settings] of [
    [[{ ...row, phone: '9876543210' }], [member], config],
    [[row], [{ ...member, status: 'Inactive' }], config],
    [[row], [member], { ...config, year: 2027 }],
    [[row, row], [member], config],
    [[row, { ...registration, ticket: 'DUPLICATE' }], [member], config],
  ] as [Registration[], Member[], Config][]) {
    const nextResults = validate(rows, master, settings)
    const next = await buildReviewMemory(rows, master, nextResults, settings)
    assert.equal(restoreReviews(next, nextResults, saved).size, 0)
  }
})
