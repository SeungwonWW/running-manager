import { beforeEach, describe, expect, test } from 'vitest'
import { eq } from 'drizzle-orm'
import { alertLog } from '@/lib/db/schema'
import { createStore, type RaceStore } from '@/lib/races/store'
import type { RaceSnapshot } from '@/lib/races/alerts'
import { createTestDb } from '../helpers/testdb'

const race = (no: number, over: Partial<RaceSnapshot> = {}): RaceSnapshot => ({
  no,
  name: `대회 ${no}`,
  date: '2027-03-01',
  region: '서울',
  place: '여의도',
  kinds: ['하프', '10km'],
  registrationRaw: '',
  homepage: 'http://example.kr',
  courseUrl: null,
  ...over,
})

let db: Awaited<ReturnType<typeof createTestDb>>
let store: RaceStore
beforeEach(async () => {
  db = await createTestDb()
  store = createStore(db)
})

describe('대회 저장', () => {
  test('저장한 대회를 그대로 읽고, 같은 번호는 새 값으로 바꾼다', async () => {
    await store.saveRaces([race(1), race(2)], [1, 2])
    await store.saveRaces([race(1, { registrationRaw: '2027년1월1일~2027년1월2일', courseUrl: 'http://example.kr/c' })], [1, 2])
    const rows = (await store.listRaces()).sort((a, b) => a.no - b.no)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual(race(1, { registrationRaw: '2027년1월1일~2027년1월2일', courseUrl: 'http://example.kr/c' }))
    expect(rows[1]).toEqual(race(2))
  })

  test('keepNos에 없는 대회는 지운다', async () => {
    await store.saveRaces([race(1), race(2)], [1, 2])
    await store.saveRaces([], [2])
    expect((await store.listRaces()).map((r) => r.no)).toEqual([2])
  })
})

describe('관심 대회', () => {
  test('추가하면 고른 날과 함께 보이고, 해제하면 사라진다', async () => {
    await store.addFavorite(1, '2026-12-17')
    await store.addFavorite(1, '2026-12-18') // 이미 있으면 처음 값을 유지한다
    expect(await store.listFavorites()).toEqual([{ raceNo: 1, addedOn: '2026-12-17' }])
    await store.removeFavorite(1)
    await store.removeFavorite(1)
    expect(await store.listFavorites()).toEqual([])
  })
})

describe('알림 기록', () => {
  test('같은 대회·종류·내용은 한 번만 차지한다', async () => {
    expect(await store.claimAlert(1, 'start', '2027-01-25')).toBe(true)
    expect(await store.claimAlert(1, 'start', '2027-01-25')).toBe(false)
    expect(await store.claimAlert(1, 'start', '2027-02-01')).toBe(true)
    expect(await store.claimAlert(2, 'start', '2027-01-25')).toBe(true)
  })

  test('발송에 실패해 돌려놓으면 다시 차지할 수 있다', async () => {
    await store.claimAlert(1, 'reveal', 'k')
    await store.releaseAlert(1, 'reveal', 'k')
    expect(await store.claimAlert(1, 'reveal', 'k')).toBe(true)
  })

  test('차지만 하고 10분 넘게 보내지 못한 기록은 다시 차지할 수 있다', async () => {
    await store.claimAlert(1, 'start', 'k')
    await db.update(alertLog).set({ claimedAt: new Date(Date.now() - 11 * 60 * 1000) }).where(eq(alertLog.raceNo, 1))
    expect(await store.claimAlert(1, 'start', 'k')).toBe(true)
  })

  test('이미 보낸 기록은 오래돼도 다시 차지할 수 없다', async () => {
    await store.claimAlert(1, 'start', 'k')
    await store.markAlertSent(1, 'start', 'k')
    await db.update(alertLog).set({ claimedAt: new Date(Date.now() - 60 * 60 * 1000) }).where(eq(alertLog.raceNo, 1))
    expect(await store.claimAlert(1, 'start', 'k')).toBe(false)
  })

  test('발송하면 보낸 시각이 남는다', async () => {
    await store.claimAlert(1, 'reveal', 'k')
    await store.markAlertSent(1, 'reveal', 'k')
    const [row] = await db.select().from(alertLog).where(eq(alertLog.raceNo, 1))
    expect(row.sentAt).toBeInstanceOf(Date)
  })
})

describe('비밀번호 실패 기록', () => {
  test('기준 시각 이후의 실패만 센다', async () => {
    const t = (min: number) => new Date(Date.UTC(2026, 11, 17, 0, min))
    await store.recordPasswordFailure(t(0))
    await store.recordPasswordFailure(t(10))
    await store.recordPasswordFailure(t(20))
    expect(await store.countPasswordFailures(t(5))).toBe(2)
    expect(await store.countPasswordFailures(t(-1))).toBe(3)
    expect(await store.countPasswordFailures(t(0))).toBe(2) // 기준 시각 정각의 실패는 만료로 본다
  })

  test('지우면 0이 된다', async () => {
    await store.recordPasswordFailure(new Date())
    await store.clearPasswordFailures()
    expect(await store.countPasswordFailures(new Date(0))).toBe(0)
  })
})

describe('갱신 실행 기록', () => {
  test('가장 최근 실행과 마지막 성공 실행을 구분해 돌려준다', async () => {
    const t = (h: number) => new Date(Date.UTC(2026, 11, 17, h))
    const a = await store.startRun(t(0))
    await store.finishRun(a, t(1), { ok: true, raceCount: 5 })
    const b = await store.startRun(t(2))
    await store.finishRun(b, t(3), { ok: false, error: '목록을 읽지 못했어요' })
    const { latest, lastOk } = await store.latestRuns()
    expect(latest?.id).toBe(b)
    expect(latest?.ok).toBe(false)
    expect(latest?.error).toBe('목록을 읽지 못했어요')
    expect(lastOk?.id).toBe(a)
    expect(lastOk?.finishedAt?.toISOString()).toBe(t(1).toISOString())
  })

  test('실행 기록이 없으면 둘 다 null이다', async () => {
    expect(await store.latestRuns()).toEqual({ latest: null, lastOk: null })
  })
})
