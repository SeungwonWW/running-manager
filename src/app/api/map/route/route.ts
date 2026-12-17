import type { NextRequest } from 'next/server'
import { getOsmRouter } from '@/lib/map/server'
import { parseLngLat } from '@/lib/map/routing'

/** 두 점 사이 OSM 도보 경로. 길이 이어지지 않으면 404. */
export async function GET(request: NextRequest) {
  const from = parseLngLat(request.nextUrl.searchParams.get('from'))
  const to = parseLngLat(request.nextUrl.searchParams.get('to'))
  if (!from || !to) return Response.json({ error: 'invalid' }, { status: 400 })
  try {
    const r = await getOsmRouter().route(from, to)
    return r ? Response.json(r) : Response.json({ error: 'no-path' }, { status: 404 })
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503 })
  }
}
