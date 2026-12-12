export const clean = (value: string) => value.replace(/\u00a0/g, ' ').trim()
export const fold = (value: string) => clean(value).normalize('NFKC').toLowerCase()
export const header = (value: string) => fold(value).replace(/\s+/g, ' ')
export const words = (value: string) => fold(value).normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const emailKey = (value: string) => clean(value).toLowerCase()

export function membershipId(value: string) {
  const id = clean(value)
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
  const text = clean(value)
  if (!/^\+?[\d\s().-]+$/.test(text)) return ''
  const digits = text.replace(/\D/g, '')
  if (/^(?:0091|91|0)(\d)\1{9}$/.test(digits)) return ''
  const indianMobile = /^(?:0091|91|0)[6-9]\d{9}$/.test(digits) && (!text.startsWith('+') || digits.startsWith('91'))
  const normalized = indianMobile ? digits.slice(-10) : digits
  return /^\d{7,15}$/.test(normalized) && !/^(\d)\1+$/.test(normalized) ? normalized : ''
}

export function memberTicket(value: string) {
  return /^(?:(?:yess(?: 20\d{2})?) )?(?:ieee (?:student )?(?:member|members|membership)(?: (?:ticket|registration|pass))?|(?:student )?member(?:s)? ieee(?: (?:ticket|registration|pass))?)$/.test(words(value))
}

export const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))
