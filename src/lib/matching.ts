import { emailKey, fold, membershipId, phoneKey, present, words } from './normalize'
import { collegeMatcher, deletions, editDistance, equality, nameKey, nameSimilarity } from './similarity'
import type { Candidate, Config, Member, Registration } from './types'

export function add<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const group = map.get(key)
  if (group) group.push(value)
  else map.set(key, [value])
}

function keys(name: string) {
  const normalized = words(name)
  const compact = normalized.replaceAll(' ', '')
  return new Set([nameKey(name), compact, ...normalized.split(' ').filter(token => token.length >= 3 && token.length <= 32).flatMap(deletions)])
}

export function membershipIdDistance(entered: string, suggested: string) {
  const left = membershipId(entered)
  const right = membershipId(suggested)
  return left && right ? editDistance(left, right) : undefined
}

export function identityEvidence({ name, email, phone, college }: Pick<Candidate, 'name' | 'email' | 'phone' | 'college'>) {
  if (name.convincing) return 'name'
  if (!name.strong) return undefined
  if (email === 'Exact') return 'email'
  if (phone === 'Exact') return 'phone'
  if (college === 'Exact' || college === 'Fuzzy') return 'college'
}

export function makeMatcher(members: Member[], regs: Registration[], config: Config) {
  const ids = new Map<string, number[]>()
  const emails = new Map<string, number[]>()
  const phones = new Map<string, number[]>()
  const emailTypos = new Map<string, number[]>()
  const names = new Map<string, number[]>()
  const exactNames = new Map<string, number[]>()
  const colleges = new Map<string, number[]>()
  const schools = collegeMatcher([...members.map(m => m.college), ...regs.map(r => r.college)], config.aliases)
  const active = new Set(config.activeStatuses.map(value => fold(present(value))).filter(Boolean))
  const ineligible = new Set(['inactive', 'expired', 'lapsed', 'terminated', 'cancelled', 'canceled', 'deceased', 'resigned', 'ineligible'])
  const normalized = members.map(m => ({ id: membershipId(m.id), email: emailKey(m.email), phone: phoneKey(m.phone), school: schools.key(m.college) }))
  const emailKeys = (email: string) => {
    const parts = email.split('@')
    return parts.length === 2 && parts[0].length >= 5 && parts[0].length <= 48
      ? deletions(parts[0]).map(key => key + '@' + parts[1]) : []
  }
  const seen = new Set<string>()
  members.forEach((member, index) => {
    const { id, email, phone } = normalized[index]
    const signature = JSON.stringify([id, email, phone, words(member.college), member.names.map(nameKey).toSorted(),
      fold(member.status), present(member.year), fold(member.grade)])
    if (seen.has(signature)) return
    seen.add(signature)
    if (id) add(ids, id, index)
    if (phone) add(phones, phone, index)
    if (email) {
      add(emails, email, index)
      for (const key of emailKeys(email)) add(emailTypos, key, index)
    }
    for (const key of new Set(member.names.map(nameKey))) if (key) add(exactNames, key, index)
    for (const key of new Set(member.names.flatMap(name => [...keys(name)]))) if (key) add(names, key, index)
    const school = normalized[index].school
    if (school) add(colleges, school, index)
  })

  const largeGroups = new WeakMap<number[], Set<number>>()

  function find(reg: Registration) {
    const id = membershipId(reg.memberId)
    const email = emailKey(reg.email)
    const phoneNumber = phoneKey(reg.phone)
    const exact = id ? ids.get(id) ?? [] : []
    const emailOwners = email ? emails.get(email) ?? [] : []
    const phoneOwners = phoneNumber ? phones.get(phoneNumber) ?? [] : []
    const fullName = nameKey(reg.name)
    const nameOwners = fullName ? exactNames.get(fullName) ?? [] : []
    const possible = new Set([...exact, ...emailOwners, ...phoneOwners, ...nameOwners.slice(0, 8)])
    const typo = new Set<number>()
    if (/^\d{1,25}$/.test(id)) {
      const variants = new Set(deletions(id))
      for (let i = 0; i <= id.length; i++) {
        for (let digit = 0; digit <= 9; digit++) variants.add(id.slice(0, i) + digit + id.slice(i + 1))
        if (i + 1 < id.length) variants.add(id.slice(0, i) + id[i + 1] + id[i] + id.slice(i + 2))
      }
      variants.delete(id)
      for (const variant of variants) for (const index of ids.get(variant) ?? []) {
        possible.add(index)
        typo.add(index)
      }
    }
    for (const key of emailKeys(email)) {
      const group = emailTypos.get(key) ?? []
      if (group.length > 100) continue
      for (const index of group) if (editDistance(email, normalized[index].email) <= 1) possible.add(index)
    }
    const school = schools.key(reg.college)
    const groups = [...keys(reg.name)].filter(Boolean).map(key => names.get(key) ?? []).filter(group => group.length)
    const schoolGroup = school ? colleges.get(school) ?? [] : []
    for (const group of groups) {
      if (group.length <= 160) group.forEach(index => possible.add(index))
      else if (schoolGroup.length && schoolGroup.length < group.length) {
        let lookup = largeGroups.get(group)
        if (!lookup) {
          lookup = new Set(group)
          largeGroups.set(group, lookup)
        }
        for (const index of schoolGroup) if (lookup.has(index)) possible.add(index)
      }
    }
    // Two common name components can still be distinctive together.
    const common = [...new Set(words(reg.name).split(' '))].filter(token => token.length >= 3)
      .map(token => names.get(token) ?? []).filter(group => group.length > 160)
    for (let i = 0; i < common.length; i++) {
      for (let j = i + 1; j < common.length; j++) {
        const [smaller, larger] = common[i].length < common[j].length ? [common[i], common[j]] : [common[j], common[i]]
        let lookup = largeGroups.get(larger)
        if (!lookup) {
          lookup = new Set(larger)
          largeGroups.set(larger, lookup)
        }
        for (const index of smaller) if (lookup.has(index)) possible.add(index)
      }
    }
    for (const key of [nameKey(reg.name), words(reg.name).replaceAll(' ', '')]) {
      if (!key) continue
      // An exact name remains discoverable when a common token exceeds the lookup limit.
      const group = names.get(key) ?? []
      if (group.length > 160) group.slice(0, 8).forEach(index => possible.add(index))
    }
    if (reg.name && schoolGroup.length <= 100) schoolGroup.forEach(index => possible.add(index))
    const candidates: Candidate[] = []
    for (const index of possible) {
      const member = members[index]
      const stored = normalized[index]
      const name = nameSimilarity(reg.name, member.names)
      const idMatch = typo.has(index) ? 'Fuzzy' : equality(id, stored.id)
      const emailMatch = equality(email, stored.email)
      const college = schools.compare(reg.college, member.college)
      const phone = equality(phoneNumber, stored.phone)
      const similarEmail = Boolean(email && stored.email && email.split('@')[0].length >= 5 && editDistance(email, stored.email) <= 1)
      const contact = emailMatch === 'Exact' || phone === 'Exact'
      const collegeMatch = college === 'Exact' || college === 'Fuzzy'
      // A compatible initial and one given name can corroborate an ID, but are weak alone.
      const strongNameAlone = name.strong && name.match !== 'Exact' &&
        (name.variation !== 'initials' || (name.fullComponents ?? 0) >= 2)
      const credible = idMatch === 'Exact' || contact || !!name.exactFull || strongNameAlone ||
        (name.strong && (collegeMatch || idMatch === 'Fuzzy')) ||
        (name.sharedComponent === true && name.match !== 'Different' && collegeMatch) ||
        (name.match === 'Exact' && name.convincing && nameOwners.length === 1)
      if (!credible && idMatch !== 'Fuzzy' && !name.strong && !similarEmail && !(name.score >= 82 && collegeMatch)) continue
      const status = fold(present(member.status))
      const renewYear = present(member.year)
      const year = /^\d{4}$/.test(renewYear) ? Number(renewYear) : 0
      const eligibilityFailure: Candidate['eligibilityFailure'] = ineligible.has(status) ? 'MEMBERSHIP_INACTIVE'
        : status === 'active' && active.size > 0 && !active.has(status) ? 'MEMBERSHIP_STATUS_INELIGIBLE'
        : active.has(status) && year > 0 && year < config.year ? 'RENEW_YEAR_BELOW_MINIMUM' : undefined
      const eligibility = eligibilityFailure ? 'Ineligible' : active.has(status) && year ? 'Eligible' : 'Unknown'
      const evidence = identityEvidence({ name, email: emailMatch, phone, college })
      const confidence = evidence && (idMatch === 'Exact' || contact) ? 'HIGH'
        : name.strong || contact || (idMatch === 'Exact' && name.match !== 'Different') ? 'MEDIUM' : 'LOW'
      candidates.push({ member: index, id: idMatch, name, email: emailMatch, college, phone, credible, eligibility, eligibilityFailure, confidence })
    }
    const rank = (c: Candidate) => Number(c.credible) * 2000 + Number(c.id === 'Exact') * 1000 + Number(c.email === 'Exact') * 180 +
      Number(c.phone === 'Exact') * 160 + Number(c.name.strong) * 110 + c.name.score +
      Number(c.id === 'Fuzzy') * 45 + Number(c.college === 'Exact' || c.college === 'Fuzzy') * 12
    candidates.sort((a, b) => rank(b) - rank(a) || a.member - b.member)
    return { candidates, discoveredCount: possible.size, exact, emailOwners, phoneOwners, nameOwners }
  }

  return { find, ids, normalized }
}
