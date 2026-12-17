import { beforeEach, describe, expect, it } from 'vitest'
import { unlockToken } from '@/lib/auth'
import { createStore, type RaceStore } from '@/lib/races/store'
import { createRouteStore, type RouteStore } from '@/lib/map/store'
import { deleteRouteFor, getRouteFor, listRoutesFor, saveRouteFor, sharedRoute, unlockFor } from '@/lib/map/service'
import { isShareId } from '@/lib/map/route-data'
import { createTestDb } from '../helpers/testdb'

const PW = 'correct horse battery'
const cookie = unlockToken(PW)

const payload = (over: Record<string, unknown> = {}) => ({
  name: '여의도–반포',
  route: { start: [126.934, 37.526], mids: [], end: { p: [126.9965, 37.512], mode: 'path' } },
  segs: [{ mode: 'path', pts: [[126.934, 37.526], [126.96, 37.52], [126.9965, 37.512]] }],
  ...over,
})

let routes: RouteStore
let log: RaceStore
beforeEach(async () => {
  const db = await createTestDb()
  routes = createRouteStore(db)
  log = createStore(db)
})

const save = (extra: Record<string, unknown> = {}, p: unknown = payload()) =>
  saveRouteFor({ routes, log, expectedPassword: PW, password: PW, payload: p, ...extra })

describe('경로 저장', () => {
  it('비밀번호가 맞으면 저장하고, 저장한 번호는 공유 링크에 쓰는 형식이다', async () => {
    const r = await save()
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(isShareId(r.id)).toBe(true)
      expect(r.overwritten).toBe(false)
      const stored = await routes.getRoute(r.id)
      expect(stored?.name).toBe('여의도–반포')
      expect(stored?.distanceM).toBeGreaterThan(5000)
      expect(stored?.loop).toBe(false)
    }
  })

  it('비밀번호가 틀리면 저장하지 않고 이유를 알린다', async () => {
    const r = await save({ password: 'nope' })
    expect(r).toMatchObject({ ok: false, reason: 'password', message: '비밀번호가 맞지 않아요.' })
    expect(await routes.listRoutes()).toHaveLength(0)
  })

  it('이 브라우저에서 이미 비밀번호를 넣었으면(쿠키) 비밀번호 없이 저장한다', async () => {
    const r = await save({ password: undefined, cookieToken: cookie })
    expect(r.ok).toBe(true)
  })

  it('이름이 비어 있으면 저장하지 않고, 비밀번호 실패로 세지 않는다', async () => {
    const r = await save({}, payload({ name: ' ' }))
    expect(r).toMatchObject({ ok: false, reason: 'invalid', message: '경로 이름을 입력하세요.' })
    expect(await log.countPasswordFailures(new Date(0))).toBe(0)
  })

  it('덮어쓰면 번호(공유 링크)는 그대로이고 내용만 바뀐다', async () => {
    const first = await save()
    if (!first.ok) throw new Error('save failed')
    const r = await save({}, payload({ name: '고친 경로', overwriteId: first.id }))
    expect(r).toMatchObject({ ok: true, id: first.id, overwritten: true })
    expect(await routes.listRoutes()).toHaveLength(1)
    expect((await sharedRoute(routes, first.id))?.name).toBe('고친 경로')
  })

  it('덮어쓸 경로가 그 사이 삭제됐으면 새 경로로 저장하고 알린다', async () => {
    const first = await save()
    if (!first.ok) throw new Error('save failed')
    await routes.deleteRoute(first.id)
    const r = await save({}, payload({ overwriteId: first.id }))
    expect(r.ok && r.overwritten).toBe(false)
    expect(r.ok && r.id).not.toBe(first.id)
    expect(r.ok && r.notice).toBe('불러온 경로가 삭제돼 새 경로로 저장했어요.')
  })

  it('불러온 경로를 새 경로로 저장하면 다른 번호가 생긴다', async () => {
    const first = await save()
    const second = await save({}, payload({ name: '복사본' }))
    expect(first.ok && second.ok && first.id !== second.id).toBe(true)
    expect(await routes.listRoutes()).toHaveLength(2)
  })
})

