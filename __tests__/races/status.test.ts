import { describe, expect, test } from 'vitest'
import { refreshStatus } from '@/lib/races/status'

// 한국시간 2026-12-17 00:23 = 2026-12-16T15:23Z
const run = (iso: string, ok: boolean | null, finished = true) => ({
  id: 1,
  startedAt: new Date(iso),
  finishedAt: finished ? new Date(iso) : null,
  ok,
  error: null,
})
const NOW = new Date('2026-12-16T16:00:00Z') // 한국시간 2026-12-17 01:00

describe('갱신 상태 표시', () => {
  test('마지막 갱신 시각은 마지막 성공 실행의 한국시간이다', () => {
    const ok = run('2026-12-16T15:23:00Z', true)
    expect(refreshStatus({ latest: ok, lastOk: ok, now: NOW })).toEqual({ updatedAt: '2026-12-17 00:23', banner: null })
  })

  test('아직 갱신한 적이 없으면 시각도 배너도 없다', () => {
    expect(refreshStatus({ latest: null, lastOk: null, now: NOW })).toEqual({ updatedAt: null, banner: null })
  })

  test('가장 최근 갱신이 실패했으면 실패 사실과 지금 보여주는 정보의 기준 시각을 알린다', () => {
    const lastOk = run('2026-12-15T15:41:00Z', true) // 한국 12-16 00:41
    const latest = run('2026-12-16T15:10:00Z', false) // 한국 12-17 00:10
    expect(refreshStatus({ latest, lastOk, now: NOW })).toEqual({
      updatedAt: '2026-12-16 00:41',
      banner:
        '오늘 자정 갱신에 실패했습니다. 2026-12-16 00:41 기준 정보를 보여주고 있어요. 접수 정보는 공식 홈페이지에서 한 번 더 확인해 주세요.',
    })
  })

  test('실패한 날이 오늘이 아니면 그 날짜를 적는다', () => {
    const lastOk = run('2026-12-13T15:41:00Z', true)
    const latest = run('2026-12-15T15:10:00Z', false) // 한국 12-16
    expect(refreshStatus({ latest, lastOk, now: NOW }).banner).toContain('12월 16일 자정 갱신에 실패했습니다.')
  })

  test('성공한 갱신이 한 번도 없이 실패했으면 그 사실을 알린다', () => {
    const latest = run('2026-12-16T15:10:00Z', false)
    expect(refreshStatus({ latest, lastOk: null, now: NOW }).banner).toContain('아직 성공한 갱신이 없어요.')
  })

  test('끝나지 않은 채 10분이 넘은 실행은 실패로 본다', () => {
    const lastOk = run('2026-12-15T15:41:00Z', true)
    const stuck = run('2026-12-16T15:10:00Z', null, false)
    expect(refreshStatus({ latest: stuck, lastOk, now: NOW }).banner).toContain('실패했습니다')
  })

  test('지금 도는 중인 실행(10분 이내)은 배너를 만들지 않는다', () => {
    const lastOk = run('2026-12-15T15:41:00Z', true)
    const running = run('2026-12-16T15:55:00Z', null, false)
    expect(refreshStatus({ latest: running, lastOk, now: NOW }).banner).toBeNull()
  })
})
