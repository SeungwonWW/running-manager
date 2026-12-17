import type { NextRequest } from 'next/server'
import { getOsmRouter } from '@/lib/map/server'
import { parseLngLat } from '@/lib/map/routing'

/** 가장 가까운 OSM 도보 경로 위의 점. 근처에 길이 없으면 404. */
export async function GET(request: NextRequest) {
  const p = parseLngLat(request.nextUrl.searchParams.get('p'))
  if (!p) return Response.json({ error: 'invalid' }, { status: 400 })
  try {
    const r = await getOsmRouter().nearest(p)
    return r ? Response.json(r) : Response.json({ error: 'no-path' }, { status: 404 })
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503 })
  }
}