describe('내 경로', () => {
  it('비밀번호를 한 번 넣은 브라우저(쿠키)만 목록을 본다', async () => {
    await save()
    expect(await listRoutesFor({ routes, expectedPassword: PW })).toBeNull()
    expect(await listRoutesFor({ routes, expectedPassword: PW, cookieToken: 'x' })).toBeNull()
    const list = await listRoutesFor({ routes, expectedPassword: PW, cookieToken: cookie })
    expect(list).toHaveLength(1)
    expect(list?.[0]).toMatchObject({ name: '여의도–반포', loop: false })
    expect(list?.[0].thumb).toMatch(/^M/)
  })

  it('목록은 최근에 저장한 경로가 먼저다', async () => {
    await save({ now: new Date('2026-12-01') }, payload({ name: '먼저' }))
    await new Promise((r) => setTimeout(r, 5))
    await save({}, payload({ name: '나중' }))
    const list = await listRoutesFor({ routes, expectedPassword: PW, cookieToken: cookie })
    expect(list?.map((x) => x.name)).toEqual(['나중', '먼저'])
  })

  it('불러오기는 저장한 경로선을 그대로 돌려준다 (다시 계산하지 않는다)', async () => {
    const r = await save()
    if (!r.ok) throw new Error('save failed')
    const got = await getRouteFor({ routes, expectedPassword: PW, cookieToken: cookie, id: r.id })
    expect(got).not.toBe('locked')
    expect(got && got !== 'locked' && got.segs).toEqual(payload().segs)
    expect(await getRouteFor({ routes, expectedPassword: PW, id: r.id })).toBe('locked')
    expect(await getRouteFor({ routes, expectedPassword: PW, cookieToken: cookie, id: 'bad' })).toBeNull()
  })

  it('삭제는 비밀번호를 넣은 브라우저만 할 수 있고, 지운 뒤에는 공유 링크도 열리지 않는다', async () => {
    const r = await save()
    if (!r.ok) throw new Error('save failed')
    expect(await deleteRouteFor({ routes, expectedPassword: PW, id: r.id })).toBe('locked')
    expect(await sharedRoute(routes, r.id)).not.toBeNull()
    expect(await deleteRouteFor({ routes, expectedPassword: PW, cookieToken: cookie, id: r.id })).toBe('deleted')
    expect(await sharedRoute(routes, r.id)).toBeNull()
    expect(await deleteRouteFor({ routes, expectedPassword: PW, cookieToken: cookie, id: r.id })).toBe('not-found')
  })
})

describe('공유', () => {
  it('비밀번호 없이 번호만으로 그린 그대로의 경로를 본다', async () => {
    const r = await save({}, payload())
    if (!r.ok) throw new Error('save failed')
    const s = await sharedRoute(routes, r.id)
    expect(s).toMatchObject({ name: '여의도–반포', loop: false })
    expect(s?.route.end?.p).toEqual([126.9965, 37.512])
    expect(s?.segs).toEqual(payload().segs)
  })

  it('번호를 몇 글자 바꾸거나 형식이 다르면 열리지 않는다', async () => {
    const r = await save()
    if (!r.ok) throw new Error('save failed')
    const changed = r.id.slice(0, -1) + (r.id.endsWith('A') ? 'B' : 'A')
    expect(await sharedRoute(routes, changed)).toBeNull()
    expect(await sharedRoute(routes, 'short')).toBeNull()
    expect(await sharedRoute(routes, undefined)).toBeNull()
  })
})

describe('비밀번호 입력', () => {
  it('맞는 비밀번호는 열고, 틀리면 알린다', async () => {
    expect(await unlockFor({ log, expectedPassword: PW, password: PW })).toEqual({ ok: true })
    expect(await unlockFor({ log, expectedPassword: PW, password: 'x' })).toMatchObject({ ok: false, reason: 'password' })
  })

  it('관심 대회와 같은 잠금을 쓴다: 5번 틀리면 맞는 비밀번호도 잠긴다', async () => {
    for (let i = 0; i < 5; i++) await unlockFor({ log, expectedPassword: PW, password: 'bad' + i })
    expect(await unlockFor({ log, expectedPassword: PW, password: PW })).toMatchObject({ ok: false, reason: 'locked' })
    // 저장 창에서도 같은 잠금이 적용된다
    expect(await save()).toMatchObject({ ok: false, reason: 'locked' })
    // 이미 비밀번호를 넣은 브라우저는 잠금과 무관하다
    expect(await save({ password: undefined, cookieToken: cookie })).toMatchObject({ ok: true })
  })
})
