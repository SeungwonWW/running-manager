export type Period = {
  /** 마라톤온라인에 적힌 접수기간 원문(앞뒤 공백 제거, 연속 공백은 하나로). */
  raw: string
  kind: 'empty' | 'valid' | 'invalid'
  /** kind가 valid일 때만 있다. YYYY-MM-DD. */
  start?: string
  end?: string
}
export type RegistrationStatus = 'none' | 'check' | 'before' | 'open' | 'closed'

const RANGE = /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*~\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/

function toIso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return date.toISOString().slice(0, 10)
}

export function normalizeRaw(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim()
}

export function parsePeriod(rawInput: string): Period {
  const raw = normalizeRaw(rawInput)
  if (!raw) return { raw, kind: 'empty' }
  const m = RANGE.exec(raw)
  if (!m) return { raw, kind: 'invalid' }
  const n = m.slice(1).map(Number)
  const start = toIso(n[0], n[1], n[2])
  const end = toIso(n[3], n[4], n[5])
  if (!start || !end || start > end) return { raw, kind: 'invalid' }
  return { raw, kind: 'valid', start, end }
}

export function registrationStatus(period: Period, today: string): RegistrationStatus {
  if (period.kind === 'empty') return 'none'
  if (period.kind === 'invalid') return 'check'
  if (today < period.start!) return 'before'
  if (today <= period.end!) return 'open'
  return 'closed'
}

export function formatPeriod(period: Period): string {
  return period.kind === 'valid' ? `${period.start} ~ ${period.end}` : period.raw
}

export const STATUS_LABEL: Record<RegistrationStatus, string> = {
  none: '접수 정보 없음',
  check: '날짜 확인 필요',
  before: '접수 전',
  open: '접수중',
  closed: '접수 마감',
}
