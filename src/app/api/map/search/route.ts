import type { NextRequest } from 'next/server'
import { getNaverSearch } from '@/lib/map/server'
import { searchPlaces } from '@/lib/map/search'

const MAX_QUERY = 100

/** 위치 검색. 검색 키는 서버에만 있고, 브라우저에는 결과만 간다. */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  if (!q) return Response.json({ results: [] })
  if (q.length > MAX_QUERY) return Response.json({ error: 'invalid' }, { status: 400 })
  const search = getNaverSearch()
  const r = await searchPlaces({ query: q, local: search.local, geocode: search.geocode })
  return r.ok ? Response.json({ results: r.results }) : Response.json({ error: 'unavailable' }, { status: 503 })
}
