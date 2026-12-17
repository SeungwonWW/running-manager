import { beforeEach, describe, expect, test } from 'vitest'
import { unlockToken } from '@/lib/auth'
import { changeFavorite } from '@/lib/races/favorites'
import { createStore, type RaceStore } from '@/lib/races/store'
import type { RaceSnapshot } from '@/lib/races/alerts'
import { createTestDb } from '../helpers/testdb'

const PW = 'correct horse battery'
const TODAY = '2026-12-17'
const race = (no: number, registrationRaw: string): RaceSnapshot => ({
  no,
  name: `대회 ${no}`,
  date: '2027-05-16',
  region: '서울',
  place: '잠실',
  kinds: ['풀'],
  registrationRaw,
  homepage: null,
  courseUrl: null,
})

let store: RaceStore
beforeEach(async () => {
  store = createStore(await createTestDb())
  await store.saveRaces(
    [
      race(1, ''), // 접수 정보 없음
      race(2, '2027년1월18일~2027년2월22일'), // 접수 전
      race(3, '2026년9월17일~2027년2월30일'), // 날짜 확인 필요
      race(4, '2026년12월1일~2026년12월31일'), // 접수중
      race(5, '2026년10월1일~2026년11월1일'), // 접수 마감
    ],
    [1, 2, 3, 4, 5],
  )
})

const add = (raceNo: number, extra: Partial<Parameters<typeof changeFavorite>[0]> = {}) =>
  changeFavorite({ store, expectedPassword: PW, password: PW, raceNo, add: true, today: TODAY, ...extra })

describe('관심 대회 추가·해제', () => {
  test('맞는 비밀번호로 추가하면 저장되고 고른 날이 남는다', async () => {
    const result = await add(1)
    expect(result).toMatchObject({ ok: true, favorite: true })
    expect(await store.listFavorites()).toEqual([{ raceNo: 1, addedOn: TODAY }])
  })

  test('틀린 비밀번호면 아무것도 바뀌지 않고 이유를 알려준다', async () => {
    const result = await add(1, { password: 'wrong' })
    expect(result).toEqual({ ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' })
    expect(await store.listFavorites()).toEqual([])
  })

  test('비밀번호도 표시도 없으면 바뀌지 않는다', async () => {
    expect(await add(1, { password: undefined })).toMatchObject({ ok: false, reason: 'password' })
    expect(await store.listFavorites()).toEqual([])
  })

  test('이 브라우저에서 이미 비밀번호를 넣었다면(표시가 맞으면) 다시 묻지 않는다', async () => {
    const result = await add(1, { password: undefined, cookieToken: unlockToken(PW) })
    expect(result).toMatchObject({ ok: true, favorite: true })
  })

  test('비밀번호가 바뀐 뒤에는 이전 표시가 통하지 않는다', async () => {
    const result = await add(1, { password: undefined, cookieToken: unlockToken('old-password') })
    expect(result).toMatchObject({ ok: false, reason: 'password' })
  })

  test('해제하면 저장소에서 빠진다', async () => {
    await add(1)
    const result = await changeFavorite({ store, expectedPassword: PW, password: PW, raceNo: 1, add: false, today: TODAY })
    expect(result).toMatchObject({ ok: true, favorite: false })
    expect(await store.listFavorites()).toEqual([])
  })

  test('목록에 없는 대회는 추가할 수 없다', async () => {
    expect(await add(999)).toMatchObject({ ok: false, reason: 'not-found' })
  })

  test('해제할 때도 비밀번호를 확인한다', async () => {
    await add(1)
    const result = await changeFavorite({ store, expectedPassword: PW, password: 'wrong', raceNo: 1, add: false, today: TODAY })
    expect(result).toMatchObject({ ok: false, reason: 'password' })
    expect(await store.listFavorites()).toHaveLength(1)
  })
})

describe('추가·해제 직후 안내', () => {
  const notice = async (raceNo: number) => {
    const r = await add(raceNo)
    return r.ok ? r.notice : r.message
  }

  test('접수 정보 없음: 공개되면 텔레그램으로 알린다', async () => {
    expect(await notice(1)).toBe('추가했어요. 접수 정보가 공개되면 텔레그램으로 알려드릴게요.')
  })
  test('접수 전: 접수 시작일 자정에 알린다', async () => {
    expect(await notice(2)).toBe('추가했어요. 접수 시작일(2027-01-18) 자정에 알려드릴게요.')
  })
  test('날짜 확인 필요: 시작일 알림을 보낼 수 없다', async () => {
    expect(await notice(3)).toBe('추가했어요. 날짜를 확인할 수 없어 접수 시작일 알림은 보낼 수 없어요.')
  })
  test('접수중·접수 마감: 보낼 알림이 없다', async () => {
    const none = '추가했어요. 이미 접수가 시작됐거나 끝나서 보낼 알림이 없어요.'
    expect(await notice(4)).toBe(none)
    expect(await notice(5)).toBe(none)
  })
  test('해제: 더 이상 알림을 보내지 않는다', async () => {
    await add(1)
    const r = await changeFavorite({ store, expectedPassword: PW, password: PW, raceNo: 1, add: false, today: TODAY })
    expect(r).toMatchObject({ notice: '관심 대회에서 해제했어요. 더 이상 알림을 보내지 않아요.' })
  })
})
