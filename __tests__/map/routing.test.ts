import { describe, expect, it, vi } from 'vitest'
import { createClientRouter, createOsmRouter, parseLngLat } from '@/lib/map/routing'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

const osrmOk = {
  code: 'Ok',
  routes: [{ geometry: { coordinates: [[127, 37.5], [127.001, 37.501], [127.002, 37.502]] } }],
  waypoints: [{ location: [127, 37.5] }, { location: [127.002, 37.502] }],
}

describe('OSM 도보 경로 서버 호출', () => {
  it('두 점 사이 도보 경로선과 길에 붙은 두 점을 돌려준다', async () => {
    const fetchFn = vi.fn(async () => json(osrmOk))
    const router = createOsmRouter({ fetchFn: fetchFn as unknown as typeof fetch, userAgent: 'running-manager/test', minIntervalMs: 0 })
    const r = await router.route([127, 37.5], [127.0021, 37.5021])
    expect(r).toEqual({ pts: [[127, 37.5], [127.001, 37.501], [127.002, 37.502]], from: [127, 37.5], to: [127.002, 37.502] })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://routing.openstreetmap.de/routed-foot/route/v1/foot/127,37.5;127.0021,37.5021?overview=full&geometries=geojson&steps=false')
    expect((init.headers as Record<string, string>)['user-agent']).toBe('running-manager/test')
  })

  it('길이 이어지지 않으면 null이다', async () => {
    const router = createOsmRouter({ fetchFn: (async () => json({ code: 'NoRoute' })) as unknown as typeof fetch, userAgent: 'x', minIntervalMs: 0 })
    expect(await router.route([127, 37.5], [128, 38])).toBeNull()
  })

  it('서버 오류나 한도 초과는 던진다', async () => {
    const router = createOsmRouter({ fetchFn: (async () => json({}, 429)) as unknown as typeof fetch, userAgent: 'x', minIntervalMs: 0 })
    await expect(router.route([127, 37.5], [127.1, 37.5])).rejects.toThrow()
  })

  it('가장 가까운 길 위의 점과 거리를 돌려준다', async () => {
    const fetchFn = vi.fn(async () => json({ code: 'Ok', waypoints: [{ location: [127.0001, 37.5001], distance: 14.2 }] }))
    const router = createOsmRouter({ fetchFn: fetchFn as unknown as typeof fetch, userAgent: 'x', minIntervalMs: 0 })
    expect(await router.nearest([127, 37.5])).toEqual({ p: [127.0001, 37.5001], distanceM: 14.2 })
    expect((fetchFn.mock.calls[0] as unknown as [string])[0]).toBe('https://routing.openstreetmap.de/routed-foot/nearest/v1/foot/127,37.5?number=1')
  })

  it('대기 중인 요청이 너무 많으면 더 받지 않고 던진다', async () => {
    const fetchFn = vi.fn(async () => json(osrmOk))
    const router = createOsmRouter({ fetchFn: fetchFn as unknown as typeof fetch, userAgent: 'x', minIntervalMs: 0, maxPending: 2 })
    const calls = [1, 2, 3].map((i) => router.route([127, 37.5], [127 + i / 10, 37.5]).then(() => 'ok', () => 'full'))
    expect(await Promise.all(calls)).toEqual(['ok', 'ok', 'full'])
  })

  it('요청은 최소 간격을 두고 한 번에 하나씩 보낸다 (서버 이용 조건: 초당 1회)', async () => {
    let t = 0
    const sleeps: number[] = []
    const fetchFn = vi.fn(async () => json(osrmOk))
    const router = createOsmRouter({
      fetchFn: fetchFn as unknown as typeof fetch,
      userAgent: 'x',
      minIntervalMs: 1100,
      now: () => t,
      sleep: async (ms) => {
        sleeps.push(ms)
        t += ms
      },
    })
    await Promise.all([router.route([127, 37.5], [127.1, 37.5]), router.route([127, 37.5], [127.2, 37.5]), router.route([127, 37.5], [127.3, 37.5])])
    expect(fetchFn).toHaveBeenCalledTimes(3)
    expect(sleeps).toEqual([1100, 1100])
  })
})

describe('좌표 파라미터', () => {
  it('경도,위도만 받고 범위를 벗어나면 거부한다', () => {
    expect(parseLngLat('127.01,37.5')).toEqual([127.01, 37.5])
    expect(parseLngLat('127.01')).toBeNull()
    expect(parseLngLat('a,b')).toBeNull()
    expect(parseLngLat('200,37')).toBeNull()
    expect(parseLngLat('127,95')).toBeNull()
    expect(parseLngLat(null)).toBeNull()
    expect(parseLngLat('127,37,5')).toBeNull()
  })
})

describe('브라우저용 경로 호출', () => {
  it('서버 경유 경로를 받고, 404는 길 없음(null)으로 다룬다', async () => {
    const fetchFn = vi.fn(async (u: string) => (u.includes('/route?') ? json({ pts: [[1, 2]], from: [1, 2], to: [1, 2] }) : json({ p: [127, 37], distanceM: 3 })))
    const c = createClientRouter(fetchFn as unknown as typeof fetch)
    expect(await c.route([127, 37.5], [127.1, 37.5])).toEqual({ pts: [[1, 2]], from: [1, 2], to: [1, 2] })
    expect(fetchFn.mock.calls[0][0]).toBe('/api/map/route?from=127,37.5&to=127.1,37.5')
    expect(await c.nearest([127, 37.5])).toEqual({ p: [127, 37], distanceM: 3 })
    const none = createClientRouter((async () => json({ error: 'no-path' }, 404)) as unknown as typeof fetch)
    expect(await none.route([127, 37.5], [127.1, 37.5])).toBeNull()
    expect(await none.nearest([127, 37.5])).toBeNull()
  })

  it('서버가 쓸 수 없는 상태면 던진다', async () => {
    const c = createClientRouter((async () => json({ error: 'unavailable' }, 503)) as unknown as typeof fetch)
    await expect(c.route([127, 37.5], [127.1, 37.5])).rejects.toThrow()
  })
})
