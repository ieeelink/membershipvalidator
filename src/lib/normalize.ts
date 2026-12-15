export const clean = (value: string) => value.replace(/\u00a0/g, ' ').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim()
export const fold = (value: string) => clean(value).normalize('NFKC').toLowerCase()
export const header = (value: string) => fold(value).replace(/\s+/g, ' ')
export const present = (value: string) => {
  const text = clean(value).normalize('NFKC')
  return /^(?:[+–—-]+|n\s*\/\s*a|na|null|none|not applicable)$/i.test(text) ? '' : text
}
export const words = (value: string) => present(value).toLowerCase().normalize('NFD')
  .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
export const emailKey = (value: string) => {
  const text = clean(value).normalize('NFC').toLowerCase()
  return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(text) ? text : ''
}

export function membershipId(value: string) {
  const text = present(value)
  const id = /^\d{1,3}(?:[, ]\d{3})+(?:\.0+)?$/.test(text) ? text.replace(/[, ]/g, '') : text
  const decimal = /^(\d+)\.0+$/.exec(id)
  if (decimal) return decimal[1]
  const sci = /^(0|[1-9]\d*)(?:\.(\d+))?[eE]\+?(\d{1,2})$/.exec(id)
  if (!sci) return id
  const digits = sci[1] + (sci[2] ?? '')
  const point = sci[1].length + Number(sci[3])
  if (point > 24 || /[1-9]/.test(digits.slice(point))) return id
  return digits.padEnd(point, '0').slice(0, point)
}

export function phoneKey(value: string) {
  const text = present(value)
  if (!/^\+?[\d\s().-]+$/.test(text)) return ''
  const digits = text.replace(/\D/g, '')
  const international = text.startsWith('+') || digits.startsWith('00')
  const number = !text.startsWith('+') && international ? digits.slice(2) : digits
  const indian = international ? /^91([1-9]\d{9})$/.exec(number)?.[1]
    : /^(?:0|91)?([1-9]\d{9})$/.exec(number)?.[1]
  if (number.startsWith('91') && number.length === 12 && /^0{10}$/.test(number.slice(2))) return ''
  const normalized = indian ?? number
  if (!/^\d{7,15}$/.test(normalized) || /^(\d)\1+$/.test(normalized)) return ''
  return international && !indian ? '+' + normalized : normalized
}

export function memberTicket(value: string) {
  return /^(?:(?:yess(?: 20\d{2})?) )?(?:ieee (?:student )?(?:member|members|membership)(?: (?:ticket|registration|pass))?|(?:student )?member(?:s)? ieee(?: (?:ticket|registration|pass))?)$/.test(words(value))
}

export const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))
