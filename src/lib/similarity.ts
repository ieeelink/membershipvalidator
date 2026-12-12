import { words } from './normalize'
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
const anchor = (word: string) => /^\p{L}{3,}$/u.test(word)

function compareName(a: string, b: string): Candidate['name'] {
  const left = tokens(a)
  const right = tokens(b)
  if (!left.length || !right.length) return { score: 0, match: 'Missing', strong: false, convincing: false }
  const full = Math.min(left.filter(anchor).length, right.filter(anchor).length)
  const sortedA = left.toSorted().join(' ')
  const sortedB = right.toSorted().join(' ')
  if (sortedA === sortedB) {
    const convincing = full >= 2 || (full === 1 && left.length >= 3 && left.filter(word => word.length === 1).length >= 2)
    const compatibleInitial = !convincing && full === 1 && left.some(word => word.length === 1)
    return {
      score: 100, match: 'Exact', strong: convincing || compatibleInitial, convincing,
      exactFull: new Set(left.filter(anchor)).size >= 2 ? true : undefined,
      variation: compatibleInitial ? 'initials' : left.join(' ') === right.join(' ') ? undefined : 'reordered',
    }
  }
  if (left.join('') === right.join('') && Math.max(left.filter(anchor).length, right.filter(anchor).length) >= 2) {
    return { score: 97, match: 'Fuzzy', strong: true, convincing: true, variation: 'joined' }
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
  if (initials && exactFull >= 2) convincing = true
  const strong = convincing || omission || (coversShorter && coverage >= .88 && difference <= 2 &&
    (joined.filter(pair => pair.full).length >= 2 || initials))
  const score = Math.round(Math.min(99, 100 * Math.max(
    coverage * (1 - Math.min(.25, difference * .04)),
    .72 * Math.max(jaroWinkler(sortedA, sortedB), jaroWinkler(left.join(' '), right.join(' '))),
  )))
  const variation = omission ? 'omission' : initials ? 'initials' : strong ? 'spelling' : undefined
  return { score, strong, convincing, variation, match: strong || score >= 82 ? 'Fuzzy' : 'Different' }
}

export function nameSimilarity(name: string, variants: string[]) {
  const strength = (value: Candidate['name']) => value.convincing ? 2 : value.strong ? 1 : 0
  return variants.reduce<Candidate['name']>((best, variant) => {
    const next = compareName(name, variant)
    return strength(next) > strength(best) || (strength(next) === strength(best) && next.score > best.score) ? next : best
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
    if (left === right) return words(a) === words(b) ? 'Exact' : 'Fuzzy'
    if (Math.min(left.length, right.length) >= 12 && jaroWinkler(left, right) >= .94 &&
      editDistance(left, right) <= Math.min(3, Math.floor(Math.min(left.length, right.length) / 8))) return 'Fuzzy'
    return 'Different'
  }
  return { key, compare }
}
