import { parseRegistrations, readWorkbook } from './parse'
import { buildReviewMemory } from './review-memory'
import { validate } from './validate'
import type { Config, Member, Registration } from './types'

export type Job =
  | { kind: 'csv'; file: File }
  | { kind: 'workbook'; file: File }
  | { kind: 'sheet'; file: File; sheet: string }
  | { kind: 'validate'; rows: Registration[]; members: Member[]; config: Config }

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    switch (data.kind) {
      case 'csv':
        self.postMessage({ kind: 'csv', data: parseRegistrations(await data.file.text()) })
        break
      case 'workbook': {
        const book = await readWorkbook(await data.file.arrayBuffer())
        let master
        let error
        try { master = book.extract(book.sheets[0]) } catch (issue) { error = (issue as Error).message }
        self.postMessage({ kind: 'workbook', sheets: book.sheets, master, error })
        break
      }
      case 'sheet': {
        const book = await readWorkbook(await data.file.arrayBuffer())
        self.postMessage({ kind: 'sheet', master: book.extract(data.sheet) })
        break
      }
      case 'validate': {
        const results = validate(data.rows, data.members, data.config, done => self.postMessage({ kind: 'progress', done }))
        const memory = await buildReviewMemory(data.rows, data.members, results, data.config).catch(() => undefined)
        self.postMessage({ kind: 'validate', results, memory })
        break
      }
    }
  } catch (issue) {
    self.postMessage({ kind: 'error', error: issue instanceof Error ? issue.message : 'Processing failed.' })
  }
}
