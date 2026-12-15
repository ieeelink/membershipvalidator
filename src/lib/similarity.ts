import { clean, words } from './normalize'
import type { Candidate, Comparison } from './types'

export function editDistance(a: string, b: string) {
  let older: number[] = []
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], older[j - 2] + 1)
      }
    }
    older = previous
    previous = current
  }
  return previous[b.length]
}

export function jaroWinkler(a: string, b: string) {
  if (a === b) return 1
  const distance = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const used = new Set<number>()
  const matched: string[] = []
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - distance); j <= Math.min(b.length - 1, i + distance); j++) {
      if (a[i] === b[j] && !used.has(j)) {
        used.add(j)
        matched.push(a[i])
        break
      }
    }
  }
  const count = matched.length
  if (!count) return 0
  const order = [...used].sort((x, y) => x - y)
  const transpositions = matched.filter((char, index) => char !== b[order[index]]).length / 2
  const jaro = (count / a.length + count / b.length + (count - transpositions) / count) / 3
  let prefix = 0
  while (prefix < 4 && prefix < Math.min(a.length, b.length) && a[prefix] === b[prefix]) prefix++
  return jaro >= .7 ? jaro + prefix * .1 * (1 - jaro) : jaro
}

const tokens = (name: string) => words(name).split(' ').filter(Boolean)
export const nameKey = (name: string) => tokens(name).sort().join(' ')
export const deletions = (value: string) => [...new Set([value, ...Array.from({ length: value.length }, (_, i) => value.slice(0, i) + value.slice(i + 1))])]
const fullWord = (word: string) => /^\p{L}[\p{L}\p{M}]+$/u.test(word)
const anchor = (word: string) => fullWord(word) && word.length >= 3

function combinedInitials(original: string, normalized: string[]) {
  const originalTokens = clean(original).normalize('NFKC').match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  if (originalTokens.length !== normalized.length || normalized.length === 1) return []
  return originalTokens.map((token, index) => (/^[A-Z]{2,3}$/.test(token) || /^[bcdfghjklmnpqrstvwxyz]{2,3}$/i.test(token)) &&
    normalized.some((part, i) => i !== index && part.length >= 4)
    ? normalized[index] : undefined)
}

function compareName(a: string, b: string): Candidate['name'] {
  const left = tokens(a)
  const right = tokens(b)
  if (!left.length || !right.length) return { score: 0, match: 'Missing', strong: false, convincing: false }
  const leftInitials = combinedInitials(a, left)
  const rightInitials = combinedInitials(b, right)
  const exactComponent = left.some((word, i) => fullWord(word) && !leftInitials[i] &&
    right.some((part, j) => part === word && !rightInitials[j]))
  const meaningful = left.some((word, i) => fullWord(word) && !leftInitials[i])
  const sortedA = left.toSorted().join(' ')
  const sortedB = right.toSorted().join(' ')
  if (sortedA === sortedB) {
    const convincing = meaningful || right.some((word, i) => fullWord(word) && !rightInitials[i])
    return {
      score: 100, match: 'Exact', strong: convincing, convincing, sharedComponent: exactComponent,
      exactFull: new Set(left.filter(anchor)).size >= 2 ? true : undefined,
      fullComponents: new Set(left.filter((word, index) => anchor(word) && !leftInitials[index])).size,
      variation: left.join(' ') === right.join(' ') ? undefined : 'reordered',
    }
  }
  if (left.join('') === right.join('') && Math.max(left.filter(anchor).length, right.filter(anchor).length) >= 2) {
    return { score: 97, match: 'Fuzzy', strong: true, convincing: true, fullComponents: 2, variation: 'joined' }
  }
  const pairs = left.flatMap((x, i) => right.map((y, j) => {
    const initial = x !== y && x[0] === y[0] && (x.length === 1 || y.length === 1)
    let score = 0
    if (x === y) score = 1
    else if (initial) score = .82
    else if (anchor(x) && anchor(y) && editDistance(x, y) === 1 && jaroWinkler(x, y) >= .77) {
      score = Math.min(x.length, y.length) === 3 ? .82 : .88
    }
    return { i, j, score, initial, full: anchor(x) && anchor(y) }
  })).filter(pair => pair.score > 0).sort((a, b) => b.score - a.score)
  const sharedComponent = exactComponent || pairs.some(pair => pair.full && pair.score === .88 &&
    Math.min(left[pair.i].length, right[pair.j].length) >= 5 && jaroWinkler(left[pair.i], right[pair.j]) >= .88)
  const usedLeft = new Set<number>()
  const usedRight = new Set<number>()
  const joined = pairs.filter(pair => {
    if (usedLeft.has(pair.i) || usedRight.has(pair.j)) return false
    usedLeft.add(pair.i)
    usedRight.add(pair.j)
    return true
  })
  const coverage = joined.reduce((sum, pair) => sum + pair.score, 0) / Math.min(left.length, right.length)
  const difference = Math.abs(left.length - right.length)
  const fullComponents = new Set(joined.filter(pair => pair.full && !leftInitials[pair.i] && !rightInitials[pair.j])
    .map(pair => left[pair.i])).size
  const exactFull = joined.filter(pair => pair.full && pair.score === 1).length
  const coversShorter = joined.length === Math.min(left.length, right.length)
  const omission = difference > 0 && coversShorter && exactFull >= 2 && joined.every(pair => pair.score === 1)
  const initials = coversShorter && exactFull >= 1 && joined.some(pair => pair.initial)
  let convincing = false
  if (omission) {
    const [longer, used] = left.length > right.length ? [left, usedLeft] : [right, usedRight]
    const firstShared = Math.min(...used)
    const lastShared = Math.max(...used)
    // Missing interior components or standalone initials need no corroboration when two full components agree.
    convincing = longer.every((word, index) => used.has(index) || word.length === 1 || (index > firstShared && index < lastShared))
  }
  // Ignore repeats when comparing initials, but retain unmatched full name components.
  const unmatched = (parts: string[], abbreviations: (string | undefined)[], used: Set<number>) => {
    const letters = new Set<string>()
    const full: string[] = []
    parts.forEach((part, index) => {
      if (used.has(index)) return
      const initials = abbreviations[index] ?? (part.length === 1 ? part : '')
      if (initials) for (const letter of initials) letters.add(letter)
      else full.push(part)
    })
    return { letters, full }
  }
  const missingLeft = unmatched(left, leftInitials, usedLeft)
  const missingRight = unmatched(right, rightInitials, usedRight)
  const subset = (a: Set<string>, b: Set<string>) => [...a].every(letter => b.has(letter))
  const compatibleInitials = exactFull >= 1 && !missingLeft.full.length && !missingRight.full.length &&
    (subset(missingLeft.letters, missingRight.letters) || subset(missingRight.letters, missingLeft.letters)) &&
    (initials || missingLeft.letters.size > 0 || missingRight.letters.size > 0)
  if (compatibleInitials) convincing = true
  const singleWordSimilarity = left.length === 1 && right.length === 1 && Math.min(left[0].length, right[0].length) >= 5 &&
    joined.length === 1 ? jaroWinkler(left[0], right[0]) : 0
  const strong = convincing || omission || singleWordSimilarity >= .9 || (coversShorter && coverage >= .88 && difference <= 2 &&
    (joined.filter(pair => pair.full).length >= 2 || initials))
  const score = Math.round(Math.min(99, 100 * Math.max(
    singleWordSimilarity, coverage * (1 - Math.min(.25, difference * .04)),
    .72 * Math.max(jaroWinkler(sortedA, sortedB), jaroWinkler(left.join(' '), right.join(' '))),
  )))
  const variation = omission ? 'omission' : initials || compatibleInitials ? 'initials' : strong ? 'spelling' : undefined
  return { score, strong, convincing, variation, sharedComponent, fullComponents, match: strong || score >= 82 ? 'Fuzzy' : 'Different' }
}

