import { kstDate, kstDateTime } from '@/lib/kst'
import type { RunSummary } from './store'

const STUCK_MS = 10 * 60 * 1000

export function refreshStatus(input: {
  latest: RunSummary | null
  lastOk: RunSummary | null
  now: Date
}): { updatedAt: string | null; banner: string | null } {
  const { latest, lastOk, now } = input
  const updatedAt = lastOk?.finishedAt ? kstDateTime(lastOk.finishedAt) : null
  if (!latest) return { updatedAt, banner: null }

  const failed = latest.ok === false || (latest.ok === null && now.getTime() - latest.startedAt.getTime() > STUCK_MS)
  if (!failed) return { updatedAt, banner: null }

  const day = kstDate(latest.startedAt)
  const when = day === kstDate(now) ? '오늘' : `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`
  const basis = updatedAt ? `${updatedAt} 기준 정보를 보여주고 있어요.` : '아직 성공한 갱신이 없어요.'
  return {
    updatedAt,
    banner: `${when} 자정 갱신에 실패했습니다. ${basis} 접수 정보는 공식 홈페이지에서 한 번 더 확인해 주세요.`,
  }
}
