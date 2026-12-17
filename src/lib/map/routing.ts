import type { LngLat } from './geo'
import type { Router } from './editor'

const OSM_BASE = 'https://routing.openstreetmap.de'
const ll = (p: LngLat) => `${p[0]},${p[1]}`

type OsrmWaypoint = { location: LngLat; distance?: number }
type OsrmRoute = { code: string; routes?: { geometry: { coordinates: LngLat[] } }[]; waypoints?: OsrmWaypoint[] }

/**
 * OSM 도보 경로 서버(FOSSGIS). 이 서버의 이용 조건은 초당 1회 이하, 식별 가능한 User-Agent, 과도한 사용 금지다.
 * 그래서 요청은 한 번에 하나씩 최소 간격을 두고 보낸다.
 */
export function createOsmRouter(opts: {
  fetchFn: typeof fetch
  baseUrl?: string
  userAgent: string
  minIntervalMs?: number
  /** 한 번에 줄 세울 수 있는 요청 수. 넘치면 새 요청은 바로 던진다. */
  maxPending?: number
  timeoutMs?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}) {
  const base = opts.baseUrl ?? OSM_BASE
  const gap = opts.minIntervalMs ?? 1100
  const now = opts.now ?? Date.now
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const maxPending = opts.maxPending ?? 8
  const timeoutMs = opts.timeoutMs ?? 10000
  let pending = 0
  let lastAt: number | null = null
  let tail: Promise<unknown> = Promise.resolve()

  function call(path: string): Promise<OsrmRoute> {
    const run = async () => {
      if (lastAt !== null) {
        const wait = lastAt + gap - now()
        if (wait > 0) await sleep(wait)
      }
      lastAt = now()
      const res = await opts.fetchFn(base + path, { headers: { 'user-agent': opts.userAgent }, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) throw new Error(`경로 서버 오류 ${res.status}`)
      return (await res.json()) as OsrmRoute
    }
    if (pending >= maxPending) return Promise.reject(new Error('경로 서버 대기열이 가득 찼어요.'))
    pending++
    const result = tail.then(run, run).finally(() => pending--)
    tail = result.catch(() => undefined)
    return result
  }

  return {
    async route(a: LngLat, b: LngLat) {
      const j = await call(`/routed-foot/route/v1/foot/${ll(a)};${ll(b)}?overview=full&geometries=geojson&steps=false`)
      if (j.code === 'NoRoute' || j.code === 'NoSegment') return null
      if (j.code !== 'Ok' || !j.routes?.[0] || !j.waypoints || j.waypoints.length < 2) throw new Error(`경로 서버 응답 ${j.code}`)
      return { pts: j.routes[0].geometry.coordinates, from: j.waypoints[0].location, to: j.waypoints[1].location }
    },
    async nearest(p: LngLat) {
      const j = await call(`/routed-foot/nearest/v1/foot/${ll(p)}?number=1`)
      if (j.code === 'NoSegment') return null
      const w = j.waypoints?.[0]
      if (j.code !== 'Ok' || !w) throw new Error(`경로 서버 응답 ${j.code}`)
      return { p: w.location, distanceM: w.distance ?? Infinity }
    },
  }
}

/** "경도,위도" 문자열. 범위를 벗어나거나 형식이 다르면 null. */
export function parseLngLat(s: string | null): LngLat | null {
  if (!s) return null
  const parts = s.split(',')
  if (parts.length !== 2 || parts.some((x) => x.trim() === '')) return null
  const lng = Number(parts[0])
  const lat = Number(parts[1])
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return null
  return [lng, lat]
}

/** 브라우저에서 이 서비스의 서버를 거쳐 경로를 받는다. 서버가 쓸 수 없는 상태면 던진다. */
export function createClientRouter(fetchFn: typeof fetch): Router {
  return {
    async route(a, b) {
      const res = await fetchFn(`/api/map/route?from=${ll(a)}&to=${ll(b)}`)
      if (res.status === 404) return null
      if (!res.ok) throw new Error('경로를 만들 수 없어요.')
      return (await res.json()) as { pts: LngLat[]; from: LngLat; to: LngLat }
    },
    async nearest(p) {
      const res = await fetchFn(`/api/map/nearest?p=${ll(p)}`)
      if (res.status === 404) return null
      if (!res.ok) throw new Error('경로를 만들 수 없어요.')
      return (await res.json()) as { p: LngLat; distanceM: number }
    },
  }
}
