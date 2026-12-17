'use client'

import { NaverRunMap } from '@/components/map/naver-map'
import type { Route, Seg } from '@/lib/map/editor'

/** 보기 전용 지도. 줌과 이동만 되고, 핀은 찍히지 않는다. */
export function SharedMap({ route, segs }: { route: Route; segs: Seg[] }) {
  return <NaverRunMap route={route} segs={segs} bike fit />
}
