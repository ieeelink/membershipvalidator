const numbers = new Intl.NumberFormat('en-IN')
export const count = (value: number) => numbers.format(value)
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', {
  dateStyle: 'medium', timeStyle: 'short',
})
