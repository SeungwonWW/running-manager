import type { LngLat } from './geo'

export type Place = { kind: '장소' | '주소'; name: string; address: string; point: LngLat }
export type SearchResult = { ok: true; results: Place[] } | { ok: false; reason: 'unavailable' }
export type LocalItem = { title: string; address: string; roadAddress: string; mapx: string; mapy: string }
export type GeocodeItem = { roadAddress: string; jibunAddress: string; x: string; y: string }

const MAX_RESULTS = 5

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** 네이버 검색 결과 제목의 <b> 표시와 HTML 엔티티를 풀어 일반 글자로 만든다. */
function plain(s: string): string {
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m)))
    .trim()
}

function point(x: string, y: string, scale: number): LngLat | null {
  if (x.trim() === '' || y.trim() === '') return null
  const lng = Number(x) / scale
  const lat = Number(y) / scale
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : null
}

/** 장소 이름으로 먼저 찾고, 맞는 장소가 없으면 주소로 찾는다. 검색 서비스 오류는 "검색할 수 없음"으로 알린다. */
export async function searchPlaces(input: {
  query: string
  local: (q: string) => Promise<LocalItem[]>
  geocode: (q: string) => Promise<GeocodeItem[]>
}): Promise<SearchResult> {
  const q = input.query.trim()
  if (!q) return { ok: true, results: [] }
  try {
    const places: Place[] = []
    for (const it of await input.local(q)) {
      const p = point(it.mapx, it.mapy, 1e7)
      if (p) places.push({ kind: '장소', name: plain(it.title), address: it.roadAddress || it.address, point: p })
    }
    if (places.length) return { ok: true, results: places.slice(0, MAX_RESULTS) }

    const addresses: Place[] = []
    for (const it of await input.geocode(q)) {
      const p = point(it.x, it.y, 1)
      if (p) addresses.push({ kind: '주소', name: it.roadAddress || it.jibunAddress, address: it.jibunAddress || it.roadAddress, point: p })
    }
    return { ok: true, results: addresses.slice(0, MAX_RESULTS) }
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}

const HUB_LOCAL = 'https://naverapihub.apigw.ntruss.com/search/v1/local'
const NCP_GEOCODE = 'https://maps.apigw.ntruss.com/map-geocode/v2/geocode'

function authHeaders(id: string, secret: string): Record<string, string> {
  return { 'x-ncp-apigw-api-key-id': id, 'x-ncp-apigw-api-key': secret, accept: 'application/json' }
}

/** 네이버 두 서비스를 서버에서 부른다. 키는 서버 환경 변수에만 있다. */
export function createNaverSearch(
  env: { hubId?: string; hubSecret?: string; mapsId?: string; mapsSecret?: string },
  fetchFn: typeof fetch,
) {
  return {
    async local(q: string): Promise<LocalItem[]> {
      if (!env.hubId || !env.hubSecret) throw new Error('장소 검색 키가 설정되지 않았어요.')
      const url = `${HUB_LOCAL}?query=${encodeURIComponent(q)}&display=${MAX_RESULTS}&format=json`
      const res = await fetchFn(url, { headers: authHeaders(env.hubId, env.hubSecret), cache: 'no-store' })
      if (!res.ok) throw new Error(`장소 검색 오류 ${res.status}`)
      return ((await res.json()) as { items?: LocalItem[] }).items ?? []
    },
    async geocode(q: string): Promise<GeocodeItem[]> {
      if (!env.mapsId || !env.mapsSecret) throw new Error('주소 검색 키가 설정되지 않았어요.')
      const url = `${NCP_GEOCODE}?query=${encodeURIComponent(q)}`
      const res = await fetchFn(url, { headers: authHeaders(env.mapsId, env.mapsSecret), cache: 'no-store' })
      if (!res.ok) throw new Error(`주소 검색 오류 ${res.status}`)
      return ((await res.json()) as { addresses?: GeocodeItem[] }).addresses ?? []
    },
  }
}