export function nameSimilarity(name: string, variants: string[]) {
  const strength = (value: Candidate['name']) => value.convincing ? 2 : value.strong ? 1 : 0
  return variants.reduce<Candidate['name']>((best, variant) => {
    const next = compareName(name, variant)
    const preferred = strength(next) > strength(best) || (strength(next) === strength(best) && next.score > best.score) ? next : best
    return { ...preferred, sharedComponent: next.sharedComponent || best.sharedComponent }
  }, { score: 0, match: 'Missing', strong: false, convincing: false })
}

export const equality = (a: string, b: string): Comparison => !a || !b ? 'Missing' : a === b ? 'Exact' : 'Different'

export const commonAliases: Record<string, string> = {
  VJEC: 'Vimal Jyothi Engineering College',
  CET: 'College of Engineering Trivandrum',
  'CET TVM': 'College of Engineering Trivandrum',
  'GEC Thrissur': 'Government Engineering College Thrissur',
  MACE: 'Mar Athanasius College of Engineering',
  TKMCE: 'TKM College of Engineering',
}

export function collegeMatcher(colleges: string[], aliases: Record<string, string> = {}) {
  const normalized = [...new Set(colleges.map(words).filter(Boolean))]
  const acronym = (school: string, omitConnectives: boolean) => school.split(' ')
    .filter(part => !omitConnectives || !['of', 'and', 'the'].includes(part))
    .map(part => part.length <= 3 && part !== 'of' ? part : part[0]).join('')
  const byAcronym = new Map<string, Set<string>>()
  for (const college of normalized.filter(value => value.split(' ').length >= 3)) {
    for (const key of [acronym(college, true), acronym(college, false)]) {
      const set = byAcronym.get(key) ?? new Set<string>()
      set.add(college)
      byAcronym.set(key, set)
    }
  }
  const known = new Map(Object.entries(commonAliases).map(([a, b]) => [words(a), words(b)]))
  const custom = new Map(Object.entries(aliases).map(([a, b]) => [words(a), words(b)]))
  const ambiguous = (value: string) => {
    if (!value || custom.has(value)) return false
    const candidates = byAcronym.get(value.replaceAll(' ', ''))
    const target = known.get(value)
    return target ? Boolean(candidates && [...candidates].some(school => school !== target))
      : value.split(' ').length <= 2 && (candidates?.size ?? 0) > 1
  }
  const key = (name: string) => {
    const value = words(name)
    if (custom.has(value)) return custom.get(value)!
    const compact = value.replaceAll(' ', '')
    const abbreviation = byAcronym.get(compact)
    const target = known.get(value)
    if (target) {
      // A built-in abbreviation is ambiguous if another observed institution also uses it.
      if (abbreviation && [...abbreviation].some(school => school !== target)) return value
      return target
    }
    return value.split(' ').length <= 2 && abbreviation?.size === 1 ? [...abbreviation][0] : value
  }
  function compare(a: string, b: string): Comparison {
    const left = key(a)
    const right = key(b)
    if (!left || !right) return 'Missing'
    if (ambiguous(words(a)) || ambiguous(words(b))) return 'Ambiguous'
    if (left === right) return words(a) === words(b) ? 'Exact' : 'Fuzzy'
    if (Math.min(left.length, right.length) >= 12 && jaroWinkler(left, right) >= .94 &&
      editDistance(left, right) <= Math.min(3, Math.floor(Math.min(left.length, right.length) / 8))) return 'Fuzzy'
    return 'Different'
  }
  return { key, compare }
}
