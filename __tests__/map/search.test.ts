import { describe, expect, it, vi } from 'vitest'
import { createNaverSearch, searchPlaces, type GeocodeItem, type LocalItem } from '@/lib/map/search'

const banpo: LocalItem = {
  title: '<b>반포</b> 한강공원',
  address: '서울특별시 서초구 반포동 115-5',
  roadAddress: '서울특별시 서초구 신반포로11길 40',
  mapx: '1269950320',
  mapy: '375100172',
}
const geo: GeocodeItem = { roadAddress: '서울특별시 서초구 신반포로 1', jibunAddress: '서울특별시 서초구 반포동 115-5', x: '126.9952808', y: '37.5097775' }

describe('위치 검색', () => {
  it('장소 이름으로 먼저 찾고, 결과에는 장소 표시·이름·주소·좌표가 있다', async () => {
    const geocode = vi.fn()
    const r = await searchPlaces({ query: '반포한강공원', local: async () => [banpo], geocode })
    expect(r).toEqual({
      ok: true,
      results: [{ kind: '장소', name: '반포 한강공원', address: '서울특별시 서초구 신반포로11길 40', point: [126.995032, 37.5100172] }],
    })
    expect(geocode).not.toHaveBeenCalled()
  })

  it('맞는 장소가 없으면 주소로 찾는다', async () => {
    const r = await searchPlaces({ query: '서초구 반포동 115-5', local: async () => [], geocode: async () => [geo] })
    expect(r).toEqual({
      ok: true,
      results: [{ kind: '주소', name: '서울특별시 서초구 신반포로 1', address: '서울특별시 서초구 반포동 115-5', point: [126.9952808, 37.5097775] }],
    })
  })

  it('장소도 주소도 없으면 빈 결과다', async () => {
    expect(await searchPlaces({ query: '없는곳', local: async () => [], geocode: async () => [] })).toEqual({ ok: true, results: [] })
  })

  it('결과는 최대 5개이고 이름의 HTML 표시와 엔티티를 풀어 준다', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...banpo, title: `<b>A</b> &amp; B${i}` }))
    const r = await searchPlaces({ query: 'a', local: async () => many, geocode: async () => [] })
    expect(r.ok && r.results).toHaveLength(5)
    expect(r.ok && r.results[0].name).toBe('A & B0')
  })

  it('검색어 앞뒤 공백은 지우고, 비어 있으면 찾지 않는다', async () => {
    const local = vi.fn(async () => [banpo])
    expect(await searchPlaces({ query: '   ', local, geocode: async () => [] })).toEqual({ ok: true, results: [] })
    expect(local).not.toHaveBeenCalled()
    await searchPlaces({ query: '  반포  ', local, geocode: async () => [] })
    expect(local).toHaveBeenCalledWith('반포')
  })

  it('검색 서비스 오류나 한도 초과는 검색할 수 없음으로 알린다', async () => {
    const boom = async () => {
      throw new Error('429')
    }
    expect(await searchPlaces({ query: '반포', local: boom, geocode: async () => [] })).toEqual({ ok: false, reason: 'unavailable' })
    expect(await searchPlaces({ query: '반포', local: async () => [], geocode: boom })).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('좌표가 없는 결과는 건너뛴다', async () => {
    const r = await searchPlaces({ query: 'a', local: async () => [{ ...banpo, mapx: '', mapy: '' }, banpo], geocode: async () => [] })
    expect(r.ok && r.results).toHaveLength(1)
  })
})

describe('네이버 검색 호출', () => {
  const env = { hubId: 'hid', hubSecret: 'hsec', mapsId: 'mid', mapsSecret: 'msec' }

  it('장소 검색은 NAVER API HUB 지역 검색에 허브 키 헤더로 요청한다', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ items: [banpo] }), { status: 200 }))
    const items = await createNaverSearch(env, fetchFn as unknown as typeof fetch).local('반포한강공원')
    expect(items).toHaveLength(1)
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('https://naverapihub.apigw.ntruss.com/search/v1/local')
    expect(url).toContain('query=%EB%B0%98%ED%8F%AC')
    expect(url).toContain('display=5')
    const headers = init.headers as Record<string, string>
    expect(headers['x-ncp-apigw-api-key-id']).toBe('hid')
    expect(headers['x-ncp-apigw-api-key']).toBe('hsec')
  })

  it('주소 검색은 NCP Maps Geocoding에 Maps 키 헤더로 요청한다', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ status: 'OK', addresses: [geo] }), { status: 200 }))
    const items = await createNaverSearch(env, fetchFn as unknown as typeof fetch).geocode('서초구 반포동 115-5')
    expect(items).toEqual([geo])
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('https://maps.apigw.ntruss.com/map-geocode/v2/geocode')
    const headers = init.headers as Record<string, string>
    expect(headers['x-ncp-apigw-api-key-id']).toBe('mid')
    expect(headers['x-ncp-apigw-api-key']).toBe('msec')
  })

  it('응답이 오류이거나 키가 없으면 던진다', async () => {
    const bad = vi.fn(async () => new Response('{}', { status: 429 }))
    await expect(createNaverSearch(env, bad as unknown as typeof fetch).local('a')).rejects.toThrow()
    await expect(createNaverSearch({}, bad as unknown as typeof fetch).geocode('a')).rejects.toThrow('설정')
  })
})
